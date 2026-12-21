import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseAmount, toAmountString } from './money.js';
import type {
  AccountModel,
  MonthlyStatModel,
  TransactionModel,
  UserModel,
} from './models.js';

type QueryClient = Prisma.TransactionClient | PrismaService;

type AccountBalanceRow = {
  id: number;
  user_id: number;
  currency: string;
  balance: unknown;
  available: unknown;
};

type MonthlyStatQueryRow = {
  month: string;
  currency: string;
  income: unknown;
  expense: unknown;
  count: number | bigint;
};

type LockedAccountRow = {
  id: number;
  user_id: number;
  currency: string;
};

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserByName(name: string): Promise<UserModel | null> {
    const user = await this.prisma.user.findFirst({
      where: { name },
      orderBy: { id: 'asc' },
    });
    if (user === null) {
      return null;
    }
    return { id: user.id, name: user.name };
  }

  async getAccountsWithBalances(userId: number): Promise<AccountModel[]> {
    const rows = await this.prisma.$queryRaw<AccountBalanceRow[]>(Prisma.sql`
      SELECT
        a.id,
        a.user_id,
        a.currency,
        COALESCE(credits.total, 0) - COALESCE(debits.total, 0) AS balance,
        COALESCE(credits.total, 0) - COALESCE(debits.total, 0) - COALESCE(holds.total, 0) AS available
      FROM accounts a
      LEFT JOIN (
        SELECT account_to AS account_id, SUM(amount) AS total
        FROM transactions
        WHERE status = 'COMPLETED' AND account_to IS NOT NULL
        GROUP BY account_to
      ) credits ON credits.account_id = a.id
      LEFT JOIN (
        SELECT account_from AS account_id, SUM(amount) AS total
        FROM transactions
        WHERE status = 'COMPLETED' AND account_from IS NOT NULL
        GROUP BY account_from
      ) debits ON debits.account_id = a.id
      LEFT JOIN (
        SELECT t.account_from AS account_id, SUM(t.amount) AS total
        FROM transactions t
        WHERE t.status = 'HELD'
          AND t.account_from IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM transactions child WHERE child.parent_id = t.id
          )
        GROUP BY t.account_from
      ) holds ON holds.account_id = a.id
      WHERE a.user_id = ${userId}
      ORDER BY a.id
    `);

    return rows.map((row) => this.mapAccount(row));
  }

  async getAccountTransactions(accountId: number): Promise<TransactionModel[]> {
    const rows = await this.prisma.transaction.findMany({
      where: {
        OR: [{ accountFromId: accountId }, { accountToId: accountId }],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return rows.map((row) => this.mapTransaction(row));
  }

  async getMonthlyStats(userId: number): Promise<MonthlyStatModel[]> {
    const rows = await this.prisma.$queryRaw<MonthlyStatQueryRow[]>(Prisma.sql`
      WITH user_accounts AS (
        SELECT id, currency
        FROM accounts
        WHERE user_id = ${userId}
      ),
      flows AS (
        SELECT
          to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
          ua.currency AS currency,
          t.amount AS income,
          0::numeric AS expense
        FROM transactions t
        INNER JOIN user_accounts ua ON ua.id = t.account_to
        LEFT JOIN user_accounts src ON src.id = t.account_from
        WHERE t.status = 'COMPLETED'
          AND src.id IS NULL

        UNION ALL

        SELECT
          to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
          ua.currency AS currency,
          0::numeric AS income,
          t.amount AS expense
        FROM transactions t
        INNER JOIN user_accounts ua ON ua.id = t.account_from
        LEFT JOIN user_accounts dst ON dst.id = t.account_to
        WHERE t.status = 'COMPLETED'
          AND dst.id IS NULL
      )
      SELECT
        month,
        currency,
        SUM(income) AS income,
        SUM(expense) AS expense,
        COUNT(*)::int AS count
      FROM flows
      GROUP BY month, currency
      ORDER BY month, currency
    `);

    return rows.map((row) => ({
      month: row.month,
      currency: row.currency.trim(),
      income: toAmountString(row.income),
      expense: toAmountString(row.expense),
      count: Number(row.count),
    }));
  }

  async deposit(
    accountId: number,
    amountRaw: string,
  ): Promise<TransactionModel> {
    const amount = parseAmount(amountRaw);

    return this.prisma.$transaction(async (tx) => {
      await this.lockAccounts(tx, [accountId]);
      const created = await tx.transaction.create({
        data: {
          accountToId: accountId,
          amount,
          status: 'COMPLETED',
        },
      });
      return this.mapTransaction(created);
    });
  }

  async withdraw(
    accountId: number,
    amountRaw: string,
  ): Promise<TransactionModel> {
    const amount = parseAmount(amountRaw);

    return this.prisma.$transaction(async (tx) => {
      await this.lockAccounts(tx, [accountId]);
      await this.assertAvailable(tx, accountId, amount);
      const created = await tx.transaction.create({
        data: {
          accountFromId: accountId,
          amount,
          status: 'COMPLETED',
        },
      });
      return this.mapTransaction(created);
    });
  }

  async transfer(
    fromAccountId: number,
    toAccountId: number,
    amountRaw: string,
  ): Promise<TransactionModel> {
    if (fromAccountId === toAccountId) {
      throw new BadRequestException('Cannot transfer to the same account');
    }

    const amount = parseAmount(amountRaw);

    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lockAccounts(tx, [fromAccountId, toAccountId]);
      const fromAccount = locked.find(
        (account) => account.id === fromAccountId,
      );
      const toAccount = locked.find((account) => account.id === toAccountId);

      if (fromAccount === undefined || toAccount === undefined) {
        throw new NotFoundException('Account not found');
      }

      if (fromAccount.currency.trim() !== toAccount.currency.trim()) {
        throw new BadRequestException(
          'Transfers require both accounts to use the same currency',
        );
      }

      await this.assertAvailable(tx, fromAccountId, amount);

      const created = await tx.transaction.create({
        data: {
          accountFromId: fromAccountId,
          accountToId: toAccountId,
          amount,
          status: 'COMPLETED',
        },
      });
      return this.mapTransaction(created);
    });
  }

  private async lockAccounts(
    tx: Prisma.TransactionClient,
    accountIds: number[],
  ): Promise<LockedAccountRow[]> {
    const orderedIds = [...new Set(accountIds)].sort(
      (left, right) => left - right,
    );
    const locked: LockedAccountRow[] = [];

    for (const accountId of orderedIds) {
      const rows = await tx.$queryRaw<LockedAccountRow[]>(Prisma.sql`
        SELECT id, user_id, currency
        FROM accounts
        WHERE id = ${accountId}
        FOR UPDATE
      `);
      if (rows.length === 0) {
        throw new NotFoundException(`Account ${accountId} not found`);
      }
      locked.push(rows[0]);
    }

    return locked;
  }

  private async assertAvailable(
    tx: QueryClient,
    accountId: number,
    amount: Prisma.Decimal,
  ): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ available: unknown }>>(Prisma.sql`
      SELECT
        COALESCE(credits.total, 0) - COALESCE(debits.total, 0) - COALESCE(holds.total, 0) AS available
      FROM accounts a
      LEFT JOIN (
        SELECT SUM(amount) AS total
        FROM transactions
        WHERE status = 'COMPLETED' AND account_to = ${accountId}
      ) credits ON TRUE
      LEFT JOIN (
        SELECT SUM(amount) AS total
        FROM transactions
        WHERE status = 'COMPLETED' AND account_from = ${accountId}
      ) debits ON TRUE
      LEFT JOIN (
        SELECT SUM(t.amount) AS total
        FROM transactions t
        WHERE t.status = 'HELD'
          AND t.account_from = ${accountId}
          AND NOT EXISTS (
            SELECT 1 FROM transactions child WHERE child.parent_id = t.id
          )
      ) holds ON TRUE
      WHERE a.id = ${accountId}
    `);

    const available = new Prisma.Decimal(toAmountString(rows[0]?.available));
    if (available.lt(amount)) {
      throw new BadRequestException('Insufficient available funds');
    }
  }

  private mapAccount(row: AccountBalanceRow): AccountModel {
    return {
      id: row.id,
      userId: row.user_id,
      currency: row.currency.trim(),
      balance: toAmountString(row.balance),
      available: toAmountString(row.available),
    };
  }

  private mapTransaction(row: {
    id: number;
    accountFromId: number | null;
    accountToId: number | null;
    amount: Prisma.Decimal;
    status: TransactionModel['status'];
    createdAt: Date;
  }): TransactionModel {
    return {
      id: row.id,
      accountFromId: row.accountFromId,
      accountToId: row.accountToId,
      amount: toAmountString(row.amount),
      status: row.status,
      createdAt: row.createdAt,
    };
  }
}

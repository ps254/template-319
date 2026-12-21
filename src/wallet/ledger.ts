import { Prisma } from '../generated/prisma/client.js';
import { toAmountString } from './money.js';

export type LedgerStatus = 'HELD' | 'COMPLETED' | 'FAILED';

export type LedgerTransaction = {
  id: number;
  accountFromId: number | null;
  accountToId: number | null;
  amount: string;
  status: LedgerStatus;
  parentId: number | null;
  createdAt: Date;
};

export type MonthlyStatRow = {
  month: string;
  currency: string;
  income: string;
  expense: string;
  count: number;
};

function decimal(value: string): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

export function utcMonth(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function computeBalance(
  accountId: number,
  transactions: LedgerTransaction[],
): string {
  let balance = new Prisma.Decimal(0);

  for (const tx of transactions) {
    if (tx.status !== 'COMPLETED') {
      continue;
    }
    if (tx.accountToId === accountId) {
      balance = balance.plus(tx.amount);
    }
    if (tx.accountFromId === accountId) {
      balance = balance.minus(tx.amount);
    }
  }

  return toAmountString(balance);
}

export function computeAvailable(
  accountId: number,
  transactions: LedgerTransaction[],
): string {
  const childParentIds = new Set(
    transactions
      .filter((tx) => tx.parentId !== null)
      .map((tx) => tx.parentId as number),
  );

  let holds = new Prisma.Decimal(0);
  for (const tx of transactions) {
    if (
      tx.status === 'HELD' &&
      tx.accountFromId === accountId &&
      !childParentIds.has(tx.id)
    ) {
      holds = holds.plus(tx.amount);
    }
  }

  return toAmountString(
    decimal(computeBalance(accountId, transactions)).minus(holds),
  );
}

export function computeMonthlyStats(
  accounts: Array<{ id: number; currency: string }>,
  transactions: LedgerTransaction[],
): MonthlyStatRow[] {
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const buckets = new Map<
    string,
    {
      month: string;
      currency: string;
      income: Prisma.Decimal;
      expense: Prisma.Decimal;
      count: number;
    }
  >();

  for (const tx of transactions) {
    if (tx.status !== 'COMPLETED') {
      continue;
    }

    const fromAccount =
      tx.accountFromId === null ? undefined : accountById.get(tx.accountFromId);
    const toAccount =
      tx.accountToId === null ? undefined : accountById.get(tx.accountToId);

    const isInternal = fromAccount !== undefined && toAccount !== undefined;
    if (isInternal) {
      continue;
    }

    let currency: string | undefined;
    let income = new Prisma.Decimal(0);
    let expense = new Prisma.Decimal(0);

    if (toAccount !== undefined && fromAccount === undefined) {
      currency = toAccount.currency;
      income = decimal(tx.amount);
    } else if (fromAccount !== undefined && toAccount === undefined) {
      currency = fromAccount.currency;
      expense = decimal(tx.amount);
    } else {
      continue;
    }

    const month = utcMonth(tx.createdAt);
    const key = `${month}:${currency}`;
    const bucket = buckets.get(key) ?? {
      month,
      currency,
      income: new Prisma.Decimal(0),
      expense: new Prisma.Decimal(0),
      count: 0,
    };
    bucket.income = bucket.income.plus(income);
    bucket.expense = bucket.expense.plus(expense);
    bucket.count += 1;
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .sort((left, right) =>
      left.month === right.month
        ? left.currency.localeCompare(right.currency)
        : left.month.localeCompare(right.month),
    )
    .map((bucket) => ({
      month: bucket.month,
      currency: bucket.currency,
      income: toAmountString(bucket.income),
      expense: toAmountString(bucket.expense),
      count: bucket.count,
    }));
}

import { BadRequestException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { Prisma } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { WalletService } from '../../src/wallet/wallet.service.js';

type QueryCall = {
  sql: string;
  values: unknown[];
};

function sqlText(query: unknown): string {
  if (typeof query === 'string') {
    return query;
  }
  if (query instanceof Prisma.Sql) {
    return query.sql;
  }
  if (
    typeof query === 'object' &&
    query !== null &&
    'strings' in query &&
    Array.isArray((query as { strings: unknown }).strings)
  ) {
    return (query as { strings: string[] }).strings.join('?');
  }
  return String(query);
}

function sqlValues(query: unknown): unknown[] {
  if (query instanceof Prisma.Sql) {
    return query.values;
  }
  if (
    typeof query === 'object' &&
    query !== null &&
    'values' in query &&
    Array.isArray((query as { values: unknown }).values)
  ) {
    return (query as { values: unknown[] }).values;
  }
  return [];
}

describe('WalletService concurrency', () => {
  it('locks the account before checking available funds and inserting a withdrawal', async () => {
    const calls: QueryCall[] = [];
    const created = {
      id: 71,
      accountFromId: 101,
      accountToId: null,
      amount: new Prisma.Decimal('10.00'),
      status: 'COMPLETED' as const,
      createdAt: new Date('2026-12-21T00:00:00.000Z'),
    };

    const tx = {
      $queryRaw: jest.fn(async (query: unknown) => {
        const sql = sqlText(query);
        calls.push({ sql, values: [] });
        if (sql.includes('FOR UPDATE')) {
          return [{ id: 101, user_id: 1, currency: 'USD' }];
        }
        return [{ available: '50.00' }];
      }),
      transaction: {
        create: jest.fn(async () => created),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new WalletService(prisma);
    const result = await service.withdraw(101, '10.00');

    expect(result.amount).toBe('10.00');
    expect(calls[0]?.sql).toContain('FOR UPDATE');
    expect(calls[1]?.sql).toContain('available');
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a second withdrawal when available funds are already reserved', async () => {
    const tx = {
      $queryRaw: jest.fn(async (query: unknown) => {
        const sql = sqlText(query);
        if (sql.includes('FOR UPDATE')) {
          return [{ id: 101, user_id: 1, currency: 'USD' }];
        }
        return [{ available: '5.00' }];
      }),
      transaction: {
        create: jest.fn(),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new WalletService(prisma);
    await expect(service.withdraw(101, '10.00')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('locks transfer accounts in id order to avoid deadlocks', async () => {
    const lockedIds: number[] = [];
    const tx = {
      $queryRaw: jest.fn(async (query: unknown) => {
        const sql = sqlText(query);
        if (sql.includes('FOR UPDATE')) {
          const id = Number(sqlValues(query)[0] ?? 0);
          lockedIds.push(id);
          return [{ id, user_id: 1, currency: 'USD' }];
        }
        return [{ available: '100.00' }];
      }),
      transaction: {
        create: jest.fn(async () => ({
          id: 72,
          accountFromId: 102,
          accountToId: 101,
          amount: new Prisma.Decimal('1.00'),
          status: 'COMPLETED' as const,
          createdAt: new Date('2026-12-21T00:00:00.000Z'),
        })),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new WalletService(prisma);
    await service.transfer(102, 101, '1.00');

    expect(lockedIds).toEqual([101, 102]);
  });
});

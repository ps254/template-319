import {
  computeAvailable,
  computeBalance,
  computeMonthlyStats,
  utcMonth,
  type LedgerTransaction,
} from '../../src/wallet/ledger.js';

function tx(
  partial: Partial<LedgerTransaction> &
    Pick<LedgerTransaction, 'id' | 'amount' | 'status'>,
): LedgerTransaction {
  return {
    accountFromId: null,
    accountToId: null,
    parentId: null,
    createdAt: new Date('2026-01-15T00:00:00.000Z'),
    ...partial,
  };
}

describe('ledger', () => {
  const aliceUsd = 101;

  const account101: LedgerTransaction[] = [
    tx({
      id: 1,
      accountFromId: 701,
      accountToId: 101,
      amount: '2500.10',
      status: 'COMPLETED',
    }),
    tx({
      id: 2,
      accountToId: 101,
      amount: '0.10',
      status: 'COMPLETED',
    }),
    tx({
      id: 3,
      accountToId: 101,
      amount: '0.20',
      status: 'COMPLETED',
    }),
    tx({
      id: 4,
      accountFromId: 101,
      accountToId: 801,
      amount: '45.67',
      status: 'HELD',
    }),
    tx({
      id: 5,
      accountFromId: 101,
      accountToId: 801,
      amount: '45.67',
      status: 'COMPLETED',
      parentId: 4,
    }),
    tx({
      id: 12,
      accountToId: 101,
      amount: '0.30',
      status: 'COMPLETED',
    }),
    tx({
      id: 22,
      accountFromId: 101,
      accountToId: 801,
      amount: '300.00',
      status: 'HELD',
    }),
    tx({
      id: 23,
      accountFromId: 101,
      accountToId: 801,
      amount: '80.00',
      status: 'HELD',
    }),
    tx({
      id: 24,
      accountFromId: 101,
      accountToId: 801,
      amount: '64.50',
      status: 'COMPLETED',
      parentId: 23,
    }),
    tx({
      id: 25,
      accountFromId: 101,
      accountToId: 801,
      amount: '25.00',
      status: 'HELD',
    }),
    tx({
      id: 26,
      accountFromId: 101,
      accountToId: 801,
      amount: '25.00',
      status: 'FAILED',
      parentId: 25,
    }),
    tx({
      id: 17,
      accountFromId: 101,
      accountToId: 201,
      amount: '150.00',
      status: 'FAILED',
    }),
  ];

  it('sums completed credits and debits exactly, including 0.10 + 0.20 + 0.30', () => {
    expect(computeBalance(aliceUsd, account101)).toBe('2390.53');
  });

  it('subtracts only outstanding outgoing holds from available', () => {
    expect(computeAvailable(aliceUsd, account101)).toBe('2090.53');
  });

  it('does not treat incoming holds as available funds', () => {
    const withIncomingHold = [
      ...account101,
      tx({
        id: 27,
        accountToId: 101,
        amount: '1000.00',
        status: 'HELD',
      }),
    ];
    expect(computeAvailable(aliceUsd, withIncomingHold)).toBe('2090.53');
  });

  it('cuts months in UTC rather than the timestamp offset', () => {
    expect(utcMonth(new Date('2026-01-31T23:30:00-05:00'))).toBe('2026-02');
    expect(utcMonth(new Date('2026-03-01T01:00:00+03:00'))).toBe('2026-02');
    expect(utcMonth(new Date('2025-12-31T23:00:00-02:00'))).toBe('2026-01');
  });

  it('excludes own-account transfers and splits stats by currency', () => {
    const stats = computeMonthlyStats(
      [
        { id: 101, currency: 'USD' },
        { id: 102, currency: 'USD' },
        { id: 103, currency: 'EUR' },
      ],
      [
        tx({
          id: 1,
          accountFromId: 701,
          accountToId: 101,
          amount: '2500.10',
          status: 'COMPLETED',
          createdAt: new Date('2025-12-15T09:00:00.000Z'),
        }),
        tx({
          id: 6,
          accountFromId: 101,
          accountToId: 102,
          amount: '1000.00',
          status: 'COMPLETED',
          createdAt: new Date('2026-01-10T12:00:00.000Z'),
        }),
        tx({
          id: 8,
          accountFromId: 101,
          accountToId: 801,
          amount: '199.99',
          status: 'COMPLETED',
          createdAt: new Date('2026-01-20T14:00:00.000Z'),
        }),
        tx({
          id: 9,
          accountFromId: 801,
          accountToId: 101,
          amount: '50.00',
          status: 'COMPLETED',
          parentId: 8,
          createdAt: new Date('2026-01-25T11:00:00.000Z'),
        }),
        tx({
          id: 33,
          accountFromId: 103,
          accountToId: 802,
          amount: '19.99',
          status: 'COMPLETED',
          createdAt: new Date('2026-02-22T10:00:00.000Z'),
        }),
        tx({
          id: 11,
          accountFromId: 101,
          accountToId: 801,
          amount: '12.34',
          status: 'COMPLETED',
          createdAt: new Date('2026-01-31T23:30:00-05:00'),
        }),
      ],
    );

    expect(stats).toEqual([
      {
        month: '2025-12',
        currency: 'USD',
        income: '2500.10',
        expense: '0.00',
        count: 1,
      },
      {
        month: '2026-01',
        currency: 'USD',
        income: '50.00',
        expense: '199.99',
        count: 2,
      },
      {
        month: '2026-02',
        currency: 'EUR',
        income: '0.00',
        expense: '19.99',
        count: 1,
      },
      {
        month: '2026-02',
        currency: 'USD',
        income: '0.00',
        expense: '12.34',
        count: 1,
      },
    ]);
  });
});

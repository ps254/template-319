import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

const AMOUNT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;

export function parseAmount(raw: string): Prisma.Decimal {
  const trimmed = raw.trim();
  if (!AMOUNT_PATTERN.test(trimmed)) {
    throw new BadRequestException(
      'Amount must be a positive number with at most two decimal places',
    );
  }

  const amount = new Prisma.Decimal(trimmed);
  if (amount.lte(0)) {
    throw new BadRequestException('Amount must be greater than zero');
  }

  return amount;
}

export function toAmountString(value: unknown): string {
  if (value === null || value === undefined) {
    return '0.00';
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return new Prisma.Decimal(value).toFixed(2);
  }

  if (
    typeof value === 'object' &&
    'toFixed' in value &&
    typeof value.toFixed === 'function'
  ) {
    return (value as { toFixed: (digits: number) => string }).toFixed(2);
  }

  throw new Error('Unsupported amount value');
}

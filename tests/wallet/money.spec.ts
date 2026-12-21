import { BadRequestException } from '@nestjs/common';
import { parseAmount, toAmountString } from '../../src/wallet/money.js';

describe('money', () => {
  it('parses amounts with up to two decimal places', () => {
    expect(parseAmount('10').toFixed(2)).toBe('10.00');
    expect(parseAmount('0.10').toFixed(2)).toBe('0.10');
    expect(parseAmount(' 12.3 ').toFixed(2)).toBe('12.30');
  });

  it('rejects zero, negative and over-precise amounts', () => {
    expect(() => parseAmount('0')).toThrow(BadRequestException);
    expect(() => parseAmount('0.00')).toThrow(BadRequestException);
    expect(() => parseAmount('-1.00')).toThrow(BadRequestException);
    expect(() => parseAmount('1.234')).toThrow(BadRequestException);
    expect(() => parseAmount('1e2')).toThrow(BadRequestException);
  });

  it('formats stored values with two decimal places', () => {
    expect(toAmountString('2500.1')).toBe('2500.10');
    expect(toAmountString(null)).toBe('0.00');
  });
});

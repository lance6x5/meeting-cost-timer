import { describe, it, expect } from 'vitest';
import { formatClock, durationAdjective, buildSummary, splitMoney } from './format.js';

describe('format', () => {
  it('formats clock time', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65000)).toBe('1:05');
    expect(formatClock(3725000)).toBe('1:02:05');
  });

  it('builds duration adjectives', () => {
    expect(durationAdjective(47 * 60000)).toBe('47-minute');
    expect(durationAdjective(60 * 60000)).toBe('1-hour');
    expect(durationAdjective(65 * 60000)).toBe('1-hour 5-minute');
    expect(durationAdjective(20000)).toBe('20-second');
  });

  it('builds the one-line summary', () => {
    const text = buildSummary({ elapsedMs: 47 * 60000, people: 8, cost: 1243.5, currency: 'USD' });
    expect(text).toMatch(/^This 47-minute meeting with 8 people cost about .*1,240\.$/);
  });

  it('splits a fare into currency symbol and number for the meter', () => {
    expect(splitMoney(1234.5, 'USD', 2, 'en-US')).toEqual({ symbol: '$', number: '1,234.50' });
    expect(splitMoney(0, 'GBP', 2, 'en-GB')).toEqual({ symbol: '£', number: '0.00' });
    const eur = splitMoney(1234.5, 'EUR', 2, 'de-DE');
    expect(eur.symbol).toBe('€');
    expect(eur.number).toBe('1.234,50');
  });
});

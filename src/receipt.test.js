import { describe, it, expect } from 'vitest';
import { buildReceipt, receiptText, tariffLines } from './receipt.js';
import { normalizeSetup } from './cost.js';

const fmtDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const fmtTime = new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' });
const entry = {
  id: 'x',
  date: '2026-12-10T15:00:00.000Z',
  title: 'Sprint planning',
  durationMs: 30 * 60000,
  attendees: 4,
  cost: 167.5,
  currency: 'USD'
};

describe('receipt', () => {
  it('prints pick-up, drop-off, time and passengers for a saved meeting', () => {
    const r = buildReceipt(entry, { dateFmt: fmtDate, timeFmt: fmtTime });
    expect(r.meeting).toBe('Sprint planning');
    const byLabel = Object.fromEntries(r.lines.map((l) => [l.label, l.value]));
    expect(byLabel['Pick-up']).toMatch(/^3:00\sPM$/);
    expect(byLabel['Drop-off']).toMatch(/^3:30\sPM$/);
    expect(byLabel['Time on meter']).toBe('30:00');
    expect(byLabel.Passengers).toBe('4');
    expect(r.total).toMatch(/167\.50/);
  });

  it('adds a tariff line per role when the setup is known', () => {
    const setup = normalizeSetup({
      advanced: true,
      multiplier: 1,
      hoursPerYear: 2000,
      groups: [
        { role: 'Engineer', count: 3, salary: 150000 },
        { role: '', count: 1, salary: 220000 },
        { role: 'Nobody', count: 0, salary: 1 }
      ]
    });
    const lines = tariffLines(setup, 60 * 60000);
    expect(lines).toHaveLength(2);
    expect(lines[0].label).toBe('3 × Engineer');
    expect(lines[0].value).toMatch(/225\.00/);
    expect(lines[1].label).toBe('1 × Unnamed role');
    const r = buildReceipt(entry, { setup, dateFmt: fmtDate, timeFmt: fmtTime });
    expect(r.lines.filter((l) => l.tariff)).toHaveLength(2);
  });

  it('names untitled meetings and renders plain text for the clipboard', () => {
    const r = buildReceipt(
      { ...entry, title: '' },
      { note: "That's a pizza party.", dateFmt: fmtDate, timeFmt: fmtTime }
    );
    expect(r.meeting).toBe('Untitled meeting');
    const text = receiptText(r);
    expect(text).toContain('BURNRATE');
    expect(text).toContain('TOTAL FARE');
    expect(text).toContain("That's a pizza party.");
    expect(text.split('\n').every((line) => line.length <= 40)).toBe(true);
  });
});

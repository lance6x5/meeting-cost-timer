/**
 * The printed meter receipt shown when a meeting is ended and saved, or
 * reprinted from the trip log. Pure: builds the lines; main.js draws them.
 */
import { formatMoney, formatClock } from './format.js';
import { groupCostPerHour, costPerHour } from './cost.js';

const MS_PER_HOUR = 3600000;

/**
 * Tariff lines ("4 x Engineer  $310.20") for a fresh receipt. Only possible
 * right after saving, while the setup that produced the fare is known.
 */
export function tariffLines(setup, durationMs) {
  const hours = Math.max(0, durationMs) / MS_PER_HOUR;
  if (setup.advanced) {
    return setup.groups
      .filter((g) => g.count > 0)
      .map((g) => ({
        label: `${g.count} × ${g.role.trim() || 'Unnamed role'}`,
        value: formatMoney(groupCostPerHour(g, setup) * hours, setup.currency)
      }));
  }
  const n = setup.attendees;
  return [
    {
      label: `${n} × ${n === 1 ? 'attendee' : 'attendees'} at average salary`,
      value: formatMoney(costPerHour(setup) * hours, setup.currency)
    }
  ];
}

/**
 * Build a receipt for a saved history entry.
 * @param {object} entry   sanitized history entry
 * @param {object} [opts]
 * @param {object} [opts.setup]      the setup used, for tariff and rate lines
 * @param {string} [opts.note]       a closing line, e.g. the last milestone reached
 * @param {Intl.DateTimeFormat} [opts.dateFmt]
 * @param {Intl.DateTimeFormat} [opts.timeFmt]
 */
export function buildReceipt(entry, { setup = null, note = '', dateFmt, timeFmt } = {}) {
  const start = new Date(entry.date);
  const end = new Date(start.getTime() + entry.durationMs);
  const dFmt = dateFmt ?? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const tFmt = timeFmt ?? new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
  const lines = [
    { label: 'Date', value: dFmt.format(start) },
    { label: 'Pick-up', value: tFmt.format(start) },
    { label: 'Drop-off', value: tFmt.format(end) },
    { label: 'Time on meter', value: formatClock(entry.durationMs) },
    { label: 'Passengers', value: String(entry.attendees) }
  ];
  if (setup) {
    lines.push({ label: 'Rate', value: `${formatMoney(costPerHour(setup), setup.currency, 0)} an hour` });
    lines.push(...tariffLines(setup, entry.durationMs).map((l) => ({ ...l, tariff: true })));
  }
  return {
    meeting: entry.title || 'Untitled meeting',
    lines,
    total: formatMoney(entry.cost, entry.currency),
    note
  };
}

/** Plain-text version of a receipt, for the clipboard. */
export function receiptText(receipt) {
  const width = 36;
  const row = (l, v) => {
    const space = Math.max(1, width - l.length - v.length);
    return `${l}${' '.repeat(space)}${v}`;
  };
  const rule = '-'.repeat(width);
  const out = ['BURNRATE · METER RECEIPT', receipt.meeting, rule];
  for (const l of receipt.lines) out.push(row(l.label, l.value));
  out.push(rule, row('TOTAL FARE', receipt.total));
  if (receipt.note) out.push('', receipt.note);
  return out.join('\n');
}

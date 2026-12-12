import { describe, it, expect } from 'vitest';
import { SEGMENTS, segmentsFor, cellKind, toCells, lineUnits } from './segments.js';

describe('seven-segment digits', () => {
  it('lights the classic segments for every digit', () => {
    expect(segmentsFor('8')).toBe('abcdefg');
    expect(segmentsFor('1')).toBe('bc');
    expect(segmentsFor('0')).not.toContain('g');
    expect(segmentsFor(' ')).toBe('');
    expect(segmentsFor('x')).toBe('');
    for (let d = 0; d <= 9; d++) expect(SEGMENTS[d].length).toBeGreaterThan(1);
  });

  it('classifies characters into cells', () => {
    expect(cellKind('7')).toBe('digit');
    expect(cellKind('.')).toBe('dot');
    expect(cellKind(',')).toBe('comma');
    expect(cellKind(':')).toBe('colon');
    expect(cellKind(' ')).toBe('gap');
    expect(cellKind('$')).toBeNull();
  });

  it('pads with unlit leading digits like a real meter', () => {
    const cells = toCells('3.50', 5);
    expect(cells.map((c) => c.kind)).toEqual(['digit', 'digit', 'digit', 'dot', 'digit', 'digit']);
    expect(cells.slice(0, 2).every((c) => c.ch === ' ')).toBe(true);
    expect(toCells('12,345.67', 5).filter((c) => c.kind === 'digit')).toHaveLength(7);
  });

  it('measures line width so the fare can shrink to fit', () => {
    expect(lineUnits(toCells('0:00'))).toBeCloseTo(3.3);
    expect(lineUnits(toCells('1,234.50'))).toBeGreaterThan(lineUnits(toCells('234.50')));
  });
});

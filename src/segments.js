/**
 * Seven-segment "fare" digits for the meter, drawn as inline SVG.
 *
 * The pure part (which segments a character lights, how wide a line is) is
 * exported for tests; SegmentLine does the DOM work and only touches cells
 * whose character changed, so it is cheap to call every animation frame.
 *
 * Segment names follow the usual convention:
 *    aaa
 *   f   b
 *    ggg
 *   e   c
 *    ddd
 */

export const SEGMENTS = Object.freeze({
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  '-': 'g',
  ' ': ''
});

/** Segments lit for a digit-cell character ('' for a blank cell). */
export function segmentsFor(ch) {
  return SEGMENTS[ch] ?? '';
}

/** What kind of cell a character needs: a full digit, a narrow separator, or nothing. */
export function cellKind(ch) {
  if (/[0-9-]/.test(ch)) return 'digit';
  if (ch === '.' || ch === ',' || ch === ':') return ch === ':' ? 'colon' : ch === '.' ? 'dot' : 'comma';
  if (/\s/.test(ch) || ch === ' ' || ch === ' ' || ch === "'" || ch === '’') return 'gap';
  return null;
}

/**
 * Turn a formatted number into cells, padding the left with unlit digits
 * (like a real meter's dark leading zeros) until there are `minDigits` digits.
 */
export function toCells(text, minDigits = 0) {
  const cells = [];
  for (const ch of String(text)) {
    const kind = cellKind(ch);
    if (kind) cells.push({ kind, ch: kind === 'digit' ? ch : kind === 'gap' ? ' ' : ch });
  }
  let digits = cells.filter((c) => c.kind === 'digit').length;
  while (digits < minDigits) {
    cells.unshift({ kind: 'digit', ch: ' ' });
    digits++;
  }
  return cells;
}

/** Relative width of a line of cells (a digit cell counts as 1). */
export function lineUnits(cells) {
  return cells.reduce((sum, c) => sum + (c.kind === 'digit' ? 1 : c.kind === 'gap' ? 0.2 : 0.3), 0);
}

const NS = 'http://www.w3.org/2000/svg';
const T = 10; // segment thickness in viewBox units

function hSeg(x1, x2, y) {
  const h = T / 2;
  return `${x1},${y} ${x1 + h},${y - h} ${x2 - h},${y - h} ${x2},${y} ${x2 - h},${y + h} ${x1 + h},${y + h}`;
}
function vSeg(x, y1, y2) {
  const h = T / 2;
  return `${x},${y1} ${x + h},${y1 + h} ${x + h},${y2 - h} ${x},${y2} ${x - h},${y2 - h} ${x - h},${y1 + h}`;
}

const DIGIT_POINTS = {
  a: hSeg(13, 47, 11),
  b: vSeg(49, 13, 48),
  c: vSeg(49, 52, 87),
  d: hSeg(13, 47, 89),
  e: vSeg(11, 52, 87),
  f: vSeg(11, 13, 48),
  g: hSeg(13, 47, 50)
};

function svg(viewBox, cls) {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('class', cls);
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  return el;
}

function shape(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function makeCell(kind) {
  if (kind === 'digit') {
    const el = svg('0 0 60 100', 'seg-cell seg-digit');
    const g = shape('g', { transform: 'skewX(-5) translate(4 0)' });
    for (const [name, points] of Object.entries(DIGIT_POINTS)) {
      g.appendChild(shape('polygon', { points, 'data-seg': name, class: 'seg' }));
    }
    el.appendChild(g);
    return el;
  }
  if (kind === 'gap') return svg('0 0 12 100', 'seg-cell seg-gap');
  const el = svg('0 0 18 100', `seg-cell seg-${kind}`);
  if (kind === 'colon') {
    el.appendChild(shape('rect', { x: 4, y: 26, width: 10, height: 10, class: 'seg on' }));
    el.appendChild(shape('rect', { x: 2, y: 64, width: 10, height: 10, class: 'seg on' }));
  } else {
    el.appendChild(shape('rect', { x: 2, y: 82, width: 10, height: 10, class: 'seg on' }));
    if (kind === 'comma') el.appendChild(shape('polygon', { points: '6,92 12,92 6,102 0,102', class: 'seg on' }));
  }
  return el;
}

function light(cell, ch) {
  const on = segmentsFor(ch);
  for (const poly of cell.querySelectorAll('[data-seg]')) {
    poly.classList.toggle('on', on.includes(poly.dataset.seg));
  }
}

/** A row of seven-segment cells mounted in `host`. */
export class SegmentLine {
  constructor(host, { minDigits = 0 } = {}) {
    this.host = host;
    this.minDigits = minDigits;
    this.cells = []; // { kind, ch, el }
    this.text = null;
  }

  set(text) {
    if (text === this.text) return;
    this.text = text;
    const next = toCells(text, this.minDigits);
    const sameShape =
      next.length === this.cells.length && next.every((c, i) => c.kind === this.cells[i].kind);
    if (!sameShape) {
      this.cells = next.map((c) => ({ ...c, el: makeCell(c.kind), ch: null }));
      this.host.replaceChildren(...this.cells.map((c) => c.el));
      this.host.style.setProperty('--units', String(lineUnits(next)));
    }
    next.forEach((c, i) => {
      const cell = this.cells[i];
      if (cell.kind === 'digit' && cell.ch !== c.ch) light(cell.el, c.ch);
      cell.ch = c.ch;
    });
  }
}

/**
 * Burnrate (meeting-cost-timer) - UI wiring.
 * Pure logic lives in cost.js / format.js / url.js / timer.js / storage.js /
 * segments.js / receipt.js.
 */
import './style.css';
import { CURRENCIES } from './config/milestones.js';
import {
  normalizeSetup,
  headcount,
  costPerHour,
  costAt,
  groupCostPerHour,
  heatRatio,
  overBudget,
  milestonesFor,
  currentMilestone
} from './cost.js';
import { formatMoney, formatClock, buildSummary, splitMoney } from './format.js';
import { encodeSetup, decodeSetup } from './url.js';
import { Stopwatch } from './timer.js';
import * as store from './storage.js';
import { buildIssueUrl } from './feedback.js';
import { getVisitCount, formatVisits } from './visits.js';
import { SegmentLine } from './segments.js';
import { buildReceipt, receiptText } from './receipt.js';

import { initInstallButton } from './install.js';

// Offer an "Install app" button when the browser allows it and the app isn't installed yet.
initInstallButton({ appName: 'Burnrate', selector: '.header-actions' });

/* ---------- DOM refs ---------- */
const $ = (id) => document.getElementById(id);
const el = {
  stage: $('stage'),
  status: $('meter-status'),
  stageTitle: $('stage-title'),
  counter: $('counter'),
  fareSymbol: $('fare-symbol'),
  fareCurrency: $('fare-currency'),
  fareDigits: $('fare-digits'),
  capBadge: $('cap-badge'),
  elapsed: $('elapsed'),
  elapsedDigits: $('elapsed-digits'),
  people: $('people'),
  rate: $('rate'),
  rateMin: $('rate-min'),
  ledBar: $('led-bar'),
  heatCaption: $('heat-caption'),
  milestone: $('milestone'),
  start: $('btn-start'),
  flagLabel: $('flag-label'),
  flagSub: $('flag-sub'),
  reset: $('btn-reset'),
  save: $('btn-save'),
  present: $('btn-present'),
  presentLabel: $('present-label'),
  copySummary: $('btn-copy-summary'),
  copyLink: $('btn-copy-link'),
  receipt: $('receipt'),
  receiptPaper: $('receipt-paper'),
  receiptMeeting: $('receipt-meeting'),
  receiptLines: $('receipt-lines'),
  receiptTotal: $('receipt-total'),
  receiptNote: $('receipt-note'),
  receiptCopy: $('btn-receipt-copy'),
  receiptUndo: $('btn-receipt-undo'),
  receiptClose: $('btn-receipt-close'),
  form: $('setup-form'),
  title: $('title'),
  attendees: $('attendees'),
  salary: $('salary'),
  currency: $('currency'),
  multiplier: $('multiplier'),
  hours: $('hours'),
  budget: $('budget'),
  simpleFields: $('simple-fields'),
  advancedFields: $('advanced-fields'),
  groupsBody: $('groups-body'),
  addGroup: $('btn-add-group'),
  historyBody: $('history-body'),
  historyTable: $('history-table'),
  historyEmpty: $('history-empty'),
  historyTotal: $('history-total'),
  exportBtn: $('btn-export'),
  importBtn: $('btn-import'),
  importFile: $('import-file'),
  importError: $('import-error'),
  resetAll: $('btn-reset-all'),
  dialog: $('confirm-dialog'),
  toast: $('toast'),
  toastText: $('toast-text'),
  toastAction: $('toast-action')
};

/* ---------- State ---------- */
const urlSetup = decodeSetup(window.location.search);
let setup = urlSetup ?? normalizeSetup(store.loadSetup() ?? {});
let history = store.loadHistory();
const session = store.loadSession();
const watch = new Stopwatch(session?.watch ?? {});
let milestones = milestonesFor(setup.currency);
let lastMilestone = null;
let wasOver = false;
let lastRendered = { counter: '', elapsed: '', caption: '', leds: -1 };
let rafId = 0;
let receiptUndo = null; // { id, ms, title } while the latest save can still be undone
let receiptText_ = '';
el.title.value = session?.title ?? '';

const fareLine = new SegmentLine(el.fareDigits, { minDigits: 5 });
const timeLine = new SegmentLine(el.elapsedDigits, { minDigits: 3 });

const LED_COUNT = 12;
el.ledBar.replaceChildren(
  ...Array.from({ length: LED_COUNT }, (_, i) => {
    const led = document.createElement('span');
    led.className = `led ${i < 6 ? 'led-go' : i < 9 ? 'led-warn' : 'led-stop'}`;
    return led;
  })
);
const leds = [...el.ledBar.children];

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

/* ---------- Helpers ---------- */
let toastTimer = 0;
let toastHandler = null;
/** Show a short status message, optionally with one action such as Undo. */
function toast(message, action = null) {
  el.toastText.textContent = message;
  toastHandler = action?.run ?? null;
  el.toastAction.hidden = !action;
  el.toastAction.textContent = action?.label ?? '';
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 7000 : 3200);
}
function hideToast() {
  el.toast.classList.remove('show');
  toastHandler = null;
}
el.toastAction.addEventListener('click', () => {
  const run = toastHandler;
  hideToast();
  run?.();
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers / contexts without the async clipboard API.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

function persistSession() {
  if (watch.elapsed() === 0 && !watch.running) store.clearSession();
  else store.saveSession({ watch: watch.toJSON(), title: el.title.value });
}

/** Keep the address bar in sync with the setup so it can be shared directly. */
function syncUrl() {
  const url = `${window.location.pathname}?${encodeSetup(setup)}${window.location.hash}`;
  try {
    window.history.replaceState(null, '', url);
  } catch {
    /* ignore (e.g. sandboxed iframes) */
  }
}

function shareUrl() {
  return `${window.location.origin}${window.location.pathname}?${encodeSetup(setup)}`;
}

function restartAnimation(node, cls) {
  node.classList.remove(cls);
  void node.offsetWidth; // restart CSS animation
  node.classList.add(cls);
}

/* ---------- Setup form ---------- */
function fillCurrencyOptions() {
  el.currency.innerHTML = '';
  for (const c of CURRENCIES) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    el.currency.appendChild(opt);
  }
}

function groupRow(group, index) {
  const li = document.createElement('li');
  li.className = 'tariff';
  li.dataset.index = String(index);
  const n = index + 1;
  li.innerHTML = `
    <span class="tariff-no" aria-hidden="true">T${n}</span>
    <label class="tariff-field tariff-role"><span class="mini-label">Role</span>
      <input type="text" data-field="role" maxlength="60" aria-label="Role, tariff ${n}" placeholder="e.g. Engineer" /></label>
    <label class="tariff-field tariff-count"><span class="mini-label">People</span>
      <input type="number" data-field="count" min="0" step="1" inputmode="numeric" aria-label="People, tariff ${n}" /></label>
    <label class="tariff-field tariff-salary"><span class="mini-label">Annual salary</span>
      <input type="number" data-field="salary" min="0" step="1000" inputmode="numeric" aria-label="Annual salary, tariff ${n}" /></label>
    <output class="tariff-rate" data-rate aria-label="Hourly cost, tariff ${n}"></output>
    <button type="button" class="icon-btn" data-action="remove" aria-label="Remove tariff ${n}">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>`;
  li.querySelector('[data-field="role"]').value = group.role;
  li.querySelector('[data-field="count"]').value = String(group.count);
  li.querySelector('[data-field="salary"]').value = String(group.salary);
  return li;
}

function renderGroups() {
  el.groupsBody.replaceChildren(...setup.groups.map(groupRow));
  updateTariffRates();
}

function updateTariffRates() {
  el.groupsBody.querySelectorAll('li').forEach((li, i) => {
    const g = setup.groups[i];
    const out = li.querySelector('[data-rate]');
    if (out) out.textContent = g ? `${formatMoney(groupCostPerHour(g, setup), setup.currency, 0)}/h` : '';
  });
}

function showMode(advanced) {
  el.simpleFields.hidden = advanced;
  el.advancedFields.hidden = !advanced;
}

/** Push the current setup into the form controls. */
function renderForm() {
  el.form.mode.value = setup.advanced ? 'advanced' : 'simple';
  showMode(setup.advanced);
  el.attendees.value = String(setup.attendees);
  el.salary.value = String(setup.salary);
  el.currency.value = setup.currency;
  el.multiplier.value = String(setup.multiplier);
  el.hours.value = String(setup.hoursPerYear);
  el.budget.value = setup.budget > 0 ? String(setup.budget) : '';
  renderGroups();
}

/** Read the form controls into a new setup. */
function readForm() {
  const groups = [...el.groupsBody.querySelectorAll('li')].map((li) => ({
    role: li.querySelector('[data-field="role"]').value,
    count: li.querySelector('[data-field="count"]').value,
    salary: li.querySelector('[data-field="salary"]').value
  }));
  return normalizeSetup({
    advanced: el.form.mode.value === 'advanced',
    attendees: el.attendees.value,
    salary: el.salary.value,
    currency: el.currency.value,
    multiplier: el.multiplier.value,
    hoursPerYear: el.hours.value,
    budget: el.budget.value,
    groups
  });
}

function applySetup(next, { rerenderForm = false } = {}) {
  setup = next;
  milestones = milestonesFor(setup.currency);
  const cost = costAt(watch.elapsed(), setup);
  lastMilestone = currentMilestone(cost, milestones);
  wasOver = overBudget(cost, setup);
  showMilestone(lastMilestone, false);
  store.saveSetup(setup);
  syncUrl();
  if (rerenderForm) renderForm();
  else updateTariffRates();
  lastRendered = { counter: '', elapsed: '', caption: '', leds: -1 };
  renderTicker();
}

el.form.addEventListener('input', (e) => {
  if (e.target === el.title) {
    renderStageTitle();
    persistSession();
    return;
  }
  showMode(el.form.mode.value === 'advanced');
  applySetup(readForm());
});
el.form.addEventListener('submit', (e) => e.preventDefault());

el.addGroup.addEventListener('click', () => {
  const next = readForm();
  next.groups.push({ role: '', count: 1, salary: next.salary });
  applySetup(next, { rerenderForm: true });
  el.groupsBody.querySelector('li:last-child input')?.focus();
});

el.groupsBody.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="remove"]');
  if (!btn) return;
  const index = Number(btn.closest('li').dataset.index);
  const next = readForm();
  const [removed] = next.groups.splice(index, 1);
  applySetup(next, { rerenderForm: true });
  el.addGroup.focus();
  toast(`Removed the ${removed?.role?.trim() || 'unnamed'} tariff.`, {
    label: 'Undo',
    run: () => {
      const back = readForm();
      back.groups.splice(index, 0, removed);
      applySetup(back, { rerenderForm: true });
    }
  });
});

/* ---------- Meter rendering ---------- */
function renderStageTitle() {
  const t = el.title.value.trim();
  el.stageTitle.textContent = t;
  el.stageTitle.hidden = !t;
}

const IDLE_HINT = 'Set the fare, then pull the flag when the meeting starts.';

function showMilestone(m, animate) {
  const idle = !m && watch.elapsed() === 0 && !watch.running;
  el.milestone.textContent = m ? m.message : idle ? IDLE_HINT : '';
  el.milestone.classList.toggle('is-hint', idle);
  if (animate) restartAnimation(el.milestone, 'pop');
}

function renderTicker() {
  const ms = watch.elapsed();
  const cost = costAt(ms, setup);
  const perHour = costPerHour(setup);

  const counterText = formatMoney(cost, setup.currency);
  if (counterText !== lastRendered.counter) {
    const { symbol, number } = splitMoney(cost, setup.currency);
    fareLine.set(number);
    el.fareSymbol.textContent = symbol;
    el.fareCurrency.textContent = setup.currency;
    lastRendered.counter = counterText;
  }
  const clock = formatClock(ms);
  if (clock !== lastRendered.elapsed) {
    timeLine.set(clock);
    el.elapsed.textContent = clock;
    lastRendered.elapsed = clock;
    // Update the accessible label at most once a second instead of every frame.
    el.counter.setAttribute('aria-label', `Meeting cost ${counterText}, elapsed ${clock}`);
  }

  const ratio = heatRatio(cost, setup);
  const lit = Math.min(LED_COUNT, Math.floor(ratio * LED_COUNT + 1e-9));
  if (lit !== lastRendered.leds) {
    leds.forEach((led, i) => led.classList.toggle('on', i < lit));
    lastRendered.leds = lit;
  }
  const pct = Math.floor(ratio * 100);
  const caption =
    setup.budget > 0
      ? `Fare cap ${formatMoney(setup.budget, setup.currency, 0)} · ${pct}%`
      : `One hour's fare · ${pct}%`;
  if (caption !== lastRendered.caption) {
    el.heatCaption.textContent = caption;
    lastRendered.caption = caption;
  }

  const over = overBudget(cost, setup);
  el.capBadge.hidden = !over;
  el.stage.classList.toggle('over-cap', over);
  if (over && !wasOver && watch.running) {
    el.milestone.textContent = `Over the ${formatMoney(setup.budget, setup.currency, 0)} fare cap. Time to wrap up?`;
    restartAnimation(el.milestone, 'pop');
    restartAnimation(el.stage, 'cap-hit');
  }
  wasOver = over;

  el.people.textContent = String(headcount(setup));
  el.rate.textContent = formatMoney(perHour, setup.currency, 0);
  el.rateMin.textContent = formatMoney(perHour / 60, setup.currency);

  const m = currentMilestone(cost, milestones);
  if (m !== lastMilestone) {
    lastMilestone = m;
    showMilestone(m, true);
  }
}

function loop() {
  renderTicker();
  rafId = watch.running ? requestAnimationFrame(loop) : 0;
}

function renderControls() {
  const running = watch.running;
  const hasTime = watch.elapsed() > 0;
  const state = running ? 'running' : hasTime ? 'paused' : 'idle';
  el.stage.dataset.state = state;
  el.stage.classList.toggle('running', running);
  el.start.dataset.flag = running ? 'down' : 'up';
  const label = running ? 'Pause the meter' : hasTime ? 'Resume the meter' : 'Start the meter';
  el.flagLabel.textContent = label;
  el.flagSub.textContent = running ? 'Meter running' : hasTime ? 'Paused' : 'Flag down';
  el.start.setAttribute('aria-label', label);
  el.status.textContent = running ? 'Hired' : hasTime ? 'Paused' : 'For hire';
  el.reset.disabled = !hasTime;
  el.save.disabled = !hasTime;
}

/* ---------- Timer controls ---------- */
function toggleMeter() {
  if (watch.running) {
    watch.pause();
  } else {
    watch.start();
    hideReceipt();
    if (!lastMilestone) showMilestone(null, false);
    if (!rafId) rafId = requestAnimationFrame(loop);
  }
  persistSession();
  renderControls();
  renderTicker();
}
el.start.addEventListener('click', toggleMeter);

el.reset.addEventListener('click', () => {
  const before = { ...watch.toJSON() };
  const wasRunning = watch.running;
  watch.reset();
  lastMilestone = null;
  wasOver = false;
  showMilestone(null, false);
  persistSession();
  renderControls();
  renderTicker();
  toast('Meter reset to zero.', {
    label: 'Undo',
    run: () => {
      watch.accumulatedMs = before.accumulatedMs;
      watch.startedAt = before.startedAt;
      lastMilestone = currentMilestone(costAt(watch.elapsed(), setup), milestones);
      showMilestone(lastMilestone, false);
      persistSession();
      renderControls();
      renderTicker();
      if (wasRunning && !rafId) rafId = requestAnimationFrame(loop);
    }
  });
});

function endAndSave() {
  watch.pause();
  const ms = watch.elapsed();
  if (ms <= 0) return;
  const title = el.title.value.trim();
  const entry = store.sanitizeEntry({
    date: new Date(Date.now() - ms).toISOString(),
    title,
    durationMs: ms,
    attendees: headcount(setup),
    cost: costAt(ms, setup),
    currency: setup.currency
  });
  history.unshift(entry);
  store.saveHistory(history);
  renderHistory();
  const note = overBudget(entry.cost, setup)
    ? `Went over the ${formatMoney(setup.budget, setup.currency, 0)} fare cap.`
    : lastMilestone?.message ?? '';
  receiptUndo = { id: entry.id, ms, title: el.title.value };
  showReceipt(entry, { setup, note });
  watch.reset();
  lastMilestone = null;
  wasOver = false;
  showMilestone(null, false);
  persistSession();
  renderControls();
  renderTicker();
}
el.save.addEventListener('click', endAndSave);

function currentSummary() {
  const ms = watch.elapsed();
  return buildSummary({
    elapsedMs: ms,
    people: headcount(setup),
    cost: costAt(ms, setup),
    currency: setup.currency,
    title: el.title.value.trim()
  });
}

el.copySummary.addEventListener('click', async () => {
  const text = currentSummary();
  toast((await copyText(text)) ? `Copied: ${text}` : text);
});

el.copyLink.addEventListener('click', async () => {
  toast((await copyText(shareUrl())) ? 'Setup link copied. Anyone who opens it gets the same fare setup.' : shareUrl());
});

/* ---------- Receipt ---------- */
function showReceipt(entry, { setup: usedSetup = null, note = '' } = {}) {
  const receipt = buildReceipt(entry, { setup: usedSetup, note });
  receiptText_ = receiptText(receipt);
  el.receiptMeeting.textContent = receipt.meeting;
  el.receiptLines.replaceChildren(
    ...receipt.lines.map((l) => {
      const row = document.createElement('div');
      row.className = l.tariff ? 'receipt-line tariff-line' : 'receipt-line';
      const dt = document.createElement('dt');
      dt.textContent = l.label;
      const dd = document.createElement('dd');
      dd.textContent = l.value;
      row.append(dt, dd);
      return row;
    })
  );
  el.receiptTotal.textContent = receipt.total;
  el.receiptNote.textContent = receipt.note;
  el.receiptNote.hidden = !receipt.note;
  el.receiptUndo.hidden = !(receiptUndo && receiptUndo.id === entry.id);
  el.receipt.hidden = false;
  if (!reducedMotion?.matches) restartAnimation(el.receiptPaper, 'printing');
  el.receipt.scrollIntoView({ block: 'nearest', behavior: reducedMotion?.matches ? 'auto' : 'smooth' });
  el.receipt.focus({ preventScroll: true });
}

function hideReceipt() {
  if (el.receipt.hidden) return;
  el.receipt.hidden = true;
  receiptUndo = null;
}

el.receiptClose.addEventListener('click', () => {
  hideReceipt();
  el.start.focus();
});

el.receiptCopy.addEventListener('click', async () => {
  toast((await copyText(receiptText_)) ? 'Receipt copied. Paste it into the meeting chat.' : receiptText_);
});

el.receiptUndo.addEventListener('click', () => {
  if (!receiptUndo) return;
  const { id, ms, title } = receiptUndo;
  history = history.filter((h) => h.id !== id);
  store.saveHistory(history);
  renderHistory();
  watch.reset();
  watch.accumulatedMs = ms;
  el.title.value = title;
  renderStageTitle();
  hideReceipt();
  applySetup(setup);
  persistSession();
  renderControls();
  el.start.focus();
  toast('Save undone. The meter is paused where you left it.');
});

/* ---------- Presentation mode ---------- */
function isPresenting() {
  return document.fullscreenElement === el.stage || el.stage.classList.contains('presenting');
}

function updatePresentButton() {
  const on = isPresenting();
  el.present.setAttribute('aria-pressed', String(on));
  el.presentLabel.textContent = on ? 'Exit presentation' : 'Present';
  document.body.classList.toggle('is-presenting', on);
}

async function togglePresentation() {
  if (isPresenting()) {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    el.stage.classList.remove('presenting');
  } else if (el.stage.requestFullscreen) {
    try {
      await el.stage.requestFullscreen();
    } catch {
      el.stage.classList.add('presenting'); // CSS fallback (e.g. iOS Safari)
    }
  } else {
    el.stage.classList.add('presenting');
  }
  updatePresentButton();
}

el.present.addEventListener('click', togglePresentation);
document.addEventListener('fullscreenchange', updatePresentButton);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && el.stage.classList.contains('presenting')) {
    el.stage.classList.remove('presenting');
    updatePresentButton();
  }
});

/* ---------- Keyboard shortcuts ---------- */
const INTERACTIVE = 'input, textarea, select, button, a[href], summary, [contenteditable], dialog';
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
  if (document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  if (key === ' ' || key === 'k') {
    e.preventDefault();
    toggleMeter();
  } else if (key === 'e') {
    if (!el.save.disabled) endAndSave();
  } else if (key === 'f') {
    togglePresentation();
  }
});

/* ---------- History ---------- */
const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function historyButton(label, action, id, aria) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-small btn-quiet';
  btn.textContent = label;
  btn.dataset.action = action;
  btn.dataset.id = id;
  btn.setAttribute('aria-label', aria);
  return btn;
}

function renderHistory() {
  el.historyBody.replaceChildren(
    ...history.map((h) => {
      const tr = document.createElement('tr');
      const when = dateFmt.format(new Date(h.date));
      const cells = [
        ['Date', when, ''],
        ['Title', h.title || 'Untitled meeting', h.title ? '' : 'untitled'],
        ['Duration', formatClock(h.durationMs), 'num'],
        ['People', String(h.attendees), 'num'],
        ['Fare', formatMoney(h.cost, h.currency), 'num fare']
      ];
      for (const [label, text, cls] of cells) {
        const td = document.createElement('td');
        td.textContent = text;
        td.dataset.label = label;
        if (cls) td.className = cls;
        tr.appendChild(td);
      }
      const td = document.createElement('td');
      td.className = 'row-actions';
      td.append(
        historyButton('Receipt', 'receipt', h.id, `Show the receipt for the meeting from ${when}`),
        historyButton('Delete', 'delete', h.id, `Delete the meeting from ${when}`)
      );
      tr.appendChild(td);
      return tr;
    })
  );
  const empty = history.length === 0;
  el.historyEmpty.hidden = !empty;
  el.historyTable.hidden = empty;

  // Total to date, per currency (we never convert recorded costs).
  const totals = {};
  for (const h of history) totals[h.currency] = (totals[h.currency] ?? 0) + h.cost;
  const parts = Object.entries(totals).map(([c, v]) => formatMoney(v, c, 0));
  el.historyTotal.textContent = empty
    ? ''
    : `${parts.join(' + ')} on the meter across ${history.length} meeting${history.length === 1 ? '' : 's'}.`;
  el.historyTotal.hidden = empty;
}

el.historyBody.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-id]');
  if (!btn) return;
  const index = history.findIndex((h) => h.id === btn.dataset.id);
  if (index < 0) return;
  const entry = history[index];
  if (btn.dataset.action === 'receipt') {
    if (receiptUndo?.id !== entry.id) receiptUndo = null;
    showReceipt(entry, receiptUndo ? { setup } : {});
    return;
  }
  history.splice(index, 1);
  store.saveHistory(history);
  renderHistory();
  if (receiptUndo?.id === entry.id) hideReceipt();
  toast('Meeting deleted from the trip log.', {
    label: 'Undo',
    run: () => {
      history.splice(Math.min(index, history.length), 0, entry);
      store.saveHistory(history);
      renderHistory();
    }
  });
});

/* ---------- Export / import / reset ---------- */
el.exportBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(store.buildExport(setup, history), null, 2)], {
    type: 'application/json'
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `burnrate-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup downloaded.');
});

el.importBtn.addEventListener('click', () => el.importFile.click());
el.importFile.addEventListener('change', async () => {
  const file = el.importFile.files?.[0];
  el.importFile.value = '';
  if (!file) return;
  el.importError.hidden = true;
  try {
    const data = store.parseImport(await file.text());
    // Merge history by id so importing the same file twice doesn't duplicate.
    const ids = new Set(history.map((h) => h.id));
    history = [...history, ...data.history.filter((h) => !ids.has(h.id))].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );
    store.saveHistory(history);
    if (data.setup) applySetup(normalizeSetup(data.setup), { rerenderForm: true });
    renderHistory();
    toast(`Imported ${data.history.length} meeting${data.history.length === 1 ? '' : 's'}.`);
  } catch (err) {
    const reason = err instanceof SyntaxError ? 'The file is not valid JSON.' : err.message;
    el.importError.textContent = `Couldn't import "${file.name}". ${reason} Choose a backup exported from Burnrate.`;
    el.importError.hidden = false;
  }
});

el.resetAll.addEventListener('click', () => {
  if (typeof el.dialog.showModal === 'function') {
    el.dialog.returnValue = '';
    el.dialog.showModal();
  } else if (window.confirm('Delete all data? This cannot be undone.')) {
    resetEverything();
  }
});

el.dialog.addEventListener('close', () => {
  if (el.dialog.returnValue === 'confirm') resetEverything();
  el.resetAll.focus();
});

function resetEverything() {
  store.clearAll();
  watch.reset();
  history = [];
  el.title.value = '';
  renderStageTitle();
  hideReceipt();
  applySetup(normalizeSetup({}), { rerenderForm: true });
  store.clearAll(); // applySetup re-saved defaults; leave storage truly empty
  lastMilestone = null;
  showMilestone(null, false);
  renderHistory();
  renderControls();
  toast('All data deleted.');
}

/* ---------- Boot ---------- */
fillCurrencyOptions();
renderForm();
renderStageTitle();
applySetup(setup);
renderHistory();
renderControls();
if (watch.running) rafId = requestAnimationFrame(loop);

// Re-render immediately when returning to a backgrounded tab.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderTicker();
});

/* ---------- Version + feedback ---------- */
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
if (APP_VERSION) $('app-version').textContent = `v${APP_VERSION}`;
// Only the app version and browser user agent go into the URL - never meeting data.
const feedbackInfo = { version: APP_VERSION, userAgent: navigator.userAgent };
$('fb-bug').href = buildIssueUrl('bug', feedbackInfo);
$('fb-feature').href = buildIssueUrl('feature', feedbackInfo);
document.addEventListener('keydown', (e) => {
  const fb = $('feedback');
  if (e.key === 'Escape' && fb.open) {
    fb.open = false;
    fb.querySelector('summary').focus();
  }
});

/* ---------- Anonymous visit counter ---------- */
// Fire-and-forget; shows nothing if the counter is unreachable, blocked or skipped.
getVisitCount().then((n) => {
  if (n == null) return;
  const visits = $('visits');
  visits.textContent = formatVisits(n);
  visits.hidden = false;
});

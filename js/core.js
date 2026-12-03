/* Daybook core logic. Pure functions only: no DOM, no storage, no network. */

export const SCHEMA_VERSION = 1;
export const TRASH_DAYS = 7;
export const NOTE_COLORS = ['default', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'grey'];
export const EVENT_COLORS = ['gold', 'blue', 'green', 'red', 'purple', 'teal'];
export const REPEATS = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];

let counter = 0;
export function uid() {
  counter = (counter + 1) % 1e6;
  return Date.now().toString(36) + '-' + counter.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

/* ---------- Dates (local time, ISO yyyy-mm-dd strings) ---------- */

const pad = (n) => String(n).padStart(2, '0');

export function toISODate(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function parseISODate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
  return d;
}

export function isValidDate(iso) { return parseISODate(iso) !== null; }

export function addDays(iso, n) {
  const d = parseISODate(iso);
  if (!d) return '';
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/* Adds months, clamping to the last day of the target month (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso, n) {
  const d = parseISODate(iso);
  if (!d) return '';
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toISODate(target);
}

export function daysBetween(fromIso, toIso) {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  if (!a || !b) return NaN;
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
}

export function weekday(iso) {
  const d = parseISODate(iso);
  return d ? d.getDay() : -1;
}

/* 6 weeks x 7 days covering the month, starting on weekStart (0 = Sunday, 1 = Monday). */
export function monthGrid(year, month, weekStart = 1) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month, 1 - offset);
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    days.push({ date: toISODate(d), inMonth: d.getMonth() === month });
  }
  return days;
}

export function weekDates(iso, weekStart = 1) {
  const offset = (weekday(iso) - weekStart + 7) % 7;
  const start = addDays(iso, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function parseTime(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}

/* ---------- Calendar events and repeats ---------- */

/* Does a (possibly repeating) event happen on this date? */
export function occursOn(event, iso) {
  const start = event.date;
  if (!isValidDate(start) || !isValidDate(iso)) return false;
  const diff = daysBetween(start, iso);
  if (diff < 0) return false;
  if (event.until && isValidDate(event.until) && daysBetween(event.until, iso) > 0) return false;
  if ((event.exceptions || []).includes(iso)) return false;
  const s = parseISODate(start);
  const d = parseISODate(iso);
  switch (event.repeat || 'none') {
    case 'none': return diff === 0;
    case 'daily': return true;
    case 'weekdays': return d.getDay() !== 0 && d.getDay() !== 6;
    case 'weekly': return diff % 7 === 0;
    case 'monthly': return d.getDate() === s.getDate(); // months without that day are skipped
    case 'yearly': return d.getDate() === s.getDate() && d.getMonth() === s.getMonth(); // 29 Feb: leap years only
    default: return false;
  }
}

export function compareEvents(a, b) {
  if (!!a.allDay !== !!b.allDay) return a.allDay ? -1 : 1;
  const ta = parseTime(a.start) ?? 0;
  const tb = parseTime(b.start) ?? 0;
  return ta - tb || String(a.title).localeCompare(String(b.title));
}

export function eventsOn(events, iso) {
  return (events || []).filter((e) => occursOn(e, iso)).sort(compareEvents);
}

/* Map of date -> sorted events, for every date from startIso to endIso inclusive. */
export function eventsInRange(events, startIso, endIso) {
  const out = {};
  const n = daysBetween(startIso, endIso);
  for (let i = 0; i <= n; i++) {
    const iso = addDays(startIso, i);
    const list = eventsOn(events, iso);
    if (list.length) out[iso] = list;
  }
  return out;
}

export function validateEvent(e) {
  const errors = [];
  if (!String(e.title || '').trim()) errors.push('Add a title.');
  if (!isValidDate(e.date)) errors.push('Choose a date.');
  if (!REPEATS.includes(e.repeat || 'none')) errors.push('Choose how it repeats.');
  if (!e.allDay) {
    const s = parseTime(e.start);
    const f = parseTime(e.end);
    if (s === null) errors.push('Choose a start time.');
    if (f === null) errors.push('Choose an end time.');
    if (s !== null && f !== null && f <= s) errors.push('End time must be after the start time.');
  }
  if (e.until && (!isValidDate(e.until) || daysBetween(e.date, e.until) < 0)) errors.push('"Repeat until" must be on or after the start date.');
  return errors;
}

/* RFC 5545 export of events (repeats become RRULEs). */
function icsEscape(t) {
  return String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function icsFold(line) {
  const parts = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const c = ch.codePointAt(0);
    const n = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
    if (bytes + n > (parts.length ? 74 : 75)) { parts.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}
const icsDate = (iso) => iso.replace(/-/g, '');
const icsDateTime = (iso, hhmm) => icsDate(iso) + 'T' + hhmm.replace(':', '') + '00';

export function buildIcs(events, nowIso) {
  const stamp = new Date(nowIso || 0).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Daybook//Daybook//EN', 'CALSCALE:GREGORIAN'];
  const rules = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' };
  (events || []).forEach((e) => {
    if (validateEvent(e).length) return;
    lines.push('BEGIN:VEVENT', 'UID:' + e.id + '@daybook', 'DTSTAMP:' + stamp);
    if (e.allDay) {
      lines.push('DTSTART;VALUE=DATE:' + icsDate(e.date), 'DTEND;VALUE=DATE:' + icsDate(addDays(e.date, 1)));
    } else {
      lines.push('DTSTART:' + icsDateTime(e.date, e.start), 'DTEND:' + icsDateTime(e.date, e.end));
    }
    if (rules[e.repeat]) lines.push('RRULE:' + rules[e.repeat] + (e.until ? ';UNTIL=' + icsDate(e.until) + (e.allDay ? '' : 'T235959') : ''));
    (e.exceptions || []).forEach((x) => lines.push(e.allDay ? 'EXDATE;VALUE=DATE:' + icsDate(x) : 'EXDATE:' + icsDateTime(x, e.start)));
    lines.push('SUMMARY:' + icsEscape(e.title));
    if (e.notes) lines.push('DESCRIPTION:' + icsEscape(e.notes));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

/* ---------- Tasks ---------- */

export function dueLabel(dueIso, todayIso) {
  if (!isValidDate(dueIso)) return '';
  const diff = daysBetween(todayIso, dueIso);
  if (diff < 0) return 'Overdue · ' + formatShortDate(dueIso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return formatShortDate(dueIso);
}

export function isOverdue(task, todayIso) {
  return !task.done && isValidDate(task.due) && daysBetween(todayIso, task.due) < 0;
}

/* mode: 'order' (your order), 'due' (date, undated last), 'starred' (starred first, then your order). */
export function sortTasks(tasks, mode = 'order') {
  const list = (tasks || []).slice();
  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
  if (mode === 'due') {
    list.sort((a, b) => {
      const da = isValidDate(a.due) ? a.due : '9999-99-99';
      const db = isValidDate(b.due) ? b.due : '9999-99-99';
      return da < db ? -1 : da > db ? 1 : byOrder(a, b);
    });
  } else if (mode === 'starred') {
    list.sort((a, b) => (!!b.starred - !!a.starred) || byOrder(a, b));
  } else {
    list.sort(byOrder);
  }
  return list;
}

/* Moves a task up (-1) or down (+1) among open tasks of the same list, returning new order values. */
export function moveTask(tasks, id, delta) {
  const open = sortTasks(tasks.filter((t) => !t.done), 'order');
  const i = open.findIndex((t) => t.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= open.length) return tasks;
  [open[i], open[j]] = [open[j], open[i]];
  const order = new Map(open.map((t, k) => [t.id, k]));
  return tasks.map((t) => (order.has(t.id) ? { ...t, order: order.get(t.id) } : t));
}

export function nextOrder(tasks) {
  return (tasks || []).reduce((m, t) => Math.max(m, t.order ?? 0), -1) + 1;
}

/* ---------- Notes ---------- */

export function noteText(note) {
  const items = (note.items || []).map((i) => i.text).join(' ');
  return [note.title, note.body, items, (note.labels || []).join(' ')].join(' ').toLowerCase();
}

/* view: 'notes' | 'archive' | 'trash'. Pinned first in 'notes', then most recently edited. */
export function filterNotes(notes, { view = 'notes', query = '', label = '' } = {}) {
  const q = query.trim().toLowerCase();
  return (notes || [])
    .filter((n) => (view === 'trash' ? !!n.trashedAt : !n.trashedAt && (view === 'archive' ? !!n.archived : !n.archived)))
    .filter((n) => !label || (n.labels || []).includes(label))
    .filter((n) => !q || q.split(/\s+/).every((w) => noteText(n).includes(w)))
    .sort((a, b) => (view === 'notes' ? (!!b.pinned - !!a.pinned) : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function purgeTrash(notes, nowMs) {
  return (notes || []).filter((n) => !n.trashedAt || nowMs - n.trashedAt < TRASH_DAYS * 864e5);
}

export function allLabels(notes) {
  return [...new Set((notes || []).filter((n) => !n.trashedAt).flatMap((n) => n.labels || []))].sort((a, b) => a.localeCompare(b));
}

export function isEmptyNote(n) {
  return !String(n.title || '').trim() && !String(n.body || '').trim() && !(n.items || []).some((i) => String(i.text || '').trim());
}

export function noteDue(note, nowMs) {
  return !!note.remindAt && !note.reminded && !note.trashedAt && note.remindAt <= nowMs;
}

/* ---------- Clock ---------- */

/* Next time an alarm rings after `now`. days: [] = once (next occurrence of that time); otherwise weekdays 0-6. */
export function nextAlarmTime(alarm, now) {
  const mins = parseTime(alarm.time);
  if (mins === null) return null;
  const days = alarm.days || [];
  for (let i = 0; i <= 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, Math.floor(mins / 60), mins % 60, 0, 0);
    if (d.getTime() <= now.getTime()) continue;
    if (days.length === 0 || days.includes(d.getDay())) return d;
  }
  return null;
}

/* Alarms that should ring now: enabled, and their scheduled time falls in (lastCheck, now]. */
export function dueAlarms(alarms, lastCheck, now) {
  return (alarms || []).filter((a) => {
    if (!a.enabled) return false;
    const next = nextAlarmTime(a, lastCheck);
    return next !== null && next.getTime() <= now.getTime();
  });
}

export function formatDuration(ms, centis = false) {
  const total = Math.max(0, Math.floor(ms));
  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const cs = Math.floor((total % 1000) / 10);
  return (h ? h + ':' + pad(m) : String(m)) + ':' + pad(s) + (centis ? '.' + pad(cs) : '');
}

export function untilText(target, now) {
  const mins = Math.max(0, Math.round((target - now) / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const parts = [];
  if (d) parts.push(d + (d === 1 ? ' day' : ' days'));
  if (h) parts.push(h + (h === 1 ? ' hour' : ' hours'));
  if (m || !parts.length) parts.push(m + (m === 1 ? ' minute' : ' minutes'));
  return parts.join(' ');
}

/* Laps: each lap is total elapsed at the time it was taken; returns split times with best/worst flags. */
export function lapSplits(laps) {
  const splits = laps.map((t, i) => t - (i ? laps[i - 1] : 0));
  const min = Math.min(...splits);
  const max = Math.max(...splits);
  return splits.map((s, i) => ({ n: i + 1, split: s, total: laps[i], best: splits.length > 2 && s === min, worst: splits.length > 2 && s === max }));
}

export function zoneTime(date, timeZone, locale = 'en-AU') {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);
  } catch (e) {
    return '';
  }
}

/* Offset of a zone from UTC in minutes at the given instant. */
export function zoneOffset(date, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
    const get = (t) => +parts.find((p) => p.type === t).value;
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
  } catch (e) {
    return null;
  }
}

export function offsetText(diffMins) {
  if (diffMins === 0) return 'Same time';
  const sign = diffMins > 0 ? '+' : '−';
  const a = Math.abs(diffMins);
  return sign + Math.floor(a / 60) + (a % 60 ? ':' + pad(a % 60) : '') + ' h';
}

/* ---------- Formatting ---------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAY_NAMES = DAYS;

export function formatShortDate(iso) {
  const d = parseISODate(iso);
  return d ? DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] : '';
}

export function formatLongDate(iso) {
  const d = parseISODate(iso);
  return d ? formatShortDate(iso) + ' ' + d.getFullYear() : '';
}

export function formatTime(hhmm, use24 = false) {
  const m = parseTime(hhmm);
  if (m === null) return '';
  const h = Math.floor(m / 60);
  const mm = pad(m % 60);
  if (use24) return pad(h) + ':' + mm;
  return ((h + 11) % 12 + 1) + ':' + mm + (h < 12 ? ' am' : ' pm');
}

/* ---------- Data and backups ---------- */

export function defaultData() {
  return {
    version: SCHEMA_VERSION,
    notes: [],
    taskLists: [{ id: 'inbox', name: 'My tasks' }],
    tasks: [],
    events: [],
    alarms: [],
    zones: [],
    settings: { weekStart: 1, use24h: false, taskSort: 'order', activeList: 'inbox', noteLayout: 'grid' }
  };
}

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const str = (x, max = 20000) => String(x ?? '').slice(0, max);

/* Validates and cleans an imported backup. Unknown fields are dropped; bad records are skipped and counted. */
export function importData(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch (e) { return { ok: false, error: 'That file isn\'t valid JSON.' }; }
  }
  if (!isObj(obj) || obj.app !== 'daybook') return { ok: false, error: 'That isn\'t a Daybook backup.' };
  if (typeof obj.version !== 'number' || obj.version > SCHEMA_VERSION) return { ok: false, error: 'This backup is from a newer version of Daybook.' };
  const d = defaultData();
  let skipped = 0;
  const keep = (list, fn) => (Array.isArray(list) ? list : []).flatMap((x) => {
    if (!isObj(x) || !x.id) { skipped++; return []; }
    const v = fn(x);
    if (!v) { skipped++; return []; }
    return [v];
  });
  d.notes = keep(obj.notes, (n) => ({
    id: str(n.id, 64), title: str(n.title, 500), body: str(n.body), color: NOTE_COLORS.includes(n.color) ? n.color : 'default',
    pinned: !!n.pinned, archived: !!n.archived, trashedAt: Number(n.trashedAt) || null,
    labels: (Array.isArray(n.labels) ? n.labels : []).map((l) => str(l, 50)).filter(Boolean),
    items: Array.isArray(n.items) ? n.items.filter(isObj).map((i) => ({ id: str(i.id || uid(), 64), text: str(i.text, 1000), done: !!i.done })) : null,
    remindAt: Number(n.remindAt) || null, reminded: !!n.reminded,
    createdAt: Number(n.createdAt) || 0, updatedAt: Number(n.updatedAt) || 0
  }));
  const lists = keep(obj.taskLists, (l) => ({ id: str(l.id, 64), name: str(l.name, 100) || 'Untitled list' }));
  if (lists.length) d.taskLists = lists;
  const listIds = new Set(d.taskLists.map((l) => l.id));
  d.tasks = keep(obj.tasks, (t) => listIds.has(t.listId) && ({
    id: str(t.id, 64), listId: t.listId, parentId: t.parentId ? str(t.parentId, 64) : null, title: str(t.title, 1000), details: str(t.details),
    due: isValidDate(t.due) ? t.due : '', starred: !!t.starred, done: !!t.done, doneAt: Number(t.doneAt) || null, order: Number(t.order) || 0
  }));
  d.events = keep(obj.events, (e) => {
    const ev = {
      id: str(e.id, 64), title: str(e.title, 500), date: e.date, allDay: !!e.allDay, start: str(e.start, 5), end: str(e.end, 5),
      repeat: REPEATS.includes(e.repeat) ? e.repeat : 'none', until: isValidDate(e.until) ? e.until : '',
      exceptions: (Array.isArray(e.exceptions) ? e.exceptions : []).filter(isValidDate),
      color: EVENT_COLORS.includes(e.color) ? e.color : 'gold', notes: str(e.notes), location: str(e.location, 500)
    };
    return validateEvent(ev).length ? null : ev;
  });
  d.alarms = keep(obj.alarms, (a) => parseTime(a.time) !== null && ({
    id: str(a.id, 64), time: a.time, label: str(a.label, 100), enabled: !!a.enabled,
    days: (Array.isArray(a.days) ? a.days : []).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6)
  }));
  d.zones = (Array.isArray(obj.zones) ? obj.zones : []).filter((z) => typeof z === 'string' && zoneOffset(new Date(0), z) !== null);
  if (isObj(obj.settings)) {
    d.settings.weekStart = obj.settings.weekStart === 0 ? 0 : 1;
    d.settings.use24h = !!obj.settings.use24h;
    d.settings.taskSort = ['order', 'due', 'starred'].includes(obj.settings.taskSort) ? obj.settings.taskSort : 'order';
    d.settings.activeList = listIds.has(obj.settings.activeList) ? obj.settings.activeList : d.taskLists[0].id;
    d.settings.noteLayout = obj.settings.noteLayout === 'list' ? 'list' : 'grid';
  }
  return { ok: true, data: d, skipped };
}

export function exportData(data, nowIso) {
  return JSON.stringify({ app: 'daybook', exportedAt: nowIso, ...data, version: SCHEMA_VERSION }, null, 2);
}

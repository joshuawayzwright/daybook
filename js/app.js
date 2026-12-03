import { h, icon, iconButton, openDialog, confirmDialog, toast, download, field } from './dom.js';
import { store } from './store.js';
import { toISODate, dueAlarms, noteDue, isOverdue, formatTime, exportData, importData, buildIcs, defaultData, uid } from './core.js';
import { renderNotes, editNote } from './views/notes.js';
import { renderTasks } from './views/tasks.js';
import { renderCalendar } from './views/calendar.js';
import { renderClock } from './views/clock.js';

const VIEWS = {
  notes: { label: 'Notes', icon: 'notes', render: renderNotes },
  tasks: { label: 'Tasks', icon: 'tasks', render: renderTasks },
  calendar: { label: 'Calendar', icon: 'calendar', render: renderCalendar },
  clock: { label: 'Clock', icon: 'clock', render: renderClock }
};

const main = document.getElementById('main');
const nav = document.getElementById('nav');
let today = toISODate(new Date());
let live = null;
let liveFast = false;

const ctx = {
  store,
  get today() { return today; },
  rerender: render,
  setLive(fn, fast = false) { live = fn; liveFast = fast; },
  askNotify,
  unlockAudio
};

function route() {
  const name = location.hash.replace(/^#\/?/, '');
  return VIEWS[name] ? name : 'notes';
}

function render() {
  const active = document.activeElement;
  const focusId = active && active.id && main.contains(active) ? active.id : null;
  const sel = focusId && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

  const name = route();
  live = null;
  liveFast = false;
  main.textContent = '';
  const view = h('div', { class: 'view view-' + name });
  main.appendChild(view);
  VIEWS[name].render(view, ctx);
  document.title = VIEWS[name].label + ' · Daybook';
  drawNav(name);
  if (store.saveError) toast(store.saveError);

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus();
      if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text input */ }
    }
  }
}

function drawNav(current) {
  nav.textContent = '';
  const due = store.data.tasks.filter((t) => !t.done && !t.parentId && t.due && (t.due === today || isOverdue(t, today))).length;
  Object.entries(VIEWS).forEach(([key, v]) => {
    nav.appendChild(h('a', { href: '#/' + key, class: 'nav-item' + (key === current ? ' active' : ''), 'aria-current': key === current ? 'page' : null },
      icon(v.icon), h('span', { text: v.label }),
      key === 'tasks' && due ? h('span', { class: 'badge', 'aria-label': due + ' due today or overdue', text: String(due) }) : ''));
  });
  nav.appendChild(h('button', { type: 'button', class: 'nav-item', onclick: settingsDialog }, icon('settings'), h('span', { text: 'Settings' })));
}

/* ---------- Ringing: alarms, timer, note reminders ---------- */

let audio = null;
function unlockAudio() {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch (e) { audio = null; }
}
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('keydown', unlockAudio, { once: true });

let beepTimer = null;
function startSound() {
  stopSound();
  const beep = () => {
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    if (!audio) return;
    const t0 = audio.currentTime;
    [0, 0.25, 0.5].forEach((off) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t0 + off);
      gain.gain.exponentialRampToValueAtTime(0.3, t0 + off + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.18);
      osc.connect(gain).connect(audio.destination);
      osc.start(t0 + off);
      osc.stop(t0 + off + 0.2);
    });
  };
  beep();
  beepTimer = setInterval(beep, 1500);
  setTimeout(stopSound, 5 * 60 * 1000); // give up after 5 minutes
}
function stopSound() {
  clearInterval(beepTimer);
  beepTimer = null;
  if (navigator.vibrate) navigator.vibrate(0);
}

function askNotify() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  const opts = { body, icon: 'icons/icon-192.png', tag: 'daybook-' + title, requireInteraction: true };
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, opts)).catch(() => {});
  } else {
    try { new Notification(title, opts); } catch (e) { /* not allowed here */ }
  }
}

const queue = [];
let ringing = null;
function ring(item) {
  queue.push(item);
  if (!ringing) nextRing();
}
function nextRing() {
  const item = queue.shift();
  if (!item) { ringing = null; stopSound(); return; }
  startSound();
  notify(item.title, item.body);
  const actions = [];
  if (item.snooze) actions.push({ label: 'Snooze 10 min', onClick: item.snooze });
  if (item.open) actions.push({ label: 'Open', onClick: item.open });
  actions.push({ label: 'Stop', kind: 'primary', onClick: () => {} });
  ringing = openDialog({
    title: item.title,
    body: h('div', { class: 'ring' }, icon(item.icon || 'bell', 'big ringing'), h('p', { class: 'big-time', text: item.time || '' }), item.body ? h('p', { text: item.body }) : ''),
    actions,
    className: 'small ring-dialog',
    onClose: () => { stopSound(); ringing = null; setTimeout(nextRing, 0); }
  });
}

let lastCheck = new Date();
function check() {
  const now = new Date();
  const d = store.data;
  const gap = now - lastCheck;

  // Alarms
  const due = dueAlarms(d.alarms, lastCheck, now);
  if (due.length) {
    const missed = gap > 120000;
    store.update((x) => {
      due.forEach((a) => {
        const al = x.alarms.find((y) => y.id === a.id);
        if (!al) return;
        if (al.id.startsWith('snooze-')) x.alarms = x.alarms.filter((y) => y.id !== al.id);
        else if (!al.days.length) al.enabled = false;
      });
    });
    due.forEach((a) => {
      const label = a.label || 'Alarm';
      if (missed) { toast('Missed alarm: ' + label + ' at ' + formatTime(a.time, d.settings.use24h) + ' (Daybook was closed or asleep).'); return; }
      ring({
        title: label, time: formatTime(a.time, d.settings.use24h), icon: 'alarm',
        snooze: () => {
          const t = new Date(Date.now() + 10 * 60000);
          const hhmm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
          store.update((x) => { x.alarms.push({ id: 'snooze-' + uid(), time: hhmm, label: 'Snoozed: ' + label.replace(/^Snoozed: /, ''), enabled: true, days: [] }); });
          toast('Snoozed until ' + formatTime(hhmm, d.settings.use24h) + '.');
        }
      });
    });
  }

  // Timer
  if (d.timer && d.timer.running && d.timer.endAt <= now.getTime()) {
    const late = now.getTime() - d.timer.endAt > 120000;
    store.update((x) => { x.timer = null; });
    if (late) toast('Your timer finished while Daybook was closed or asleep.');
    else ring({ title: 'Time\'s up', icon: 'timer', body: 'Your timer has finished.' });
  }

  // Note reminders
  const reminders = d.notes.filter((n) => noteDue(n, now.getTime()));
  if (reminders.length) {
    store.update((x) => { x.notes.forEach((n) => { if (reminders.some((r) => r.id === n.id)) n.reminded = true; }); });
    reminders.forEach((n) => ring({ title: 'Reminder', icon: 'bell', body: n.title || (n.body || '').slice(0, 120) || 'Note reminder', open: () => { location.hash = '#/notes'; setTimeout(() => editNote(n.id, ctx), 0); } }));
  }

  lastCheck = now;

  // New day: refresh dates everywhere
  const iso = toISODate(now);
  if (iso !== today) { today = iso; store.purge(); render(); }
}

let lastLive = 0;
setInterval(() => {
  const t = Date.now();
  if (live && (liveFast || Math.floor(t / 1000) !== Math.floor(lastLive / 1000))) live();
  if (Math.floor(t / 1000) !== Math.floor(lastLive / 1000)) check();
  lastLive = t;
}, 50);

/* ---------- Settings, backups ---------- */

function settingsDialog() {
  const s = store.data.settings;
  const weekStart = h('select', { onchange: (e) => store.update((d) => { d.settings.weekStart = Number(e.target.value); }) },
    h('option', { value: '1', selected: s.weekStart === 1 ? true : null, text: 'Monday' }), h('option', { value: '0', selected: s.weekStart === 0 ? true : null, text: 'Sunday' }));
  const use24 = h('input', { type: 'checkbox', checked: s.use24h, onchange: (e) => store.update((d) => { d.settings.use24h = e.target.checked; }) });
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', id: 'import-file' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { toast('That file is too big to be a Daybook backup.'); return; }
    const res = importData(await f.text());
    if (!res.ok) { toast(res.error); return; }
    const d = res.data;
    const summary = d.notes.length + ' notes, ' + d.tasks.length + ' tasks, ' + d.events.length + ' events and ' + d.alarms.length + ' alarms';
    if (!await confirmDialog('Replace everything in Daybook with this backup (' + summary + ')?', 'Replace')) return;
    store.replace({ ...d, timer: null, stopwatch: null });
    toast('Backup restored' + (res.skipped ? '. ' + res.skipped + ' damaged item' + (res.skipped === 1 ? ' was' : 's were') + ' skipped.' : '.'));
  });
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const counts = store.data.notes.length + ' notes · ' + store.data.tasks.length + ' tasks · ' + store.data.events.length + ' events · ' + store.data.alarms.length + ' alarms';

  const body = h('div', { class: 'settings' },
    h('h3', { class: 'section-title', text: 'Display' }),
    field('Week starts on', weekStart),
    h('label', { class: 'check' }, use24, '24-hour time'),
    h('h3', { class: 'section-title', text: 'Notifications' }),
    perm === 'granted' ? h('p', { class: 'hint', text: 'On. Alarms and reminders also show as notifications while Daybook is open in the background.' })
      : perm === 'denied' ? h('p', { class: 'hint', text: 'Blocked in your browser settings. Alarms still ring inside Daybook.' })
        : perm === 'unsupported' ? h('p', { class: 'hint', text: 'This browser doesn\'t support notifications. Alarms still ring inside Daybook.' })
          : h('button', { type: 'button', text: 'Turn on notifications', onclick: () => Notification.requestPermission().then(() => toast('Notifications: ' + Notification.permission + '.')) }),
    h('h3', { class: 'section-title', text: 'Your data' }),
    h('p', { class: 'hint', text: 'Everything is saved only in this browser on this device: ' + counts + '. Nothing is sent anywhere. Clearing your browser data deletes it, so export a backup now and then.' }),
    h('div', { class: 'buttons' },
      h('button', { type: 'button', onclick: () => { download('daybook-backup-' + today + '.json', exportData(store.data, new Date().toISOString()), 'application/json'); toast('Backup downloaded.'); } }, icon('download'), 'Export backup'),
      h('label', { for: 'import-file', class: 'button', tabindex: '0', onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } } }, icon('upload'), 'Import backup'), file,
      h('button', { type: 'button', onclick: () => { download('daybook-calendar.ics', buildIcs(store.data.events, new Date().toISOString()), 'text/calendar;charset=utf-8'); } }, icon('calendar'), 'Export calendar (.ics)')),
    h('h3', { class: 'section-title', text: 'Danger zone' }),
    h('button', {
      type: 'button', class: 'danger', text: 'Delete all Daybook data', onclick: async () => {
        if (!await confirmDialog('Delete every note, task, event and alarm on this device? This can\'t be undone. Export a backup first if you might need it.', 'Delete everything')) return;
        store.replace(defaultData());
        toast('All data deleted.');
      }
    }),
    h('p', { class: 'hint about', text: 'Daybook 0.1.0 · Free and open source · Made by The Solo Service Provider' }));
  openDialog({ title: 'Settings', body });
}

/* ---------- Start ---------- */

window.addEventListener('hashchange', render);
store.subscribe(render);
store.purge();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

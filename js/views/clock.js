import { h, icon, iconButton, openDialog, toast, field } from '../dom.js';
import { nextAlarmTime, untilText, formatDuration, formatTime, lapSplits, zoneOffset, offsetText, parseTime, uid, DAY_NAMES } from '../core.js';

const ui = { tab: 'alarm' };
const ZONE_NAME = (z) => z.split('/').pop().replace(/_/g, ' ');

export function renderClock(root, ctx) {
  const tabs = [['alarm', 'Alarm', 'alarm'], ['world', 'World clock', 'globe'], ['timer', 'Timer', 'timer'], ['stopwatch', 'Stopwatch', 'stopwatch']];
  const bar = h('div', { class: 'segmented wide', role: 'tablist', 'aria-label': 'Clock' }, tabs.map(([k, label, ic]) =>
    h('button', { type: 'button', role: 'tab', class: 'seg' + (ui.tab === k ? ' active' : ''), 'aria-selected': String(ui.tab === k), 'aria-label': label, title: label, onclick: () => { ui.tab = k; ctx.rerender(); } }, icon(ic), h('span', { text: label }))));
  const panel = h('div', { class: 'clock-panel', role: 'tabpanel' });
  root.append(bar, panel);
  ({ alarm: alarmsPanel, world: worldPanel, timer: timerPanel, stopwatch: stopwatchPanel })[ui.tab](panel, ctx);
}

/* ---------- Alarms ---------- */

function alarmsPanel(root, ctx) {
  const { store } = ctx;
  const s = store.data.settings;
  const alarms = store.data.alarms.slice().sort((a, b) => parseTime(a.time) - parseTime(b.time));
  const now = new Date();
  const enabled = alarms.filter((a) => a.enabled).map((a) => nextAlarmTime(a, now)).filter(Boolean).sort((a, b) => a - b);
  const notice = h('p', { class: 'banner' }, icon('bell'),
    'Alarms ring only while Daybook is open. Keep this tab open (and your device awake), or use your phone\'s own alarm for anything important.');

  const list = h('ul', { class: 'alarm-list' }, alarms.map((a) => {
    const next = a.enabled ? nextAlarmTime(a, now) : null;
    return h('li', { class: 'alarm card' + (a.enabled ? '' : ' off') },
      h('button', { type: 'button', class: 'alarm-time', onclick: () => alarmDialog(ctx, a), 'aria-label': 'Edit alarm ' + formatTime(a.time, s.use24h) },
        h('span', { class: 'big-time', text: formatTime(a.time, s.use24h) }),
        h('span', { class: 'hint', text: (a.label ? a.label + ' · ' : '') + (a.days.length ? a.days.length === 7 ? 'Every day' : a.days.slice().sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map((d) => DAY_NAMES[d]).join(', ') : 'Once') }),
        h('span', { class: 'hint live-until', 'data-alarm': a.id, text: next ? 'Rings in ' + untilText(next, now) : '' })),
      h('label', { class: 'switch' },
        h('input', { type: 'checkbox', role: 'switch', checked: a.enabled, 'aria-label': 'Alarm ' + formatTime(a.time, s.use24h) + ' on', onchange: (e) => {
          const on = e.target.checked;
          store.update((d) => { d.alarms.find((x) => x.id === a.id).enabled = on; });
          if (on) { ctx.askNotify(); const n = nextAlarmTime(a, new Date()); toast('Alarm set for ' + untilText(n, new Date()) + ' from now.'); }
        } }),
        h('span', { class: 'slider', 'aria-hidden': 'true' })));
  }));

  root.append(notice,
    enabled.length ? h('p', { class: 'next-alarm' }, 'Next alarm in ', h('strong', { class: 'live-next', text: untilText(enabled[0], now) })) : '',
    alarms.length ? list : h('div', { class: 'empty' }, icon('alarm', 'big'), h('p', { text: 'No alarms yet.' })),
    h('button', { type: 'button', class: 'fab', 'aria-label': 'New alarm', onclick: () => alarmDialog(ctx) }, icon('plus'), h('span', { text: 'Alarm' })));

  ctx.setLive(() => {
    const t = new Date();
    root.querySelectorAll('.live-until').forEach((el) => {
      const a = store.data.alarms.find((x) => x.id === el.dataset.alarm);
      const n = a && a.enabled ? nextAlarmTime(a, t) : null;
      el.textContent = n ? 'Rings in ' + untilText(n, t) : '';
    });
    const nx = store.data.alarms.filter((a) => a.enabled).map((a) => nextAlarmTime(a, t)).filter(Boolean).sort((a, b) => a - b)[0];
    const el = root.querySelector('.live-next');
    if (el && nx) el.textContent = untilText(nx, t);
  });
}

function alarmDialog(ctx, alarm) {
  const { store } = ctx;
  const a = alarm ? { ...alarm, days: alarm.days.slice() } : { id: uid(), time: '07:00', label: '', enabled: true, days: [] };
  const time = h('input', { type: 'time', value: a.time, required: true, class: 'big-input' });
  const label = h('input', { value: a.label, maxlength: '100', placeholder: 'e.g. Wake up' });
  const order = [1, 2, 3, 4, 5, 6, 0];
  const days = h('div', { class: 'day-picker', role: 'group', 'aria-label': 'Repeat on' }, order.map((d) => h('button', {
    type: 'button', class: 'day-toggle', 'aria-pressed': String(a.days.includes(d)), text: DAY_NAMES[d].slice(0, 2), 'aria-label': DAY_NAMES[d],
    onclick: (e) => { a.days = a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d]; e.currentTarget.setAttribute('aria-pressed', String(a.days.includes(d))); }
  })));
  const actions = [];
  if (alarm) actions.push({ label: 'Delete', kind: 'danger', onClick: () => { store.update((d) => { d.alarms = d.alarms.filter((x) => x.id !== a.id); }); toast('Alarm deleted.', { label: 'Undo', run: () => store.update((d) => { d.alarms.push(alarm); }) }); } });
  actions.push({
    label: 'Save', kind: 'primary', onClick: () => {
      if (parseTime(time.value) === null) { toast('Choose a time.'); return false; }
      const next = { ...a, time: time.value, label: label.value.trim(), enabled: true };
      store.update((d) => { const i = d.alarms.findIndex((x) => x.id === next.id); if (i >= 0) d.alarms[i] = next; else d.alarms.push(next); });
      ctx.askNotify();
      toast('Alarm set for ' + untilText(nextAlarmTime(next, new Date()), new Date()) + ' from now.');
    }
  });
  openDialog({ title: alarm ? 'Edit alarm' : 'New alarm', body: h('div', {}, field('Time', time), field('Label', label, 'Optional'), h('div', { class: 'field' }, h('span', { class: 'label' }, 'Repeat', h('span', { class: 'hint', text: 'None selected = rings once' })), days)), actions, className: 'small' });
  time.focus();
}

/* ---------- World clock ---------- */

function worldPanel(root, ctx) {
  const { store } = ctx;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const big = h('div', { class: 'world-local' }, h('span', { class: 'huge-time live-local' }), h('span', { class: 'hint live-local-date' }), h('span', { class: 'hint', text: ZONE_NAME(here) + ' (this device)' }));
  const rows = h('ul', { class: 'zone-list' }, store.data.zones.map((z) => h('li', { class: 'zone card' },
    h('div', {}, h('strong', { text: ZONE_NAME(z) }), h('span', { class: 'hint live-zone-diff', 'data-zone': z })),
    h('span', { class: 'big-time live-zone', 'data-zone': z }),
    iconButton('close', 'Remove ' + ZONE_NAME(z), () => store.update((d) => { d.zones = d.zones.filter((x) => x !== z); })))));
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const input = h('input', { list: 'zone-options', placeholder: 'City or time zone, e.g. London', 'aria-label': 'Add a city' });
  const add = (e) => {
    e.preventDefault();
    const q = input.value.trim().toLowerCase().replace(/\s+/g, '_');
    const match = all.find((z) => z.toLowerCase() === q) || all.find((z) => z.toLowerCase().split('/').pop() === q) || all.find((z) => z.toLowerCase().includes(q));
    if (!q || !match) { toast('Couldn\'t find that city. Pick one from the list.'); return; }
    if (store.data.zones.includes(match)) { toast(ZONE_NAME(match) + ' is already on your list.'); return; }
    store.update((d) => { d.zones.push(match); });
  };
  root.append(big, h('form', { class: 'inline-form', onsubmit: add }, input, h('button', { type: 'submit', class: 'primary', text: 'Add city' })),
    h('datalist', { id: 'zone-options' }, all.map((z) => h('option', { value: z.replace(/_/g, ' ') }))),
    store.data.zones.length ? rows : h('p', { class: 'hint', text: 'Add cities to compare times.' }));

  const tick = () => {
    const now = new Date();
    const local = { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: !store.data.settings.use24h };
    root.querySelector('.live-local').textContent = now.toLocaleTimeString('en-AU', local);
    root.querySelector('.live-local-date').textContent = now.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
    const mine = zoneOffset(now, here);
    root.querySelectorAll('.live-zone').forEach((el) => {
      el.textContent = new Intl.DateTimeFormat('en-AU', { timeZone: el.dataset.zone, hour: 'numeric', minute: '2-digit', hour12: !store.data.settings.use24h }).format(now);
    });
    root.querySelectorAll('.live-zone-diff').forEach((el) => {
      const z = el.dataset.zone;
      const day = new Intl.DateTimeFormat('en-AU', { timeZone: z, weekday: 'short' }).format(now);
      const myDay = new Intl.DateTimeFormat('en-AU', { timeZone: here, weekday: 'short' }).format(now);
      el.textContent = (day !== myDay ? day + ', ' : 'Today, ') + offsetText(zoneOffset(now, z) - mine);
    });
  };
  tick();
  ctx.setLive(tick);
}

/* ---------- Timer ---------- */

export function timerRemaining(t, now = Date.now()) {
  if (!t) return 0;
  return t.running ? Math.max(0, t.endAt - now) : t.remaining;
}

function timerPanel(root, ctx) {
  const { store } = ctx;
  const t = store.data.timer;
  if (!t) {
    const hh = h('input', { type: 'number', min: '0', max: '23', value: '0', inputmode: 'numeric', 'aria-label': 'Hours' });
    const mm = h('input', { type: 'number', min: '0', max: '59', value: '5', inputmode: 'numeric', 'aria-label': 'Minutes' });
    const ss = h('input', { type: 'number', min: '0', max: '59', value: '0', inputmode: 'numeric', 'aria-label': 'Seconds' });
    const start = (ms) => {
      if (!(ms > 0)) { toast('Set a time first.'); return; }
      ctx.unlockAudio();
      ctx.askNotify();
      store.update((d) => { d.timer = { duration: ms, remaining: ms, endAt: Date.now() + ms, running: true }; });
    };
    const clamp = (el, max) => Math.max(0, Math.min(max, Math.floor(Number(el.value) || 0)));
    root.append(
      h('form', { class: 'timer-set', onsubmit: (e) => { e.preventDefault(); start((clamp(hh, 23) * 3600 + clamp(mm, 59) * 60 + clamp(ss, 59)) * 1000); } },
        h('div', { class: 'hms' }, field('Hours', hh), h('span', { class: 'colon', text: ':' }), field('Minutes', mm), h('span', { class: 'colon', text: ':' }), field('Seconds', ss)),
        h('button', { type: 'submit', class: 'primary big' }, icon('play'), 'Start')),
      h('div', { class: 'chips center', role: 'group', 'aria-label': 'Quick timers' }, [1, 3, 5, 10, 15, 30, 60].map((m) =>
        h('button', { type: 'button', class: 'chip', text: m === 60 ? '1 hour' : m + ' min', onclick: () => start(m * 60000) }))),
      h('p', { class: 'hint center', text: 'The timer keeps counting if you switch tabs or reload. It can only ring while Daybook is open.' }));
    return;
  }
  const display = h('div', { class: 'huge-time live-timer', role: 'timer', 'aria-live': 'off' });
  const bar = h('div', { class: 'progress' }, h('span', { class: 'live-bar' }));
  const toggle = () => store.update((d) => {
    const x = d.timer;
    if (x.running) { x.remaining = Math.max(0, x.endAt - Date.now()); x.running = false; }
    else { x.endAt = Date.now() + x.remaining; x.running = true; }
  });
  root.append(display, bar,
    h('div', { class: 'buttons center' },
      h('button', { type: 'button', onclick: () => store.update((d) => { d.timer = null; }) }, icon('reset'), 'Cancel'),
      h('button', { type: 'button', class: 'primary big', onclick: toggle }, icon(t.running ? 'pause' : 'play'), t.running ? 'Pause' : 'Resume'),
      h('button', { type: 'button', onclick: () => store.update((d) => { d.timer.duration += 60000; if (d.timer.running) d.timer.endAt += 60000; else d.timer.remaining += 60000; }) }, '+1 min')));
  const tick = () => {
    const x = store.data.timer;
    if (!x) return;
    const left = timerRemaining(x);
    display.textContent = formatDuration(Math.ceil(left / 1000) * 1000);
    root.querySelector('.live-bar').style.width = (100 * (1 - left / x.duration)).toFixed(2) + '%';
  };
  tick();
  ctx.setLive(tick);
}

/* ---------- Stopwatch ---------- */

function swElapsed(sw, now = Date.now()) {
  if (!sw) return 0;
  return sw.elapsed + (sw.running ? now - sw.startedAt : 0);
}

function stopwatchPanel(root, ctx) {
  const { store } = ctx;
  const sw = store.data.stopwatch || { elapsed: 0, running: false, startedAt: 0, laps: [] };
  const display = h('div', { class: 'huge-time live-sw', role: 'timer' });
  const startStop = () => store.update((d) => {
    const x = d.stopwatch || { elapsed: 0, running: false, startedAt: 0, laps: [] };
    if (x.running) { x.elapsed += Date.now() - x.startedAt; x.running = false; }
    else { x.startedAt = Date.now(); x.running = true; }
    d.stopwatch = x;
  });
  const lapOrReset = () => store.update((d) => {
    const x = d.stopwatch;
    if (!x) return;
    if (x.running) x.laps.push(swElapsed(x));
    else d.stopwatch = null;
  });
  const laps = lapSplits(sw.laps || []).reverse();
  root.append(display,
    h('div', { class: 'buttons center' },
      h('button', { type: 'button', onclick: lapOrReset, disabled: !sw.running && !sw.elapsed }, icon(sw.running ? 'flag' : 'reset'), sw.running ? 'Lap' : 'Reset'),
      h('button', { type: 'button', class: 'primary big', onclick: startStop }, icon(sw.running ? 'pause' : 'play'), sw.running ? 'Pause' : sw.elapsed ? 'Resume' : 'Start')),
    laps.length ? h('table', { class: 'laps' },
      h('thead', {}, h('tr', {}, h('th', { text: 'Lap' }), h('th', { text: 'Lap time' }), h('th', { text: 'Total' }))),
      h('tbody', {}, laps.map((l) => h('tr', { class: l.best ? 'best' : l.worst ? 'worst' : '' },
        h('td', { text: String(l.n) + (l.best ? ' (fastest)' : l.worst ? ' (slowest)' : '') }), h('td', { text: formatDuration(l.split, true) }), h('td', { text: formatDuration(l.total, true) }))))) : '');
  const tick = () => { display.textContent = formatDuration(swElapsed(store.data.stopwatch), true); };
  tick();
  ctx.setLive(tick, true);
}

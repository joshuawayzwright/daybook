import { h, icon, iconButton, openDialog, toast, field, download } from '../dom.js';
import {
  monthGrid, weekDates, eventsOn, eventsInRange, addDays, addMonths, parseISODate, formatLongDate, formatShortDate, formatTime,
  validateEvent, buildIcs, uid, MONTH_NAMES, DAY_NAMES, EVENT_COLORS, REPEATS, isValidDate
} from '../core.js';

const ui = { mode: 'month', cursor: '', selected: '' };
const REPEAT_TEXT = { none: 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday (Mon to Fri)', weekly: 'Every week', monthly: 'Every month on this date', yearly: 'Every year on this date' };

export function renderCalendar(root, ctx) {
  const { store, today } = ctx;
  const data = store.data;
  const s = data.settings;
  if (!ui.cursor) ui.cursor = today;
  if (!ui.selected) ui.selected = today;
  const cur = parseISODate(ui.cursor);
  const fmt = (t) => formatTime(t, s.use24h);

  const step = (dir) => {
    ui.cursor = ui.mode === 'month' ? addMonths(ui.cursor, dir) : ui.mode === 'week' ? addDays(ui.cursor, 7 * dir) : addDays(ui.cursor, 30 * dir);
    ctx.rerender();
  };
  const heading = ui.mode === 'week'
    ? (() => { const w = weekDates(ui.cursor, s.weekStart); return formatShortDate(w[0]) + ' to ' + formatShortDate(w[6]) + ' ' + parseISODate(w[6]).getFullYear(); })()
    : ui.mode === 'schedule' ? 'From ' + formatLongDate(ui.cursor) : MONTH_NAMES[cur.getMonth()] + ' ' + cur.getFullYear();

  const modeBtn = (m, label) => h('button', { type: 'button', class: 'seg' + (ui.mode === m ? ' active' : ''), 'aria-pressed': String(ui.mode === m), text: label, onclick: () => { ui.mode = m; ctx.rerender(); } });
  const header = h('div', { class: 'toolbar cal-toolbar' },
    h('button', { type: 'button', text: 'Today', onclick: () => { ui.cursor = today; ui.selected = today; ctx.rerender(); } }),
    iconButton('left', 'Previous', () => step(-1)),
    iconButton('right', 'Next', () => step(1)),
    h('h2', { class: 'cal-title', 'aria-live': 'polite', text: heading }),
    h('div', { class: 'segmented', role: 'group', 'aria-label': 'Calendar view' }, modeBtn('month', 'Month'), modeBtn('week', 'Week'), modeBtn('schedule', 'Schedule')),
    iconButton('download', 'Export calendar (.ics)', () => {
      if (!data.events.length) return toast('No events to export yet.');
      download('daybook-calendar.ics', buildIcs(data.events, new Date().toISOString()), 'text/calendar;charset=utf-8');
      toast('Calendar exported. Import the file into any calendar app.');
    }));

  const tasksDue = (iso) => data.tasks.filter((t) => t.due === iso && !t.parentId);
  const chip = (e, iso) => h('button', {
    type: 'button', class: 'ev ev-' + e.color, onclick: (x) => { x.stopPropagation(); eventDialog(ctx, { id: e.id, occurrence: iso }); },
    'aria-label': e.title + ', ' + (e.allDay ? 'all day' : fmt(e.start))
  }, e.allDay ? '' : h('span', { class: 'ev-time', text: fmt(e.start) }), e.title);
  const taskChip = (t) => h('span', { class: 'ev ev-task' + (t.done ? ' done' : '') }, icon('check'), t.title);

  let body;
  if (ui.mode === 'month') {
    const grid = monthGrid(cur.getFullYear(), cur.getMonth(), s.weekStart);
    const map = eventsInRange(data.events, grid[0].date, grid[41].date);
    const names = Array.from({ length: 7 }, (_, i) => DAY_NAMES[(i + s.weekStart) % 7]);
    body = h('div', { class: 'month', role: 'grid', 'aria-label': heading },
      h('div', { class: 'month-head', role: 'row' }, names.map((n) => h('div', { role: 'columnheader', text: n }))),
      h('div', { class: 'month-body' }, grid.map((c) => {
        const evs = map[c.date] || [];
        const tks = tasksDue(c.date);
        const items = [...evs.map((e) => chip(e, c.date)), ...tks.map(taskChip)];
        return h('div', {
          role: 'gridcell', tabindex: c.date === ui.selected ? '0' : '-1',
          class: 'day' + (c.inMonth ? '' : ' out') + (c.date === today ? ' today' : '') + (c.date === ui.selected ? ' selected' : ''),
          'aria-label': formatLongDate(c.date) + (items.length ? ', ' + items.length + ' item' + (items.length === 1 ? '' : 's') : ''),
          'aria-selected': String(c.date === ui.selected),
          onclick: () => { ui.selected = c.date; ctx.rerender(); },
          ondblclick: () => eventDialog(ctx, { date: c.date }),
          onkeydown: (e) => {
            const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
            if (e.key === 'Enter') { eventDialog(ctx, { date: c.date }); return; }
            if (!(e.key in moves)) return;
            e.preventDefault();
            ui.selected = addDays(c.date, moves[e.key]);
            if (parseISODate(ui.selected).getMonth() !== cur.getMonth()) ui.cursor = ui.selected;
            ctx.rerender();
            document.querySelector('.day.selected')?.focus();
          }
        }, h('span', { class: 'day-num', text: String(parseISODate(c.date).getDate()) }),
        h('div', { class: 'day-items' }, items.slice(0, 3), items.length > 3 ? h('span', { class: 'more', text: '+' + (items.length - 3) + ' more' }) : ''),
        items.length ? h('span', { class: 'dot', 'aria-hidden': 'true' }) : '');
      })));
    body = h('div', {}, body, dayAgenda(ctx, ui.selected, fmt));
  } else if (ui.mode === 'week') {
    const days = weekDates(ui.cursor, s.weekStart);
    body = h('div', { class: 'week' }, days.map((iso) => {
      const evs = eventsOn(data.events, iso);
      const tks = tasksDue(iso);
      return h('section', { class: 'week-day' + (iso === today ? ' today' : '') },
        h('h3', {}, h('button', { type: 'button', class: 'link', text: formatShortDate(iso), onclick: () => eventDialog(ctx, { date: iso }), 'aria-label': 'Add event on ' + formatLongDate(iso) })),
        evs.length || tks.length ? h('div', { class: 'day-items' }, evs.map((e) => chip(e, iso)), tks.map(taskChip)) : h('p', { class: 'hint', text: 'Nothing planned' }));
    }));
  } else {
    const end = addDays(ui.cursor, 59);
    const map = eventsInRange(data.events, ui.cursor, end);
    const dates = new Set(Object.keys(map));
    data.tasks.forEach((t) => { if (!t.parentId && !t.done && isValidDate(t.due) && t.due >= ui.cursor && t.due <= end) dates.add(t.due); });
    const sorted = [...dates].sort();
    body = sorted.length ? h('div', { class: 'schedule' }, sorted.map((iso) => h('section', { class: 'sched-day' + (iso === today ? ' today' : '') },
      h('h3', { text: formatLongDate(iso) + (iso === today ? ' · Today' : '') }),
      h('ul', {}, (map[iso] || []).map((e) => h('li', {}, chip(e, iso), e.location ? h('span', { class: 'hint' }, icon('location'), e.location) : '')),
        tasksDue(iso).filter((t) => !t.done).map((t) => h('li', {}, taskChip(t)))))))
      : h('div', { class: 'empty' }, icon('calendar', 'big'), h('p', { text: 'Nothing in the next 60 days.' }));
  }

  const fab = h('button', { type: 'button', class: 'fab', 'aria-label': 'New event', onclick: () => eventDialog(ctx, { date: ui.mode === 'month' ? ui.selected : ui.cursor }) }, icon('plus'), h('span', { text: 'Event' }));
  root.append(header, body, fab);
}

function dayAgenda(ctx, iso, fmt) {
  const data = ctx.store.data;
  const evs = eventsOn(data.events, iso);
  const tks = data.tasks.filter((t) => t.due === iso && !t.parentId);
  return h('section', { class: 'agenda card', 'aria-label': 'Selected day' },
    h('div', { class: 'agenda-head' }, h('h3', { text: formatLongDate(iso) }), h('button', { type: 'button', class: 'link', text: '+ Add event', onclick: () => eventDialog(ctx, { date: iso }) })),
    !evs.length && !tks.length ? h('p', { class: 'hint', text: 'Nothing planned.' }) : '',
    h('ul', { class: 'agenda-list' },
      evs.map((e) => h('li', {}, h('button', { type: 'button', class: 'agenda-item', onclick: () => eventDialog(ctx, { id: e.id, occurrence: iso }) },
        h('span', { class: 'swatch-dot ev-' + e.color }),
        h('span', { class: 'agenda-time', text: e.allDay ? 'All day' : fmt(e.start) + ' to ' + fmt(e.end) }),
        h('span', { class: 'agenda-title', text: e.title }),
        e.repeat !== 'none' ? icon('repeat') : ''))),
      tks.map((t) => h('li', { class: 'agenda-item task-item' + (t.done ? ' done' : '') },
        h('input', { type: 'checkbox', checked: t.done, 'aria-label': 'Done: ' + t.title, onchange: () => ctx.store.update((d) => { const x = d.tasks.find((y) => y.id === t.id); x.done = !x.done; x.doneAt = x.done ? Date.now() : null; }) }),
        h('span', { class: 'agenda-time', text: 'Task' }), h('span', { class: 'agenda-title', text: t.title })))));
}

export function eventDialog(ctx, { id, date, occurrence }) {
  const { store } = ctx;
  const existing = id ? store.data.events.find((e) => e.id === id) : null;
  const now = new Date();
  const nextHour = String(Math.min(22, now.getHours() + 1)).padStart(2, '0') + ':00';
  const plus1 = String(Math.min(23, now.getHours() + 2)).padStart(2, '0') + ':00';
  const ev = existing ? { ...existing } : { id: uid(), title: '', date: date || ctx.today, allDay: false, start: nextHour, end: plus1, repeat: 'none', until: '', exceptions: [], color: 'gold', notes: '', location: '' };

  const title = h('input', { value: ev.title, maxlength: '500', placeholder: 'Add a title' });
  const allDay = h('input', { type: 'checkbox', checked: ev.allDay });
  const dateIn = h('input', { type: 'date', value: ev.date });
  const start = h('input', { type: 'time', value: ev.start || nextHour });
  const end = h('input', { type: 'time', value: ev.end || plus1 });
  const repeat = h('select', {}, REPEATS.map((r) => h('option', { value: r, selected: ev.repeat === r ? true : null, text: REPEAT_TEXT[r] })));
  const until = h('input', { type: 'date', value: ev.until || '' });
  const location = h('input', { value: ev.location || '', maxlength: '500' });
  const notes = h('textarea', { rows: '3', value: ev.notes || '' });
  let color = ev.color;
  const colors = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Colour' }, EVENT_COLORS.map((c) => h('button', {
    type: 'button', role: 'radio', class: 'swatch ev-' + c, 'aria-label': c, title: c, 'aria-checked': String(c === color),
    onclick: (e) => { color = c; colors.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget))); }
  })));
  const errors = h('p', { class: 'error', role: 'alert' });
  const timeRow = h('div', { class: 'row two' }, field('Starts', start), field('Ends', end));
  const untilRow = field('Repeat until', until, 'Optional');
  const sync = () => { timeRow.hidden = allDay.checked; untilRow.hidden = repeat.value === 'none'; };
  allDay.addEventListener('change', sync);
  repeat.addEventListener('change', sync);
  start.addEventListener('change', () => { if (end.value <= start.value) { const [hh, mm] = start.value.split(':').map(Number); end.value = String(Math.min(23, hh + 1)).padStart(2, '0') + ':' + String(hh >= 23 ? 59 : mm).padStart(2, '0'); } });

  const body = h('div', {}, field('Title', title),
    h('label', { class: 'check' }, allDay, 'All day'),
    field('Date', dateIn, existing && existing.repeat !== 'none' ? 'Changes apply to every repeat' : ''), timeRow,
    field('Repeat', repeat), untilRow,
    field('Location', location, 'Optional'), field('Notes', notes, 'Optional'),
    h('div', { class: 'field' }, h('span', { class: 'label', text: 'Colour' }), colors), errors);
  sync();

  const actions = [];
  if (existing) {
    if (existing.repeat !== 'none' && occurrence) {
      actions.push({
        label: 'Delete this one', kind: 'danger', onClick: () => {
          store.update((d) => { const e = d.events.find((x) => x.id === id); e.exceptions = [...(e.exceptions || []), occurrence]; });
          toast('Deleted ' + formatShortDate(occurrence) + '.', { label: 'Undo', run: () => store.update((d) => { const e = d.events.find((x) => x.id === id); e.exceptions = e.exceptions.filter((x) => x !== occurrence); }) });
        }
      });
    }
    actions.push({
      label: existing.repeat !== 'none' ? 'Delete all' : 'Delete', kind: 'danger', onClick: () => {
        store.update((d) => { d.events = d.events.filter((x) => x.id !== id); });
        toast('Event deleted.', { label: 'Undo', run: () => store.update((d) => { d.events.push(existing); }) });
      }
    });
  }
  actions.push({
    label: 'Save', kind: 'primary', onClick: () => {
      const next = { ...ev, title: title.value.trim(), allDay: allDay.checked, date: dateIn.value, start: start.value, end: end.value, repeat: repeat.value, until: repeat.value === 'none' ? '' : until.value, location: location.value.trim(), notes: notes.value.trim(), color };
      const problems = validateEvent(next);
      if (problems.length) { errors.textContent = problems.join(' '); return false; }
      store.update((d) => { const i = d.events.findIndex((x) => x.id === next.id); if (i >= 0) d.events[i] = next; else d.events.push(next); });
      ui.selected = next.date;
      toast(existing ? 'Event saved.' : 'Event added for ' + formatShortDate(next.date) + '.');
    }
  });
  openDialog({ title: existing ? 'Edit event' : 'New event', body, actions });
  title.focus();
}

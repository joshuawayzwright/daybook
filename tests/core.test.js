import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';

test('dates: validation, month clamping, day differences across DST and years', () => {
  assert.ok(C.isValidDate('2028-02-29'));
  assert.ok(!C.isValidDate('2027-02-29'));
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(C.addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(C.addMonths('2026-12-15', -12), '2025-12-15');
  assert.equal(C.daysBetween('2026-04-01', '2026-04-10'), 9); // spans the April DST change in Australia
  assert.equal(C.daysBetween('2026-12-31', '2026-01-01'), -364);
});

test('month grid is 42 days, starts on the chosen weekday and flags the month', () => {
  const g = C.monthGrid(2026, 11, 1); // December 2026, Monday start
  assert.equal(g.length, 42);
  assert.equal(g[0].date, '2026-11-30');
  assert.equal(C.weekday(g[0].date), 1);
  assert.ok(!g[0].inMonth && g[1].inMonth);
  assert.equal(C.monthGrid(2026, 11, 0)[0].date, '2026-11-29');
  assert.deepEqual(C.weekDates('2026-12-03', 1), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
});

test('repeating events: daily, weekdays, weekly, until and exceptions', () => {
  const base = { id: 'e', title: 'x', date: '2026-12-01', allDay: true };
  assert.ok(C.occursOn({ ...base, repeat: 'none' }, '2026-12-01'));
  assert.ok(!C.occursOn({ ...base, repeat: 'none' }, '2026-12-02'));
  assert.ok(!C.occursOn({ ...base, repeat: 'daily' }, '2026-11-30'), 'never before the start');
  assert.ok(C.occursOn({ ...base, repeat: 'weekdays' }, '2026-12-04'));
  assert.ok(!C.occursOn({ ...base, repeat: 'weekdays' }, '2026-12-05'));
  assert.ok(C.occursOn({ ...base, repeat: 'weekly' }, '2026-12-29'));
  assert.ok(!C.occursOn({ ...base, repeat: 'weekly' }, '2026-12-30'));
  assert.ok(!C.occursOn({ ...base, repeat: 'daily', until: '2026-12-10' }, '2026-12-11'));
  assert.ok(C.occursOn({ ...base, repeat: 'daily', until: '2026-12-10' }, '2026-12-10'));
  assert.ok(!C.occursOn({ ...base, repeat: 'daily', exceptions: ['2026-12-05'] }, '2026-12-05'));
});

test('monthly on the 31st skips short months; yearly on 29 Feb only in leap years', () => {
  const m = { id: 'm', title: 'Rent', date: '2026-01-31', repeat: 'monthly', allDay: true };
  assert.ok(C.occursOn(m, '2026-03-31'));
  assert.ok(!C.occursOn(m, '2026-02-28'));
  assert.ok(!C.occursOn(m, '2026-04-30'));
  const y = { id: 'y', title: 'Leap', date: '2028-02-29', repeat: 'yearly', allDay: true };
  assert.ok(!C.occursOn(y, '2029-02-28'));
  assert.ok(C.occursOn(y, '2032-02-29'));
});

test('events on a day sort all-day first, then by start time', () => {
  const ev = [
    { id: 1, title: 'Late', date: '2026-12-03', start: '15:00', end: '16:00' },
    { id: 2, title: 'Early', date: '2026-12-03', start: '08:30', end: '09:00' },
    { id: 3, title: 'Holiday', date: '2026-12-03', allDay: true }
  ];
  assert.deepEqual(C.eventsOn(ev, '2026-12-03').map((e) => e.title), ['Holiday', 'Early', 'Late']);
  const r = C.eventsInRange([{ id: 4, title: 'W', date: '2026-12-01', allDay: true, repeat: 'weekly' }], '2026-12-01', '2026-12-31');
  assert.deepEqual(Object.keys(r), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
});

test('event validation', () => {
  assert.deepEqual(C.validateEvent({ title: 'A', date: '2026-12-03', start: '09:00', end: '10:00' }), []);
  assert.deepEqual(C.validateEvent({ title: ' ', date: 'x', allDay: true }), ['Add a title.', 'Choose a date.']);
  assert.deepEqual(C.validateEvent({ title: 'A', date: '2026-12-03', start: '10:00', end: '10:00' }), ['End time must be after the start time.']);
  assert.match(C.validateEvent({ title: 'A', date: '2026-12-03', allDay: true, repeat: 'daily', until: '2026-12-01' })[0], /Repeat until/);
});

test('ics export: timed and all-day events, RRULE, UNTIL, EXDATE, escaping, CRLF', () => {
  const ics = C.buildIcs([
    { id: 'a', title: 'Stand-up, daily', date: '2026-12-01', start: '09:00', end: '09:15', repeat: 'weekdays', until: '2026-12-31', exceptions: ['2026-12-25'] },
    { id: 'b', title: 'Holiday', date: '2026-12-25', allDay: true, repeat: 'yearly' },
    { id: 'c', title: '', date: 'bad' }
  ], '2026-12-03T00:00:00.000Z');
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2, 'invalid events are skipped');
  assert.match(ics, /DTSTART:20261201T090000\r\nDTEND:20261201T091500/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20261231T235959/);
  assert.match(ics, /EXDATE:20261225T090000/);
  assert.match(ics, /SUMMARY:Stand-up\\, daily/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226\r\nRRULE:FREQ=YEARLY/);
  assert.ok(!/[^\r]\n/.test(ics));
});

test('tasks: due labels, overdue, sorting modes and moving', () => {
  assert.equal(C.dueLabel('2026-12-03', '2026-12-03'), 'Today');
  assert.equal(C.dueLabel('2026-12-04', '2026-12-03'), 'Tomorrow');
  assert.equal(C.dueLabel('2026-12-01', '2026-12-03'), 'Overdue · Tue 1 Dec');
  assert.ok(C.isOverdue({ due: '2026-12-01' }, '2026-12-03'));
  assert.ok(!C.isOverdue({ due: '2026-12-01', done: true }, '2026-12-03'));
  const t = [
    { id: 'a', order: 0, due: '' }, { id: 'b', order: 1, due: '2026-12-09', starred: true }, { id: 'c', order: 2, due: '2026-12-04' }
  ];
  assert.deepEqual(C.sortTasks(t, 'order').map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(C.sortTasks(t, 'due').map((x) => x.id), ['c', 'b', 'a']);
  assert.deepEqual(C.sortTasks(t, 'starred').map((x) => x.id), ['b', 'a', 'c']);
  assert.deepEqual(C.sortTasks(C.moveTask(t, 'c', -1), 'order').map((x) => x.id), ['a', 'c', 'b']);
  assert.equal(C.moveTask(t, 'a', -1), t, 'cannot move past the top');
  assert.equal(C.nextOrder(t), 3);
});

test('notes: views, pinned first, search across title, body, checklist and labels', () => {
  const notes = [
    { id: 1, title: 'Shopping', items: [{ text: 'Milk' }], updatedAt: 1 },
    { id: 2, title: 'Ideas', body: 'Podcast about trades', pinned: true, labels: ['Work'], updatedAt: 0 },
    { id: 3, title: 'Old', archived: true, updatedAt: 5 },
    { id: 4, title: 'Gone', trashedAt: 100, updatedAt: 9 }
  ];
  assert.deepEqual(C.filterNotes(notes).map((n) => n.id), [2, 1]);
  assert.deepEqual(C.filterNotes(notes, { view: 'archive' }).map((n) => n.id), [3]);
  assert.deepEqual(C.filterNotes(notes, { view: 'trash' }).map((n) => n.id), [4]);
  assert.deepEqual(C.filterNotes(notes, { query: 'milk' }).map((n) => n.id), [1]);
  assert.deepEqual(C.filterNotes(notes, { query: 'trades work' }).map((n) => n.id), [2]);
  assert.deepEqual(C.filterNotes(notes, { label: 'Work' }).map((n) => n.id), [2]);
  assert.deepEqual(C.allLabels(notes), ['Work']);
  assert.ok(C.isEmptyNote({ title: ' ', items: [{ text: '' }] }));
  assert.ok(!C.isEmptyNote({ items: [{ text: 'x' }] }));
});

test('trash is purged after 7 days; reminders fire once when due', () => {
  const day = 864e5;
  const kept = C.purgeTrash([{ id: 1, trashedAt: 1 }, { id: 2, trashedAt: 2 * day }, { id: 3 }], 8 * day);
  assert.deepEqual(kept.map((n) => n.id), [2, 3]);
  assert.ok(C.noteDue({ remindAt: 10 }, 10));
  assert.ok(!C.noteDue({ remindAt: 10, reminded: true }, 20));
  assert.ok(!C.noteDue({ remindAt: 30 }, 20));
});

test('alarms: one-off and repeating next times, and which are due', () => {
  const now = new Date(2026, 11, 3, 8, 0); // Thu 3 Dec 2026 08:00
  assert.equal(C.nextAlarmTime({ time: '07:00', days: [] }, now).getDate(), 4, 'once: rolls to tomorrow');
  assert.equal(C.nextAlarmTime({ time: '09:00', days: [] }, now).getHours(), 9);
  const weekdaysOnly = C.nextAlarmTime({ time: '06:00', days: [1, 2, 3, 4, 5] }, new Date(2026, 11, 4, 7, 0)); // Fri 07:00
  assert.equal(weekdaysOnly.getDay(), 1, 'skips the weekend to Monday');
  assert.equal(C.nextAlarmTime({ time: 'bad' }, now), null);
  const alarms = [{ id: 'a', time: '08:00', enabled: true, days: [] }, { id: 'b', time: '08:00', enabled: false, days: [] }, { id: 'c', time: '08:05', enabled: true, days: [] }];
  const due = C.dueAlarms(alarms, new Date(2026, 11, 3, 7, 59, 30), new Date(2026, 11, 3, 8, 0, 1));
  assert.deepEqual(due.map((a) => a.id), ['a']);
  assert.equal(C.untilText(new Date(2026, 11, 4, 9, 30), now), '1 day 1 hour 30 minutes');
  assert.equal(C.untilText(now, now), '0 minutes');
});

test('durations, laps, time formats and zones', () => {
  assert.equal(C.formatDuration(0), '0:00');
  assert.equal(C.formatDuration(61_000), '1:01');
  assert.equal(C.formatDuration(3_723_456, true), '1:02:03.45');
  const laps = C.lapSplits([10_000, 25_000, 32_000]);
  assert.deepEqual(laps.map((l) => l.split), [10_000, 15_000, 7_000]);
  assert.ok(laps[2].best && laps[1].worst);
  assert.equal(C.formatTime('00:05'), '12:05 am');
  assert.equal(C.formatTime('13:30'), '1:30 pm');
  assert.equal(C.formatTime('13:30', true), '13:30');
  const jan = new Date(Date.UTC(2027, 0, 15, 12));
  assert.equal(C.zoneOffset(jan, 'Australia/Sydney'), 660);
  assert.equal(C.zoneOffset(jan, 'Asia/Kolkata'), 330);
  assert.equal(C.zoneOffset(jan, 'Not/AZone'), null);
  assert.equal(C.offsetText(-150), '−2:30 h');
  assert.equal(C.offsetText(0), 'Same time');
});

test('backup round trip keeps data; bad input is rejected or cleaned', () => {
  const d = C.defaultData();
  d.notes.push({ id: 'n1', title: 'Hi', body: 'x', color: 'blue', labels: ['A'], items: null, updatedAt: 1 });
  d.tasks.push({ id: 't1', listId: 'inbox', title: 'Do it', due: '2026-12-05', order: 0 });
  d.events.push({ id: 'e1', title: 'Call', date: '2026-12-05', start: '09:00', end: '09:30', repeat: 'weekly' });
  d.alarms.push({ id: 'a1', time: '06:30', enabled: true, days: [1, 2] });
  d.zones.push('Europe/London');
  const back = C.importData(C.exportData(d, '2026-12-03T00:00:00Z'));
  assert.ok(back.ok);
  assert.equal(back.skipped, 0);
  assert.equal(back.data.notes[0].color, 'blue');
  assert.equal(back.data.events[0].repeat, 'weekly');
  assert.deepEqual(back.data.zones, ['Europe/London']);

  assert.equal(C.importData('{').ok, false);
  assert.match(C.importData({ app: 'other' }).error, /isn't a Daybook backup/);
  assert.match(C.importData({ app: 'daybook', version: 99 }).error, /newer version/);
  const dirty = C.importData({
    app: 'daybook', version: 1,
    notes: [{ id: 'x', color: '<script>', title: 5 }, 'junk'],
    tasks: [{ id: 't', listId: 'missing', title: 'orphan' }],
    events: [{ id: 'e', title: 'bad', date: '2026-13-01' }],
    alarms: [{ id: 'a', time: '25:00' }, { id: 'b', time: '07:00', days: [1, 9, 'x'] }],
    zones: ['Mars/Base', 'Asia/Tokyo']
  });
  assert.ok(dirty.ok);
  assert.equal(dirty.data.notes[0].color, 'default');
  assert.equal(dirty.data.notes[0].title, '5');
  assert.equal(dirty.data.tasks.length, 0);
  assert.equal(dirty.data.events.length, 0);
  assert.deepEqual(dirty.data.alarms.map((a) => a.days), [[1]]);
  assert.deepEqual(dirty.data.zones, ['Asia/Tokyo']);
  assert.equal(dirty.skipped, 4);
});

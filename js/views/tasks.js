import { h, icon, iconButton, openDialog, confirmDialog, toast, field } from '../dom.js';
import { sortTasks, moveTask, nextOrder, dueLabel, isOverdue, uid } from '../core.js';

export function renderTasks(root, ctx) {
  const { store, today } = ctx;
  const data = store.data;
  const s = data.settings;
  if (!data.taskLists.some((l) => l.id === s.activeList)) s.activeList = data.taskLists[0].id;
  const list = data.taskLists.find((l) => l.id === s.activeList);
  const inList = data.tasks.filter((t) => t.listId === list.id);
  const tops = inList.filter((t) => !t.parentId);
  const childrenOf = (id) => sortTasks(inList.filter((t) => t.parentId === id), 'order');
  const open = sortTasks(tops.filter((t) => !t.done), s.taskSort);
  const done = tops.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

  const listSelect = h('select', { id: 'task-list', 'aria-label': 'Task list', onchange: (e) => store.update((d) => { d.settings.activeList = e.target.value; }) },
    data.taskLists.map((l) => h('option', { value: l.id, selected: l.id === list.id ? true : null, text: l.name + ' (' + data.tasks.filter((t) => t.listId === l.id && !t.done && !t.parentId).length + ')' })));
  const sortSelect = h('select', { id: 'task-sort', 'aria-label': 'Sort tasks', onchange: (e) => store.update((d) => { d.settings.taskSort = e.target.value; }) },
    [['order', 'My order'], ['due', 'Date'], ['starred', 'Starred first']].map(([v, t]) => h('option', { value: v, selected: s.taskSort === v ? true : null, text: t })));

  const header = h('div', { class: 'toolbar' }, listSelect,
    iconButton('plus', 'New list', () => listDialog(ctx)),
    iconButton('edit', 'Rename or delete list', () => listDialog(ctx, list)),
    h('label', { class: 'sr-only', for: 'task-sort', text: 'Sort' }), sortSelect);

  const title = h('input', { id: 'task-new', placeholder: 'Add a task', 'aria-label': 'New task', autocomplete: 'off' });
  const due = h('input', { id: 'task-new-due', type: 'date', 'aria-label': 'Due date (optional)' });
  const add = (e) => {
    e.preventDefault();
    const t = title.value.trim();
    if (!t) return;
    store.update((d) => {
      // New tasks go to the top of "My order".
      const order = Math.min(0, ...d.tasks.filter((x) => x.listId === list.id && !x.parentId).map((x) => x.order ?? 0)) - 1;
      d.tasks.push({ id: uid(), listId: list.id, parentId: null, title: t, details: '', due: due.value, starred: false, done: false, doneAt: null, order });
    });
    setTimeout(() => document.getElementById('task-new')?.focus(), 0);
  };
  const form = h('form', { class: 'task-add', onsubmit: add }, icon('plus'), title, due, h('button', { type: 'submit', class: 'primary', text: 'Add' }));

  const row = (task, depth, canMove) => {
    const kids = depth === 0 ? childrenOf(task.id) : [];
    const overdue = isOverdue(task, today);
    return h('li', { class: 'task' + (task.done ? ' done' : '') + (depth ? ' sub' : '') },
      h('div', { class: 'task-row' },
        h('input', { type: 'checkbox', checked: task.done, 'aria-label': (task.done ? 'Mark not done: ' : 'Mark done: ') + task.title, onchange: () => toggleDone(ctx, task.id) }),
        h('button', { type: 'button', class: 'task-main', onclick: () => taskDialog(ctx, task.id) },
          h('span', { class: 'task-title', text: task.title }),
          task.details ? h('span', { class: 'task-details', text: task.details.slice(0, 140) }) : '',
          task.due ? h('span', { class: 'tag' + (overdue ? ' overdue' : '') }, icon('calendar'), dueLabel(task.due, today)) : '',
          kids.length ? h('span', { class: 'hint', text: kids.filter((k) => k.done).length + ' of ' + kids.length + ' subtasks done' }) : ''),
        !task.done && depth === 0 && canMove ? h('span', { class: 'move' },
          iconButton('up', 'Move up', () => store.update((d) => { const others = d.tasks.filter((t) => t.listId !== list.id); d.tasks = others.concat(moveTask(d.tasks.filter((t) => t.listId === list.id && !t.parentId), task.id, -1), d.tasks.filter((t) => t.listId === list.id && t.parentId)); })),
          iconButton('down', 'Move down', () => store.update((d) => { const others = d.tasks.filter((t) => t.listId !== list.id); d.tasks = others.concat(moveTask(d.tasks.filter((t) => t.listId === list.id && !t.parentId), task.id, 1), d.tasks.filter((t) => t.listId === list.id && t.parentId)); }))) : '',
        iconButton('star', task.starred ? 'Unstar' : 'Star', () => store.update((d) => { const x = d.tasks.find((t) => t.id === task.id); x.starred = !x.starred; }), { class: 'star' + (task.starred ? ' on' : ''), pressed: task.starred })),
      kids.length ? h('ul', { class: 'task-list' }, kids.map((k) => row(k, 1, false))) : '');
  };

  const openList = open.length
    ? h('ul', { class: 'task-list' }, open.map((t) => row(t, 0, s.taskSort === 'order')))
    : h('div', { class: 'empty' }, icon('tasks', 'big'), h('p', { text: done.length ? 'All done. Nice work.' : 'No tasks yet. Add one above.' }));

  const doneSection = done.length ? h('details', { class: 'done-tasks' },
    h('summary', { text: 'Completed (' + done.length + ')' }),
    h('ul', { class: 'task-list' }, done.map((t) => row(t, 0, false))),
    h('button', {
      type: 'button', class: 'link danger', text: 'Delete all completed', onclick: async () => {
        if (!await confirmDialog('Delete ' + done.length + ' completed task' + (done.length === 1 ? '' : 's') + ' and their subtasks?')) return;
        const ids = new Set(done.map((t) => t.id));
        store.update((d) => { d.tasks = d.tasks.filter((t) => !ids.has(t.id) && !ids.has(t.parentId)); });
      }
    })) : '';

  root.append(header, form, openList, doneSection);
}

function toggleDone(ctx, id) {
  let nowDone = false;
  ctx.store.update((d) => {
    const t = d.tasks.find((x) => x.id === id);
    t.done = !t.done;
    t.doneAt = t.done ? Date.now() : null;
    nowDone = t.done;
    if (t.done) d.tasks.forEach((c) => { if (c.parentId === id && !c.done) { c.done = true; c.doneAt = Date.now(); } });
    if (!t.done && t.parentId) { const p = d.tasks.find((x) => x.id === t.parentId); if (p && p.done) { p.done = false; p.doneAt = null; } }
  });
  if (nowDone) toast('Task completed.', { label: 'Undo', run: () => toggleDone(ctx, id) });
}

function listDialog(ctx, list) {
  const { store } = ctx;
  const name = h('input', { value: list ? list.name : '', maxlength: '100', required: true });
  const actions = [{
    label: list ? 'Save' : 'Create list', kind: 'primary', onClick: () => {
      const v = name.value.trim();
      if (!v) { toast('Give the list a name.'); return false; }
      store.update((d) => {
        if (list) d.taskLists.find((l) => l.id === list.id).name = v;
        else { const id = uid(); d.taskLists.push({ id, name: v }); d.settings.activeList = id; }
      });
    }
  }];
  if (list) {
    actions.unshift({
      label: 'Delete list', kind: 'danger', onClick: () => {
        if (store.data.taskLists.length === 1) { toast('You need at least one list.'); return false; }
        const count = store.data.tasks.filter((t) => t.listId === list.id).length;
        confirmDialog('Delete "' + list.name + '"' + (count ? ' and its ' + count + ' task' + (count === 1 ? '' : 's') : '') + '?').then((ok) => {
          if (ok) store.update((d) => { d.taskLists = d.taskLists.filter((l) => l.id !== list.id); d.tasks = d.tasks.filter((t) => t.listId !== list.id); d.settings.activeList = d.taskLists[0].id; });
        });
      }
    });
  }
  openDialog({ title: list ? 'Edit list' : 'New list', body: field('List name', name), actions, className: 'small' });
  name.focus();
}

export function taskDialog(ctx, id) {
  const { store } = ctx;
  const get = () => store.data.tasks.find((t) => t.id === id);
  const t0 = get();
  if (!t0) return;
  const change = (fn) => store.update((d) => { const t = d.tasks.find((x) => x.id === id); if (t) fn(t); });

  const title = h('input', { value: t0.title, maxlength: '1000', oninput: (e) => { if (e.target.value.trim()) change((t) => { t.title = e.target.value; }); } });
  const details = h('textarea', { rows: '4', value: t0.details, oninput: (e) => change((t) => { t.details = e.target.value; }) });
  const due = h('input', { type: 'date', value: t0.due, onchange: (e) => change((t) => { t.due = e.target.value; }) });
  const listSel = h('select', {
    onchange: (e) => store.update((d) => {
      const v = e.target.value;
      const order = nextOrder(d.tasks.filter((x) => x.listId === v));
      d.tasks.forEach((x) => { if (x.id === id) { x.listId = v; x.order = order; } else if (x.parentId === id) x.listId = v; });
    })
  }, store.data.taskLists.map((l) => h('option', { value: l.id, selected: l.id === t0.listId ? true : null, text: l.name })));

  const subBox = h('div', {});
  function drawSubs() {
    subBox.textContent = '';
    if (get().parentId) return;
    const subs = sortTasks(store.data.tasks.filter((x) => x.parentId === id), 'order');
    const input = h('input', { placeholder: '+ Add subtask', 'aria-label': 'Add subtask' });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !input.value.trim()) return;
      e.preventDefault();
      const v = input.value.trim();
      store.update((d) => { const p = d.tasks.find((x) => x.id === id); d.tasks.push({ id: uid(), listId: p.listId, parentId: id, title: v, details: '', due: '', starred: false, done: false, doneAt: null, order: nextOrder(d.tasks.filter((x) => x.parentId === id)) }); });
      drawSubs();
      subBox.querySelector('input:last-of-type')?.focus();
    });
    subBox.append(h('h3', { class: 'section-title', text: 'Subtasks' }),
      h('ul', { class: 'check-list' }, subs.map((sub) => h('li', { class: 'check-item' + (sub.done ? ' done' : '') },
        h('input', { type: 'checkbox', checked: sub.done, 'aria-label': 'Done: ' + sub.title, onchange: () => { toggleDone(ctx, sub.id); drawSubs(); } }),
        h('input', { class: 'item-text', value: sub.title, 'aria-label': 'Subtask', oninput: (e) => store.update((d) => { d.tasks.find((x) => x.id === sub.id).title = e.target.value; }) }),
        iconButton('close', 'Delete subtask', () => { store.update((d) => { d.tasks = d.tasks.filter((x) => x.id !== sub.id); }); drawSubs(); })))),
      input);
  }

  const body = h('div', {}, field('Title', title), field('Details', details),
    h('div', { class: 'row two' }, field('Due date', due), t0.parentId ? '' : field('List', listSel)),
    subBox);

  openDialog({
    title: 'Edit task', body,
    actions: [
      {
        label: 'Delete', kind: 'danger', onClick: () => {
          const snapshot = store.data.tasks.filter((x) => x.id === id || x.parentId === id);
          store.update((d) => { d.tasks = d.tasks.filter((x) => x.id !== id && x.parentId !== id); });
          toast('Task deleted.', { label: 'Undo', run: () => store.update((d) => { d.tasks.push(...snapshot); }) });
        }
      },
      { label: 'Done', kind: 'primary', onClick: () => {} }
    ]
  });
  drawSubs();
}

import { h, icon, iconButton, openDialog, confirmDialog, toast } from '../dom.js';
import { filterNotes, allLabels, isEmptyNote, uid, NOTE_COLORS, TRASH_DAYS } from '../core.js';

const ui = { view: 'notes', label: '', query: '' };
const COLOR_NAMES = { default: 'No colour', red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', grey: 'Grey' };

export function renderNotes(root, ctx) {
  const { store } = ctx;
  const data = store.data;
  const labels = allLabels(data.notes);
  if (ui.label && !labels.includes(ui.label)) ui.label = '';
  const list = filterNotes(data.notes, ui);
  const layout = data.settings.noteLayout;

  const search = h('input', {
    id: 'note-search', type: 'search', placeholder: 'Search notes', 'aria-label': 'Search notes', value: ui.query,
    oninput: (e) => { ui.query = e.target.value; ctx.rerender(); }
  });

  const chip = (text, active, onClick, iconName) => h('button', { type: 'button', class: 'chip' + (active ? ' active' : ''), 'aria-pressed': String(active), onclick: onClick }, iconName ? icon(iconName) : '', text);
  const filters = h('div', { class: 'chips', role: 'toolbar', 'aria-label': 'Note filters' },
    chip('Notes', ui.view === 'notes' && !ui.label, () => { ui.view = 'notes'; ui.label = ''; ctx.rerender(); }, 'notes'),
    labels.map((l) => chip(l, ui.view === 'notes' && ui.label === l, () => { ui.view = 'notes'; ui.label = l; ctx.rerender(); }, 'label')),
    chip('Archive', ui.view === 'archive', () => { ui.view = 'archive'; ui.label = ''; ctx.rerender(); }, 'archive'),
    chip('Trash', ui.view === 'trash', () => { ui.view = 'trash'; ui.label = ''; ctx.rerender(); }, 'trash')
  );

  const toolbar = h('div', { class: 'toolbar' },
    h('div', { class: 'search' }, icon('search'), search),
    iconButton(layout === 'grid' ? 'list' : 'grid', layout === 'grid' ? 'Show as list' : 'Show as grid', () => store.update((d) => { d.settings.noteLayout = layout === 'grid' ? 'list' : 'grid'; }))
  );

  const composer = ui.view === 'notes' ? h('div', { class: 'composer' },
    h('button', { type: 'button', class: 'composer-main', onclick: () => newNote(ctx, false) }, 'Take a note…'),
    iconButton('checklist', 'New checklist', () => newNote(ctx, true))
  ) : null;

  const pinned = ui.view === 'notes' ? list.filter((n) => n.pinned) : [];
  const others = ui.view === 'notes' ? list.filter((n) => !n.pinned) : list;
  const section = (title, notes) => notes.length ? h('section', {},
    title ? h('h3', { class: 'section-title', text: title }) : '',
    h('div', { class: 'note-' + layout }, notes.map((n) => noteCard(n, ctx)))) : null;

  let empty = null;
  if (!list.length) {
    const msg = ui.query ? 'No notes match "' + ui.query + '".'
      : ui.view === 'archive' ? 'Archived notes appear here.'
        : ui.view === 'trash' ? 'Trash is empty.'
          : ui.label ? 'No notes with this label yet.' : 'Notes you add appear here.';
    empty = h('div', { class: 'empty' }, icon(ui.view === 'trash' ? 'trash' : ui.view === 'archive' ? 'archive' : 'notes', 'big'), h('p', { text: msg }));
  }

  const trashBar = ui.view === 'trash' && list.length ? h('div', { class: 'banner' },
    h('span', { text: 'Notes in Trash are deleted after ' + TRASH_DAYS + ' days.' }),
    h('button', {
      type: 'button', class: 'link danger', text: 'Empty Trash', onclick: async () => {
        if (await confirmDialog('Delete every note in Trash forever?', 'Empty Trash')) store.update((d) => { d.notes = d.notes.filter((n) => !n.trashedAt); });
      }
    })) : null;

  root.append(toolbar, filters, composer || '', trashBar || '',
    pinned.length ? section('Pinned', pinned) : '', section(pinned.length ? 'Others' : '', others) || '', empty || '');
}

function noteCard(note, ctx) {
  const items = note.items || null;
  const preview = items
    ? h('ul', { class: 'mini-list' }, items.filter((i) => !i.done).slice(0, 8).map((i) => h('li', {}, h('span', { class: 'box' }), i.text)),
      items.some((i) => i.done) ? h('li', { class: 'muted', text: '+ ' + items.filter((i) => i.done).length + ' done' }) : '')
    : h('p', { class: 'note-body', text: (note.body || '').slice(0, 600) });
  const card = h('article', {
    class: 'note-card color-' + (note.color || 'default'), tabindex: '0', role: 'button',
    'aria-label': 'Open note ' + (note.title || (note.body || '').slice(0, 40) || 'untitled'),
    onclick: () => editNote(note.id, ctx),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editNote(note.id, ctx); } }
  },
  note.title ? h('h4', { text: note.title }) : '',
  preview,
  note.remindAt || (note.labels || []).length ? h('div', { class: 'tags' },
    note.remindAt ? h('span', { class: 'tag' + (note.reminded ? ' muted' : '') }, icon('bell'), new Date(note.remindAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })) : '',
    (note.labels || []).map((l) => h('span', { class: 'tag', text: l }))) : '');
  if (!note.trashedAt && !note.archived) {
    const pin = iconButton('pin', note.pinned ? 'Unpin' : 'Pin', (e) => {
      e.stopPropagation();
      ctx.store.update((d) => { const n = d.notes.find((x) => x.id === note.id); n.pinned = !n.pinned; });
    }, { class: 'card-pin', pressed: note.pinned });
    card.appendChild(pin);
  }
  return card;
}

function newNote(ctx, checklist) {
  const now = Date.now();
  const note = { id: uid(), title: '', body: '', color: 'default', pinned: false, archived: false, trashedAt: null, labels: ui.label ? [ui.label] : [], items: checklist ? [] : null, remindAt: null, reminded: false, createdAt: now, updatedAt: now };
  ctx.store.update((d) => { d.notes.push(note); });
  editNote(note.id, ctx, true);
}

export function editNote(id, ctx, isNew = false) {
  const { store } = ctx;
  const get = () => store.data.notes.find((n) => n.id === id);
  if (!get()) return;
  const change = (fn) => store.update((d) => { const n = d.notes.find((x) => x.id === id); if (n) { fn(n); n.updatedAt = Date.now(); } });
  const inTrash = !!get().trashedAt;

  const title = h('input', { class: 'note-title-input', placeholder: 'Title', 'aria-label': 'Title', value: get().title, oninput: (e) => change((n) => { n.title = e.target.value; }), disabled: inTrash });
  const content = h('div', { class: 'note-content' });
  const labelsBox = h('div', { class: 'tags' });
  const remindBox = h('div', {});

  function drawContent() {
    content.textContent = '';
    const n = get();
    if (!n.items) {
      const body = h('textarea', { class: 'note-body-input', placeholder: 'Note', 'aria-label': 'Note', rows: '8', value: n.body, oninput: (e) => change((x) => { x.body = e.target.value; }), disabled: inTrash });
      content.append(body);
      return;
    }
    const row = (item) => h('li', { class: 'check-item' + (item.done ? ' done' : '') },
      h('input', { type: 'checkbox', checked: item.done, 'aria-label': 'Done: ' + item.text, disabled: inTrash, onchange: () => { change((x) => { x.items.find((i) => i.id === item.id).done = !item.done; }); drawContent(); } }),
      h('input', { class: 'item-text', value: item.text, 'aria-label': 'Item', disabled: inTrash, oninput: (e) => change((x) => { x.items.find((i) => i.id === item.id).text = e.target.value; }),
        onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); content.querySelector('.add-item').focus(); } } }),
      inTrash ? '' : iconButton('close', 'Remove item', () => { change((x) => { x.items = x.items.filter((i) => i.id !== item.id); }); drawContent(); })
    );
    const open = n.items.filter((i) => !i.done);
    const done = n.items.filter((i) => i.done);
    const add = h('input', {
      class: 'add-item', placeholder: '+ List item', 'aria-label': 'Add list item', disabled: inTrash,
      onkeydown: (e) => {
        if (e.key !== 'Enter' || !e.target.value.trim()) return;
        e.preventDefault();
        const text = e.target.value.trim();
        change((x) => { x.items.push({ id: uid(), text, done: false }); });
        drawContent();
        content.querySelector('.add-item').focus();
      }
    });
    content.append(h('ul', { class: 'check-list' }, open.map(row)), add,
      done.length ? h('details', { class: 'done-items', open: true }, h('summary', { text: done.length + ' ticked' }), h('ul', { class: 'check-list' }, done.map(row))) : '');
  }

  function drawLabels() {
    labelsBox.textContent = '';
    (get().labels || []).forEach((l) => labelsBox.appendChild(h('span', { class: 'tag' }, l,
      inTrash ? '' : h('button', { type: 'button', class: 'tag-x', 'aria-label': 'Remove label ' + l, text: '×', onclick: () => { change((n) => { n.labels = n.labels.filter((x) => x !== l); }); drawLabels(); } }))));
  }

  function drawReminder() {
    remindBox.textContent = '';
    const n = get();
    if (!n.remindAt) return;
    remindBox.appendChild(h('p', { class: 'tag' + (n.reminded ? ' muted' : '') }, icon('bell'),
      (n.reminded ? 'Reminded ' : 'Reminder: ') + new Date(n.remindAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }),
      h('button', { type: 'button', class: 'tag-x', 'aria-label': 'Remove reminder', text: '×', onclick: () => { change((x) => { x.remindAt = null; x.reminded = false; }); drawReminder(); } })));
  }

  const panel = h('div', { class: 'note-panel', hidden: true });
  function showPanel(kind) {
    panel.textContent = '';
    if (panel.dataset.kind === kind && !panel.hidden) { panel.hidden = true; return; }
    panel.dataset.kind = kind;
    panel.hidden = false;
    if (kind === 'color') {
      panel.append(h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Note colour' }, NOTE_COLORS.map((c) =>
        h('button', { type: 'button', role: 'radio', class: 'swatch color-' + c, 'aria-label': COLOR_NAMES[c], title: COLOR_NAMES[c], 'aria-checked': String(get().color === c),
          onclick: () => { change((n) => { n.color = c; }); dlg.el.className = 'dialog note-dialog color-' + c; showPanel('color'); showPanel('color'); } }))));
    } else if (kind === 'label') {
      const listId = 'labels-' + id;
      const input = h('input', { list: listId, placeholder: 'Label name', 'aria-label': 'Add label', maxlength: '50' });
      const add = () => {
        const v = input.value.trim();
        if (!v) return;
        change((n) => { if (!n.labels.includes(v)) n.labels.push(v); });
        input.value = '';
        drawLabels();
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      panel.append(h('div', { class: 'inline-form' }, input, h('button', { type: 'button', text: 'Add', onclick: add })),
        h('datalist', { id: listId }, allLabels(store.data.notes).map((l) => h('option', { value: l }))));
      input.focus();
    } else if (kind === 'remind') {
      const soon = new Date(Date.now() + 3600e3);
      soon.setMinutes(0, 0, 0);
      const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      const input = h('input', { type: 'datetime-local', value: local(get().remindAt ? new Date(get().remindAt) : soon), 'aria-label': 'Reminder date and time' });
      panel.append(h('div', { class: 'inline-form' }, input, h('button', {
        type: 'button', text: 'Set reminder', onclick: () => {
          const t = new Date(input.value).getTime();
          if (!isFinite(t)) return toast('Choose a date and time.');
          change((n) => { n.remindAt = t; n.reminded = false; });
          ctx.askNotify();
          panel.hidden = true;
          drawReminder();
        }
      })), h('p', { class: 'hint', text: 'Reminders show while Daybook is open in a tab or installed and running.' }));
    }
  }

  const n0 = get();
  const tools = inTrash
    ? [
      h('button', { type: 'button', onclick: () => { change((n) => { n.trashedAt = null; }); toast('Note restored.'); dlg.close(); } }, icon('restore'), 'Restore'),
      h('button', { type: 'button', class: 'danger', onclick: async () => { if (await confirmDialog('Delete this note forever?')) { store.update((d) => { d.notes = d.notes.filter((x) => x.id !== id); }); dlg.close(); } } }, icon('trash'), 'Delete forever')
    ]
    : [
      iconButton('palette', 'Colour', () => showPanel('color')),
      iconButton('label', 'Labels', () => showPanel('label')),
      iconButton('bell', 'Reminder', () => showPanel('remind')),
      iconButton('checklist', n0.items ? 'Show as text' : 'Show tick boxes', () => {
        change((n) => {
          if (n.items) { n.body = n.items.map((i) => (i.done ? '[x] ' : '') + i.text).join('\n'); n.items = null; }
          else { n.items = (n.body || '').split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ id: uid(), text: t.replace(/^\[x\]\s*/i, ''), done: /^\[x\]/i.test(t) })); n.body = ''; }
        });
        drawContent();
      }),
      iconButton('pin', 'Pin', (e) => { change((n) => { n.pinned = !n.pinned; }); e.currentTarget.setAttribute('aria-pressed', String(get().pinned)); }, { pressed: n0.pinned }),
      iconButton(n0.archived ? 'unarchive' : 'archive', n0.archived ? 'Unarchive' : 'Archive', () => {
        const was = get().archived;
        change((n) => { n.archived = !was; n.pinned = false; });
        toast(was ? 'Note unarchived.' : 'Note archived.', { label: 'Undo', run: () => change((n) => { n.archived = was; }) });
        dlg.close();
      }),
      iconButton('trash', 'Delete', () => {
        change((n) => { n.trashedAt = Date.now(); n.pinned = false; });
        toast('Note moved to Trash.', { label: 'Undo', run: () => change((n) => { n.trashedAt = null; }) });
        dlg.close();
      })
    ];

  const body = h('div', {}, title, content, remindBox, labelsBox, panel,
    h('div', { class: 'note-tools' }, tools,
      h('span', { class: 'hint edited', text: inTrash ? 'In Trash' : 'Edited ' + new Date(n0.updatedAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) })));

  const dlg = openDialog({
    title: isNew ? (n0.items ? 'New checklist' : 'New note') : 'Edit note',
    body,
    className: 'note-dialog color-' + (n0.color || 'default'),
    onClose: () => {
      const n = get();
      if (n && isEmptyNote(n) && !n.trashedAt) {
        store.update((d) => { d.notes = d.notes.filter((x) => x.id !== id); });
        if (!isNew) toast('Empty note discarded.');
      }
    }
  });
  drawContent();
  drawLabels();
  drawReminder();
  (isNew && n0.items ? content.querySelector('.add-item') : isNew ? content.querySelector('textarea') : null)?.focus();
}


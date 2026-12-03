/* Small DOM helpers. User text is only ever set with textContent / value, never innerHTML. */

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

/* Simple line icons drawn for Daybook (24 x 24, stroke-based). */
const ICONS = {
  notes: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h5',
  tasks: 'M4 6l2 2 4-4 M13 7h7 M4 13l2 2 4-4 M13 14h7 M5 19h2 M13 20h7',
  calendar: 'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M14 14h2 M8 17h2',
  clock: 'M12 3a9 9 0 1 0 0.01 0z M12 7v5l3 2',
  plus: 'M12 5v14 M5 12h14',
  pin: 'M9 3h6 M10 3v6l-3 4h10l-3-4V3 M12 13v8',
  archive: 'M3 5h18v4H3z M5 9v11h14V9 M10 13h4',
  unarchive: 'M3 5h18v4H3z M5 9v11h14V9 M12 18v-6 M9.5 14.5L12 12l2.5 2.5',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6 M14 11v6',
  restore: 'M4 12a8 8 0 1 0 2.3-5.6 M4 4v4h4',
  palette: 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z M7.5 11h.01 M10 7h.01 M14.5 7h.01 M17 11h.01',
  label: 'M3 12V4h8l10 10-8 8z M7.5 8h.01',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 21h4',
  search: 'M10.5 4a6.5 6.5 0 1 0 0.01 0z M15.5 15.5L20 20',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  close: 'M6 6l12 12 M18 6L6 18',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  settings: 'M12 9a3 3 0 1 0 0.01 0z M12 2v3 M12 19v3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M2 12h3 M19 12h3 M4.9 19.1L7 17 M17 7l2.1-2.1',
  grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  list: 'M4 5h16v5H4z M4 14h16v5H4z',
  check: 'M5 12l4 4 10-10',
  checklist: 'M4 6l1.5 1.5L8 5 M11 6h9 M4 12l1.5 1.5L8 11 M11 12h9 M4 18h4 M11 18h9',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h3v16H7z M14 4h3v16h-3z',
  reset: 'M4 12a8 8 0 1 0 2.3-5.6 M4 4v4h4',
  flag: 'M5 21V4 M5 4h11l-2 4 2 4H5',
  edit: 'M4 20h4L19 9l-4-4L4 16z M13 7l4 4',
  more: 'M12 5h.01 M12 12h.01 M12 19h.01',
  download: 'M12 4v11 M7 10l5 5 5-5 M4 20h16',
  upload: 'M12 16V5 M7 10l5-5 5 5 M4 20h16',
  globe: 'M12 3a9 9 0 1 0 0.01 0z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
  timer: 'M12 7a7 7 0 1 0 0.01 0z M12 10v4 M10 2h4 M18 5l1.5-1.5',
  stopwatch: 'M12 8a6.5 6.5 0 1 0 0.01 0z M12 11v3 M10 3h4 M12 3v2',
  alarm: 'M12 7a7 7 0 1 0 0.01 0z M12 10v4l2 1 M4 4L2 6 M20 4l2 2',
  location: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M12 7.5a2.5 2.5 0 1 0 0.01 0z',
  repeat: 'M4 9h13l-3-3 M20 15H7l3 3'
};

export function icon(name, extraClass) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name] || ICONS.more);
  svg.appendChild(path);
  return svg;
}

/* Icon-only button with an accessible name. */
export function iconButton(name, label, onClick, props = {}) {
  return h('button', { type: 'button', class: 'icon-btn ' + (props.class || ''), 'aria-label': label, title: label, onclick: onClick, 'aria-pressed': props.pressed == null ? null : String(!!props.pressed) }, icon(name));
}

let toastTimer = null;
export function toast(message, action) {
  const box = document.getElementById('toast');
  box.textContent = '';
  box.appendChild(h('span', { text: message }));
  if (action) {
    box.appendChild(h('button', { type: 'button', class: 'link', text: action.label, onclick: () => { action.run(); box.hidden = true; } }));
  }
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, action ? 6000 : 3000);
}

/* Modal dialog using the native <dialog> element (focus trap, Esc to close). */
export function openDialog({ title, body, actions = [], onClose, className = '' }) {
  const dlg = h('dialog', { class: 'dialog ' + className, 'aria-label': title });
  const closeBtn = iconButton('close', 'Close', () => dlg.close());
  const footer = actions.length ? h('div', { class: 'dialog-actions' }, actions.map((a) =>
    h('button', { type: 'button', class: a.kind || '', text: a.label, onclick: () => { if (a.onClick() !== false) dlg.close(); } }))) : null;
  dlg.append(h('header', { class: 'dialog-head' }, h('h2', { text: title }), closeBtn), h('div', { class: 'dialog-body' }, body), footer || '');
  dlg.addEventListener('close', () => { if (onClose) onClose(); dlg.remove(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // click on backdrop
  document.body.appendChild(dlg);
  dlg.showModal();
  return { el: dlg, close: () => dlg.close() };
}

export function confirmDialog(message, okLabel = 'Delete') {
  return new Promise((resolve) => {
    let result = false;
    openDialog({
      title: 'Are you sure?',
      body: h('p', { text: message }),
      actions: [
        { label: 'Cancel', onClick: () => { result = false; } },
        { label: okLabel, kind: 'danger', onClick: () => { result = true; } }
      ],
      onClose: () => resolve(result),
      className: 'small'
    });
  });
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function field(labelText, input, hint) {
  if (!input.id) input.id = 'f-' + Math.random().toString(36).slice(2, 9);
  return h('div', { class: 'field' }, h('label', { for: input.id }, labelText, hint ? h('span', { class: 'hint', text: hint }) : ''), input);
}

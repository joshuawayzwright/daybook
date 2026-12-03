/* Saves Daybook data in this browser (localStorage) and keeps open tabs in sync. */
import { defaultData, importData, exportData, purgeTrash } from './core.js';

const KEY = 'daybook:v1';
const listeners = new Set();
let data = load();
let saveError = '';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultData();
    const res = importData(raw);
    if (!res.ok) return defaultData();
    const parsed = JSON.parse(raw);
    // Clock state is not part of backups; keep it across reloads.
    res.data.timer = parsed.timer || null;
    res.data.stopwatch = parsed.stopwatch || null;
    return res.data;
  } catch (e) {
    return defaultData();
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(exportData(data, new Date().toISOString())), timer: data.timer || null, stopwatch: data.stopwatch || null }));
    saveError = '';
  } catch (e) {
    saveError = 'Couldn\'t save: this browser\'s storage is full or blocked. Export a backup now.';
  }
}

function emit() { listeners.forEach((fn) => fn(data)); }

export const store = {
  get data() { return data; },
  get saveError() { return saveError; },
  update(mutate) {
    mutate(data);
    persist();
    emit();
  },
  replace(next) {
    data = next;
    persist();
    emit();
  },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  purge() {
    const before = data.notes.length;
    data.notes = purgeTrash(data.notes, Date.now());
    if (data.notes.length !== before) persist();
  }
};

/* Another tab changed the data: reload it. */
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  data = load();
  emit();
});

/* Ask the browser not to clear our storage under pressure (no prompt in most browsers). */
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then((p) => { if (!p) navigator.storage.persist(); }).catch(() => {});
}

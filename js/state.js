// Zustand der App im Speicher + Speichern in IndexedDB.

import * as db from './db.js';
import { DEFAULT_SETTINGS, buildCtx } from './model.js';
import { todayISO } from './format.js';
import { normName, DEFAULT_INCREMENT } from './progress.js';

export const S = {
  settings: { ...DEFAULT_SETTINGS },
  habits: [],
  days: [],
  workouts: [],
  sessions: [],
  weights: [],
  weeks: [],
  exinfo: [], // Maschinen-Einstellungen und Gewichtsschritt pro Übung
  draft: null, // laufendes Training
  tab: 'heute',
  heuteDate: null, // ausgewählter Tag im Heute-Tab (null = heute)
  showSabbath: false,
  weightRange: '1m',
  weekStart: null, // ausgewählte Woche im Woche-Tab (null = diese Woche)
  loaded: false,
};

export const hooks = { render: () => {} };

export function rerender() {
  hooks.render();
}

export function today() {
  return todayISO();
}

export async function load() {
  const [settings, habits, days, workouts, sessions, weights, weeks, exinfo] = await Promise.all([
    db.loadSettings(), db.getAll('habits'), db.getAll('days'), db.getAll('workouts'), db.getAll('sessions'), db.getAll('weights'), db.getAll('weeks'), db.getAll('exinfo'),
  ]);
  S.draft = settings.draft || null;
  delete settings.draft;
  S.settings = { ...DEFAULT_SETTINGS, ...settings };
  Object.assign(S, { habits, days, workouts, sessions, weights, weeks, exinfo });
  S.loaded = true;
}

export function data() {
  return { settings: S.settings, habits: S.habits, days: S.days, workouts: S.workouts, sessions: S.sessions, weights: S.weights, weeks: S.weeks };
}

export function ctx() {
  return buildCtx(data());
}

export function isSetUp() {
  return !!S.settings.startDate;
}

// ---------- Speichern ----------

const KEY = { days: 'date', weights: 'date', weeks: 'week', exinfo: 'key' };

function upsertLocal(store, value) {
  const k = KEY[store] || 'id';
  const arr = S[store];
  const i = arr.findIndex((x) => x[k] === value[k]);
  if (i >= 0) arr[i] = value; else arr.push(value);
}

export async function save(store, value) {
  await db.put(store, value);
  upsertLocal(store, value);
}

export async function remove(store, key) {
  await db.del(store, key);
  const k = KEY[store] || 'id';
  S[store] = S[store].filter((x) => x[k] !== key);
}

export async function saveSettings(patch) {
  for (const [k, v] of Object.entries(patch)) {
    await db.saveSetting(k, v);
    S.settings[k] = v;
  }
}

export async function saveDraft(draft) {
  S.draft = draft;
  await db.saveSetting('draft', draft);
}

// Tag holen (oder leeren Tag erzeugen, noch nicht gespeichert)
export function getDay(date) {
  const d = S.days.find((x) => x.date === date);
  if (d) return JSON.parse(JSON.stringify(d));
  return { date, checks: {}, tasks: [], events: [], closed: false, note: '' };
}

export async function saveDay(day) {
  day.updatedAt = new Date().toISOString();
  await save('days', day);
}

// ---------- Übungs-Infos (Maschinen-Einstellungen, Gewichtsschritt) ----------


export function exInfo(name) {
  const key = normName(name);
  return S.exinfo.find((x) => x.key === key) || { key, name, settings: '', increment: DEFAULT_INCREMENT };
}

export async function saveExInfo(name, patch) {
  const cur = exInfo(name);
  await save('exinfo', { ...cur, name: cur.name || name, ...patch, updatedAt: new Date().toISOString() });
}

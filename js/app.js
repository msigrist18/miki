// Miki – deine App für jeden Tag. Alles läuft lokal im Browser, Daten liegen in IndexedDB.

import { S, hooks, load, today, saveSettings, save } from './state.js';
import { $, ICON, closeSheet, toast } from './ui.js';
import { defaultHabits } from './model.js';
import { PLAN_VERSION, defaultWorkouts } from './plan.js';
import { esc } from './format.js';
import * as heute from './views/heute.js';
import * as training from './views/training.js';
import * as gewicht from './views/gewicht.js';
import * as woche from './views/woche.js';

const view = $('#view');
const top = $('#top');
const tabbar = $('#tabbar');

const TABS = [
  ['heute', 'Heute', ICON.sun, heute],
  ['training', 'Training', ICON.dumbbell, training],
  ['gewicht', 'Gewicht', ICON.scale, gewicht],
  ['woche', 'Woche', ICON.week, woche],
];

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

// ---------- Darstellung ----------

function renderWelcome() {
  const installHint = isIOS && !isStandalone()
    ? `<div class="notice warn"><div class="body"><strong>Zuerst auf den Home-Bildschirm</strong>Safari → Teilen → «Zum Home-Bildschirm». Dann die App von dort öffnen, sonst bleiben die Daten nicht.</div></div>` : '';
  return `<div class="welcome">
    <div class="logo">${ICON.check}</div>
    <h1>Hi ${esc(S.settings.name)}.</h1>
    <p>Deine App für jeden Tag. Alle Daten bleiben auf diesem iPhone.</p>
    <ul class="rules">
      <li><b>Mini zählt.</b> An schlechten Tagen klein, aber nie null.</li>
      <li><b>Nie zweimal hintereinander.</b> Einmal auslassen passiert.</li>
      <li><b>70 % ist eine gute Woche.</b> Perfekt ist nicht das Ziel.</li>
      <li><b>Sonntag ist Sabbat.</b> Da will die App nichts von dir.</li>
    </ul>
    ${installHint}
    <button type="button" class="btn block" data-act="start">Los geht's</button>
    <button type="button" class="btn ghost block" data-act="restore">Backup laden</button>
  </div>`;
}

function render() {
  if (!S.loaded) return;
  if (!S.settings.startDate) {
    tabbar.hidden = true;
    top.innerHTML = '';
    view.innerHTML = renderWelcome();
    return;
  }
  tabbar.hidden = false;
  tabbar.innerHTML = TABS.map(([id, label, icon]) => `<button type="button" class="${S.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${icon}<span>${label}</span></button>`).join('');
  const mod = (TABS.find((x) => x[0] === S.tab) || TABS[0])[3];
  const { head, body } = mod.render();
  top.innerHTML = head;
  view.innerHTML = body;
}

hooks.render = render;

// ---------- Ereignisse ----------

const ACTIONS = {
  ...heute.actions,
  ...training.actions,
  ...gewicht.actions,
  ...woche.actions,
  'tab': (el) => { S.tab = el.dataset.tab; if (S.tab === 'heute') { S.heuteDate = null; S.showSabbath = false; } render(); window.scrollTo(0, 0); },
  'goto': (el) => { S.tab = el.dataset.tab; render(); window.scrollTo(0, 0); },
  'sheet-close': () => closeSheet(),
  'sheet-bg': (el, e) => { if (e.target === el) closeSheet(); },
  'start': async () => {
    const t = today();
    await saveSettings({ startDate: t, createdAt: new Date().toISOString() });
    for (const h of defaultHabits(t)) await save('habits', h);
    await seedPlan();
    requestPersist();
    render();
    toast('Startwerte gesetzt. Passe sie unter Woche → Routine an.', null, null, 5000);
  },
};

const FORMS = { ...heute.forms, ...training.forms, ...gewicht.forms, ...woche.forms };
const CHANGES = { ...woche.changes };
const INPUTS = { ...training.inputs };

function guard(fn) {
  return Promise.resolve().then(fn).catch((e) => {
    console.error(e);
    toast('Fehler: ' + (e.message || e));
  });
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  // Klick auf den dunklen Hintergrund schliesst ein Sheet, Klicks im Sheet nicht
  if (el.dataset.act === 'sheet-bg' && e.target !== el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'BUTTON' || el.tagName === 'A') e.preventDefault();
  guard(() => fn(el, e));
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fn = FORMS[form.dataset.form];
  if (fn) guard(() => fn(form, e));
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && CHANGES[el.dataset.change]) guard(() => CHANGES[el.dataset.change](el, e));
  const inp = e.target.closest('[data-input]');
  if (inp && inp.type === 'checkbox' && INPUTS[inp.dataset.input]) INPUTS[inp.dataset.input](inp, e);
});

document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (el && INPUTS[el.dataset.input]) INPUTS[el.dataset.input](el, e);
});

// Neu zeichnen, wenn die App nach Stunden wieder geöffnet wird (neuer Tag)
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && today() !== lastDay) {
    lastDay = today();
    S.heuteDate = null;
    render();
  }
});

// ---------- Start ----------

// Trainingsplan einmal laden (auch für bestehende Daten aus v1). Danach ist alles änderbar.
async function seedPlan() {
  if (S.settings.planVersion === PLAN_VERSION) return false;
  for (const w of defaultWorkouts()) {
    if (!S.workouts.some((x) => x.id === w.id)) await save('workouts', w);
  }
  await saveSettings({ planVersion: PLAN_VERSION, planSince: S.settings.planSince || today() });
  return true;
}

function requestPersist() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!ok) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => reg.update && reg.update()).catch((e) => console.warn('SW', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) toast('Neue Version ist da.', 'Neu laden', () => location.reload(), 8000);
  });
}

async function init() {
  try {
    await load();
    let seeded = false;
    if (S.settings.startDate) {
      requestPersist();
      seeded = await seedPlan();
    }
    render();
    if (seeded) toast('Dein Trainingsplan ist geladen: Lower, Upper 1, Upper 2.', null, null, 5000);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty">Die Daten konnten nicht geladen werden.<br><span class="small">${esc(e.message || String(e))}</span></div>`;
  }
  registerSW();
}

window.__miki = { S, load, render }; // für Tests
init();

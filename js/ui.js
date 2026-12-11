// Kleine Oberflächen-Bausteine: Toast, Sheets, Rückfragen, Icons, Wochenleiste.

import { esc, WD_SHORT, weekDays, todayISO } from './format.js';
import { dayRing, sessionsInWeek } from './model.js';

export const $ = (sel, root = document) => root.querySelector(sel);

// ---------- Icons ----------

const svg = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${p}</svg>`;
export const ICON = {
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  dumbbell: svg('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'),
  scale: svg('<path d="M4 18l5-6 4 3 7-8"/><path d="M15 7h5v5"/>'),
  week: svg('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  check: svg('<path d="M5 12.5l4.2 4.2L19 7"/>', 'stroke-width="2.6"'),
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z" fill="currentColor"/></svg>',
  starO: svg('<path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  dots: svg('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
  up: svg('<path d="M6 15l6-6 6 6"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
};

// ---------- Toast ----------

let toastTimer = null;

export function toast(msg, actionLabel = null, action = null, ms = 3200) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button type="button">${esc(actionLabel)}</button>` : ''}`;
  if (actionLabel) el.querySelector('button').onclick = () => { el.classList.remove('show'); action(); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), actionLabel ? ms + 2500 : ms);
}

export function hideToast() {
  $('#toast').classList.remove('show');
}

// ---------- Sheets ----------

export const SH = { current: null };

export function openSheet(html, ctx = {}, { full = false } = {}) {
  closeSheet(true);
  hideToast();
  SH.current = { ...ctx };
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-overlay" data-act="sheet-bg"><div class="sheet${full ? ' full' : ''}" role="dialog" aria-modal="true"><div class="sheet-handle"></div><div class="sheet-body">${html}</div></div></div>`;
  document.body.classList.add('noscroll');
  return $('.sheet', root);
}

export function setSheetBody(html) {
  const b = $('#sheet-root .sheet-body');
  if (b) b.innerHTML = html;
}

export function closeSheet(silent = false) {
  const cur = SH.current;
  SH.current = null;
  $('#sheet-root').innerHTML = '';
  document.body.classList.remove('noscroll');
  if (cur && cur.onClose && !silent) cur.onClose();
}

export function sheetHead(title, sub = '') {
  return `<div class="sheet-head"><div><h2>${esc(title)}</h2>${sub ? `<div class="sheet-sub">${sub}</div>` : ''}</div><button type="button" class="close" data-act="sheet-close" aria-label="Schliessen">${ICON.x}</button></div>`;
}

function overlay(innerHtml) {
  hideToast();
  const box = document.createElement('div');
  box.className = 'sheet-overlay top';
  box.innerHTML = innerHtml;
  document.body.appendChild(box);
  return box;
}

export function ask(title, text, okLabel = 'OK', danger = false) {
  return new Promise((resolve) => {
    const box = overlay(`<div class="sheet"><div class="sheet-handle"></div><h2 class="ask-title">${esc(title)}</h2><p class="muted ask-text">${text}</p>
      <div class="btnrow"><button class="btn secondary" data-r="0">Abbrechen</button><button class="btn ${danger ? 'danger' : ''}" data-r="1">${esc(okLabel)}</button></div></div>`);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b || e.target === box) {
        e.stopPropagation();
        box.remove();
        resolve(b ? b.dataset.r === '1' : false);
      }
    });
  });
}

export function askPassword(title, text, { confirm = false, okLabel = 'Weiter' } = {}) {
  return new Promise((resolve) => {
    const box = overlay(`<form class="sheet" autocomplete="on"><div class="sheet-handle"></div>
      <h2 class="ask-title">${esc(title)}</h2><p class="muted small ask-text">${text}</p>
      <input type="text" name="username" autocomplete="username" value="Miki-Backup" hidden readonly>
      <label class="field"><span>Passwort</span><input class="input" type="password" name="pw" autocomplete="${confirm ? 'new-password' : 'current-password'}" required minlength="${confirm ? 8 : 1}"></label>
      ${confirm ? '<label class="field"><span>Passwort wiederholen</span><input class="input" type="password" name="pw2" autocomplete="new-password" required></label>' : ''}
      <p class="small err" data-err></p>
      <div class="btnrow"><button type="button" class="btn secondary" data-r="0">Abbrechen</button><button type="submit" class="btn">${esc(okLabel)}</button></div></form>`);
    const form = box.querySelector('form');
    setTimeout(() => form.pw.focus(), 50);
    const finish = (v) => { box.remove(); resolve(v); };
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-r="0"]') || e.target === box) { e.stopPropagation(); finish(null); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pw = form.pw.value;
      if (confirm) {
        if (pw.length < 8) { form.querySelector('[data-err]').textContent = 'Mindestens 8 Zeichen.'; return; }
        if (pw !== form.pw2.value) { form.querySelector('[data-err]').textContent = 'Die Passwörter stimmen nicht überein.'; return; }
      }
      finish(pw);
    });
  });
}

// ---------- Wochenleiste ----------

// mode 'routine': Kreis zeigt, wie gut der Tag war. mode 'training': gefüllt, wenn trainiert.
export function weekStrip(ctx, ws, { selected = null, mode = 'routine', act = 'day', nav = false } = {}) {
  const today = todayISO();
  const trainedDays = mode === 'training' ? new Set(sessionsInWeek(ctx, ws).map((s) => s.date)) : null;
  const cells = weekDays(ws).map((d, i) => {
    const cls = ['dayc'];
    let state;
    if (mode === 'training') state = trainedDays.has(d) ? 'voll' : d > today ? 'zukunft' : 'leer';
    else state = dayRing(ctx, d, today);
    cls.push('r-' + state);
    if (d === today) cls.push('today');
    if (d === selected) cls.push('sel');
    const num = Number(d.slice(8, 10));
    return `<button type="button" class="${cls.join(' ')}" data-act="${act}" data-date="${d}" aria-label="${WD_SHORT[i]} ${num}">
      <span class="wd">${WD_SHORT[i]}</span><span class="ring">${state === 'voll' ? ICON.check : num}</span></button>`;
  }).join('');
  if (!nav) return `<div class="strip">${cells}</div>`;
  return `<div class="strip-wrap"><button type="button" class="strip-nav" data-act="${act}-week" data-dir="-1" aria-label="Woche zurück">${ICON.left}</button><div class="strip">${cells}</div><button type="button" class="strip-nav" data-act="${act}-week" data-dir="1" aria-label="Woche vor">${ICON.right}</button></div>`;
}

export function bar(part, total, cls = '') {
  const p = total > 0 ? Math.max(0, Math.min(100, (part / total) * 100)) : 0;
  return `<div class="bar ${cls}"><i style="width:${p.toFixed(1)}%"></i></div>`;
}

export function notice({ ico = '', title = '', text = '', actions = '', kind = '' }) {
  return `<div class="notice ${kind}">${ico ? `<div class="ico">${ico}</div>` : ''}<div class="body">${title ? `<strong>${title}</strong>` : ''}${text}${actions ? `<div class="actions">${actions}</div>` : ''}</div></div>`;
}

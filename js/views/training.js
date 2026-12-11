// Tab «Training»: eigene Einheiten, Rotation, 3× pro Woche, Sätze und Gewichte erfassen.

import { S, ctx, today, save, remove, saveDraft, rerender } from '../state.js';
import { ICON, weekStrip, openSheet, closeSheet, setSheetBody, sheetHead, toast, notice, ask, bar, SH, $ } from '../ui.js';
import * as M from '../model.js';
import { esc, fmtDayShort, fmtDate, weekStart, uid, relDays, parseNum, fmtNum, daysBetween } from '../format.js';

// ---------- Ansicht ----------

function workoutCard(w, nextId) {
  const n = (w.exercises || []).length;
  return `<div class="wcard">
    <button type="button" class="wmain" data-act="wk-edit" data-id="${w.id}">
      <span class="wname">${esc(w.name)}${w.id === nextId ? ' <span class="chip accent">Als Nächstes</span>' : ''}</span>
      <span class="wsub">${w.lastDate ? `Zuletzt ${relDays(w.daysAgo)}` : 'Noch nie gemacht'} · ${n} ${n === 1 ? 'Übung' : 'Übungen'}</span>
    </button>
    <button type="button" class="playbtn" data-act="sess-start" data-id="${w.id}" aria-label="${esc(w.name)} starten">${ICON.play}</button>
  </div>`;
}

export function render() {
  const c = ctx();
  const t = today();
  const ws = weekStart(t);
  const goal = Number(c.settings.trainingGoal) || 0;
  const count = M.sessionsInWeek(c, ws).length;
  const ov = M.trainingOverview(c, t);
  const last = M.lastTraining(c, t);
  const head = `<h1>Training</h1>${weekStrip(c, ws, { mode: 'training', act: 'tday' })}`;

  const parts = [];
  if (S.draft && !S.draft.existing) {
    parts.push(notice({ kind: 'info', title: `Laufendes Training: ${esc(S.draft.name)}`, text: 'Deine Eingaben sind gespeichert.',
      actions: '<button type="button" class="btn small" data-act="sess-resume">Fortsetzen</button><button type="button" class="btn small secondary" data-act="sess-discard">Verwerfen</button>' }));
  }
  let lastLine;
  if (!last) lastLine = '<span class="muted">Noch kein Training eingetragen.</span>';
  else {
    const d = daysBetween(last.date, t);
    lastLine = d >= 5
      ? `<span class="warn-text">Letztes Training ${relDays(d)} (${esc(last.name)}). Heute zählt auch ein Mini-Training.</span>`
      : `<span class="muted">Letztes Training ${relDays(d)} (${esc(last.name)})</span>`;
  }
  parts.push(`<section class="card hero">
    <div class="hero-row"><div class="big ${count >= goal ? 'ok' : ''}">${count}<span class="of"> / ${goal}</span></div><div class="hero-label">Trainings<br>diese Woche</div></div>
    ${bar(count, goal, count >= goal ? 'ok' : '')}
    <div class="hero-sub">${lastLine}</div>
  </section>`);

  parts.push('<div class="section-title">Deine Einheiten</div>');
  if (ov.items.length) parts.push(`<div class="wlist">${ov.items.map((w) => workoutCard(w, ov.nextId)).join('')}</div>`);
  else parts.push('<div class="empty">Noch keine Einheiten.<br>Leg deine erste an, z.B. Push, Pull oder Beine.</div>');
  parts.push(`<div class="btnrow"><button type="button" class="btn secondary" data-act="wk-new">${ICON.plus} Einheit</button><button type="button" class="btn secondary" data-act="sess-start" data-id="">Freies Training</button></div>`);

  const hist = [...c.sessions].reverse().slice(0, 20);
  if (hist.length) {
    parts.push('<div class="section-title">Verlauf</div>');
    parts.push(`<div class="list">${hist.map((s) => `<button type="button" class="row" data-act="sess-open" data-id="${s.id}">
      <div class="main"><div class="title">${esc(s.name)}${s.mini ? ' <span class="chip mini">Mini</span>' : ''}</div><div class="sub">${fmtDayShort(s.date)} · ${M.sessionSetCount(s)} Sätze</div></div>
      <span class="chev">${ICON.right}</span></button>`).join('')}</div>`);
  }
  return { head, body: parts.join('') };
}

// ---------- Training erfassen ----------

function newDraft(workoutId, date) {
  const c = ctx();
  const w = workoutId ? c.workouts.find((x) => x.id === workoutId) : null;
  return {
    id: uid('s'),
    workoutId: w ? w.id : null,
    name: w ? w.name : 'Freies Training',
    date: date || today(),
    mini: false,
    note: '',
    startedAt: new Date().toISOString(),
    exercises: (w ? w.exercises : []).map((e) => ({
      name: e.name,
      target: e.sets || e.reps ? `${e.sets || '?'} × ${e.reps || '?'}` : '',
      sets: Array.from({ length: Math.max(1, Number(e.sets) || 3) }, () => ({ kg: '', reps: '' })),
    })),
  };
}

function lastText(c, d, ex) {
  const l = M.lastSets(c, ex.name, d.workoutId, d.id);
  if (!l) return '';
  return `Letztes Mal (${fmtDayShort(l.date)}): ${l.sets.map((s) => `${fmtNum(s.kg)}×${s.reps}`).join(' · ')}`;
}

function sessionHtml(d) {
  const c = ctx();
  const exs = d.exercises.map((ex, ei) => {
    const l = M.lastSets(c, ex.name, d.workoutId, d.id);
    return `<div class="exblock">
      <div class="exhead"><div><div class="exname">${esc(ex.name)}</div>${ex.target ? `<div class="extarget">Ziel ${esc(ex.target)}</div>` : ''}</div>
        <button type="button" class="iconbtn sm" data-act="sess-del-ex" data-ei="${ei}" aria-label="Übung entfernen">${ICON.x}</button></div>
      ${l ? `<div class="exlast">${esc(lastText(c, d, ex))} <button type="button" class="linkbtn inline" data-act="sess-copy-last" data-ei="${ei}">übernehmen</button></div>` : ''}
      <div class="sets">${ex.sets.map((s, si) => `<div class="setrow"><span class="setno">${si + 1}</span>
        <input class="input sm" name="kg_${ei}_${si}" inputmode="decimal" placeholder="${l && l.sets[si] ? fmtNum(l.sets[si].kg) : '–'}" value="${esc(s.kg)}" data-input="sess" aria-label="kg Satz ${si + 1}"><span class="unit">kg</span>
        <span class="times">×</span>
        <input class="input sm" name="reps_${ei}_${si}" inputmode="numeric" placeholder="${l && l.sets[si] ? l.sets[si].reps : '–'}" value="${esc(s.reps)}" data-input="sess" aria-label="Wiederholungen Satz ${si + 1}"><span class="unit">Wdh</span>
        <button type="button" class="iconbtn sm ghost" data-act="sess-del-set" data-ei="${ei}" data-si="${si}" aria-label="Satz entfernen">${ICON.x}</button></div>`).join('')}</div>
      <button type="button" class="linkbtn" data-act="sess-add-set" data-ei="${ei}">${ICON.plus} Satz</button>
    </div>`;
  }).join('');
  return `${sheetHead(d.existing ? 'Training bearbeiten' : d.name, d.existing ? '' : 'Einfach eintragen, was du machst. Leere Sätze zählen nicht.')}
    <form data-form="sess-save" autocomplete="off">
      <div class="grid2">
        <label class="field"><span>Name</span><input class="input" name="name" value="${esc(d.name)}" data-input="sess" maxlength="60"></label>
        <label class="field"><span>Datum</span><input class="input" type="date" name="date" value="${d.date}" max="${today()}" data-input="sess"></label>
      </div>
      <label class="check"><input type="checkbox" name="mini" ${d.mini ? 'checked' : ''} data-input="sess"><span><b>Mini-Training</b><br><span class="muted small">Kurz und leicht. Zählt trotzdem für dein Wochenziel.</span></span></label>
      ${exs || '<p class="muted small">Noch keine Übungen. Füg unten eine hinzu.</p>'}
      <div class="addrow"><input class="input" name="newex" placeholder="Übung hinzufügen" maxlength="60" enterkeyhint="done"><button type="button" class="btn small" data-act="sess-add-ex" aria-label="Übung hinzufügen">${ICON.plus}</button></div>
      <label class="field"><span>Notiz (freiwillig)</span><textarea class="input" name="note" maxlength="280" data-input="sess">${esc(d.note || '')}</textarea></label>
      <button type="submit" class="btn block">Training speichern</button>
      ${d.existing ? '<button type="button" class="btn danger block mt" data-act="sess-delete">Training löschen</button>' : '<button type="button" class="btn ghost block mt" data-act="sess-discard">Verwerfen</button>'}
    </form>`;
}

function readSession(form, d) {
  d.name = form.name.value.trim() || d.name;
  d.date = form.date.value || d.date;
  d.mini = form.mini.checked;
  d.note = form.note.value;
  d.exercises.forEach((ex, ei) => {
    ex.sets.forEach((s, si) => {
      const kg = form[`kg_${ei}_${si}`];
      const reps = form[`reps_${ei}_${si}`];
      if (kg) s.kg = kg.value.trim();
      if (reps) s.reps = reps.value.trim();
    });
  });
  return d;
}

function curForm() {
  return $('#sheet-root form[data-form="sess-save"]');
}

function cur() {
  return SH.current && SH.current.session;
}

function refresh() {
  const sc = $('#sheet-root .sheet');
  const y = sc ? sc.scrollTop : 0;
  setSheetBody(sessionHtml(cur()));
  if (sc) sc.scrollTop = y;
}

let draftTimer = null;
function persistSoon() {
  const d = cur();
  if (!d || d.existing) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => saveDraft(JSON.parse(JSON.stringify(d))), 300);
}

function openSession(d) {
  const onClose = () => {
    clearTimeout(draftTimer);
    if (!d.existing) saveDraft(JSON.parse(JSON.stringify(d))).then(rerender);
  };
  openSheet(sessionHtml(d), { session: d, onClose }, { full: true });
  if (!d.existing) persistSoon();
}

export async function startSession(workoutId, date = null) {
  if (S.draft && !S.draft.existing) {
    if (S.draft.workoutId === workoutId || workoutId === undefined) { openSession(S.draft); return; }
    const ok = await ask('Laufendes Training', `Du hast «${esc(S.draft.name)}» noch nicht gespeichert. Verwerfen und neu starten?`, 'Neu starten', true);
    if (!ok) { openSession(S.draft); return; }
  }
  const d = newDraft(workoutId || null, date);
  S.draft = d;
  openSession(d);
}

function pickSheet(date) {
  const c = ctx();
  const ov = M.trainingOverview(c, today());
  openSheet(`${sheetHead('Training nachtragen', fmtDayShort(date))}
    <div class="btncol">${ov.items.map((w) => `<button type="button" class="btn secondary" data-act="sess-start" data-id="${w.id}" data-date="${date}">${esc(w.name)}</button>`).join('')}
    <button type="button" class="btn secondary" data-act="sess-start" data-id="" data-date="${date}">Freies Training</button></div>`);
}

// ---------- Einheiten bearbeiten ----------

function wkHtml(w) {
  return `${sheetHead(w.isNew ? 'Neue Einheit' : 'Einheit bearbeiten')}
    <form data-form="wk-save" autocomplete="off">
      <label class="field"><span>Name</span><input class="input" name="name" value="${esc(w.name)}" placeholder="z.B. Push" maxlength="40" required></label>
      <div class="sub-head">Übungen</div>
      ${w.exercises.map((e, i) => `<div class="wkex">
        <input class="input" name="exn_${i}" value="${esc(e.name)}" placeholder="Übung" maxlength="60">
        <div class="wkex-row">
          <label><span>Sätze</span><input class="input sm" name="exs_${i}" inputmode="numeric" value="${esc(e.sets ?? '')}" placeholder="3"></label>
          <label><span>Wdh</span><input class="input sm" name="exr_${i}" value="${esc(e.reps ?? '')}" placeholder="8–10"></label>
          <div class="wkex-btns">
            <button type="button" class="iconbtn sm" data-act="wk-ex-move" data-i="${i}" data-dir="-1" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
            <button type="button" class="iconbtn sm" data-act="wk-ex-move" data-i="${i}" data-dir="1" aria-label="Nach unten" ${i === w.exercises.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
            <button type="button" class="iconbtn sm" data-act="wk-ex-del" data-i="${i}" aria-label="Entfernen">${ICON.x}</button>
          </div>
        </div></div>`).join('')}
      <button type="button" class="linkbtn" data-act="wk-ex-add">${ICON.plus} Übung</button>
      <button type="submit" class="btn block mt">Speichern</button>
      ${w.isNew ? '' : '<button type="button" class="btn danger block mt" data-act="wk-archive">Einheit entfernen</button>'}
    </form>`;
}

function readWk(form, w) {
  w.name = form.name.value;
  w.exercises.forEach((e, i) => {
    e.name = form[`exn_${i}`].value;
    e.sets = form[`exs_${i}`].value.trim();
    e.reps = form[`exr_${i}`].value.trim();
  });
  return w;
}

function wkForm() {
  return $('#sheet-root form[data-form="wk-save"]');
}

function openWorkoutEditor(id) {
  const c = ctx();
  const src = id ? c.workouts.find((w) => w.id === id) : null;
  const w = src ? JSON.parse(JSON.stringify(src)) : { id: uid('w'), name: '', exercises: [{ id: uid('x'), name: '', sets: '3', reps: '8–10' }], order: c.workouts.length + 1, isNew: true };
  openSheet(wkHtml(w), { wk: w }, { full: true });
}

function refreshWk() {
  setSheetBody(wkHtml(SH.current.wk));
}

// ---------- Aktionen ----------

export const actions = {
  'tday': (el) => {
    const c = ctx();
    const date = el.dataset.date;
    const s = c.sessions.filter((x) => x.date === date);
    if (s.length) { actions['sess-open']({ dataset: { id: s[s.length - 1].id } }); return; }
    if (date > today()) { toast('Das ist in der Zukunft.'); return; }
    pickSheet(date);
  },
  'sess-start': (el) => { closeSheet(true); startSession(el.dataset.id || null, el.dataset.date || null); },
  'sess-resume': () => openSession(S.draft),
  'sess-open': (el) => {
    const s = ctx().sessions.find((x) => x.id === el.dataset.id);
    if (!s) return;
    const d = JSON.parse(JSON.stringify(s));
    d.existing = true;
    d.exercises = (d.exercises || []).map((e) => ({ ...e, sets: (e.sets || []).map((x) => ({ kg: x.kg === 0 ? '0' : String(x.kg ?? ''), reps: String(x.reps ?? '') })) }));
    openSession(d);
  },
  'sess-add-set': (el) => {
    const d = readSession(curForm(), cur());
    const ex = d.exercises[Number(el.dataset.ei)];
    const prev = ex.sets[ex.sets.length - 1];
    ex.sets.push({ kg: prev ? prev.kg : '', reps: '' });
    refresh(); persistSoon();
  },
  'sess-del-set': (el) => {
    const d = readSession(curForm(), cur());
    d.exercises[Number(el.dataset.ei)].sets.splice(Number(el.dataset.si), 1);
    refresh(); persistSoon();
  },
  'sess-del-ex': (el) => {
    const d = readSession(curForm(), cur());
    d.exercises.splice(Number(el.dataset.ei), 1);
    refresh(); persistSoon();
  },
  'sess-add-ex': () => {
    const form = curForm();
    const name = form.newex.value.trim();
    if (!name) { form.newex.focus(); return; }
    const d = readSession(form, cur());
    const l = M.lastSets(ctx(), name, d.workoutId, d.id);
    d.exercises.push({ name, target: '', sets: Array.from({ length: l ? l.sets.length : 3 }, () => ({ kg: '', reps: '' })) });
    refresh(); persistSoon();
  },
  'sess-copy-last': (el) => {
    const d = readSession(curForm(), cur());
    const ex = d.exercises[Number(el.dataset.ei)];
    const l = M.lastSets(ctx(), ex.name, d.workoutId, d.id);
    if (!l) return;
    ex.sets = l.sets.map((s) => ({ kg: String(s.kg ?? ''), reps: String(s.reps ?? '') }));
    refresh(); persistSoon();
  },
  'sess-discard': async () => {
    const d = SH.current && SH.current.session ? cur() : S.draft;
    if (!(await ask('Training verwerfen?', 'Deine Eingaben gehen verloren.', 'Verwerfen', true))) return;
    clearTimeout(draftTimer);
    if (d && !d.existing) await saveDraft(null);
    closeSheet(true);
    rerender();
  },
  'sess-delete': async () => {
    const d = cur();
    if (!(await ask('Training löschen?', `${esc(d.name)} vom ${fmtDate(d.date)} wird gelöscht.`, 'Löschen', true))) return;
    await remove('sessions', d.id);
    closeSheet(true);
    rerender();
  },
  'wk-new': () => openWorkoutEditor(null),
  'wk-edit': (el) => openWorkoutEditor(el.dataset.id),
  'wk-ex-add': () => { const w = readWk(wkForm(), SH.current.wk); w.exercises.push({ id: uid('x'), name: '', sets: '3', reps: '8–10' }); refreshWk(); const f = wkForm(); f[`exn_${w.exercises.length - 1}`].focus(); },
  'wk-ex-del': (el) => { const w = readWk(wkForm(), SH.current.wk); w.exercises.splice(Number(el.dataset.i), 1); refreshWk(); },
  'wk-ex-move': (el) => {
    const w = readWk(wkForm(), SH.current.wk);
    const i = Number(el.dataset.i), j = i + Number(el.dataset.dir);
    if (j < 0 || j >= w.exercises.length) return;
    [w.exercises[i], w.exercises[j]] = [w.exercises[j], w.exercises[i]];
    refreshWk();
  },
  'wk-archive': async () => {
    const w = SH.current.wk;
    if (!(await ask('Einheit entfernen?', `«${esc(w.name)}» verschwindet aus der Liste. Dein Verlauf bleibt.`, 'Entfernen', true))) return;
    const src = ctx().workouts.find((x) => x.id === w.id);
    await save('workouts', { ...src, archived: true });
    closeSheet(true);
    rerender();
  },
};

export const forms = {
  'sess-save': async (form) => {
    const d = readSession(form, cur());
    const exercises = d.exercises.map((ex) => ({
      name: ex.name,
      sets: ex.sets
        .filter((s) => String(s.kg).trim() !== '' || String(s.reps).trim() !== '')
        .map((s) => ({ kg: Number.isFinite(parseNum(s.kg)) ? parseNum(s.kg) : 0, reps: parseInt(s.reps, 10) || 0 })),
    })).filter((ex) => ex.sets.length);
    const rec = {
      id: d.id, workoutId: d.workoutId, name: d.name, date: d.date, mini: !!d.mini, note: (d.note || '').trim(), exercises,
      createdAt: d.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    clearTimeout(draftTimer);
    await save('sessions', rec);
    if (!d.existing) await saveDraft(null);
    closeSheet(true);
    rerender();
    const c = ctx();
    const n = M.sessionsInWeek(c, weekStart(rec.date)).length;
    toast(d.existing ? 'Gespeichert.' : `Training gespeichert: ${n}/${c.settings.trainingGoal} diese Woche.`);
  },
  'wk-save': async (form) => {
    const w = readWk(form, SH.current.wk);
    const name = w.name.trim();
    if (!name) { form.name.focus(); return; }
    const rec = {
      id: w.id, name, order: w.order, archived: false,
      exercises: w.exercises.filter((e) => e.name.trim()).map((e) => ({ id: e.id || uid('x'), name: e.name.trim(), sets: Number(e.sets) || null, reps: e.reps || '' })),
    };
    await save('workouts', rec);
    closeSheet(true);
    rerender();
    toast(w.isNew ? 'Einheit angelegt.' : 'Gespeichert.');
  },
};

export const inputs = {
  'sess': () => { const f = curForm(); if (f && cur()) { readSession(f, cur()); persistSoon(); } },
};

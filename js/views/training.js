// Tab «Training»: feste Trainingstage, Einheiten, Training erfassen mit Maschinen-Einstellungen,
// letztem Mal und Vorschlag (progressive Überlastung), Rekorde, Kraft-Index, Verlauf pro Übung.

import { S, ctx, today, save, remove, saveDraft, rerender, exInfo, saveExInfo } from '../state.js';
import { ICON, weekStrip, openSheet, closeSheet, setSheetBody, sheetHead, toast, notice, ask, bar, SH, $ } from '../ui.js';
import * as M from '../model.js';
import * as P from '../progress.js';
import { lineChart } from '../chart.js';
import { esc, fmtDayShort, fmtDate, weekStart, uid, relDays, parseNum, fmtNum, daysBetween, WD_SHORT, weekdayIdx, addDays } from '../format.js';
import { DEFAULT_BAG } from '../plan.js';

// ---------- Hilfen ----------

function dayLabel(iso) {
  const t = today();
  if (iso === t) return 'Heute';
  if (iso === addDays(t, 1)) return 'Morgen';
  return WD_SHORT[weekdayIdx(iso)];
}

function daysChips(w) {
  return (w.days || []).map((d) => `<span class="chip grey">${WD_SHORT[d]}</span>`).join(' ');
}

// Alle Übungen der aktiven Einheiten (+ frühere aus dem Verlauf), ohne Doppelte
function allExerciseNames(c) {
  const map = new Map();
  for (const w of M.activeWorkouts(c)) for (const e of w.exercises || []) if (e.name) map.set(P.normName(e.name), e.name);
  for (const [k, n] of P.exerciseNames(c.sessions)) if (!map.has(k)) map.set(k, n);
  return [...map.values()];
}

// ---------- Ansicht ----------

function todayCard(c, t) {
  const goal = Number(c.settings.trainingGoal) || 0;
  const count = M.sessionsInWeek(c, weekStart(t)).length;
  const doneToday = M.sessionsOn(c, t);
  const plannedToday = M.weekPlan(c, weekStart(t), t).filter((p) => p.date === t && !p.done);
  const missed = M.missedThisWeek(c, t);
  const isMakeup = weekdayIdx(t) === M.MAKEUP_DAY && missed.length;
  let main;
  const startBtns = (w) => `<div class="btnrow tight"><button type="button" class="btn" data-act="sess-start" data-id="${w.id}">${ICON.play} Starten</button><button type="button" class="btn secondary" data-act="sess-start" data-id="${w.id}" data-mini="1">Mini (30 Min)</button></div>`;
  if (plannedToday.length) {
    const w = plannedToday[0].workout;
    main = `<div class="today-unit"><div class="tu-label">Heute</div><div class="tu-name">${esc(w.name)}</div><div class="tu-sub">${(w.exercises || []).length} Übungen · ca. 75 Min</div></div>${startBtns(w)}`;
  } else if (isMakeup) {
    const w = missed[0].workout;
    main = `<div class="today-unit"><div class="tu-label">Nachholen</div><div class="tu-name">${esc(w.name)}</div><div class="tu-sub">Am ${WD_SHORT[weekdayIdx(missed[0].date)]} verpasst</div></div>${startBtns(w)}`;
  } else if (doneToday.length) {
    main = `<div class="today-unit done"><div class="tu-label">Heute erledigt</div><div class="tu-name">${ICON.check} ${esc(doneToday.map((s) => s.name).join(', '))}</div></div>`;
  } else {
    const nx = M.nextTraining(c, t);
    main = nx
      ? `<div class="today-unit"><div class="tu-label">Nächstes Training · ${dayLabel(nx.date)}</div><div class="tu-name">${esc(nx.workout.name)}</div></div>`
      : '<div class="today-unit"><div class="tu-label">Kein fester Trainingstag</div><div class="tu-sub">Leg in einer Einheit fest, an welchen Tagen du sie machst.</div></div>';
  }
  const last = M.lastTraining(c, t);
  let lastLine = '';
  if (last) {
    const d = daysBetween(last.date, t);
    lastLine = d >= 5 ? `<span class="warn-text">Letztes Training ${relDays(d)} (${esc(last.name)}).</span>` : `<span class="muted">Letztes Training ${relDays(d)} (${esc(last.name)})</span>`;
  }
  return `<section class="card hero">
    ${main}
    <div class="hero-row sm"><div class="big ${count >= goal ? 'ok' : ''}">${count}<span class="of"> / ${goal}</span></div><div class="hero-label">diese Woche</div></div>
    ${bar(count, goal, count >= goal ? 'ok' : '')}
    ${lastLine ? `<div class="hero-sub">${lastLine}</div>` : ''}
  </section>`;
}

function strengthCard(c, t) {
  const si = P.strengthIndex(c.sessions, t);
  const chart = si.points.length >= 2
    ? lineChart(si.points, { fmt: (v) => String(Math.round(v)), label: 'Kraft-Index', height: 170 })
    : '<div class="empty small">Ab deiner zweiten Trainingswoche siehst du hier, wie du stärker wirst.</div>';
  const delta = si.current != null ? Math.round((si.current - 100) * 10) / 10 : null;
  return `<section class="card chart-card">
    <div class="card-head"><h2>Kraft</h2>${si.current != null ? `<span class="count ${delta > 0 ? 'ok' : ''}">${delta >= 0 ? '+' : '−'}${Math.abs(delta)} %</span>` : ''}</div>
    ${chart}
    <p class="small muted tip">Start = 100. Die Linie zeigt, wie sich deine besten Sätze von Woche zu Woche verändern, im Schnitt über ${si.exercises || 'alle'} Übungen.</p>
  </section>`;
}

function workoutCard(w, nextId) {
  const n = (w.exercises || []).length;
  return `<div class="wcard">
    <button type="button" class="wmain" data-act="wk-edit" data-id="${w.id}">
      <span class="wname">${esc(w.name)} ${w.id === nextId ? '<span class="chip accent">Als Nächstes</span>' : ''}</span>
      <span class="wsub">${daysChips(w)} ${w.lastDate ? `Zuletzt ${relDays(w.daysAgo)}` : 'Noch nie gemacht'} · ${n} ${n === 1 ? 'Übung' : 'Übungen'}</span>
    </button>
    <button type="button" class="playbtn" data-act="sess-start" data-id="${w.id}" aria-label="${esc(w.name)} starten">${ICON.play}</button>
  </div>`;
}

export function render() {
  const c = ctx();
  const t = today();
  const ws = weekStart(t);
  const ov = M.trainingOverview(c, t);
  const head = `<h1>Training</h1>${weekStrip(c, ws, { mode: 'training', act: 'tday' })}`;
  const parts = [];

  if (S.draft && !S.draft.existing) {
    parts.push(notice({ kind: 'info', title: `Laufendes Training: ${esc(S.draft.name)}`, text: 'Deine Eingaben sind gespeichert.',
      actions: '<button type="button" class="btn small" data-act="sess-resume">Fortsetzen</button><button type="button" class="btn small secondary" data-act="sess-discard">Verwerfen</button>' }));
  }
  parts.push(todayCard(c, t));

  const missed = M.missedThisWeek(c, t);
  if (missed.length && weekdayIdx(t) !== M.MAKEUP_DAY && weekdayIdx(t) < M.MAKEUP_DAY) {
    parts.push(notice({ kind: 'warn', title: 'Verpasst', text: `${missed.map((m) => `${esc(m.workout.name)} (${WD_SHORT[weekdayIdx(m.date)]})`).join(', ')}. Am Samstagmorgen nachholen.` }));
  }

  parts.push(strengthCard(c, t));

  parts.push('<div class="section-title">Deine Einheiten</div>');
  if (ov.items.length) parts.push(`<div class="wlist">${ov.items.map((w) => workoutCard(w, ov.nextId)).join('')}</div>`);
  else parts.push('<div class="empty">Noch keine Einheiten.</div>');
  parts.push(`<div class="btnrow"><button type="button" class="btn secondary" data-act="wk-new">${ICON.plus} Einheit</button><button type="button" class="btn secondary" data-act="sess-start" data-id="">Freies Training</button></div>`);

  const names = allExerciseNames(c);
  if (names.length) {
    parts.push('<div class="section-title">Übungen und Fortschritt</div>');
    parts.push(`<div class="list">${names.map((n) => {
      const h = P.exerciseHistory(c.sessions, n);
      const last = h.entries[h.entries.length - 1];
      const info = exInfo(n);
      const sub = last
        ? `Zuletzt ${fmtDayShort(last.date)}: ${last.sets.map((x) => P.fmtSet(x.kg, x.reps)).join(' · ')}`
        : (info.settings ? `⚙ ${esc(info.settings)}` : 'Noch nicht trainiert');
      return `<button type="button" class="row" data-act="ex-open" data-name="${esc(n)}"><div class="main"><div class="title">${esc(n)}</div><div class="sub">${sub}</div></div>
        <div class="right">${h.best ? `<div class="sub">Bestwert</div>${P.fmtSet(h.best.kg, h.best.reps)}` : ''}</div><span class="chev">${ICON.right}</span></button>`;
    }).join('')}</div>`);
  }

  const hist = [...c.sessions].reverse().slice(0, 20);
  if (hist.length) {
    parts.push('<div class="section-title">Verlauf</div>');
    parts.push(`<div class="list">${hist.map((s) => {
      const prs = P.sessionPRs(c.sessions, s.id).length;
      return `<button type="button" class="row" data-act="sess-open" data-id="${s.id}">
      <div class="main"><div class="title">${esc(s.name)}${s.mini ? ' <span class="chip mini">Mini</span>' : ''}${prs ? ` <span class="chip ok">${prs} ${prs === 1 ? 'Rekord' : 'Rekorde'}</span>` : ''}</div><div class="sub">${fmtDayShort(s.date)} · ${M.sessionSetCount(s)} Sätze</div></div>
      <span class="chev">${ICON.right}</span></button>`;
    }).join('')}</div>`);
  }
  return { head, body: parts.join('') };
}

// ---------- Training erfassen ----------

function newDraft(workoutId, date, mini = false) {
  const c = ctx();
  const w = workoutId ? c.workouts.find((x) => x.id === workoutId) : null;
  const list = (w ? w.exercises : []).filter((e) => !mini || e.mini);
  return {
    id: uid('s'),
    workoutId: w ? w.id : null,
    name: w ? w.name : 'Freies Training',
    date: date || today(),
    mini: !!mini,
    note: '',
    startedAt: new Date().toISOString(),
    exercises: list.map((e) => ({
      name: e.name,
      reps: e.reps || '',
      planSets: Number(e.sets) || 3,
      rest: e.rest || '',
      group: e.group || '',
      note: e.note || '',
      sets: Array.from({ length: Math.max(1, Number(e.sets) || 3) }, () => ({ kg: '', reps: '' })),
    })),
  };
}

function exerciseBlock(c, d, ex, ei) {
  const l = M.lastSets(c, ex.name, d.workoutId, d.id);
  const info = exInfo(ex.name);
  const targets = P.repTargets(ex.reps, ex.sets.length || ex.planSets);
  const sug = P.suggestion(l ? l.sets : null, targets, info.increment);
  const prevGroup = ei > 0 ? d.exercises[ei - 1].group : '';
  const groupStart = ex.group && ex.group !== prevGroup;
  return `<div class="exblock ${ex.group ? 'grouped' : ''}">
    ${groupStart ? `<div class="group-label">Supersatz ${esc(ex.group)}: direkt hintereinander</div>` : ''}
    <div class="exhead"><div>
      <div class="exname">${esc(ex.name)}</div>
      <div class="extarget">${ex.reps ? esc(P.fmtTarget(ex.reps, ex.sets.length)) : ''}${ex.rest ? ` · Pause ${esc(ex.rest)}` : ''}</div>
      ${ex.note ? `<div class="exnote">${esc(ex.note)}</div>` : ''}
    </div><button type="button" class="iconbtn sm" data-act="sess-del-ex" data-ei="${ei}" aria-label="Übung entfernen">${ICON.x}</button></div>
    <label class="exset"><span>⚙</span><input class="input xs" value="${esc(info.settings || '')}" placeholder="Einstellung, z.B. Sitz 4, Polster 2" data-input="exset" data-name="${esc(ex.name)}" maxlength="80"></label>
    ${l ? `<div class="exlast">Letztes Mal (${fmtDayShort(l.date)}): <b>${l.sets.map((x) => P.fmtSet(x.kg, x.reps)).join(' · ')}</b></div>` : ''}
    <div class="sug sug-${sug.kind}"><span>${esc(sug.text)}</span>${sug.kg != null && sug.kind !== 'info' ? `<button type="button" class="linkbtn inline" data-act="sess-apply" data-ei="${ei}" data-kg="${sug.kg}">übernehmen</button>` : ''}</div>
    <div class="sets">${ex.sets.map((s, si) => {
      const tg = targets[si] || targets[targets.length - 1];
      const phKg = sug.kg != null ? fmtNum(sug.kg) : (l && l.sets[si] ? fmtNum(l.sets[si].kg) : '–');
      return `<div class="setrow"><span class="setno">${si + 1}</span>
        <input class="input sm" name="kg_${ei}_${si}" inputmode="decimal" placeholder="${esc(phKg)}" value="${esc(s.kg)}" data-input="sess" aria-label="kg Satz ${si + 1}"><span class="unit">kg</span>
        <span class="times">×</span>
        <input class="input sm" name="reps_${ei}_${si}" inputmode="numeric" placeholder="${tg ? `${tg.min}–${tg.max}` : '–'}" value="${esc(s.reps)}" data-input="sess" aria-label="Wiederholungen Satz ${si + 1}"><span class="unit">Wdh</span>
        <button type="button" class="iconbtn sm ghost" data-act="sess-del-set" data-ei="${ei}" data-si="${si}" aria-label="Satz entfernen">${ICON.x}</button></div>`;
    }).join('')}</div>
    <button type="button" class="linkbtn" data-act="sess-add-set" data-ei="${ei}">${ICON.plus} Satz</button>
  </div>`;
}

function sessionHtml(d) {
  const c = ctx();
  const exs = d.exercises.map((ex, ei) => exerciseBlock(c, d, ex, ei)).join('');
  return `${sheetHead(d.existing ? 'Training bearbeiten' : d.name, d.existing ? '' : (d.mini ? 'Mini-Training: nur die wichtigsten Übungen. Zählt voll.' : 'Leere Sätze zählen nicht. Grundübungen 1–2 Wdh vor Versagen.'))}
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

export async function startSession(workoutId, date = null, mini = false) {
  if (S.draft && !S.draft.existing) {
    if (S.draft.workoutId === (workoutId || null) && !date) { openSession(S.draft); return; }
    const ok = await ask('Laufendes Training', `Du hast «${esc(S.draft.name)}» noch nicht gespeichert. Verwerfen und neu starten?`, 'Neu starten', true);
    if (!ok) { openSession(S.draft); return; }
  }
  const d = newDraft(workoutId || null, date, mini);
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

// ---------- Übung im Detail ----------

function exerciseHtml(name) {
  const c = ctx();
  const h = P.exerciseHistory(c.sessions, name);
  const info = exInfo(name);
  const points = h.entries.map((e) => ({ date: e.date, v: Math.round(e.best.score * 10) / 10, pr: e.pr }));
  const unit = h.bodyweight ? 'Wdh' : 'kg';
  const chart = points.length >= 2
    ? lineChart(points, { fmt: (v) => String(Math.round(v)), label: `Verlauf ${name}`, height: 170 })
    : '<div class="empty small">Ab dem zweiten Training siehst du hier deinen Verlauf.</div>';
  const rows = [...h.entries].reverse().map((e) => `<div class="row static"><div class="main"><div class="title">${fmtDayShort(e.date)}${e.pr ? ' <span class="chip ok">Rekord</span>' : ''}</div><div class="sub">${e.sets.map((x) => P.fmtSet(x.kg, x.reps)).join(' · ')}</div></div></div>`).join('');
  return `${sheetHead(name, h.best ? `Bestwert ${P.fmtSet(h.best.kg, h.best.reps)} am ${fmtDate(h.bestDate)}` : 'Noch kein Training erfasst')}
    <form data-form="exinfo-save" data-name="${esc(name)}" autocomplete="off">
      <label class="field"><span>Maschinen-Einstellungen</span><textarea class="input" name="settings" maxlength="200" placeholder="z.B. Sitz 4, Rückenpolster 2, Griff neutral">${esc(info.settings || '')}</textarea></label>
      <label class="field"><span>Gewichtsschritt beim Steigern (kg)</span><input class="input" name="increment" inputmode="decimal" value="${fmtNum(info.increment)}"></label>
      <button type="submit" class="btn block">Speichern</button>
    </form>
    <div class="sub-head">${h.bodyweight ? 'Beste Wiederholungen' : 'Geschätztes Maximum (1 Wdh, kg)'}</div>
    <div class="chart-card">${chart}</div>
    <p class="small muted">${h.bodyweight ? 'Ohne Zusatzgewicht zählen die Wiederholungen.' : `Aus deinem besten Satz berechnet. So vergleichst du ${unit} × Wdh fair, auch wenn du die Wiederholungen änderst.`}</p>
    ${rows ? `<div class="sub-head">Alle Trainings</div><div class="list">${rows}</div>` : ''}`;
}

// ---------- Einheiten bearbeiten ----------

function wkHtml(w) {
  return `${sheetHead(w.isNew ? 'Neue Einheit' : 'Einheit bearbeiten')}
    <form data-form="wk-save" autocomplete="off">
      <label class="field"><span>Name</span><input class="input" name="name" value="${esc(w.name)}" placeholder="z.B. Upper 1" maxlength="40" required></label>
      <div class="field"><span>Trainingstage</span><div class="daypick">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<label><input type="checkbox" name="day_${d}" ${(w.days || []).includes(d) ? 'checked' : ''}><span>${WD_SHORT[d]}</span></label>`).join('')}</div></div>
      <div class="sub-head">Übungen</div>
      ${w.exercises.map((e, i) => `<div class="wkex">
        <input class="input" name="exn_${i}" value="${esc(e.name)}" placeholder="Übung" maxlength="60">
        <div class="wkex-row">
          <label><span>Sätze</span><input class="input sm" name="exs_${i}" inputmode="numeric" value="${esc(e.sets ?? '')}" placeholder="3"></label>
          <label class="grow"><span>Wdh (pro Satz mit Komma)</span><input class="input sm wide" name="exr_${i}" value="${esc(e.reps ?? '')}" placeholder="7–11"></label>
        </div>
        <div class="wkex-row">
          <label class="grow"><span>Pause</span><input class="input sm wide" name="exp_${i}" value="${esc(e.rest ?? '')}" placeholder="2–3 Min"></label>
          <label><span>Supersatz</span><input class="input sm" name="exg_${i}" value="${esc(e.group ?? '')}" placeholder="A" maxlength="2"></label>
          <label class="minick"><input type="checkbox" name="exm_${i}" ${e.mini ? 'checked' : ''}><span>Mini</span></label>
        </div>
        <input class="input sm wide mt" name="exo_${i}" value="${esc(e.note ?? '')}" placeholder="Notiz, z.B. Rücken gestützt" maxlength="80">
        <div class="wkex-btns">
          <button type="button" class="iconbtn sm" data-act="wk-ex-move" data-i="${i}" data-dir="-1" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
          <button type="button" class="iconbtn sm" data-act="wk-ex-move" data-i="${i}" data-dir="1" aria-label="Nach unten" ${i === w.exercises.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
          <button type="button" class="iconbtn sm" data-act="wk-ex-del" data-i="${i}" aria-label="Entfernen">${ICON.x}</button>
        </div></div>`).join('')}
      <button type="button" class="linkbtn" data-act="wk-ex-add">${ICON.plus} Übung</button>
      <label class="field"><span>Packliste (eine Sache pro Zeile)</span><textarea class="input" name="bag" rows="6">${esc((w.bag || []).join('\n'))}</textarea></label>
      <button type="submit" class="btn block mt">Speichern</button>
      ${w.isNew ? '' : '<button type="button" class="btn danger block mt" data-act="wk-archive">Einheit entfernen</button>'}
    </form>`;
}

function readWk(form, w) {
  w.name = form.name.value;
  w.days = [0, 1, 2, 3, 4, 5, 6].filter((d) => form[`day_${d}`].checked);
  w.bag = form.bag.value.split('\n').map((x) => x.trim()).filter(Boolean);
  w.exercises.forEach((e, i) => {
    e.name = form[`exn_${i}`].value;
    e.sets = form[`exs_${i}`].value.trim();
    e.reps = form[`exr_${i}`].value.trim();
    e.rest = form[`exp_${i}`].value.trim();
    e.group = form[`exg_${i}`].value.trim().toUpperCase();
    e.mini = form[`exm_${i}`].checked;
    e.note = form[`exo_${i}`].value.trim();
  });
  return w;
}

function wkForm() {
  return $('#sheet-root form[data-form="wk-save"]');
}

function newEx() {
  return { id: uid('x'), name: '', sets: '3', reps: '7–11', rest: '60–90 s', group: '', note: '', mini: false };
}

function openWorkoutEditor(id) {
  const c = ctx();
  const src = id ? c.workouts.find((w) => w.id === id) : null;
  const w = src ? JSON.parse(JSON.stringify(src)) : { id: uid('w'), name: '', days: [], bag: [...DEFAULT_BAG], exercises: [newEx()], order: c.workouts.length + 1, isNew: true };
  openSheet(wkHtml(w), { wk: w }, { full: true });
}

function refreshWk() {
  const sc = $('#sheet-root .sheet');
  const y = sc ? sc.scrollTop : 0;
  setSheetBody(wkHtml(SH.current.wk));
  if (sc) sc.scrollTop = y;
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
  'sess-start': (el) => { closeSheet(true); startSession(el.dataset.id || null, el.dataset.date || null, el.dataset.mini === '1'); },
  'sess-resume': () => openSession(S.draft),
  'sess-open': (el) => {
    const s = ctx().sessions.find((x) => x.id === el.dataset.id);
    if (!s) return;
    const w = s.workoutId ? ctx().workouts.find((x) => x.id === s.workoutId) : null;
    const d = JSON.parse(JSON.stringify(s));
    d.existing = true;
    d.exercises = (d.exercises || []).map((e) => {
      const tpl = w ? (w.exercises || []).find((x) => P.normName(x.name) === P.normName(e.name)) : null;
      return {
        name: e.name, reps: e.reps || (tpl ? tpl.reps : ''), rest: tpl ? tpl.rest : '', group: tpl ? tpl.group : '', note: tpl ? tpl.note : '',
        sets: (e.sets || []).map((x) => ({ kg: x.kg === 0 ? '0' : String(x.kg ?? ''), reps: String(x.reps ?? '') })),
      };
    });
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
    d.exercises.push({ name, reps: '', rest: '', group: '', note: '', sets: Array.from({ length: l ? l.sets.length : 3 }, () => ({ kg: '', reps: '' })) });
    refresh(); persistSoon();
  },
  // Vorschlag übernehmen: Gewicht in alle Sätze ohne eigenes Gewicht
  'sess-apply': (el) => {
    const d = readSession(curForm(), cur());
    const ex = d.exercises[Number(el.dataset.ei)];
    for (const s of ex.sets) if (!String(s.kg).trim()) s.kg = fmtNum(Number(el.dataset.kg));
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
  'ex-open': (el) => openSheet(exerciseHtml(el.dataset.name), { exname: el.dataset.name }, { full: true }),
  'wk-new': () => openWorkoutEditor(null),
  'wk-edit': (el) => openWorkoutEditor(el.dataset.id),
  'wk-ex-add': () => { const w = readWk(wkForm(), SH.current.wk); w.exercises.push(newEx()); refreshWk(); const f = wkForm(); f[`exn_${w.exercises.length - 1}`].focus(); },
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
      reps: ex.reps || '',
      sets: ex.sets
        .filter((s) => String(s.kg).trim() !== '' || String(s.reps).trim() !== '')
        .map((s) => ({ kg: Number.isFinite(parseNum(s.kg)) ? parseNum(s.kg) : 0, reps: parseInt(s.reps, 10) || 0 })),
    })).filter((ex) => ex.sets.length);
    const rec = {
      id: d.id, workoutId: d.workoutId, name: d.name, date: d.date, mini: !!d.mini, note: (d.note || '').trim(), exercises,
      createdAt: d.createdAt || d.startedAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    clearTimeout(draftTimer);
    await save('sessions', rec);
    if (!d.existing) await saveDraft(null);
    closeSheet(true);
    rerender();
    const c = ctx();
    const prs = P.sessionPRs(c.sessions, rec.id);
    const n = M.sessionsInWeek(c, weekStart(rec.date)).length;
    if (prs.length) {
      toast(`Neuer Rekord: ${prs.map((p) => `${p.name} ${P.fmtSet(p.kg, p.reps)}`).join(', ')}`, null, null, 6000);
    } else {
      toast(d.existing ? 'Gespeichert.' : `Training gespeichert: ${n}/${c.settings.trainingGoal} diese Woche.`);
    }
  },
  'exinfo-save': async (form) => {
    const inc = parseNum(form.increment.value);
    await saveExInfo(form.dataset.name, { settings: form.settings.value.trim(), increment: Number.isFinite(inc) && inc > 0 ? inc : P.DEFAULT_INCREMENT });
    closeSheet(true);
    rerender();
    toast('Gespeichert.');
  },
  'wk-save': async (form) => {
    const w = readWk(form, SH.current.wk);
    const name = w.name.trim();
    if (!name) { form.name.focus(); return; }
    const rec = {
      id: w.id, name, order: w.order, archived: false, days: w.days, bag: w.bag,
      exercises: w.exercises.filter((e) => e.name.trim()).map((e) => ({
        id: e.id || uid('x'), name: e.name.trim(), sets: Number(e.sets) || 3, reps: e.reps || '', rest: e.rest || '', group: e.group || '', note: e.note || '', mini: !!e.mini,
      })),
    };
    await save('workouts', rec);
    closeSheet(true);
    rerender();
    toast(w.isNew ? 'Einheit angelegt.' : 'Gespeichert.');
  },
};

let exsetTimer = null;
export const inputs = {
  'sess': () => { const f = curForm(); if (f && cur()) { readSession(f, cur()); persistSoon(); } },
  // Maschinen-Einstellung direkt im Training speichern
  'exset': (el) => {
    clearTimeout(exsetTimer);
    const name = el.dataset.name;
    const value = el.value;
    exsetTimer = setTimeout(() => saveExInfo(name, { settings: value.trim() }), 400);
  },
};

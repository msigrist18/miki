// Tab «Heute»: Morgenroutine, Tagesplan (Termine + max. 3 Aufgaben), Diese Woche, Abend + Tagesabschluss.

import { S, ctx, today, getDay, saveDay, rerender } from '../state.js';
import { ICON, weekStrip, openSheet, closeSheet, setSheetBody, sheetHead, toast, notice, ask, $ } from '../ui.js';
import * as M from '../model.js';
import { esc, fmtDayLong, fmtDayShort, weekStart, addDays, uid, fmtKg, WD_SHORT, weekdayIdx } from '../format.js';
import { startSession } from './training.js';
import { openWeightSheet } from './gewicht.js';

function curDate() {
  return S.heuteDate || today();
}

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Hallo';
  return 'Guten Abend';
}

// Nächster Tag, der kein Sabbat ist
function nextWorkday(c, date) {
  let d = addDays(date, 1);
  for (let i = 0; i < 7 && M.isSabbath(d, c.settings); i++) d = addDays(d, 1);
  return d;
}

function nextLabel(c, date) {
  const n = nextWorkday(c, date);
  return n === addDays(date, 1) ? 'Morgen' : `Auf ${WD_SHORT[weekdayIdx(n)]}`;
}

// ---------- Bausteine ----------

function habitRow(c, h, date) {
  const st = M.checkState(c, h, date);
  if (h.auto === 'gewicht') {
    const w = c.weightsByDate.get(date);
    return `<div class="hrow ${st ? 'on' : ''}">
      <button type="button" class="tick" data-act="weigh" data-date="${date}" aria-label="${esc(h.name)}">${ICON.check}</button>
      <button type="button" class="hmain" data-act="weigh" data-date="${date}"><span class="hname">${esc(h.name)}</span><span class="hsub">${w ? `${fmtKg(w.kg)} kg` : 'Tippen zum Eintragen'}</span></button>
    </div>`;
  }
  const cls = st === 'voll' ? 'on' : st === 'mini' ? 'mini' : '';
  return `<div class="hrow ${cls}">
    <button type="button" class="tick" data-act="hab" data-id="${h.id}" aria-label="${esc(h.name)} erledigt">${ICON.check}</button>
    <button type="button" class="hmain" data-act="hab" data-id="${h.id}"><span class="hname">${esc(h.name)}</span>${h.mini ? `<span class="hsub">Mini: ${esc(h.mini)}</span>` : ''}</button>
    ${h.mini ? `<button type="button" class="minibtn ${st === 'mini' ? 'on' : ''}" data-act="hab-mini" data-id="${h.id}">Mini</button>` : ''}
  </div>`;
}

function habitCard(c, date, slot, title, extra = '') {
  const list = M.habitsFor(c, date, slot);
  if (!list.length && !extra) return '';
  const done = list.filter((h) => M.checkState(c, h, date)).length;
  return `<section class="card">
    <div class="card-head"><h2>${title}</h2>${list.length ? `<span class="count ${done === list.length ? 'ok' : ''}">${done}/${list.length}</span>` : ''}</div>
    ${list.map((h) => habitRow(c, h, date)).join('')}
    ${extra}
  </section>`;
}

function taskRow(t) {
  const st = t.status || 'open';
  const label = st === 'moved' ? `<span class="chip grey">verschoben</span>` : st === 'dropped' ? `<span class="chip grey">gestrichen</span>` : '';
  return `<div class="task s-${st}">
    <button type="button" class="tick" data-act="task-toggle" data-id="${t.id}" aria-label="Erledigt">${ICON.check}</button>
    <button type="button" class="tmain" data-act="task-open" data-id="${t.id}">
      <span class="ttext">${esc(t.text)}</span>
      <span class="tmeta">${t.main ? '<span class="chip accent">Wichtigste</span>' : ''}${t.from ? '<span class="chip grey">von vorher</span>' : ''}${label}</span>
    </button>
    <button type="button" class="star ${t.main ? 'on' : ''}" data-act="task-main" data-id="${t.id}" aria-label="Als wichtigste markieren">${t.main ? ICON.star : ICON.starO}</button>
  </div>`;
}

function planCard(c, date) {
  const day = getDay(date);
  const events = [...(day.events || [])].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const active = day.tasks.filter((t) => t.status === 'open' || t.status === 'done');
  const over = active.length > M.MAX_TASKS;
  const isFuture = date > today();
  return `<section class="card">
    <div class="card-head"><h2>Tagesplan</h2><span class="count ${active.length && active.every((t) => t.status === 'done') ? 'ok' : ''}">${active.filter((t) => t.status === 'done').length}/${active.length}</span></div>
    <div class="sub-head">Termine</div>
    ${events.length ? events.map((e) => `<div class="ev"><span class="time">${esc(e.time || '–')}</span><span class="etext">${esc(e.text)}</span><button type="button" class="x" data-act="ev-del" data-id="${e.id}" aria-label="Termin löschen">${ICON.x}</button></div>`).join('') : '<div class="ev empty-ev">Keine Termine eingetragen</div>'}
    <button type="button" class="linkbtn" data-act="ev-add">${ICON.plus} Termin</button>
    <div class="sub-head">Aufgaben <span class="muted">· höchstens ${M.MAX_TASKS}</span></div>
    ${day.tasks.map(taskRow).join('')}
    ${over ? `<p class="hint warn">Mehr als ${M.MAX_TASKS} Aufgaben. Streich eine oder verschieb sie.</p>` : ''}
    ${active.length < M.MAX_TASKS ? `<form class="addrow" data-form="task-add">
      <input class="input" name="text" maxlength="140" autocomplete="off" enterkeyhint="done"
        placeholder="${active.length === 0 ? 'Wichtigste Aufgabe, konkret' : 'Nächste Aufgabe, konkret'}">
      <button type="submit" class="btn small" aria-label="Hinzufügen">${ICON.plus}</button></form>`
    : (!over ? '<p class="hint">Drei Aufgaben stehen. Was kann warten?</p>' : '')}
  </section>`;
}

function weekCard(c, date) {
  const ws = weekStart(date);
  const t = today();
  const sess = M.sessionsInWeek(c, ws);
  const goal = Number(c.settings.trainingGoal) || 0;
  const todaySess = c.sessions.filter((s) => s.date === date);
  const plan = M.weekPlan(c, ws, t);
  const plannedHere = plan.filter((p) => p.date === date && !p.done);
  const missed = plan.filter((p) => p.missed);
  const makeup = weekdayIdx(date) === M.MAKEUP_DAY && date === t && missed.length ? missed[0] : null;
  const nx = M.nextTraining(c, t);
  const missedText = missed.length ? `Verpasst: ${missed.map((m) => `${esc(m.workout.name)} (${WD_SHORT[weekdayIdx(m.date)]})`).join(', ')}` : '';
  let train;
  const playBtn = (id) => `<button type="button" class="playbtn" data-act="train-start" data-id="${id}" aria-label="Training starten">${ICON.play}</button>`;
  if (todaySess.length) {
    train = `<div class="hrow on"><span class="tick">${ICON.check}</span><button type="button" class="hmain" data-act="goto" data-tab="training"><span class="hname">Training: ${esc(todaySess.map((s) => s.name).join(', '))}</span><span class="hsub">${sess.length}/${goal} diese Woche</span></button></div>`;
  } else if (plannedHere.length && date <= t) {
    const w = plannedHere[0].workout;
    train = `<div class="hrow train-today"><span class="tick">${ICON.dumbbell}</span><button type="button" class="hmain" data-act="goto" data-tab="training"><span class="hname">${date === t ? 'Heute' : WD_SHORT[weekdayIdx(date)]}: ${esc(w.name)}</span><span class="hsub">${sess.length}/${goal} diese Woche${date === t ? ' · Mini geht immer' : ''}</span></button>${playBtn(w.id)}</div>`;
  } else if (makeup) {
    train = `<div class="hrow train-today"><span class="tick">${ICON.dumbbell}</span><button type="button" class="hmain" data-act="goto" data-tab="training"><span class="hname">Nachholen: ${esc(makeup.workout.name)}</span><span class="hsub">${sess.length}/${goal} diese Woche</span></button>${playBtn(makeup.workout.id)}</div>`;
  } else if (!M.activeWorkouts(c).length) {
    train = `<div class="hrow"><span class="tick">${ICON.dumbbell}</span><button type="button" class="hmain" data-act="goto" data-tab="training"><span class="hname">Training ${sess.length}/${goal}</span><span class="hsub">Leg zuerst deine Einheiten an</span></button></div>`;
  } else {
    const done = sess.length >= goal;
    const sub = done ? 'Wochenziel erreicht' : missedText ? `${missedText} → Sa nachholen` : nx ? `Nächstes: ${WD_SHORT[weekdayIdx(nx.date)]} ${esc(nx.workout.name)}` : '';
    train = `<div class="hrow ${done ? 'on' : ''}"><span class="tick">${done ? ICON.check : ICON.dumbbell}</span>
      <button type="button" class="hmain" data-act="goto" data-tab="training"><span class="hname">Training ${sess.length}/${goal}</span><span class="hsub">${sub}</span></button></div>`;
  }
  const weekly = M.habitsFor(c, date, 'woche').map((h) => {
    const n = M.weeklyHabitCount(c, h, ws);
    const st = M.checkState(c, h, date);
    return `<div class="hrow ${st ? (st === 'mini' ? 'mini' : 'on') : ''}">
      <button type="button" class="tick" data-act="hab" data-id="${h.id}" aria-label="${esc(h.name)} heute">${ICON.check}</button>
      <button type="button" class="hmain" data-act="hab" data-id="${h.id}"><span class="hname">${esc(h.name)} ${n}/${h.perWeek}</span><span class="hsub">${n >= h.perWeek ? 'Wochenziel erreicht' : h.mini ? `Mini: ${esc(h.mini)}` : 'diese Woche'}</span></button>
      ${h.mini ? `<button type="button" class="minibtn ${st === 'mini' ? 'on' : ''}" data-act="hab-mini" data-id="${h.id}">Mini</button>` : ''}
    </div>`;
  }).join('');
  return `<section class="card"><div class="card-head"><h2>Diese Woche</h2></div>${train}${weekly}</section>`;
}

function bagCard(c) {
  const t = today();
  const r = M.bagReminder(c, t, new Date().getHours());
  if (!r) return '';
  const items = (r.workout.bag && r.workout.bag.length) ? r.workout.bag : [];
  if (!items.length) return '';
  const day = getDay(r.date);
  const checked = new Set((day.bag && day.bag.checked) || []);
  const all = items.every((_, i) => checked.has(i));
  return `<section class="card bag ${all ? 'done' : ''}">
    <div class="card-head"><h2>🎒 ${r.when === 'heute' ? 'Heute' : 'Morgen'}: ${esc(r.workout.name)}</h2><span class="count ${all ? 'ok' : ''}">${checked.size}/${items.length}</span></div>
    ${all ? `<div class="hrow on"><span class="tick">${ICON.check}</span><div class="hmain"><span class="hname">Tasche gepackt</span><span class="hsub">${r.when === 'morgen' ? 'Morgen nur noch mitnehmen.' : 'Ab ins Gym.'}</span></div></div>`
      : items.map((it, i) => `<div class="hrow ${checked.has(i) ? 'on' : ''}"><button type="button" class="tick" data-act="bag-item" data-date="${r.date}" data-i="${i}" aria-label="${esc(it)}">${ICON.check}</button><button type="button" class="hmain" data-act="bag-item" data-date="${r.date}" data-i="${i}"><span class="hname">${esc(it)}</span></button></div>`).join('')}
    ${all ? `<div class="pad0"><button type="button" class="linkbtn" data-act="bag-reset" data-date="${r.date}">Liste nochmals ansehen</button></div>` : ''}
  </section>`;
}

function eveningExtra(c, date) {
  if (date > today()) return '';
  const st = M.dayStats(c, date, today());
  const day = getDay(date);
  if (day.closed) {
    return `<div class="closed-row"><span>${ICON.check} Tag abgeschlossen · ${st.score == null ? '–' : Math.round(st.score * 100) + ' %'}</span><button type="button" class="linkbtn" data-act="day-close">Ansehen</button></div>`;
  }
  return `<div class="pad"><button type="button" class="btn block" data-act="day-close">Tag abschliessen</button></div>`;
}

// ---------- Ansicht ----------

export function render() {
  const c = ctx();
  const t = today();
  const date = curDate();
  const isToday = date === t;
  const head = `
    <div class="hello">${isToday ? `${greeting()}, ${esc(S.settings.name)}` : date < t ? 'Rückblick' : 'Vorausplanen'}</div>
    <h1>${fmtDayLong(date)}</h1>
    ${weekStrip(c, weekStart(date), { selected: date, nav: true })}`;

  const parts = [];
  if (!isToday) {
    parts.push(notice({ kind: 'info', text: `Du schaust auf ${fmtDayShort(date)}`, actions: '<button type="button" class="btn small secondary" data-act="goto-today">Zu heute</button>' }));
  }
  if (M.isSabbath(date, c.settings) && !S.showSabbath) {
    parts.push(`<section class="sabbath"><div class="sun">${ICON.sun}</div><h2>Sabbat</h2>
      <p>Heute will die App nichts von dir. Zeit mit deinen Liebsten.</p>
      <button type="button" class="btn ghost" data-act="sabbath-show">Trotzdem öffnen</button></section>`);
    return { head, body: parts.join('') };
  }
  if (isToday) {
    const nt = M.neverTwice(c, t);
    if (nt) {
      const items = nt.habits.map((h) => `<b>${esc(h.name)}</b>${h.mini ? ` (Mini: ${esc(h.mini)})` : ''}`).join(', ');
      parts.push(notice({ kind: 'warn', title: 'Nicht zweimal hintereinander', text: `${nt.date === addDays(t, -1) ? 'Gestern' : fmtDayShort(nt.date)} ausgelassen: ${items}. Heute reicht die Mini-Version.` }));
    }
  }
  if (isToday) parts.push(bagCard(c));
  parts.push(habitCard(c, date, 'morgen', 'Morgenroutine'));
  parts.push(planCard(c, date));
  parts.push(weekCard(c, date));
  parts.push(habitCard(c, date, 'abend', 'Abend', eveningExtra(c, date)));
  return { head, body: parts.join('') };
}

// ---------- Aktionen ----------

async function setCheck(id, value) {
  const date = curDate();
  const day = getDay(date);
  day.checks = day.checks || {};
  if (value) day.checks[id] = value; else delete day.checks[id];
  await saveDay(day);
}

async function updateTask(id, fn, date = curDate()) {
  const day = getDay(date);
  const t = day.tasks.find((x) => x.id === id);
  if (!t) return null;
  fn(t, day);
  await saveDay(day);
  return t;
}

async function moveTask(id, date = curDate()) {
  const c = ctx();
  const target = nextWorkday(c, date);
  const day = getDay(date);
  const t = day.tasks.find((x) => x.id === id);
  if (!t) return;
  t.status = 'moved';
  t.movedTo = target;
  const nd = getDay(target);
  nd.tasks.push({ id: uid('t'), text: t.text, status: 'open', main: false, from: date, createdAt: new Date().toISOString() });
  await saveDay(day);
  await saveDay(nd);
  return target;
}

function eventSheet() {
  openSheet(`${sheetHead('Termin')}
    <form data-form="ev-save">
      <div class="grid-time"><label class="field"><span>Zeit</span><input class="input" type="time" name="time" required></label>
      <label class="field"><span>Was</span><input class="input" name="text" required maxlength="80" placeholder="z.B. Zahnarzt"></label></div>
      <button type="submit" class="btn block">Speichern</button>
    </form>`);
  setTimeout(() => { const f = $('#sheet-root form'); if (f) f.time.focus(); }, 60);
}

function taskSheet(id) {
  const date = curDate();
  const day = getDay(date);
  const t = day.tasks.find((x) => x.id === id);
  if (!t) return;
  const c = ctx();
  openSheet(`${sheetHead('Aufgabe')}
    <form data-form="task-save" data-id="${t.id}">
      <label class="field"><span>Was ist am Ende konkret fertig?</span><textarea class="input" name="text" maxlength="140" required>${esc(t.text)}</textarea></label>
      <button type="submit" class="btn block">Speichern</button>
    </form>
    <div class="btncol">
      ${t.main ? '' : `<button type="button" class="btn secondary" data-act="task-main" data-id="${t.id}">Als wichtigste markieren</button>`}
      ${t.status === 'open' ? `<button type="button" class="btn secondary" data-act="task-move" data-id="${t.id}">${nextLabel(c, date)} erledigen</button>
      <button type="button" class="btn secondary" data-act="task-drop" data-id="${t.id}">Streichen (braucht es nicht mehr)</button>` : ''}
      ${t.status === 'moved' || t.status === 'dropped' ? `<button type="button" class="btn secondary" data-act="task-reopen" data-id="${t.id}">Wieder offen</button>` : ''}
      <button type="button" class="btn danger" data-act="task-delete" data-id="${t.id}">Löschen (Tippfehler)</button>
    </div>`);
}

// Tagesabschluss («Erledigt-Check»)
function closeHtml() {
  const c = ctx();
  const date = curDate();
  const day = getDay(date);
  const st = M.dayStats(c, date, today());
  const score = st.score == null ? null : Math.round(st.score * 100);
  const openTasks = day.tasks.filter((t) => t.status === 'open');
  const openHabits = M.dailyHabits(c, date).filter((h) => !M.checkState(c, h, date) && !h.auto);
  const label = nextLabel(c, date);
  const good = score != null && score >= c.settings.quotaGoal;
  return `${sheetHead('Tag abschliessen', fmtDayLong(date))}
    <div class="score ${good ? 'ok' : ''}"><div class="big">${score == null ? '–' : score + ' %'}</div>
      <div class="muted">${st.habDone + st.tasksDone} von ${st.habTotal + st.tasksTotal} erledigt${st.habMini ? `, davon ${st.habMini}× Mini` : ''}</div></div>
    ${openTasks.length ? `<div class="sub-head">Offene Aufgaben</div>${openTasks.map((t) => `<div class="closer"><div class="ctext">${t.main ? '★ ' : ''}${esc(t.text)}</div>
      <div class="cbtns"><button type="button" class="btn small" data-act="close-task" data-to="done" data-id="${t.id}">Erledigt</button>
      <button type="button" class="btn small secondary" data-act="close-task" data-to="moved" data-id="${t.id}">${label}</button>
      <button type="button" class="btn small secondary" data-act="close-task" data-to="dropped" data-id="${t.id}">Streichen</button></div></div>`).join('')}` : ''}
    ${openHabits.length ? `<div class="sub-head">Noch offen</div>${openHabits.map((h) => `<div class="closer"><div class="ctext">${esc(h.name)}${h.mini ? `<span class="muted"> · Mini: ${esc(h.mini)}</span>` : ''}</div>
      <div class="cbtns">${h.mini ? `<button type="button" class="btn small secondary" data-act="close-hab" data-to="mini" data-id="${h.id}">Mini gemacht</button>` : ''}
      <button type="button" class="btn small secondary" data-act="close-hab" data-to="voll" data-id="${h.id}">Gemacht</button></div></div>`).join('')}` : ''}
    <form data-form="day-close-save">
      <label class="field"><span>Ein Satz zum Tag (freiwillig)</span><textarea class="input" name="note" maxlength="280" placeholder="Was lief gut? Was hat gebremst?">${esc(day.note || '')}</textarea></label>
      <button type="submit" class="btn block">${day.closed ? 'Speichern' : 'Tag abschliessen'}</button>
      ${day.closed ? '<button type="button" class="btn ghost block" data-act="day-reopen">Wieder öffnen</button>' : ''}
    </form>
    <p class="small muted center">${good ? 'Guter Tag.' : '70 % ist ein guter Tag. Abgeschlossen ist besser als perfekt.'}</p>`;
}

export const actions = {
  'day': (el) => { S.heuteDate = el.dataset.date === today() ? null : el.dataset.date; S.showSabbath = false; rerender(); },
  'day-week': (el) => { const d = addDays(curDate(), 7 * Number(el.dataset.dir)); S.heuteDate = d === today() ? null : d; S.showSabbath = false; rerender(); },
  'goto-today': () => { S.heuteDate = null; S.showSabbath = false; rerender(); },
  'sabbath-show': () => { S.showSabbath = true; rerender(); },
  'hab': async (el) => {
    const c = ctx();
    const h = c.habits.find((x) => x.id === el.dataset.id);
    const st = M.checkState(c, h, curDate());
    await setCheck(h.id, st === 'voll' ? null : 'voll');
    rerender();
  },
  'hab-mini': async (el) => {
    const c = ctx();
    const h = c.habits.find((x) => x.id === el.dataset.id);
    const st = M.checkState(c, h, curDate());
    await setCheck(h.id, st === 'mini' ? null : 'mini');
    if (st !== 'mini') toast('Mini zählt. Nie null.');
    rerender();
  },
  'weigh': (el) => openWeightSheet(el.dataset.date || curDate()),
  'bag-item': async (el) => {
    const day = getDay(el.dataset.date);
    const set = new Set((day.bag && day.bag.checked) || []);
    const i = Number(el.dataset.i);
    if (set.has(i)) set.delete(i); else set.add(i);
    day.bag = { checked: [...set] };
    await saveDay(day);
    rerender();
  },
  'bag-reset': async (el) => {
    const day = getDay(el.dataset.date);
    day.bag = { checked: [] };
    await saveDay(day);
    rerender();
  },
  'train-start': (el) => startSession(el.dataset.id || null),
  'ev-add': () => eventSheet(),
  'ev-del': async (el) => {
    const day = getDay(curDate());
    day.events = (day.events || []).filter((e) => e.id !== el.dataset.id);
    await saveDay(day);
    rerender();
  },
  'task-toggle': async (el) => {
    await updateTask(el.dataset.id, (t) => { t.status = t.status === 'done' ? 'open' : 'done'; t.doneAt = t.status === 'done' ? new Date().toISOString() : null; });
    rerender();
  },
  'task-main': async (el) => {
    const day = getDay(curDate());
    for (const t of day.tasks) t.main = t.id === el.dataset.id ? !t.main : false;
    await saveDay(day);
    closeSheet(true);
    rerender();
  },
  'task-open': (el) => taskSheet(el.dataset.id),
  'task-move': async (el) => {
    const to = await moveTask(el.dataset.id);
    closeSheet(true);
    rerender();
    toast(`Verschoben auf ${fmtDayShort(to)}.`);
  },
  'task-drop': async (el) => {
    await updateTask(el.dataset.id, (t) => { t.status = 'dropped'; if (t.main) t.main = false; });
    closeSheet(true);
    rerender();
  },
  'task-reopen': async (el) => {
    const date = curDate();
    const t = await updateTask(el.dataset.id, (x) => { x.status = 'open'; });
    // eine verschobene Kopie wieder entfernen, falls noch offen
    if (t && t.movedTo) {
      const nd = getDay(t.movedTo);
      const i = nd.tasks.findIndex((x) => x.from === date && x.text === t.text && x.status === 'open');
      if (i >= 0) { nd.tasks.splice(i, 1); await saveDay(nd); }
      await updateTask(el.dataset.id, (x) => { delete x.movedTo; });
    }
    closeSheet(true);
    rerender();
  },
  'task-delete': async (el) => {
    if (!(await ask('Aufgabe löschen?', 'Nur für Tippfehler. Wenn du sie nicht mehr brauchst, nimm «Streichen».', 'Löschen', true))) return;
    const day = getDay(curDate());
    day.tasks = day.tasks.filter((t) => t.id !== el.dataset.id);
    await saveDay(day);
    closeSheet(true);
    rerender();
  },
  'day-close': () => openSheet(closeHtml()),
  'close-task': async (el) => {
    const to = el.dataset.to;
    if (to === 'moved') await moveTask(el.dataset.id);
    else await updateTask(el.dataset.id, (t) => { t.status = to; if (to === 'done') t.doneAt = new Date().toISOString(); if (to === 'dropped') t.main = false; });
    setSheetBody(closeHtml());
    rerender();
  },
  'close-hab': async (el) => {
    await setCheck(el.dataset.id, el.dataset.to);
    setSheetBody(closeHtml());
    rerender();
  },
  'day-reopen': async () => {
    const day = getDay(curDate());
    day.closed = false;
    await saveDay(day);
    closeSheet(true);
    rerender();
  },
};

export const forms = {
  'task-add': async (form) => {
    const text = form.text.value.trim();
    if (!text) return;
    const day = getDay(curDate());
    const active = day.tasks.filter((t) => t.status === 'open' || t.status === 'done');
    if (active.length >= M.MAX_TASKS) { toast(`Höchstens ${M.MAX_TASKS} Aufgaben.`); return; }
    const hasMain = day.tasks.some((t) => t.main && t.status !== 'dropped');
    day.tasks.push({ id: uid('t'), text, status: 'open', main: !hasMain, createdAt: new Date().toISOString() });
    await saveDay(day);
    rerender();
    const inp = document.querySelector('form[data-form="task-add"] input');
    if (inp) inp.focus();
  },
  'task-save': async (form) => {
    const text = form.text.value.trim();
    if (!text) return;
    await updateTask(form.dataset.id, (t) => { t.text = text; });
    closeSheet(true);
    rerender();
  },
  'ev-save': async (form) => {
    const day = getDay(curDate());
    day.events = day.events || [];
    day.events.push({ id: uid('e'), time: form.time.value, text: form.text.value.trim() });
    await saveDay(day);
    closeSheet(true);
    rerender();
  },
  'day-close-save': async (form) => {
    const day = getDay(curDate());
    const wasClosed = day.closed;
    day.note = form.note.value.trim();
    day.closed = true;
    day.closedAt = day.closedAt || new Date().toISOString();
    await saveDay(day);
    closeSheet(true);
    rerender();
    if (!wasClosed) {
      const c = ctx();
      const st = M.dayStats(c, day.date, today());
      const p = st.score == null ? null : Math.round(st.score * 100);
      toast(p != null && p >= c.settings.quotaGoal ? `Guter Tag: ${p} %. Jetzt Handy raus.` : `Abgeschlossen: ${p ?? 0} %. Morgen nicht zweimal.`);
    }
  },
};


// Logik der App: Routine, Tagesplan, Wochen-Quote, «nie zweimal», Training, Gewicht, Wochenbericht.
// Reine Funktionen ohne DOM, damit sie in Node getestet werden können.

import {
  addDays, daysBetween, weekdayIdx, weekStart, weekDays, fmtRange, fmtDayShort, fmtKg, fmtDelta,
  WD_SHORT, pct, round2, fmtNum,
} from './format.js';
import { sessionPRs, strengthIndex, fmtSet } from './progress.js';

export const DEFAULT_SETTINGS = {
  name: 'Miki',
  trainingGoal: 3, // Trainings pro Woche
  sabbath: 6, // Wochentag ohne Pflichten (0 = Mo … 6 = So, -1 = keiner)
  quotaGoal: 70, // ab so viel Prozent ist eine Woche gut
  morningTime: '07:00',
  eveningTime: '21:30',
  startDate: null, // ab diesem Tag zählt die App
};

export const SLOTS = [
  { id: 'morgen', name: 'Morgenroutine' },
  { id: 'abend', name: 'Abend' },
  { id: 'woche', name: 'Pro Woche' },
];

export const MAX_TASKS = 3;

// Startwerte, alles änderbar
export function defaultHabits(today) {
  const h = (order, slot, name, mini, extra = {}) => ({
    id: `h_default_${order}`, order, slot, name, mini, createdAt: today, archivedAt: null, ...extra,
  });
  return [
    h(1, 'morgen', 'Gebet', '2 Minuten'),
    h(2, 'morgen', 'Grosses Glas Wasser', ''),
    h(3, 'morgen', 'Wiegen', '', { auto: 'gewicht' }),
    h(4, 'abend', 'Handy raus aus dem Zimmer', 'Handy weg vom Bett'),
    h(5, 'abend', 'Lesen 20 Minuten', '1 Seite'),
    h(6, 'woche', 'Japanisch', '5 Minuten Vokabeln', { perWeek: 2 }),
  ];
}

// ---------- Grundlagen ----------

export function buildCtx(data) {
  const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  const daysByDate = new Map((data.days || []).map((d) => [d.date, d]));
  const weightsByDate = new Map((data.weights || []).map((w) => [w.date, w]));
  const habits = [...(data.habits || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const sessions = [...(data.sessions || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || '') < (b.createdAt || '') ? -1 : 1));
  return { settings, daysByDate, weightsByDate, habits, sessions, workouts: data.workouts || [], weeks: data.weeks || [] };
}

export function isSabbath(iso, settings) {
  return settings.sabbath >= 0 && weekdayIdx(iso) === settings.sabbath;
}

export function habitActiveOn(h, iso) {
  return (!h.createdAt || h.createdAt <= iso) && (!h.archivedAt || h.archivedAt > iso);
}

export function habitsFor(ctx, iso, slot) {
  return ctx.habits.filter((h) => h.slot === slot && habitActiveOn(h, iso));
}

export function dailyHabits(ctx, iso) {
  return ctx.habits.filter((h) => h.slot !== 'woche' && habitActiveOn(h, iso));
}

// 'voll' | 'mini' | null
export function checkState(ctx, h, iso) {
  const day = ctx.daysByDate.get(iso);
  const v = day && day.checks ? day.checks[h.id] : null;
  if (v) return v;
  if (h.auto === 'gewicht' && ctx.weightsByDate.has(iso)) return 'voll';
  return null;
}

// Zählt der Tag für die Quote? (nicht Sabbat, nicht vor dem Start, nicht in der Zukunft)
export function isCountable(ctx, iso, today) {
  if (iso > today) return false;
  if (isSabbath(iso, ctx.settings)) return false;
  if (ctx.settings.startDate && iso < ctx.settings.startDate) return false;
  return true;
}

export function tasksOf(day) {
  return (day && Array.isArray(day.tasks)) ? day.tasks : [];
}

// ---------- Tag ----------

export function dayStats(ctx, iso, today) {
  const day = ctx.daysByDate.get(iso) || null;
  const habits = dailyHabits(ctx, iso);
  let habDone = 0, habMini = 0;
  const missed = [];
  for (const h of habits) {
    const st = checkState(ctx, h, iso);
    if (st) { habDone++; if (st === 'mini') habMini++; } else missed.push(h.id);
  }
  const tasks = tasksOf(day);
  const counted = tasks.filter((t) => t.status !== 'dropped');
  const tasksDone = counted.filter((t) => t.status === 'done').length;
  const main = tasks.find((t) => t.main && t.status !== 'dropped') || null;
  const total = habits.length + counted.length;
  const done = habDone + tasksDone;
  return {
    date: iso,
    sabbath: isSabbath(iso, ctx.settings),
    countable: isCountable(ctx, iso, today),
    habTotal: habits.length,
    habDone,
    habMini,
    tasksTotal: counted.length,
    tasksDone,
    tasksMoved: tasks.filter((t) => t.status === 'moved').length,
    tasksDropped: tasks.filter((t) => t.status === 'dropped').length,
    mainSet: !!main,
    mainDone: !!(main && main.status === 'done'),
    closed: !!(day && day.closed),
    hasPlan: tasks.length > 0,
    score: total > 0 ? done / total : null,
    missed,
  };
}

// Kreis in der Wochenleiste: 'voll' (>= Ziel), 'teil', 'leer', 'sabbat', 'zukunft', 'vorher'
export function dayRing(ctx, iso, today) {
  if (isSabbath(iso, ctx.settings)) return 'sabbat';
  if (iso > today) return 'zukunft';
  if (ctx.settings.startDate && iso < ctx.settings.startDate) return 'vorher';
  const st = dayStats(ctx, iso, today);
  if (st.score == null || st.score === 0) return 'leer';
  return st.score * 100 >= ctx.settings.quotaGoal ? 'voll' : 'teil';
}

// Letzter zählender Tag vor "iso" (Sabbat wird übersprungen)
export function previousCountableDay(ctx, iso) {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(iso, -i);
    if (ctx.settings.startDate && d < ctx.settings.startDate) return null;
    if (!isSabbath(d, ctx.settings)) return d;
  }
  return null;
}

// «Nie zweimal hintereinander»: Was wurde am letzten zählenden Tag ausgelassen und ist heute noch offen?
export function neverTwice(ctx, today) {
  if (isSabbath(today, ctx.settings)) return null;
  const prev = previousCountableDay(ctx, today);
  if (!prev) return null;
  const habits = dailyHabits(ctx, today).filter((h) => habitActiveOn(h, prev));
  const list = habits.filter((h) => !checkState(ctx, h, prev) && !checkState(ctx, h, today));
  return list.length ? { date: prev, habits: list } : null;
}

// ---------- Wochen-Gewohnheiten (z.B. Japanisch 2× pro Woche) ----------

export function weeklyHabitCount(ctx, h, ws) {
  return weekDays(ws).filter((d) => checkState(ctx, h, d)).length;
}

// ---------- Training ----------

export function activeWorkouts(ctx) {
  return ctx.workouts.filter((w) => !w.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

// Einheiten mit "zuletzt" und der nächsten in der Reihe (die am längsten nicht gemacht wurde)
export function trainingOverview(ctx, today) {
  const last = new Map();
  for (const s of ctx.sessions) {
    if (!s.workoutId || s.date > today) continue;
    if (!last.has(s.workoutId) || s.date > last.get(s.workoutId)) last.set(s.workoutId, s.date);
  }
  const items = activeWorkouts(ctx).map((w) => {
    const lastDate = last.get(w.id) || null;
    return { ...w, lastDate, daysAgo: lastDate ? daysBetween(lastDate, today) : null };
  });
  // Mit festen Trainingstagen: die nächste geplante Einheit. Sonst die, die am längsten her ist.
  const planned = nextTraining(ctx, today);
  if (planned) return { items, nextId: planned.workout.id, nextDate: planned.date };
  let next = null;
  for (const it of items) {
    if (!next) { next = it; continue; }
    if (next.lastDate == null) continue;
    if (it.lastDate == null || it.lastDate < next.lastDate) next = it;
  }
  return { items, nextId: next ? next.id : null, nextDate: null };
}

// ---------- Feste Trainingstage ----------

export const MAKEUP_DAY = 5; // Samstag: verpasstes Training nachholen

export function scheduledOn(ctx, iso) {
  const wd = weekdayIdx(iso);
  return activeWorkouts(ctx).filter((w) => Array.isArray(w.days) && w.days.includes(wd));
}

export function hasSchedule(ctx) {
  return activeWorkouts(ctx).some((w) => Array.isArray(w.days) && w.days.length);
}

export function sessionsOn(ctx, iso) {
  return ctx.sessions.filter((s) => s.date === iso);
}

// Geplante Einheiten der Woche: erledigt (irgendwann in der Woche), verpasst oder offen
export function weekPlan(ctx, ws, today) {
  const sess = sessionsInWeek(ctx, ws);
  const used = new Set();
  const items = [];
  const since = ctx.settings.planSince || ctx.settings.startDate || null;
  for (const d of weekDays(ws)) {
    if (since && d < since) continue; // vor dem Plan gab es nichts zu verpassen
    for (const w of scheduledOn(ctx, d)) {
      const done = sess.find((s) => s.workoutId === w.id && !used.has(s.id)) || null;
      if (done) used.add(done.id);
      items.push({ date: d, workout: w, done, missed: !done && d < today });
    }
  }
  return items;
}

// Nächstes geplantes Training ab heute (heute zählt, solange noch nicht trainiert)
export function nextTraining(ctx, today) {
  if (!hasSchedule(ctx)) return null;
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i);
    const ws = weekStart(d);
    const plan = weekPlan(ctx, ws, today);
    const open = plan.find((p) => p.date === d && !p.done);
    if (open) return { date: d, workout: open.workout };
  }
  return null;
}

// Verpasste Einheiten dieser Woche, die am Samstag nachgeholt werden können
export function missedThisWeek(ctx, today) {
  return weekPlan(ctx, weekStart(today), today).filter((p) => p.missed);
}

// Packliste: morgens am Trainingstag (bis 12 Uhr) oder am Vorabend (ab 17 Uhr). Nicht am Sabbat.
export function bagReminder(ctx, today, hour) {
  if (isSabbath(today, ctx.settings)) return null;
  const todayOpen = weekPlan(ctx, weekStart(today), today).filter((p) => p.date === today && !p.done);
  const makeup = weekdayIdx(today) === MAKEUP_DAY ? missedThisWeek(ctx, today) : [];
  if (hour < 12) {
    const w = todayOpen[0] || makeup[0];
    if (w) return { date: today, workout: w.workout, when: 'heute' };
  }
  if (hour >= 17) {
    const tm = addDays(today, 1);
    const tmw = scheduledOn(ctx, tm).filter((w) => !sessionsOn(ctx, tm).some((s) => s.workoutId === w.id));
    if (tmw.length) return { date: tm, workout: tmw[0], when: 'morgen' };
  }
  return null;
}

export function sessionsInWeek(ctx, ws) {
  const end = addDays(ws, 6);
  return ctx.sessions.filter((s) => s.date >= ws && s.date <= end);
}

export function lastTraining(ctx, today) {
  let best = null;
  for (const s of ctx.sessions) if (s.date <= today && (!best || s.date >= best.date)) best = s;
  return best;
}

// Letzte Sätze einer Übung (gleiche Einheit bevorzugt), um die Felder vorzufüllen
export function lastSets(ctx, exerciseName, workoutId = null, excludeSessionId = null) {
  const name = String(exerciseName || '').trim().toLowerCase();
  if (!name) return null;
  let fallback = null;
  for (let i = ctx.sessions.length - 1; i >= 0; i--) {
    const s = ctx.sessions[i];
    if (s.id === excludeSessionId) continue;
    const ex = (s.exercises || []).find((e) => String(e.name || '').trim().toLowerCase() === name && (e.sets || []).length);
    if (!ex) continue;
    const hit = { date: s.date, sets: ex.sets };
    if (!workoutId || s.workoutId === workoutId) return hit;
    if (!fallback) fallback = hit;
  }
  return fallback;
}

export function sessionSetCount(s) {
  return (s.exercises || []).reduce((n, e) => n + (e.sets || []).length, 0);
}

// ---------- Gewicht ----------

export function sortedWeights(weights) {
  return [...weights].filter((w) => w && w.date && Number.isFinite(w.kg)).sort((a, b) => (a.date < b.date ? -1 : 1));
}

function avg(list) {
  return list.length ? list.reduce((s, w) => s + w.kg, 0) / list.length : null;
}

export function windowAvg(sorted, endIso, days = 7) {
  const start = addDays(endIso, -(days - 1));
  return avg(sorted.filter((w) => w.date >= start && w.date <= endIso));
}

// Gleitender 7-Tage-Schnitt an jedem Messtag
export function movingAvg(sorted, days = 7) {
  return sorted.map((w) => ({ date: w.date, kg: round2(windowAvg(sorted, w.date, days)) }));
}

export function weightStats(weights, today) {
  const sorted = sortedWeights(weights);
  const latest = sorted.length ? sorted[sorted.length - 1] : null;
  const avgNow = windowAvg(sorted, today, 7);
  const avgPrev = windowAvg(sorted, addDays(today, -7), 7);
  const avg30ago = windowAvg(sorted, addDays(today, -30), 7);
  const inLast7 = sorted.filter((w) => w.date > addDays(today, -7) && w.date <= today).length;
  return {
    count: sorted.length,
    latest,
    daysSinceLatest: latest ? daysBetween(latest.date, today) : null,
    avgNow: avgNow == null ? null : round2(avgNow),
    avgPrev: avgPrev == null ? null : round2(avgPrev),
    change7: avgNow != null && avgPrev != null ? round2(avgNow - avgPrev) : null,
    change30: avgNow != null && avg30ago != null ? round2(avgNow - avg30ago) : null,
    inLast7,
  };
}

// ---------- Woche ----------

export function weekSummary(ctx, ws, today) {
  const days = weekDays(ws);
  const end = days[6];
  const status = end < today ? 'vorbei' : ws > today ? 'zukunft' : 'laufend';
  const stats = days.map((d) => dayStats(ctx, d, today));
  // Heute zählt erst, wenn der Tag abgeschlossen ist (sonst drückt ein halber Tag die Quote)
  for (const s of stats) s.pending = s.date === today && s.countable && !s.closed;
  const counted = stats.filter((s) => s.countable && !s.pending);

  const sum = (k) => counted.reduce((n, s) => n + s[k], 0);
  const routine = { done: sum('habDone'), total: sum('habTotal'), mini: sum('habMini') };
  const tasks = { done: sum('tasksDone'), total: sum('tasksTotal'), moved: sum('tasksMoved'), dropped: sum('tasksDropped') };
  const mainDays = { done: counted.filter((s) => s.mainDone).length, set: counted.filter((s) => s.mainSet).length };
  const closedDays = counted.filter((s) => s.closed).length;
  const planDays = counted.filter((s) => s.hasPlan).length;

  // pro Gewohnheit
  const perHabit = [];
  for (const h of ctx.habits) {
    if (h.slot === 'woche') continue;
    let done = 0, mini = 0, total = 0;
    for (const s of counted) {
      if (!habitActiveOn(h, s.date)) continue;
      total++;
      const st = checkState(ctx, h, s.date);
      if (st) { done++; if (st === 'mini') mini++; }
    }
    if (total) perHabit.push({ id: h.id, name: h.name, slot: h.slot, done, mini, total });
  }

  // zweimal hintereinander ausgelassen (zählende Tage, Sabbat überspringt)
  const doubleMisses = [];
  for (const h of ctx.habits) {
    if (h.slot === 'woche') continue;
    const seq = counted.filter((s) => habitActiveOn(h, s.date));
    for (let i = 1; i < seq.length; i++) {
      if (!checkState(ctx, h, seq[i - 1].date) && !checkState(ctx, h, seq[i].date)) {
        doubleMisses.push({ id: h.id, name: h.name, dates: [seq[i - 1].date, seq[i].date] });
        break;
      }
    }
  }

  // Wochen-Gewohnheiten
  const weekly = ctx.habits
    .filter((h) => h.slot === 'woche' && habitActiveOn(h, end > today ? today : end) && (h.perWeek || 0) > 0)
    .map((h) => ({ id: h.id, name: h.name, count: weeklyHabitCount(ctx, h, ws), target: h.perWeek }));

  // Training
  const sess = sessionsInWeek(ctx, ws);
  const training = { count: sess.length, goal: Number(ctx.settings.trainingGoal) || 0, names: sess.map((s) => s.name), mini: sess.filter((s) => s.mini).length };

  // Quote: Durchschnitt der Bereiche, die es diese Woche gibt
  const parts = [];
  if (routine.total) parts.push({ key: 'routine', v: routine.done / routine.total });
  if (tasks.total) parts.push({ key: 'aufgaben', v: tasks.done / tasks.total });
  // Wochenziele (Training, z.B. Japanisch) zählen in der laufenden Woche erst, wenn sie erreicht sind
  const weekGoal = (count, target) => status === 'vorbei' || (status === 'laufend' && count >= target);
  if (training.goal && weekGoal(training.count, training.goal)) parts.push({ key: 'training', v: Math.min(training.count, training.goal) / training.goal });
  for (const w of weekly) if (weekGoal(w.count, w.target)) parts.push({ key: 'woche:' + w.id, v: Math.min(w.count, w.target) / w.target });
  const quota = parts.length ? Math.round((parts.reduce((s, p) => s + p.v, 0) / parts.length) * 100) : null;

  // Gewicht
  const sorted = sortedWeights([...ctx.weightsByDate.values()]);
  const wIn = sorted.filter((w) => w.date >= ws && w.date <= end);
  const prevWs = addDays(ws, -7);
  const wPrev = sorted.filter((w) => w.date >= prevWs && w.date < ws);
  const wAvg = avg(wIn);
  const wPrevAvg = avg(wPrev);
  const weight = {
    count: wIn.length,
    avg: wAvg == null ? null : round2(wAvg),
    prevAvg: wPrevAvg == null ? null : round2(wPrevAvg),
    change: wAvg != null && wPrevAvg != null ? round2(wAvg - wPrevAvg) : null,
  };

  // Rekorde und Kraft-Index
  const prs = [];
  for (const se of sess) for (const p of sessionPRs(ctx.sessions, se.id)) prs.push({ ...p, date: se.date });
  const si = strengthIndex(ctx.sessions, end < today ? end : today);
  const siPrev = strengthIndex(ctx.sessions, addDays(ws, -1));
  const strength = { index: si.current, prev: siPrev.current, change: si.current != null && siPrev.current != null ? Math.round((si.current - siPrev.current) * 10) / 10 : null };
  const missed = weekPlan(ctx, ws, today).filter((p) => p.missed).map((p) => ({ date: p.date, name: p.workout.name }));

  const weekRec = ctx.weeks.find((w) => w.week === ws) || null;

  return {
    ws, end, status, days: stats, countableDays: counted.length,
    routine, tasks, mainDays, closedDays, planDays, perHabit, doubleMisses, weekly, training, weight, prs, strength, missed,
    quota, good: quota != null && quota >= ctx.settings.quotaGoal, quotaGoal: ctx.settings.quotaGoal,
    note: weekRec ? weekRec.note || '' : '',
  };
}

// ---------- Wochenbericht (Text zum Kopieren für Claude) ----------

export function weekReport(sum, name = 'Miki') {
  const L = [];
  const f = (d, t) => `${d}/${t}`;
  L.push(`Wochenbericht ${name} – ${fmtRange(sum.ws, sum.end)}${sum.status === 'laufend' ? ' (Zwischenstand)' : ''}`);
  L.push(`Quote: ${sum.quota == null ? '–' : sum.quota + ' %'} (Ziel ${sum.quotaGoal} %)`);
  L.push('');
  L.push(`Routine: ${f(sum.routine.done, sum.routine.total)}${sum.routine.mini ? ` (davon ${sum.routine.mini}× Mini)` : ''}`);
  for (const h of sum.perHabit) L.push(`- ${h.name}: ${f(h.done, h.total)}${h.mini ? ` (${h.mini}× Mini)` : ''}`);
  for (const w of sum.weekly) L.push(`- ${w.name}: ${w.count}× (Ziel ${w.target}×)`);
  L.push('');
  const extra = [];
  if (sum.tasks.moved) extra.push(`${sum.tasks.moved} verschoben`);
  if (sum.tasks.dropped) extra.push(`${sum.tasks.dropped} gestrichen`);
  L.push(`Aufgaben: ${f(sum.tasks.done, sum.tasks.total)} erledigt${extra.length ? ', ' + extra.join(', ') : ''}`);
  L.push(`Wichtigste Aufgabe erledigt: ${f(sum.mainDays.done, sum.countableDays)} Tage`);
  L.push(`Tagesplan geschrieben: ${f(sum.planDays, sum.countableDays)} Tage`);
  L.push(`Tag abgeschlossen: ${f(sum.closedDays, sum.countableDays)} Tage`);
  L.push('');
  L.push(`Training: ${sum.training.count}/${sum.training.goal}${sum.training.names.length ? ` (${sum.training.names.join(', ')})` : ''}${sum.training.mini ? `, davon ${sum.training.mini}× Mini` : ''}`);
  if (sum.missed && sum.missed.length) L.push(`Verpasst: ${sum.missed.map((m) => `${m.name} (${fmtDayShort(m.date)})`).join(', ')}`);
  if (sum.prs && sum.prs.length) L.push(`Rekorde: ${sum.prs.map((p) => `${p.name} ${fmtSet(p.kg, p.reps)}`).join(', ')}`);
  if (sum.strength && sum.strength.index != null) L.push(`Kraft-Index: ${sum.strength.index}${sum.strength.change != null ? ` (${sum.strength.change >= 0 ? '+' : '−'}${Math.abs(sum.strength.change)} zur Vorwoche)` : ''}`);
  if (sum.weight.count) {
    L.push(`Gewicht: Schnitt ${fmtKg(sum.weight.avg)} kg aus ${sum.weight.count} Messungen${sum.weight.change != null ? ` (Vorwoche ${fmtKg(sum.weight.prevAvg)}, ${fmtDelta(sum.weight.change, 2)} kg)` : ''}`);
  } else {
    L.push('Gewicht: keine Messung');
  }
  if (sum.doubleMisses.length) {
    L.push('');
    L.push('Zweimal hintereinander ausgelassen:');
    for (const m of sum.doubleMisses) L.push(`- ${m.name} (${m.dates.map((d) => fmtDayShort(d)).join(' + ')})`);
  }
  L.push('');
  L.push('Tage: ' + sum.days.map((d, i) => `${WD_SHORT[i]} ${d.sabbath ? 'Sabbat' : d.pending ? 'läuft' : !d.countable ? '–' : d.score == null ? '0 %' : pct(d.habDone + d.tasksDone, d.habTotal + d.tasksTotal) + ' %'}`).join(' · '));
  if (sum.note) {
    L.push('');
    L.push(`Notiz: ${sum.note}`);
  }
  return L.join('\n');
}

export { weekStart, weekDays };

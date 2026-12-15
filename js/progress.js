// Trainingsfortschritt: Wiederholungs-Ziele, geschätztes 1RM, Verlauf, Rekorde,
// Vorschlag für progressive Überlastung und Kraft-Index. Reine Funktionen, in Node testbar.

import { addDays, weekStart, round1, round2, fmtNum } from './format.js';

export const DEFAULT_INCREMENT = 2.5;

export function normName(n) {
  return String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

const RANGE_RE = /^\s*(\d+)\s*(?:[–\-—]\s*(\d+))?\s*$/;

// "4–8" -> {min:4,max:8}, "10" -> {min:10,max:10}
export function parseRange(s) {
  const m = RANGE_RE.exec(String(s ?? ''));
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

// Ziel pro Satz. "7–11" gilt für alle Sätze, "7–11, 11–14, 11–14" pro Satz.
export function repTargets(reps, sets) {
  const n = Math.max(1, Number(sets) || 1);
  const parts = String(reps ?? '').split(/[,/;]/).map(parseRange).filter(Boolean);
  if (!parts.length) return Array.from({ length: n }, () => null);
  return Array.from({ length: n }, (_, i) => parts[Math.min(i, parts.length - 1)]);
}

// "3 × 4–8" oder "1 × 7–11, 2 × 11–14"
export function fmtTarget(reps, sets) {
  const t = repTargets(reps, sets);
  if (!t[0]) return sets ? `${sets} Sätze` : '';
  const groups = [];
  for (const r of t) {
    const label = r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.n++;
    else groups.push({ label, n: 1 });
  }
  return groups.map((g) => `${g.n} × ${g.label}`).join(', ');
}

// Geschätztes 1RM (Epley)
export function e1rm(kg, reps) {
  const w = Number(kg) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  return w * (1 + r / 30);
}

function sortSessions(sessions) {
  return [...sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || '') < (b.createdAt || '') ? -1 : 1));
}

// Verlauf einer Übung über alle Trainings (älteste zuerst), mit Bestsatz und Rekord-Markierung
export function exerciseHistory(sessions, name) {
  const key = normName(name);
  const entries = [];
  for (const s of sortSessions(sessions)) {
    for (const ex of s.exercises || []) {
      if (normName(ex.name) !== key) continue;
      const sets = (ex.sets || []).filter((x) => (Number(x.reps) || 0) > 0);
      if (sets.length) entries.push({ date: s.date, sessionId: s.id, sets });
    }
  }
  // Körpergewichts-Übung: nie Zusatzgewicht -> Wiederholungen zählen
  const bodyweight = entries.length > 0 && entries.every((h) => h.sets.every((x) => !((Number(x.kg) || 0) > 0)));
  let max = -Infinity;
  entries.forEach((h, i) => {
    let best = null;
    for (const x of h.sets) {
      const score = bodyweight ? Number(x.reps) || 0 : e1rm(x.kg, x.reps);
      if (!best || score > best.score) best = { kg: Number(x.kg) || 0, reps: Number(x.reps) || 0, score };
    }
    h.best = best;
    h.volume = h.sets.reduce((a, x) => a + (Number(x.kg) || 0) * (Number(x.reps) || 0), 0);
    h.pr = i > 0 && best.score > max + 1e-9;
    if (best.score > max) max = best.score;
  });
  const bestEntry = entries.reduce((b, h) => (!b || h.best.score > b.best.score ? h : b), null);
  return { name, entries, bodyweight, best: bestEntry ? bestEntry.best : null, bestDate: bestEntry ? bestEntry.date : null };
}

// Alle Übungsnamen aus den Trainings (Schreibweise vom letzten Mal)
export function exerciseNames(sessions) {
  const map = new Map();
  for (const s of sortSessions(sessions)) for (const ex of s.exercises || []) if ((ex.sets || []).length) map.set(normName(ex.name), ex.name);
  return map;
}

// Rekorde, die in diesem Training gefallen sind
export function sessionPRs(sessions, sessionId) {
  const s = sessions.find((x) => x.id === sessionId);
  if (!s) return [];
  const out = [];
  const seen = new Set();
  for (const ex of s.exercises || []) {
    const key = normName(ex.name);
    if (seen.has(key)) continue;
    seen.add(key);
    const h = exerciseHistory(sessions, ex.name);
    const e = h.entries.find((x) => x.sessionId === sessionId);
    if (e && e.pr) out.push({ name: ex.name, kg: e.best.kg, reps: e.best.reps, bodyweight: h.bodyweight });
  }
  return out;
}

export function fmtSet(kg, reps) {
  const w = Number(kg) || 0;
  return w > 0 ? `${fmtNum(w)}×${reps}` : `${reps} Wdh`;
}

// Vorschlag fürs heutige Training (doppelte Progression)
export function suggestion(lastSets, targets, increment = DEFAULT_INCREMENT) {
  const work = (lastSets || []).filter((s) => (Number(s.reps) || 0) > 0);
  const inc = Number(increment) > 0 ? Number(increment) : DEFAULT_INCREMENT;
  const t = (targets || []).filter(Boolean);
  if (!work.length) {
    return { kind: 'neu', kg: null, text: t.length ? `Erstes Mal: Wähl ein Gewicht für ${t[0].min}–${t[0].max} Wdh.` : 'Erstes Mal: Gewicht notieren.' };
  }
  const kg = Math.max(...work.map((s) => Number(s.kg) || 0));
  if (!t.length) return { kind: 'info', kg, text: `Letztes Mal ${fmtNum(kg)} kg.` };
  const n = targets.length;
  const allTop = work.length >= n && targets.every((tt, i) => !tt || (Number(work[i].reps) || 0) >= tt.max);
  if (allTop) {
    const next = round2(kg + inc);
    return { kind: 'hoch', kg: next, text: kg > 0 ? `Alle Sätze oben: heute ${fmtNum(next)} kg.` : `Alle Sätze oben: heute mit ${fmtNum(next)} kg Zusatzgewicht.` };
  }
  const below = targets.some((tt, i) => tt && work[i] && (Number(work[i].reps) || 0) < tt.min);
  if (below) return { kind: 'halten', kg, text: `${kg > 0 ? `Bleib bei ${fmtNum(kg)} kg` : 'Gleich weiter'}, bis jeder Satz im Zielbereich ist.` };
  return { kind: 'mehr', kg, text: `${kg > 0 ? `Bleib bei ${fmtNum(kg)} kg` : 'Gleich weiter'}, hol mehr Wiederholungen.` };
}

// Kraft-Index pro Woche (verkettet): startet bei 100. Von Woche zu Woche zählt die durchschnittliche
// Veränderung der Übungen, die es in beiden Wochen gibt. Neue Übungen verfälschen die Linie so nicht.
export function strengthIndex(sessions, today) {
  const sorted = sortSessions(sessions).filter((s) => s.date <= today);
  if (!sorted.length) return { points: [], current: null, change: null, exercises: 0 };
  const names = exerciseNames(sorted);
  const hist = [...names.values()].map((n) => exerciseHistory(sorted, n)).filter((h) => h.entries.length);
  const last = new Map(); // Übung -> letzter Wochenbestwert
  const points = [];
  let index = 100;
  const lastWeek = weekStart(today);
  for (let w = weekStart(sorted[0].date); w <= lastWeek; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const known = new Set(last.keys());
    const ratios = [];
    for (const h of hist) {
      let best = null;
      for (const e of h.entries) if (e.date >= w && e.date <= end && (best == null || e.best.score > best)) best = e.best.score;
      if (best == null || best <= 0) {
        if (known.has(h.name)) ratios.push(1); // nicht trainiert: bleibt gleich
        continue;
      }
      if (known.has(h.name)) ratios.push(best / last.get(h.name));
      last.set(h.name, best);
    }
    if (ratios.length) index *= ratios.reduce((a, b) => a + b, 0) / ratios.length;
    points.push({ date: w, v: round1(index) });
  }
  const current = points.length ? points[points.length - 1].v : null;
  const prev = points.length > 1 ? points[points.length - 2].v : null;
  return { points, current, change: current != null && prev != null ? round1(current - prev) : null, exercises: last.size };
}

// Gewichts-Graph als SVG-Text (ohne Bibliothek). Punkte = Tageswerte, Linie = 7-Tage-Schnitt.

import { addDays, daysBetween, fmtKg, MONTHS_SHORT } from './format.js';
import { movingAvg } from './model.js';

function niceStep(range) {
  const steps = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100];
  for (const s of steps) if (range / s <= 5) return s;
  return 200;
}

function label(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d}. ${MONTHS_SHORT[m - 1]}`;
}

// sorted: [{date, kg}] aufsteigend; from/to: Zeitraum
export function weightChart(sorted, { from, to, width = 360, height = 220 } = {}) {
  const pts = sorted.filter((w) => w.date >= from && w.date <= to);
  if (!pts.length) {
    return `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="Noch keine Messungen in diesem Zeitraum"><text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="ch-empty">Noch keine Messungen in diesem Zeitraum</text></svg>`;
  }
  const avgAll = movingAvg(sorted);
  const avg = avgAll.filter((a) => a.date >= from && a.date <= to);
  const vals = pts.map((p) => p.kg).concat(avg.map((a) => a.kg));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1) { const mid = (hi + lo) / 2; lo = mid - 0.5; hi = mid + 0.5; }
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;

  const padL = 44, padR = 12, padT = 12, padB = 26;
  const W = width - padL - padR, H = height - padT - padB;
  const span = Math.max(1, daysBetween(from, to));
  const x = (iso) => padL + (daysBetween(from, iso) / span) * W;
  const y = (kg) => padT + (1 - (kg - lo) / (hi - lo)) * H;

  const out = [];
  out.push(`<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="Gewichtsverlauf">`);
  // Raster + Beschriftung links
  for (let v = lo; v <= hi + 1e-9; v += step) {
    const yy = y(v).toFixed(1);
    out.push(`<line x1="${padL}" x2="${width - padR}" y1="${yy}" y2="${yy}" class="ch-grid"/>`);
    out.push(`<text x="${padL - 6}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" class="ch-lab">${fmtKg(v)}</text>`);
  }
  // Datum unten (4–5 Marken)
  const ticks = Math.min(4, span);
  for (let i = 0; i <= ticks; i++) {
    const d = addDays(from, Math.round((span * i) / ticks));
    const anchor = i === 0 ? 'start' : i === ticks ? 'end' : 'middle';
    out.push(`<text x="${x(d).toFixed(1)}" y="${height - 6}" text-anchor="${anchor}" class="ch-lab">${label(d)}</text>`);
  }
  // Tageswerte
  for (const p of pts) out.push(`<circle cx="${x(p.date).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="2.6" class="ch-dot"/>`);
  // 7-Tage-Schnitt
  if (avg.length > 1) {
    const d = avg.map((a, i) => `${i ? 'L' : 'M'}${x(a.date).toFixed(1)},${y(a.kg).toFixed(1)}`).join(' ');
    out.push(`<path d="${d}" class="ch-avg"/>`);
  }
  const last = avg[avg.length - 1];
  if (last) out.push(`<circle cx="${x(last.date).toFixed(1)}" cy="${y(last.kg).toFixed(1)}" r="4.5" class="ch-last"/>`);
  out.push('</svg>');
  return out.join('');
}

// Allgemeiner Linien-Graph: points [{date, v}] aufsteigend
export function lineChart(points, { width = 360, height = 190, fmt = (v) => String(v), empty = 'Noch keine Daten', step = null, label = 'Verlauf' } = {}) {
  if (!points.length) {
    return `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="${empty}"><text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="ch-empty">${empty}</text></svg>`;
  }
  const vals = points.map((p) => p.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const st = step || niceStep(hi - lo);
  lo = Math.floor(lo / st) * st;
  hi = Math.ceil(hi / st) * st;
  if (hi === lo) hi = lo + st;
  const padL = 44, padR = 14, padT = 12, padB = 26;
  const W = width - padL - padR, H = height - padT - padB;
  const from = points[0].date, to = points[points.length - 1].date;
  const span = Math.max(1, daysBetween(from, to));
  const x = (iso) => points.length === 1 ? padL + W / 2 : padL + (daysBetween(from, iso) / span) * W;
  const y = (v) => padT + (1 - (v - lo) / (hi - lo)) * H;
  const out = [`<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="${label}">`];
  let guard = 0;
  for (let v = lo; v <= hi + 1e-9 && guard < 12; v += st, guard++) {
    const yy = y(v).toFixed(1);
    out.push(`<line x1="${padL}" x2="${width - padR}" y1="${yy}" y2="${yy}" class="ch-grid"/>`);
    out.push(`<text x="${padL - 6}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" class="ch-lab">${fmt(Math.round(v * 100) / 100)}</text>`);
  }
  const ticks = points.length === 1 ? 0 : Math.min(3, span);
  for (let i = 0; i <= ticks; i++) {
    const d = points.length === 1 ? from : addDays(from, Math.round((span * i) / ticks));
    const anchor = points.length === 1 ? 'middle' : i === 0 ? 'start' : i === ticks ? 'end' : 'middle';
    out.push(`<text x="${x(d).toFixed(1)}" y="${height - 6}" text-anchor="${anchor}" class="ch-lab">${label2(d)}</text>`);
  }
  if (points.length > 1) {
    out.push(`<path d="${points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}" class="ch-avg"/>`);
  }
  for (const p of points) out.push(`<circle cx="${x(p.date).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${p.pr ? 4.5 : 3}" class="${p.pr ? 'ch-pr' : 'ch-dot2'}"/>`);
  const last = points[points.length - 1];
  out.push(`<circle cx="${x(last.date).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="4.5" class="ch-last"/>`);
  out.push('</svg>');
  return out.join('');
}

function label2(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d}. ${MONTHS_SHORT[m - 1]}`;
}

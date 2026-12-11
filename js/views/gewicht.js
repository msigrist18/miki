// Tab «Gewicht»: täglich eintragen, Graph mit 7-Tage-Schnitt.

import { S, ctx, today, save, remove, rerender } from '../state.js';
import { openSheet, closeSheet, sheetHead, toast, notice, ask, $ } from '../ui.js';
import * as M from '../model.js';
import { weightChart } from '../chart.js';
import { fmtDayShort, fmtDate, addDays, fmtKg, fmtDelta, parseNum, relDays } from '../format.js';

const RANGES = [['1m', '1 Monat', 30], ['3m', '3 Monate', 90], ['1j', '1 Jahr', 365], ['alle', 'Alles', null]];

function validKg(v) {
  return Number.isFinite(v) && v >= 30 && v <= 250;
}

export function render() {
  const t = today();
  const sorted = M.sortedWeights(S.weights);
  const st = M.weightStats(S.weights, t);
  const todayEntry = S.weights.find((w) => w.date === t);
  const head = '<h1>Gewicht</h1>';
  const parts = [];

  parts.push(`<section class="card pad">
    <form data-form="w-today" class="wform" autocomplete="off">
      <label class="wlabel" for="w-kg">${todayEntry ? 'Heute eingetragen' : 'Heute'}</label>
      <div class="wrow"><input id="w-kg" class="input big-input" name="kg" inputmode="decimal" placeholder="${st.latest ? fmtKg(st.latest.kg) : '72.5'}" value="${todayEntry ? fmtKg(todayEntry.kg) : ''}" aria-label="Gewicht in kg"><span class="unit">kg</span>
      <button type="submit" class="btn">${todayEntry ? 'Ändern' : 'Speichern'}</button></div>
    </form>
  </section>`);

  if (st.count && st.daysSinceLatest >= 3) {
    parts.push(notice({ kind: 'warn', title: `Letzte Messung ${relDays(st.daysSinceLatest)}`, text: 'Wiegen dauert 10 Sekunden. Am besten morgens, nach dem WC, vor dem Essen.' }));
  }

  if (st.count) {
    parts.push(`<div class="stat-grid">
      <div class="stat"><div class="k">7-Tage-Schnitt</div><div class="v">${st.avgNow == null ? '–' : fmtKg(st.avgNow)}<small> kg</small></div></div>
      <div class="stat"><div class="k">zur Vorwoche</div><div class="v">${st.change7 == null ? '–' : fmtDelta(st.change7, 2)}<small> kg</small></div></div>
      <div class="stat"><div class="k">in 30 Tagen</div><div class="v">${st.change30 == null ? '–' : fmtDelta(st.change30, 2)}<small> kg</small></div></div>
      <div class="stat"><div class="k">Messungen (7 Tage)</div><div class="v">${st.inLast7}<small>/7</small></div></div>
    </div>`);
  }

  const r = RANGES.find((x) => x[0] === S.weightRange) || RANGES[0];
  const first = sorted[0] ? addDays(sorted[0].date, -2) : null;
  let from = r[2] ? addDays(t, -r[2]) : (first || addDays(t, -30));
  if (first && first > from) from = first;
  parts.push(`<div class="chips">${RANGES.map(([k, l]) => `<button type="button" class="${k === r[0] ? 'on' : ''}" data-act="w-range" data-r="${k}">${l}</button>`).join('')}</div>`);
  parts.push(`<section class="card chart-card">${weightChart(sorted, { from: from < t ? from : addDays(t, -7), to: t })}
    <div class="legend"><span><i class="lg-dot"></i>Tageswert</span><span><i class="lg-line"></i>7-Tage-Schnitt</span></div></section>`);
  parts.push('<p class="small muted tip">Einzelne Tage schwanken oft um 1–2 kg (Wasser, Salz, Essen). Achte auf die Linie, nicht auf den einzelnen Punkt.</p>');

  parts.push(`<div class="section-title-row"><div class="section-title">Messungen</div><button type="button" class="linkbtn" data-act="w-add">Nachtragen</button></div>`);
  if (sorted.length) {
    const rows = [...sorted].reverse().slice(0, 40).map((w, i, arr) => {
      const prev = arr[i + 1];
      const d = prev ? w.kg - prev.kg : null;
      return `<button type="button" class="row" data-act="w-edit" data-date="${w.date}"><div class="main"><div class="title">${fmtDayShort(w.date)}</div></div>
        <div class="right">${fmtKg(w.kg)} kg${d != null ? `<div class="sub">${fmtDelta(d, 2)}</div>` : ''}</div></button>`;
    }).join('');
    parts.push(`<div class="list">${rows}</div>`);
  } else {
    parts.push('<div class="empty">Noch keine Messungen.</div>');
  }
  return { head, body: parts.join('') };
}

export function openWeightSheet(date = null) {
  const d = date || today();
  const w = S.weights.find((x) => x.date === d);
  const st = M.weightStats(S.weights, today());
  openSheet(`${sheetHead(w ? 'Gewicht ändern' : 'Gewicht eintragen')}
    <form data-form="w-save" autocomplete="off">
      <label class="field"><span>Datum</span><input class="input" type="date" name="date" value="${d}" max="${today()}" required></label>
      <label class="field"><span>Gewicht (kg)</span><input class="input big-input" name="kg" inputmode="decimal" value="${w ? fmtKg(w.kg) : ''}" placeholder="${st.latest ? fmtKg(st.latest.kg) : '72.5'}" required></label>
      <button type="submit" class="btn block">Speichern</button>
      ${w ? `<button type="button" class="btn danger block mt" data-act="w-del" data-date="${d}">Löschen</button>` : ''}
    </form>`);
  setTimeout(() => { const f = $('#sheet-root form'); if (f) f.kg.focus(); }, 80);
}

async function saveWeight(date, raw) {
  const kg = parseNum(raw);
  if (!validKg(kg)) { toast('Bitte ein Gewicht in kg eingeben, z.B. 72.4'); return false; }
  await save('weights', { date, kg: Math.round(kg * 100) / 100, savedAt: new Date().toISOString() });
  return true;
}

export const actions = {
  'w-range': (el) => { S.weightRange = el.dataset.r; rerender(); },
  'w-add': () => openWeightSheet(null),
  'w-edit': (el) => openWeightSheet(el.dataset.date),
  'w-del': async (el) => {
    if (!(await ask('Messung löschen?', `Messung vom ${fmtDate(el.dataset.date)} löschen?`, 'Löschen', true))) return;
    await remove('weights', el.dataset.date);
    closeSheet(true);
    rerender();
  },
};

export const forms = {
  'w-today': async (form) => {
    if (await saveWeight(today(), form.kg.value)) {
      rerender();
      const st = M.weightStats(S.weights, today());
      toast(st.avgNow != null ? `Gespeichert. 7-Tage-Schnitt: ${fmtKg(st.avgNow)} kg` : 'Gespeichert.');
    }
  },
  'w-save': async (form) => {
    if (await saveWeight(form.date.value, form.kg.value)) {
      closeSheet(true);
      rerender();
      toast('Gespeichert.');
    }
  },
};


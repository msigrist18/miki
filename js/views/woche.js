// Tab «Woche»: Wochen-Quote, Rückblick, Wochenbericht für Claude, Einstellungen, Backup.

import * as db from '../db.js';
import { S, ctx, today, save, saveSettings, load, rerender } from '../state.js';
import { ICON, openSheet, closeSheet, setSheetBody, sheetHead, toast, notice, ask, askPassword, bar, SH, $ } from '../ui.js';
import * as M from '../model.js';
import { esc, fmtRange, weekStart, addDays, daysBetween, WD_SHORT, pct, uid } from '../format.js';
import { encryptPayload, decryptFile, inspectFile, backupFileName, deliverFile } from '../backup.js';
import { openReminders } from '../ics.js';

export const VERSION = '1.1.0';

function curWs() {
  return S.weekStart || weekStart(today());
}

function ring(p, good) {
  const r = 46, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, p || 0));
  return `<svg viewBox="0 0 110 110" class="qring ${good ? 'ok' : ''}" aria-hidden="true">
    <circle cx="55" cy="55" r="${r}" class="qr-bg"/>
    <circle cx="55" cy="55" r="${r}" class="qr-fg" stroke-dasharray="${((v / 100) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 55 55)"/>
    <line x1="55" y1="3" x2="55" y2="15" class="qr-mark" transform="rotate(${(S.settings.quotaGoal / 100) * 360} 55 55)"/>
  </svg>`;
}

function line(label, done, total, extra = '') {
  return `<div class="qline"><div class="qtop"><span>${label}</span><span class="num">${done}/${total}${extra}</span></div>${bar(done, total, total && done >= total ? 'ok' : '')}</div>`;
}

export function render() {
  const c = ctx();
  const t = today();
  const ws = curWs();
  const sum = M.weekSummary(c, ws, t);
  const isCurrent = ws === weekStart(t);
  const statusText = sum.status === 'laufend' ? 'diese Woche' : sum.status === 'zukunft' ? 'kommt noch' : (daysBetween(ws, weekStart(t)) === 7 ? 'letzte Woche' : 'vorbei');
  const head = `<h1>Woche</h1>
    <div class="weekbar"><button type="button" class="iconbtn" data-act="wk-nav" data-dir="-1" aria-label="Woche zurück">${ICON.left}</button>
    <button type="button" class="wlabel2" data-act="wk-now"><strong>${fmtRange(ws, addDays(ws, 6))}</strong><span>${statusText}</span></button>
    <button type="button" class="iconbtn" data-act="wk-nav" data-dir="1" aria-label="Woche vor">${ICON.right}</button></div>`;

  const parts = [];
  if (isCurrent && S.settings.startDate) {
    const lb = S.settings.lastBackup;
    const age = lb ? daysBetween(lb, t) : null;
    if (age == null || age >= 7) {
      parts.push(notice({ kind: 'warn', title: age == null ? 'Noch kein Backup' : `Letztes Backup vor ${age} Tagen`, text: 'Deine Daten liegen nur auf diesem iPhone. Ein Backup in iCloud Drive schützt sie.',
        actions: '<button type="button" class="btn small" data-act="backup">Backup erstellen</button>' }));
    }
  }

  const q = sum.quota;
  const label = sum.status === 'zukunft' ? 'Noch nicht begonnen'
    : sum.status === 'laufend' ? (q == null ? 'Noch nichts erfasst' : `Zwischenstand${sum.good ? ' – auf Kurs' : ''}`)
    : q == null ? 'Nichts erfasst' : sum.good ? 'Gute Woche' : `Unter ${sum.quotaGoal} %`;
  const rows = [];
  if (sum.routine.total) rows.push(line('Routine', sum.routine.done, sum.routine.total, sum.routine.mini ? ` <small>(${sum.routine.mini}× Mini)</small>` : ''));
  if (sum.tasks.total) rows.push(line('Aufgaben', sum.tasks.done, sum.tasks.total));
  if (sum.training.goal) rows.push(line('Training', sum.training.count, sum.training.goal));
  for (const w of sum.weekly) rows.push(line(esc(w.name), w.count, w.target));
  parts.push(`<section class="card quota">
    <div class="qhead"><div class="qring-wrap">${ring(q, sum.good)}<div class="qnum">${q == null ? '–' : q}<small>${q == null ? '' : '%'}</small></div></div>
      <div class="qtext"><div class="qlabel ${sum.good ? 'ok' : ''}">${label}</div><div class="small muted">${sum.quotaGoal} % ist eine gute Woche.${sum.status === 'laufend' ? ' Wochenziele zählen, sobald erreicht.' : ''}</div></div></div>
    ${rows.join('')}
    <div class="daysrow">${sum.days.map((d, i) => {
      const v = d.sabbath ? 'S' : d.pending ? '·' : !d.countable ? '–' : `${pct(d.habDone + d.tasksDone, d.habTotal + d.tasksTotal) ?? 0}`;
      const good = !d.sabbath && d.countable && !d.pending && d.score != null && d.score * 100 >= sum.quotaGoal;
      return `<button type="button" class="dcol ${good ? 'ok' : ''} ${d.sabbath ? 'sab' : ''}" data-act="wk-day" data-date="${d.date}"><span class="wd">${WD_SHORT[i]}</span><span class="dv">${v}</span></button>`;
    }).join('')}</div>
  </section>`);

  if (sum.doubleMisses.length) {
    parts.push(notice({ kind: 'red', title: 'Zweimal hintereinander ausgelassen', text: sum.doubleMisses.map((m) => esc(m.name)).join(', ') + '. Kein Drama, aber genau hier brechen Routinen. Morgen die Mini-Version.' }));
  }

  if (sum.perHabit.length) {
    parts.push('<div class="section-title">Gewohnheiten</div>');
    parts.push(`<div class="list">${sum.perHabit.map((h) => `<div class="row static"><div class="main"><div class="title">${esc(h.name)}</div>${h.mini ? `<div class="sub">${h.mini}× Mini</div>` : ''}</div><div class="right num">${h.done}/${h.total}</div></div>`).join('')}</div>`);
  }

  const extra = [];
  extra.push(`<div class="kv"><span class="k">Wichtigste Aufgabe erledigt</span><span>${sum.mainDays.done}/${sum.countableDays} Tage</span></div>`);
  extra.push(`<div class="kv"><span class="k">Tagesplan geschrieben</span><span>${sum.planDays}/${sum.countableDays} Tage</span></div>`);
  extra.push(`<div class="kv"><span class="k">Tag abgeschlossen</span><span>${sum.closedDays}/${sum.countableDays} Tage</span></div>`);
  if (sum.tasks.moved || sum.tasks.dropped) extra.push(`<div class="kv"><span class="k">Verschoben / gestrichen</span><span>${sum.tasks.moved} / ${sum.tasks.dropped}</span></div>`);
  extra.push(`<div class="kv"><span class="k">Gewicht (Schnitt)</span><span>${sum.weight.avg == null ? '–' : sum.weight.avg.toFixed(2) + ' kg'}${sum.weight.change != null ? ` <small class="muted">(${sum.weight.change > 0 ? '+' : sum.weight.change < 0 ? '−' : '±'}${Math.abs(sum.weight.change).toFixed(2)})</small>` : ''}</span></div>`);
  parts.push(`<section class="card pad">${extra.join('')}</section>`);

  parts.push(`<label class="field"><span>Notiz zur Woche (kommt in den Bericht)</span><textarea class="input" data-change="week-note" maxlength="500" placeholder="Was war los? Was nimmst du mit?">${esc(sum.note)}</textarea></label>`);
  parts.push(`<button type="button" class="btn block" data-act="report">Wochenbericht für Claude</button>`);
  parts.push('<p class="small muted center">Kopieren und im Chat einfügen. Dann gehen wir die Woche zusammen durch.</p>');

  // Einstellungen
  const s = S.settings;
  parts.push('<div class="section-title">Einstellungen</div>');
  parts.push(`<div class="list">
    <button type="button" class="row" data-act="habits"><div class="main"><div class="title">Routine & Gewohnheiten</div><div class="sub">${c.habits.filter((h) => M.habitActiveOn(h, t)).length} aktiv</div></div><span class="chev">${ICON.right}</span></button>
    <label class="row"><div class="main"><div class="title">Trainings pro Woche</div></div><select class="mini-select" data-change="set-goal">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${Number(s.trainingGoal) === n ? 'selected' : ''}>${n}×</option>`).join('')}</select></label>
    <label class="row"><div class="main"><div class="title">Sabbat</div><div class="sub">An diesem Tag will die App nichts</div></div><select class="mini-select" data-change="set-sabbath">${[[6, 'Sonntag'], [5, 'Samstag'], [-1, 'keiner']].map(([v, l]) => `<option value="${v}" ${Number(s.sabbath) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="row"><div class="main"><div class="title">Name</div></div><input class="mini-input" data-change="set-name" value="${esc(s.name)}" maxlength="30"></label>
    <button type="button" class="row" data-act="reminders"><div class="main"><div class="title">Kalender-Erinnerungen</div><div class="sub">Morgens ${esc(s.morningTime)}, abends ${esc(s.eveningTime)}</div></div><span class="chev">${ICON.right}</span></button>
  </div>`);
  parts.push('<div class="section-title">Daten</div>');
  parts.push(`<div class="list">
    <button type="button" class="row" data-act="backup"><div class="main"><div class="title">Backup erstellen</div><div class="sub">${s.lastBackup ? `Letztes: ${s.lastBackup.split('-').reverse().join('.')}` : 'Noch keins'}</div></div><span class="chev">${ICON.right}</span></button>
    <button type="button" class="row" data-act="restore"><div class="main"><div class="title">Backup laden</div><div class="sub">Ersetzt alle Daten auf diesem Gerät</div></div><span class="chev">${ICON.right}</span></button>
    <button type="button" class="row" data-act="install"><div class="main"><div class="title">Auf dem iPhone installieren</div></div><span class="chev">${ICON.right}</span></button>
    <button type="button" class="row danger-row" data-act="wipe"><div class="main"><div class="title">Alles löschen</div></div></button>
  </div>`);
  parts.push(`<p class="tiny muted center">Version ${VERSION} · Alle Daten bleiben auf diesem Gerät.</p>`);
  return { head, body: parts.join('') };
}

// ---------- Gewohnheiten bearbeiten ----------

function habitsHtml() {
  const t = today();
  const c = ctx();
  const groups = M.SLOTS.map((sl) => {
    const list = c.habits.filter((h) => h.slot === sl.id && M.habitActiveOn(h, t));
    return `<div class="sub-head">${sl.name}</div><div class="list">${list.map((h, i) => `<div class="row static">
      <button type="button" class="main plain" data-act="hab-edit" data-id="${h.id}"><div class="title">${esc(h.name)}</div><div class="sub">${h.auto === 'gewicht' ? 'automatisch, wenn du dich wiegst' : h.slot === 'woche' ? `${h.perWeek}× pro Woche${h.mini ? ` · Mini: ${esc(h.mini)}` : ''}` : h.mini ? `Mini: ${esc(h.mini)}` : 'ohne Mini-Version'}</div></button>
      <button type="button" class="iconbtn sm" data-act="hab-move" data-id="${h.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Nach oben">${ICON.up}</button>
      <button type="button" class="iconbtn sm" data-act="hab-move" data-id="${h.id}" data-dir="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Nach unten">${ICON.down}</button>
    </div>`).join('') || '<div class="row static muted">Keine</div>'}</div>`;
  }).join('');
  return `${sheetHead('Routine & Gewohnheiten', 'Wenige Punkte, die du wirklich machst, sind besser als viele.')}${groups}
    <button type="button" class="btn block mt" data-act="hab-new">${ICON.plus} Gewohnheit</button>`;
}

function habitEditHtml(h) {
  return `${sheetHead(h.isNew ? 'Neue Gewohnheit' : 'Gewohnheit')}
    <form data-form="hab-save" autocomplete="off">
      <label class="field"><span>Name</span><input class="input" name="name" value="${esc(h.name)}" required maxlength="50" placeholder="z.B. Bibel lesen"></label>
      ${h.auto ? '' : `<label class="field"><span>Mini-Version (für schlechte Tage)</span><input class="input" name="mini" value="${esc(h.mini || '')}" maxlength="50" placeholder="z.B. 2 Minuten"></label>`}
      <label class="field"><span>Wann</span><select class="input" name="slot">${M.SLOTS.map((sl) => `<option value="${sl.id}" ${h.slot === sl.id ? 'selected' : ''}>${sl.name}</option>`).join('')}</select></label>
      <label class="field"><span>Wie oft pro Woche (nur bei «Pro Woche»)</span><input class="input" name="perWeek" inputmode="numeric" value="${esc(h.perWeek || 2)}"></label>
      <button type="submit" class="btn block">Speichern</button>
      ${h.isNew ? '' : '<button type="button" class="btn danger block mt" data-act="hab-archive">Entfernen</button>'}
      <button type="button" class="btn ghost block" data-act="habits">Zurück</button>
    </form>`;
}

// ---------- Backup ----------

async function exportPayload() {
  const settings = { ...S.settings };
  return { exportedAt: new Date().toISOString(), version: VERSION, settings, habits: S.habits, days: S.days, workouts: S.workouts, sessions: S.sessions, weights: S.weights, weeks: S.weeks, exinfo: S.exinfo };
}

async function importPayload(p) {
  const ops = db.STORES.map((s) => ({ store: s, type: 'clear' }));
  for (const [k, v] of Object.entries(p.settings || {})) if (k !== 'draft') ops.push({ store: 'settings', type: 'put', value: { key: k, value: v } });
  for (const store of ['habits', 'days', 'workouts', 'sessions', 'weights', 'weeks', 'exinfo']) {
    for (const v of p[store] || []) ops.push({ store, type: 'put', value: v });
  }
  await db.batch(ops);
  await load();
}

async function handleDataFile(file) {
  try {
    const info = inspectFile(await file.text());
    let payload = info.payload;
    if (info.encrypted) {
      const pw = await askPassword('Backup laden', 'Passwort des Backups eingeben.');
      if (!pw) return;
      payload = await decryptFile(info.file, pw);
    }
    const has = S.settings.startDate;
    if (has && !(await ask('Daten ersetzen?', `Alle Daten auf diesem Gerät werden durch das Backup vom ${esc((payload.exportedAt || '').slice(0, 10).split('-').reverse().join('.'))} ersetzt.`, 'Ersetzen', true))) return;
    await importPayload(payload);
    rerender();
    toast('Backup geladen.');
  } catch (e) {
    toast(e.message || 'Datei konnte nicht gelesen werden.');
  }
}

export async function startRestore() {
  const input = document.getElementById('file-data');
  input.value = '';
  input.onchange = () => { if (input.files[0]) handleDataFile(input.files[0]); };
  input.click();
}

// ---------- Aktionen ----------

export const actions = {
  'wk-nav': (el) => { const n = addDays(curWs(), 7 * Number(el.dataset.dir)); S.weekStart = n === weekStart(today()) ? null : n; rerender(); },
  'wk-now': () => { S.weekStart = null; rerender(); },
  'wk-day': (el) => { S.heuteDate = el.dataset.date === today() ? null : el.dataset.date; S.tab = 'heute'; rerender(); window.scrollTo(0, 0); },
  'report': () => {
    const sum = M.weekSummary(ctx(), curWs(), today());
    const text = M.weekReport(sum, S.settings.name);
    openSheet(`${sheetHead('Wochenbericht')}
      <textarea class="input report" readonly>${esc(text)}</textarea>
      <div class="btnrow"><button type="button" class="btn" data-act="report-copy">Kopieren</button>${navigator.share ? '<button type="button" class="btn secondary" data-act="report-share">Teilen</button>' : ''}</div>
      <p class="small muted">Füg den Text im Chat mit Claude ein.</p>`, { report: text });
  },
  'report-copy': async () => {
    const text = SH.current.report;
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopiert. Jetzt im Chat einfügen.');
    } catch (e) {
      const ta = $('#sheet-root textarea.report');
      ta.removeAttribute('readonly');
      ta.select();
      document.execCommand && document.execCommand('copy');
      ta.setAttribute('readonly', '');
      toast('Text markiert. Kopieren, dann im Chat einfügen.');
    }
  },
  'report-share': async () => {
    try { await navigator.share({ text: SH.current.report }); } catch (e) { /* abgebrochen */ }
  },
  'habits': () => openSheet(habitsHtml(), {}, { full: true }),
  'hab-new': () => { const h = { id: uid('h'), name: '', mini: '', slot: 'morgen', perWeek: 2, isNew: true }; openSheet(habitEditHtml(h), { habit: h }); },
  'hab-edit': (el) => { const h = S.habits.find((x) => x.id === el.dataset.id); openSheet(habitEditHtml({ ...h }), { habit: { ...h } }); },
  'hab-move': async (el) => {
    const t = today();
    const h = S.habits.find((x) => x.id === el.dataset.id);
    const list = ctx().habits.filter((x) => x.slot === h.slot && M.habitActiveOn(x, t));
    const i = list.findIndex((x) => x.id === h.id);
    const j = i + Number(el.dataset.dir);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) await save('habits', { ...list[k], order: k + 1 });
    setSheetBody(habitsHtml());
    rerender();
  },
  'hab-archive': async () => {
    const h = SH.current.habit;
    if (!(await ask('Gewohnheit entfernen?', `«${esc(h.name)}» verschwindet ab heute. Vergangene Tage bleiben wie sie waren.`, 'Entfernen', true))) return;
    const src = S.habits.find((x) => x.id === h.id);
    await save('habits', { ...src, archivedAt: today() });
    openSheet(habitsHtml(), {}, { full: true });
    rerender();
  },
  'reminders': () => {
    const s = S.settings;
    openSheet(`${sheetHead('Kalender-Erinnerungen')}
      <p class="small muted">Du bekommst eine Kalender-Datei mit drei Erinnerungen, nicht am Sabbat:</p>
      <ul class="small muted"><li>Morgens: Routine & Tagesplan</li><li>Abends: Tag abschliessen, Handy raus</li><li>Montags 12:15: Wochenbericht an Claude</li></ul>
      <form data-form="rem-save"><div class="grid2">
        <label class="field"><span>Morgens</span><input class="input" type="time" name="morning" value="${esc(s.morningTime)}" required></label>
        <label class="field"><span>Abends</span><input class="input" type="time" name="evening" value="${esc(s.eveningTime)}" required></label></div>
        <button type="submit" class="btn block">Zum Kalender hinzufügen</button></form>
      <p class="small muted">Nur einmal hinzufügen. Wenn du die Zeiten änderst, lösch die alten Termine im Kalender.</p>`);
  },
  'backup': async () => {
    const pw = await askPassword('Backup erstellen', 'Wähl ein Passwort (mind. 8 Zeichen). Ohne dieses Passwort kann niemand das Backup öffnen, auch du nicht.', { confirm: true, okLabel: 'Backup erstellen' });
    if (!pw) return;
    try {
      const file = await encryptPayload(await exportPayload(), pw);
      const res = await deliverFile(new Blob([JSON.stringify(file)], { type: 'application/octet-stream' }), backupFileName(today()));
      if (res !== 'abgebrochen') {
        await saveSettings({ lastBackup: today() });
        rerender();
        toast(res === 'geteilt' ? 'Backup erstellt. In iCloud Drive sichern.' : 'Backup heruntergeladen.');
      }
    } catch (e) {
      toast('Backup fehlgeschlagen: ' + (e.message || e));
    }
  },
  'restore': () => startRestore(),
  'install': () => openSheet(`${sheetHead('Auf dem iPhone installieren')}
    <ol class="steps"><li>Diese Seite in <b>Safari</b> öffnen.</li><li>Unten auf <b>Teilen</b> tippen.</li><li><b>Zum Home-Bildschirm</b> wählen.</li><li>Die App ab jetzt <b>nur vom Home-Bildschirm</b> öffnen.</li></ol>
    <p class="small muted">Die Home-Bildschirm-App hat ihren eigenen Speicher. Nur dort bleiben deine Daten dauerhaft. Was du im Safari-Tab einträgst, sieht die App nicht.</p>`),
  'wipe': async () => {
    if (!(await ask('Alles löschen?', 'Alle Daten in dieser App werden gelöscht. Mach vorher ein Backup.', 'Alles löschen', true))) return;
    await db.clearAll();
    await load();
    S.tab = 'heute';
    rerender();
    toast('Alles gelöscht.');
  },
};

export const forms = {
  'hab-save': async (form) => {
    const h = SH.current.habit;
    const name = form.name.value.trim();
    if (!name) return;
    const slot = form.slot.value;
    const src = S.habits.find((x) => x.id === h.id);
    const order = src ? (src.slot === slot ? src.order : 999) : 999;
    const rec = {
      ...(src || {}), id: h.id, name, slot, order,
      mini: form.mini ? form.mini.value.trim() : (h.mini || ''),
      perWeek: Math.max(1, Math.min(7, parseInt(form.perWeek.value, 10) || 2)),
      createdAt: src ? src.createdAt : today(),
      archivedAt: null,
    };
    if (rec.auto) rec.mini = '';
    await save('habits', rec);
    openSheet(habitsHtml(), {}, { full: true });
    rerender();
  },
  'rem-save': async (form) => {
    await saveSettings({ morningTime: form.morning.value, eveningTime: form.evening.value });
    openReminders(S.settings);
    closeSheet(true);
    rerender();
  },
};

export const changes = {
  'week-note': async (el) => { await save('weeks', { week: curWs(), note: el.value.trim() }); },
  'set-goal': async (el) => { await saveSettings({ trainingGoal: Number(el.value) }); rerender(); },
  'set-sabbath': async (el) => { await saveSettings({ sabbath: Number(el.value) }); rerender(); },
  'set-name': async (el) => { await saveSettings({ name: el.value.trim() || 'Miki' }); rerender(); },
};

// Formatierung und Datums-Helfer (ohne DOM, auch in Node testbar).
// Datumswerte sind immer "YYYY-MM-DD" (lokaler Kalendertag).

export const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
export const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function nowHM(d = new Date()) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function utc(iso) {
  return new Date(iso + 'T00:00:00Z');
}

export function addDays(iso, n) {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((utc(b) - utc(a)) / 86400000);
}

// 0 = Montag … 6 = Sonntag
export function weekdayIdx(iso) {
  return (utc(iso).getUTCDay() + 6) % 7;
}

export function weekStart(iso) {
  return addDays(iso, -weekdayIdx(iso));
}

export function weekDays(start) {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

// "2026-12-11" -> "11.12.2026"
export function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// "2026-12-11" -> "11.12."
export function fmtDateShort(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

// "2026-12-11" -> "Freitag, 11. Dezember"
export function fmtDayLong(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${WD_LONG[weekdayIdx(iso)]}, ${d}. ${MONTHS_DE[m - 1]}`;
}

// "2026-12-11" -> "Fr 11.12."
export function fmtDayShort(iso) {
  return `${WD_SHORT[weekdayIdx(iso)]} ${fmtDateShort(iso)}`;
}

// Zeitraum einer Woche: "7.–13. Dezember 2026" oder "30. Nov.–6. Dez. 2026"
export function fmtRange(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  if (ya === yb && ma === mb) return `${da}.–${db}. ${MONTHS_DE[mb - 1]} ${yb}`;
  if (ya === yb) return `${da}. ${MONTHS_SHORT[ma - 1]}–${db}. ${MONTHS_SHORT[mb - 1]} ${yb}`;
  return `${da}. ${MONTHS_SHORT[ma - 1]} ${ya}–${db}. ${MONTHS_SHORT[mb - 1]} ${yb}`;
}

// 0 -> "heute", 1 -> "gestern", 5 -> "vor 5 Tagen"
export function relDays(n) {
  if (n == null) return '';
  if (n <= 0) return 'heute';
  if (n === 1) return 'gestern';
  return `vor ${n} Tagen`;
}

// 72.75 -> "72.75", 72.5 -> "72.5", 72 -> "72.0"
export function fmtKg(n) {
  if (n == null || Number.isNaN(n)) return '–';
  const v = round2(n);
  let s = v.toFixed(2);
  if (s.endsWith('0')) s = s.slice(0, -1);
  return s;
}

// Trainingsgewichte: 60 -> "60", 62.5 -> "62.5"
export function fmtNum(n) {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '';
  return String(round2(Number(n)));
}

// Mit Vorzeichen: +0.3 / −0.25 / ±0.0
export function fmtDelta(n, digits = 1) {
  if (n == null || Number.isNaN(n)) return '–';
  const v = Number(n.toFixed(digits));
  if (v === 0) return '±' + (0).toFixed(digits);
  return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(digits);
}

// "72,5" / "72.5" / " 72 " -> 72.5 (NaN wenn ungültig)
export function parseNum(str) {
  if (typeof str === 'number') return str;
  if (str == null) return NaN;
  const s = String(str).trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return parseFloat(s);
}

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid(prefix = 'id') {
  const r = (globalThis.crypto && crypto.getRandomValues)
    ? Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('')
    : Math.random().toString(16).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}${r}`;
}

export function pct(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

// Kalender-Erinnerungen (.ics): morgens Tagesplan, abends Tagesabschluss, montags Wochenbericht.
// Ohne Sabbat-Tag. Die Datei öffnet sich auf dem iPhone direkt im Kalender.

import { addDays, weekdayIdx, todayISO } from './format.js';

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function escIcs(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function firstOn(days, from) {
  for (let i = 0; i < 8; i++) {
    const d = addDays(from, i);
    if (days.includes(weekdayIdx(d))) return d;
  }
  return from;
}

function dt(iso, hm) {
  return iso.replace(/-/g, '') + 'T' + hm.replace(':', '') + '00';
}

function addMin(hm, m) {
  const [h, mm] = hm.split(':').map(Number);
  const t = Math.min(h * 60 + mm + m, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function remindersIcs({ morningTime = '07:00', eveningTime = '21:30', sabbath = 6 } = {}, today = todayISO()) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const workdays = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== sabbath);
  const ev = (uid, days, hm, minutes, summary, desc) => {
    const start = firstOn(days, today);
    return [
      'BEGIN:VEVENT',
      `UID:${uid}@miki-app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${dt(start, hm)}`,
      `DTEND:${dt(start, addMin(hm, minutes))}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => BYDAY[d]).join(',')}`,
      `SUMMARY:${escIcs(summary)}`,
      `DESCRIPTION:${escIcs(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escIcs(summary)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ];
  };
  const monday = [0].filter((d) => d !== sabbath);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Miki//Erinnerungen//DE',
    'CALSCALE:GREGORIAN',
    ...ev('miki-morgen', workdays, morningTime, 10, 'Morgen: Routine & Tagesplan', 'Öffne die App: Morgenroutine abhaken, Termine und höchstens 3 Aufgaben aufschreiben. Eine davon ist die wichtigste.'),
    ...ev('miki-abend', workdays, eveningTime, 10, 'Abend: Tag abschliessen, Handy raus', 'In der App: Erledigt-Check, Offenes verschieben oder streichen. Dann Handy raus aus dem Zimmer.'),
    ...(monday.length ? ev('miki-woche', monday, '12:15', 15, 'Wochenbericht an Claude', 'In der App: Woche → Vorwoche → Wochenbericht kopieren und im Chat einfügen.') : []),
    'END:VCALENDAR',
  ].join('\r\n');
}

export function openReminders(settings) {
  const blob = new Blob([remindersIcs(settings)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // Auf dem iPhone öffnet Safari die Datei direkt im Kalender
  if (!/iPhone|iPad/i.test(navigator.userAgent)) a.download = 'Miki-Erinnerungen.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

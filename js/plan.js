// Mikis Trainingsplan (Dezember 2026). Wird einmal in die App geladen, danach ist alles änderbar.

export const PLAN_VERSION = 'plan-2026-12';

export const DEFAULT_BAG = [
  'Trainingskleider und Schuhe',
  'Handtuch und Duschzeug',
  'Trinkflasche',
  'Kopfhörer',
  'Snack für 10:30',
  'Mittagessen für nach dem Gym',
];

const HEAVY = '2–3 Min';
const ISO = '60–90 s';

function ex(id, name, sets, reps, rest, extra = {}) {
  return { id, name, sets, reps, rest, group: '', note: '', mini: false, ...extra };
}

export function defaultWorkouts() {
  return [
    {
      id: 'w_lower', name: 'Lower', order: 1, days: [0], archived: false, bag: [...DEFAULT_BAG],
      exercises: [
        ex('x_l1', 'RDL', 3, '8–10', HEAVY, { mini: true, note: 'Ab Woche 5: 5–8 Wdh. Zuerst 2–3 leichte Sätze.' }),
        ex('x_l2', 'Pendulum Squat', 3, '5–8', HEAVY, { mini: true }),
        ex('x_l3', 'Beinbeuger sitzend', 4, '7–11', ISO, { mini: true }),
        ex('x_l4', 'Beinstrecker', 4, '7–11', ISO),
        ex('x_l5', 'Adduktoren-Maschine', 2, '8–12', ISO),
        ex('x_l6', 'Rückenstrecker 45°', 2, '10–12', ISO, { note: 'Kontrolliert. Nur mit OK vom Physio.' }),
        ex('x_l7', 'Wadenheben', 3, '10–14', ISO),
        ex('x_l8', 'Rope Crunches', 2, '8–12', ISO),
      ],
    },
    {
      id: 'w_upper1', name: 'Upper 1', order: 2, days: [1], archived: false, bag: [...DEFAULT_BAG],
      exercises: [
        ex('x_a1', 'Low Incline Smith Press', 3, '4–8', HEAVY, { mini: true, note: 'Zuerst 2–3 leichte Sätze.' }),
        ex('x_a2', 'High Row (gym80)', 3, '5–8', HEAVY, { mini: true }),
        ex('x_a3', 'T-Bar Row mit Brustauflage', 3, '6–8', HEAVY, { mini: true }),
        ex('x_a4', 'Pec Deck', 3, '7–11', ISO),
        ex('x_a5', 'Klimmzüge', 2, '6–10', HEAVY, { note: 'kg = Zusatzgewicht' }),
        ex('x_a6', 'Dips', 2, '6–10', HEAVY, { note: 'kg = Zusatzgewicht' }),
        ex('x_a7', 'Seitheben sitzend', 3, '7–11', ISO, { note: 'Rücken gestützt' }),
        ex('x_a8', 'Kabel-Curls', 2, '7–11', ISO, { group: 'A' }),
        ex('x_a9', 'Overhead-Kabel-Extension', 2, '7–11', ISO, { group: 'A' }),
        ex('x_a10', 'Rope Crunches', 2, '8–12', ISO),
      ],
    },
    {
      id: 'w_upper2', name: 'Upper 2', order: 3, days: [4], archived: false, bag: [...DEFAULT_BAG],
      exercises: [
        ex('x_b1', 'High Incline Smith Press', 3, '4–8', HEAVY, { mini: true, note: 'Zuerst 2–3 leichte Sätze.' }),
        ex('x_b2', 'Latzug neutral', 3, '6–10', HEAVY),
        ex('x_b3', 'Seitheben sitzend', 4, '7–11', ISO, { mini: true, note: 'Rücken gestützt' }),
        ex('x_b4', 'Reverse-Fly-Maschine', 3, '7–11, 7–11, 11–14', ISO),
        ex('x_b5', 'Kurzhantel-Curls', 3, '7–11', ISO, { group: 'A', mini: true }),
        ex('x_b6', 'Pushdowns', 3, '7–11', ISO, { group: 'A', mini: true, note: 'Rücken gestützt' }),
        ex('x_b7', 'Preacher Curls', 3, '7–11, 11–14, 11–14', ISO, { group: 'B' }),
        ex('x_b8', 'Overhead-Kabel-Extension', 3, '7–11', ISO, { group: 'B', note: 'Letzter Satz: Drop-Satz' }),
        ex('x_b9', 'Wadenheben', 3, '10–14', ISO),
      ],
    },
  ];
}

'use strict';
// Terminy ocen uczestników (rozporządzenie w sprawie WTZ, ustawa o rehabilitacji art. 10a):
//  • ocena indywidualnych efektów rehabilitacji – nie rzadziej niż raz na pół roku (przy udziale uczestnika),
//  • okresowa ocena realizacji IPR – co najmniej raz w roku,
//  • kompleksowa ocena realizacji IPR – pierwsza po 3–6 miesiącach od rozpoczęcia terapii, kolejne nie rzadziej niż co 3 lata.
// Ocena roczna zalicza się także jako ocena półroczna za swój okres.
const X = require('./text');

const addMonths = (iso, n) => { const d = X.parseIso(iso); return d ? X.iso(new Date(d.getFullYear(), d.getMonth() + n, d.getDate(), 12)) : ''; };
const daysBetween = (a, b) => Math.round((X.parseIso(b) - X.parseIso(a)) / 864e5);

function lastOf(list, types) {
  const dates = list.filter((a) => types.includes(a.type)).map((a) => a.date || a.to).filter(Boolean).sort();
  return dates.length ? dates[dates.length - 1] : '';
}

function statusOf(due, today, soonDays) {
  if (!due) return 'unknown';
  const d = daysBetween(today, due);
  return d < 0 ? 'overdue' : d <= soonDays ? 'soon' : 'ok';
}

function computeDeadlines(participants, assessments, today = X.today(), soonDays = 45) {
  const rows = [];
  for (const p of participants.filter((x) => x.active !== false)) {
    const mine = assessments.filter((a) => a.participantId === p.id);
    const lastHalf = lastOf(mine, ['half', 'year']);
    const lastYear = lastOf(mine, ['year']);
    const lastComplex = lastOf(mine, ['complex']);
    const base = p.admission || '';
    const items = [
      { type: 'half', label: 'Ocena półroczna', last: lastHalf, due: lastHalf ? addMonths(lastHalf, 6) : (base ? addMonths(base, 6) : '') },
      { type: 'year', label: 'Ocena roczna', last: lastYear, due: lastYear ? addMonths(lastYear, 12) : (base ? addMonths(base, 12) : '') },
      { type: 'complex', label: 'Ocena kompleksowa', last: lastComplex, due: lastComplex ? addMonths(lastComplex, 36) : (base ? addMonths(base, 6) : ''), first: !lastComplex }
    ].map((x) => ({ ...x, status: statusOf(x.due, today, soonDays), days: x.due ? daysBetween(today, x.due) : null }));
    rows.push({ participantId: p.id, name: `${p.lastName} ${p.firstName}`.trim(), workshopId: p.workshopId || '', admission: base, items });
  }
  const urgency = (r) => Math.min(...r.items.map((x) => (x.days == null ? 1e6 : x.days)));
  return rows.sort((a, b) => urgency(a) - urgency(b) || a.name.localeCompare(b.name, 'pl'));
}

module.exports = { computeDeadlines, addMonths, daysBetween };

'use strict';
// Treść do własnych druków: tabele wypełniają się według nagłówków kolumn, a opisy w planach – z planu i banku zajęć.
// Druk decyduje o układzie (które kolumny, ile wierszy), ten moduł dobiera do niego wyłącznie dane z programu:
//  • dokument uczestnika – cele z karty albo umiejętności ocenione w dzienniku,
//  • dokument grupy – zapisany plan tej pracowni z tego okresu, a gdy go nie ma – propozycja z banku zajęć.
// Kolumna, której nie da się rozpoznać, zostaje pusta. Gdy nie da się rozpoznać żadnej istotnej, cała tabela czeka na wpis.
const X = require('./text');
const PL = require('./planner');
const PEOPLE = require('./people');

const key = (s) => PEOPLE.plain(s).replace(/[^a-z0-9]+/g, ' ').trim();
const uniq = (list) => [...new Set(list.map((x) => String(x || '').trim()).filter(Boolean))];
const days = (doc) => Math.round((X.parseIso(doc.to) - X.parseIso(doc.from)) / 864e5) + 1;
// ta sama propozycja przy każdym odświeżeniu dokumentu
const seedOf = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// ───────────── plan grupy ─────────────

function planOf(c) {
  if (c._plan !== undefined) return c._plan;
  c._plan = null;
  const w = (c.workshops || []).find((x) => x.id === c.doc.role && !x.general);
  if (!w || c.person || !c.doc.from || !c.doc.to) return null;
  const type = days(c.doc) > 45 ? 'year' : days(c.doc) > 7 ? 'month' : days(c.doc) > 1 ? 'week' : 'day';
  const saved = (c.plans || []).filter((p) => p.workshopId === w.id && p.type === type && p.from <= c.doc.to && p.to >= c.doc.from).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
  try {
    const general = w.kind === 'specialist' ? null : (c.workshops || []).find((x) => x.general) || null;
    c._plan = saved || PL.generatePlan({ id: 'tmp', type, start: c.doc.from, workshop: w, general, participants: c.group || [], marks: c.marks || [], settings: c.settings, seed: seedOf(`${c.doc.id || ''}${w.id}${c.doc.from}`) });
  } catch (_) { /* pusty bank zajęć albo okres bez dni zajęć */ }
  return c._plan;
}
const bankOf = (c) => new Map((c.workshops || []).flatMap((w) => w.activities || []).map((a) => [a.id, a]));
// zadania z planu: jedno zajęcie z banku = jedna pozycja
function tasksOf(c) {
  const p = planOf(c); if (!p) return [];
  const bank = bankOf(c); const list = p.months ? p.months.flatMap((m) => m.activities) : p.days.flatMap((d) => d.blocks.filter((b) => b.kind === 'activity' && b.activityId));
  const out = new Map(); for (const a of list) if (!out.has(a.title)) { const b = bank.get(a.activityId) || {}; out.set(a.title, { title: a.title, goal: a.goal || b.goal || '', methods: a.methods || b.methods || '', materials: a.materials || b.materials || '', skills: a.skills || b.skills || [] }); }
  return [...out.values()];
}
const skillNames = (c) => new Map((c.workshops || []).flatMap((w) => w.areas.flatMap((a) => a.skills.map((s) => [s.id, s.name]))));
const split = (list) => uniq(list.flatMap((t) => String(t || '').split(/[;,]\s*/)));

function planText(c, what) {
  const p = planOf(c); if (!p) return '';
  const tasks = tasksOf(c); const w = c.workshops.find((x) => x.id === c.doc.role);
  switch (what) {
    case 'goals': return String(p.goals || '').trim();
    case 'topics': return tasks.map((t) => t.title).join('\n');
    case 'methods': return uniq(tasks.flatMap((t) => String(t.methods).split(/;\s*/))).join('\n');
    case 'materials': return split(tasks.map((t) => t.materials)).slice(0, 24).join('\n');
    case 'effects': return p.effects ? String(p.effects) : require('./templates').monthPlanTexts({ from: p.from, to: p.to }, w, { marks: c.marks || [], group: c.group || [] }).effects.join('\n');
    default: return '';
  }
}

// umiejętności z najwyższym (strong) albo najniższym poziomem w ocenianym okresie
function skillList(c, strong) {
  const names = skillNames(c); const last = lastMarks(c);
  const list = [...last.values()].filter((k) => names.has(k.skillId) && (strong ? k.level >= 3 : k.level <= 2)).sort((a, b) => (strong ? b.level - a.level : a.level - b.level) || b.date.localeCompare(a.date));
  return list.slice(0, 5).map((k) => X.lower(names.get(k.skillId))).join('\n');
}
function lastMarks(c) {
  const last = new Map(); if (!c.person || !c.person.id) return last;
  for (const k of c.marks || []) if (k.participantId === c.person.id && k.date >= c.doc.from && k.date <= c.doc.to && (!last.has(k.skillId) || last.get(k.skillId).date <= k.date)) last.set(k.skillId, k);
  return last;
}

// Opis automatyczny ma zająć podobne miejsce co we wzorze: gdy pełny opis z dziennika jest dużo dłuższy, wchodzi podsumowanie,
// a wiersze łączą się w tyle akapitów, ile miał druk. Punkty zostają punktami.
function fit(f, text, brief) {
  if (!text || f.type !== 'long' || !f.shape) return text;
  let t = text;
  if (f.source === 'marks.areas' && t.length > Math.max(500, f.shape.chars * 2)) t = String(brief() || '').trim() || t;
  const lines = t.split('\n').map((l) => l.replace(/^\s*[-–•*]\s+/, '').trim()).filter(Boolean); const n = f.shape.paras;
  if (f.item || f.list || lines.length <= n) return lines.join('\n');
  const size = Math.ceil(lines.length / n); const out = [];
  for (let i = 0; i < lines.length; i += size) out.push(lines.slice(i, i + size).reduce((a, l) => a + (/[.!?;:,]$/.test(a) ? ' ' : ', ') + l));
  return out.join('\n');
}

// ───────────── tabele ─────────────

const COLUMN = [
  ['skip', /uwagi|podpis|adnotac|telefon|kwota|koszt|liczba/],
  ['month', /miesiac/], ['time', /^godz|godziny|^czas( zajec| trwania)?$/], ['date', /^(data|dzien|dni)( |$)|termin zajec/],
  ['event', /wydarzen|uroczysto/], ['responsible', /odpowiedzialn|prowadzac|realizator/], ['term', /termin|okres realizacji/],
  ['expected', /(przewidywan|oczekiwan|spodziewan|zakladan)\w* (efekt|rezultat|wynik)/], ['materials', /material|pomoce|srodki/],
  ['level', /^(ocena|poziom|wynik|punkt)|stopien (opanowania|realizacji|osiagniecia)|^efekt|^rezultat|osiagniet/], ['goal', /(^| )cel/],
  ['action', /dzialani/], ['methods', /metod|form|sposob/], ['skill', /umiejetnosc|czynnosc|kryteri/], ['area', /obszar|sfer|dzial$/], ['topic', /temat|zajecia|zadani|tresci|aktywnosc/], ['describe', /opis|charakterystyk|poziom funkcjonowania/]
];
const roleOf = (label) => { const l = key(label); return (COLUMN.find(([, rx]) => rx.test(l)) || [''])[0]; };

function tableRows(f, c) {
  const roles = (f.cols || []).map((x) => (x.auto ? 'auto' : roleOf(x.label))); const has = (...r) => r.some((x) => roles.includes(x));
  const day = (iso, d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return !m ? iso : d === 'dm' ? `${m[3]}.${m[2]}` : d === 'dmr' ? X.fmtDate(iso, false) : d === 'dzien' ? X.DAYS[X.parseIso(iso).getDay()] : X.dayLabel(iso); };
  const row = (o) => roles.map((r, i) => (r === 'date' || r === 'term' ? day(String(o[r] || ''), f.cols[i].d) : String(o[r] == null ? '' : o[r])));
  const rows = c.person ? personRows(c, has) : groupRows(c, has);
  return rows && rows.length ? rows.map(row) : null;
}

function personRows(c, has) {
  if (!c.person.id) return null;
  const IPR = require('./ipr'); const AS = require('./assessment');
  const scale = c.settings.scale || []; const words = (lv) => (scale[lv] ? scale[lv].label.toLowerCase() : '');
  const areas = new Map((c.workshops || []).flatMap((w) => w.areas.map((a) => [a.id, a.name])));
  if (has('goal') && (c.person.iprGoals || []).some((g) => String(g.text || '').trim())) {
    const m = IPR.newIprMod('tmp', { participant: c.person, date: c.doc.to || c.doc.date, workshops: c.workshops, marks: c.marks || [], settings: c.settings });
    return m.goals.filter((g) => g.sourceId).map((g) => ({ goal: g.text, action: g.methods, methods: g.methods, expected: g.effect, level: g.diag === '' ? '' : words(g.diag), term: g.time, responsible: g.responsible, area: areas.get(g.areaId) || '' }));
  }
  if (!has('skill', 'area') || !has('level', 'describe')) return null;
  const ids = new Set([c.doc.role, c.person.workshopId].filter(Boolean));
  const last = lastMarks(c);
  const ws = (c.workshops || []).filter((w) => w.general || ids.has(w.id)); const out = [];
  for (const a of ws.flatMap((w) => w.areas)) {
    const rated = a.skills.filter((s) => last.has(s.id)); if (!rated.length) continue;
    if (has('skill')) for (const s of rated) { const lv = last.get(s.id).level; out.push({ area: a.name, skill: s.name, level: String(lv), describe: words(lv) }); } else { const lv = Math.round(AS.avg(rated.map((s) => last.get(s.id).level))); out.push({ area: a.name, level: String(lv), describe: words(lv) }); }
  }
  return out;
}

function groupRows(c, has) {
  if (!has('topic', 'action', 'goal')) return null;
  const p = planOf(c); if (!p) return null;
  const names = skillNames(c); const skills = (ids) => uniq((ids || []).map((id) => names.get(id))).join(', ');
  const alias = (o) => ({ ...o, action: has('topic') ? o.methods : o.topic }); // „Działania” to zajęcia, chyba że druk ma na nie osobną kolumnę
  if (p.months) {
    if (!has('month', 'date', 'term')) return tasksOf(c).map((t) => alias({ topic: t.title, goal: t.goal, methods: t.methods, materials: t.materials, skill: skills(t.skills) }));
    return p.months.map((m) => { const name = X.MONTHS[X.parseIso(m.month).getMonth()]; return alias({ month: name, date: name, term: name, event: m.events || '', topic: m.activities.map((a) => a.title).join('\n'), goal: m.goals || '', methods: uniq(m.activities.map((a) => a.methods)).join('\n'), skill: skills(m.activities.flatMap((a) => a.skills || [])) }); });
  }
  const inside = p.days.filter((d) => d.date >= c.doc.from && d.date <= c.doc.to);
  const one = (d, b) => alias({ date: d.date, time: `${b.start}–${b.end}`, topic: b.title, goal: b.goal, methods: b.methods, materials: b.materials, skill: skills(b.skills) });
  if (has('time')) return inside.flatMap((d) => d.blocks.map((b, i) => ({ ...one(d, b), ...(i && !has('month') ? { date: '' } : {}) })));
  if (has('date', 'term')) return inside.map((d) => { const b = d.blocks.find((x) => x.kind === 'activity' && x.activityId); return b && { ...one(d, b), term: d.date }; }).filter(Boolean);
  return tasksOf(c).map((t) => alias({ topic: t.title, goal: t.goal, methods: t.methods, materials: t.materials, skill: skills(t.skills) }));
}

module.exports = { tableRows, planText, skillList, fit, roleOf };

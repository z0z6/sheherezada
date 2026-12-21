'use strict';
// Modyfikacja indywidualnego programu rehabilitacji (IPR) – układ według schematu IPR ze Standardów
// funkcjonowania WTZ (PFRON 2024): przyczyny modyfikacji, zmiany w programie, cele w trzech działach
// (obszar, cel zindywidualizowany, diagnoza, prognoza, metody i techniki, efekty, czas realizacji),
// zgoda uczestnika, podpisy realizatorów i rady programowej.
//
// Propozycje powstają z ocen cząstkowych z ostatnich 12 miesięcy: dotychczasowe cele dostają decyzję
// (kontynuacja / modyfikacja / zakończenie – cel osiągnięty), a w najsłabszych obszarach każdego profilu
// pojawiają się nowe cele. Wszystko można poprawić przed zapisaniem dokumentu.

const X = require('./text');
const AS = require('./assessment');

const DECISIONS = [
  { value: 'kontynuacja', label: 'kontynuacja' },
  { value: 'modyfikacja', label: 'modyfikacja' },
  { value: 'nowy', label: 'nowy cel' },
  { value: 'zakonczenie', label: 'zakończenie – cel osiągnięty' }
];
const PROGNOSES = ['pozytywna', 'umiarkowanie pozytywna', 'ostrożna'];
const FORMS = [
  { id: 'indywidualna', label: 'indywidualna' },
  { id: 'grupowa', label: 'grupowa' },
  { id: 'zindywidualizowana', label: 'zindywidualizowana' },
  { id: 'praktyki', label: 'praktyki zawodowe' }
];

const addMonths = (iso, n) => { const d = X.parseIso(iso); return X.iso(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), 28), 12)); };
const untilLabel = (iso) => { const d = X.parseIso(iso); return d ? `do końca ${X.MONTHS_GEN[d.getMonth()]} ${d.getFullYear()} r.` : ''; };

function age(birth, at) {
  const b = X.parseIso(birth), t = X.parseIso(at) || new Date();
  if (!b) return '';
  let y = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) y--;
  return `${y} ${X.plural(y, 'rok', 'lata', 'lat')}`;
}

// Profile, z których składa się program uczestnika: pracownia (i poprzednie), obszary ogólne, specjaliści.
function profilesFor(participant, workshops) {
  const ids = [participant.workshopId, ...(participant.workshopsHistory || [])];
  const list = workshops.filter((w) => ids.includes(w.id) || w.general || w.kind === 'specialist');
  return list.sort((a, b) => (a.kind === 'specialist') - (b.kind === 'specialist'));
}

function statsFor(m, ctx) {
  const pseudo = { type: 'year', participantId: m.participantId, from: addMonths(m.date, -12), to: m.date, workshopIds: m.workshopIds };
  return AS.computeStats(pseudo, ctx);
}

function responsibleOf(w) {
  const who = w.kind === 'specialist' ? w.role : w.general ? 'terapeuci zajęciowi' : `terapeuta zajęciowy – ${String(w.name).replace(/^Pracownia /i, 'pracownia ')}`;
  return who + (w.instructor ? ` (${w.instructor})` : '');
}

function methodsFor(w, skillIds) {
  const acts = w.activities.filter((a) => a.skills.some((s) => skillIds.includes(s)));
  if (!acts.length) return '';
  const names = acts.slice(0, 2).map((a) => `„${a.name}”`);
  return `${acts[0].methods || ''}${acts[0].methods ? '; ' : ''}zajęcia: ${X.joinList(names)}`;
}

function goalFromSkills(w, ar, skills, level, m, settings, stats) {
  const lv = Math.max(0, Math.min(4, Math.round(level == null ? 2 : level)));
  const target = Math.min(4, lv + 1);
  const verb = lv <= 1 ? 'Kształtowanie' : lv === 2 ? 'Rozwijanie' : 'Usamodzielnianie w zakresie';
  const names = skills.map((s) => X.lower(s.name));
  const tr = skills.map((s) => AS.change('year', stats.skills[s.id])).filter((c) => c != null);
  const trend = tr.length ? tr.reduce((a, b) => a + b, 0) / tr.length : 0;
  const desc = (settings.scale[target] || {}).desc || '';
  return {
    id: 'm-' + Math.random().toString(36).slice(2, 10), sourceId: null,
    part: AS.areaPart(w, ar), profileId: w.id, areaId: ar.id, skillIds: skills.map((s) => s.id),
    text: `${verb} umiejętności: ${X.joinList(names)}.`,
    diag: lv, prognosis: trend > 0.4 ? PROGNOSES[0] : lv <= 1 ? PROGNOSES[2] : PROGNOSES[1],
    methods: methodsFor(w, skills.map((s) => s.id)),
    effect: desc ? `Uczestnik ${desc} (poziom ${target}).` : '',
    time: untilLabel(addMonths(m.date, 6)), responsible: responsibleOf(w),
    decision: 'nowy', reason: ''
  };
}

// Nowe cele: w każdym profilu najsłabszy oceniony obszar, który nie ma jeszcze aktywnego celu.
function proposeGoals(m, ctx, stats) {
  const covered = new Set(m.goals.filter((g) => g.decision !== 'zakonczenie').map((g) => g.areaId).filter(Boolean));
  const out = [];
  for (const w of ctx.workshops.filter((x) => m.workshopIds.includes(x.id))) {
    const areas = w.areas.map((ar) => ({ ar, st: stats.areas[ar.id] })).filter((x) => x.st && x.st.avg != null && x.st.avg < 3.5 && !covered.has(x.ar.id))
      .sort((a, b) => a.st.avg - b.st.avg);
    const pick = areas[0];
    if (!pick) continue;
    const skills = pick.ar.skills.filter((s) => stats.skills[s.id] && stats.skills[s.id].n && stats.skills[s.id].avg < 3.5).sort((a, b) => stats.skills[a.id].avg - stats.skills[b.id].avg).slice(0, 2);
    if (!skills.length) continue;
    const level = AS.avg(skills.map((s) => stats.skills[s.id].end != null ? stats.skills[s.id].end : stats.skills[s.id].avg));
    out.push(goalFromSkills(w, pick.ar, skills, level, m, ctx.settings, stats));
    covered.add(pick.ar.id);
  }
  return out;
}

function newIprMod(id, { participant, date, workshops, marks, settings }) {
  const d = date || X.today();
  const m = {
    id, type: 'iprmod', participantId: participant.id, date: d, from: addMonths(d, -12), to: d,
    iprYear: String(X.parseIso(d).getFullYear()),
    workshopIds: profilesFor(participant, workshops).map((w) => w.id),
    reasons: ['ocena'], reasonOther: '', basis: '', forms: ['grupowa', 'indywidualna'],
    goals: [], supportConsent: '', notes: '', scope: 'all'
  };
  const ctx = { workshops, marks, settings, person: participant };
  const stats = statsFor(m, ctx);
  const areaOf = (id) => { for (const w of workshops) { const ar = w.areas.find((x) => x.id === id); if (ar) return { w, ar }; } return null; };
  for (const g of participant.iprGoals || []) {
    if (!String(g.text || '').trim() || g.status === 'zakonczony') continue;
    const lev = AS.goalLevels(g, stats, workshops);
    const loc = g.areaId ? areaOf(g.areaId) : null;
    const w = loc ? loc.w : workshops.find((x) => x.id === g.profileId) || null;
    let decision = 'kontynuacja', reason = '';
    if (lev.end != null && lev.end >= 3.5) { decision = 'zakonczenie'; reason = 'cel osiągnięty – umiejętność wykonywana samodzielnie'; }
    else if (lev.end != null && lev.start != null && lev.end < lev.start - 0.4) { decision = 'modyfikacja'; reason = 'obniżenie poziomu – zmniejszenie zakresu i więcej wsparcia'; }
    m.goals.push({
      id: 'm-' + Math.random().toString(36).slice(2, 10), sourceId: g.id,
      part: g.part || (loc ? AS.areaPart(loc.w, loc.ar) : ''), profileId: g.profileId || (w ? w.id : ''), areaId: g.areaId || '', skillIds: g.skillIds || [],
      text: g.text, diag: lev.end != null ? Math.round(lev.end) : (g.diag != null ? g.diag : ''),
      prognosis: g.prognosis || (lev.end != null && lev.start != null && lev.end - lev.start > 0.4 ? PROGNOSES[0] : PROGNOSES[1]),
      methods: g.methods || (w && g.skillIds && g.skillIds.length ? methodsFor(w, g.skillIds) : ''),
      effect: g.effect || '', time: decision === 'zakonczenie' ? '' : (g.time && decision === 'kontynuacja' ? g.time : untilLabel(addMonths(d, 6))),
      responsible: g.responsible || (w ? responsibleOf(w) : ''), decision, reason
    });
  }
  m.goals.push(...proposeGoals(m, ctx, stats));
  if (m.goals.some((g) => g.decision === 'zakonczenie')) m.reasons.push('osiagniete');
  if (m.goals.some((g) => g.decision === 'modyfikacja')) m.reasons.push('trudne');
  return m;
}

function buildIprModModel(m, ctx) {
  const { settings, person, workshops } = ctx;
  const T = settings.template, P = settings.profile;
  const DOC = require('./documents');
  const blocks = [];
  const just = T.justify ? 'both' : 'left';
  const p = (text, o = {}) => blocks.push({ kind: 'p', align: 'left', runs: [{ text }], ...o });
  const field = (label, value) => { if (value) blocks.push({ kind: 'field', align: 'left', runs: [{ text: label + ': ' }, { text: value, bold: true }] }); };
  const lines = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let n = 0;
  const H = (t) => blocks.push({ kind: 'heading', align: 'left', runs: [{ text: `${++n}. ${t}`, bold: true }] });
  const box = (on) => (on ? '☒' : '☐');

  if (P.city || m.date) p([P.city, m.date ? (P.city ? 'dnia ' : '') + X.fmtDate(m.date) : ''].filter(Boolean).join(', '), { align: 'right', kind: 'meta' });
  const head = lines(T.header || P.institution);
  head.forEach((l, i) => p(l, { kind: 'meta', spaceAfter: i === head.length - 1 ? 14 : 0 }));
  const title = `${T.titles.iprmod || 'MODYFIKACJA INDYWIDUALNEGO PROGRAMU REHABILITACJI'} z dnia ${X.fmtDate(m.date, false)}`;
  p(title, { align: 'center', kind: 'title', runs: [{ text: title, bold: true }] });
  field('Rok realizacji programu', m.iprYear);
  field('Uczestni' + (person.gender === 'k' ? 'czka' : 'k'), X.fullName(person));
  field('Wiek', age(person.birthDate, m.date));
  const work = workshops.filter((w) => w.id === person.workshopId);
  field('Pracownia', work.map((w) => w.name).join(', '));
  field('Stopień i rodzaj niepełnosprawności', DOC.describeDisability(person.disability));
  field('Forma rehabilitacji', FORMS.map((f) => `${box((m.forms || []).includes(f.id))} ${f.label}`).join('   '));
  const sc = settings.scale.map((s) => `${s.value} – ${s.label.toLowerCase()}`).join(', ');
  blocks.push({ kind: 'note', align: 'left', runs: [{ text: `Skala ocen stosowana przy diagnozie i pomiarze efektów: ${sc}.`, italic: true }] });

  H('Przyczyny modyfikacji programu');
  for (const r of settings.iprReasons || []) blocks.push({ kind: 'body', align: 'left', runs: [{ text: `${box((m.reasons || []).includes(r.id))} ${r.label}` }] });
  if (String(m.reasonOther || '').trim()) blocks.push({ kind: 'body', align: 'left', runs: [{ text: `☒ inne: ${m.reasonOther}` }] });
  if (String(m.basis || '').trim()) blocks.push({ kind: 'body', align: just, runs: [{ text: 'Podstawa: ' + m.basis }] });

  const byDec = (d) => m.goals.filter((g) => g.decision === d && String(g.text || '').trim());
  const ended = byDec('zakonczenie'), modified = byDec('modyfikacja'), added = byDec('nowy');
  if (ended.length || modified.length || added.length) {
    H('Zmiany w programie');
    const grp = (label, list) => {
      if (!list.length) return;
      blocks.push({ kind: 'subheading', align: 'left', runs: [{ text: label, bold: true, italic: true }] });
      for (const g of list) blocks.push({ kind: 'bullet', align: just, runs: [{ text: g.text + (g.reason ? ` – ${g.reason}` : '') }] });
    };
    grp('Cele osiągnięte – zakończone', ended);
    grp('Cele zmodyfikowane', modified);
    grp('Nowe cele', added);
  }

  const areaName = (id) => { for (const w of workshops) { const ar = w.areas.find((x) => x.id === id); if (ar) return ar.name + (w.kind === 'specialist' ? ` (${w.short || w.name})` : ''); } return ''; };
  const active = m.goals.filter((g) => g.decision !== 'zakonczenie' && String(g.text || '').trim());
  const cols = [{ text: 'Obszar (zakres)', w: 13 }, { text: 'Cel zindywidualizowany', w: 21 }, { text: 'Diagnoza', w: 9 }, { text: 'Prognoza', w: 9 }, { text: 'Metody i techniki wiodące', w: 19 }, { text: 'Efekty do osiągnięcia', w: 17 }, { text: 'Czas realizacji', w: 12 }];
  for (const [key, label] of Object.entries(AS.DZIALY)) {
    const list = active.filter((g) => (g.part || 'III') === key);
    H(`Dział ${key}. ${label}`);
    if (!list.length) { blocks.push({ kind: 'body', align: 'left', runs: [{ text: 'Bez zmian w stosunku do dotychczasowego programu.', italic: true }] }); continue; }
    blocks.push({ kind: 'table', small: true, cols, rows: list.map((g) => [
      areaName(g.areaId),
      [{ text: g.text }, g.decision !== 'kontynuacja' ? { text: `(${(DECISIONS.find((d) => d.value === g.decision) || {}).label})`, italic: true } : null].filter(Boolean),
      g.diag === '' || g.diag == null ? '–' : `${g.diag} – ${(settings.scale[g.diag] || {}).label ? settings.scale[g.diag].label.toLowerCase() : ''}`,
      g.prognosis || '', g.methods || '', g.effect || '', g.time || ''
    ]) });
  }
  const resp = [...new Set(active.map((g) => g.responsible).filter(Boolean))];
  if (resp.length) { H('Osoby odpowiedzialne za realizację programu'); for (const r of resp) blocks.push({ kind: 'bullet', align: 'left', runs: [{ text: r }] }); }
  if (String(m.notes || '').trim()) { H('Uwagi'); for (const l of lines(m.notes)) blocks.push({ kind: 'body', align: just, runs: [{ text: l }] }); }

  blocks.push({ kind: 'p', align: 'left', runs: [{ text: `Zgoda uczestnika na współpracę z osobą wspierającą:  ${box(m.supportConsent === 'tak')} TAK   ${box(m.supportConsent === 'nie')} NIE` }], spaceBefore: 16 });
  blocks.push({ kind: 'p', align: 'left', runs: [{ text: `Zapoznał${person.gender === 'k' ? 'am' : 'em'} się z modyfikacją programu i akceptuję ją – podpis uczestni${person.gender === 'k' ? 'czki' : 'ka'} (opiekuna prawnego): ……………………………………` }], spaceBefore: 12 });
  blocks.push({ kind: 'p', align: 'left', runs: [{ text: 'Podpisy realizatorów programu:' }], spaceBefore: 20 });
  for (const r of resp.length ? resp : [P.title || 'terapeuta']) blocks.push({ kind: 'council', align: 'left', runs: [{ text: '…………………………………………  ' + r.replace(/\s*\(.*\)$/, '') }] });
  blocks.push({ kind: 'p', align: 'left', runs: [{ text: 'Podpisy członków rady programowej:' }], spaceBefore: 20 });
  for (const l of lines(T.council)) blocks.push({ kind: 'council', align: 'left', runs: [{ text: '…………………………………………  ' + l }] });
  return { blocks, format: { font: T.font, size: Number(T.fontSize) || 12, lineSpacing: Number(T.lineSpacing) || 1.15, marginCm: Number(T.marginCm) || 2, indent: false, landscape: T.landscapePlans !== false } };
}

// Przeniesienie modyfikacji do karty uczestnika: aktywne cele zastępują dotychczasowe, zakończone trafiają do historii.
function applyIprMod(m, participant) {
  const p = JSON.parse(JSON.stringify(participant));
  const prev = new Map((p.iprGoals || []).map((g) => [g.id, g]));
  p.iprHistory = p.iprHistory || [];
  const next = [];
  for (const g of m.goals) {
    if (!String(g.text || '').trim()) continue;
    const base = { id: g.sourceId || 'c-' + Math.random().toString(36).slice(2, 10), text: g.text, part: g.part, profileId: g.profileId, areaId: g.areaId, skillIds: g.skillIds || [], diag: g.diag, prognosis: g.prognosis, methods: g.methods, effect: g.effect, time: g.time, responsible: g.responsible, since: (prev.get(g.sourceId) || {}).since || m.date };
    if (g.decision === 'zakonczenie') p.iprHistory.unshift({ ...base, status: 'zakonczony', endedAt: m.date, reason: g.reason || '' });
    else next.push(base);
  }
  p.iprGoals = next;
  p.iprModifiedAt = m.date;
  return p;
}

function iprModTitle(m, person) { return `Modyfikacja IPR – ${X.fullName(person)} – ${X.fmtDate(m.date, false)}`; }

module.exports = { DECISIONS, PROGNOSES, FORMS, age, profilesFor, newIprMod, proposeGoals, statsFor, buildIprModModel, applyIprMod, iprModTitle, untilLabel, addMonths };

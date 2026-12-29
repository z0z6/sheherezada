'use strict';
// Które pola dokumentu może wypełnić agent AI, z jakich faktów i jak przyjąć jego propozycję.
// Poprawek użytkownika agent nie rusza (auto: false); pola z danymi osobowymi wpisują się bez AI.
const OWN = require('./own');
const TPL = require('./templates');
const DOC = require('./documents');
const PL = require('./planner');
const X = require('./text');

// tego agent nie może wymyślić: nazwiska, kwoty, źródła finansowania
const HANDS_OFF = new Set(['terapeuta', 'instruktor', 'odpowiedzialni', 'koszt', 'zrodlo']);
const val = (o) => String((o && o.text) || '').trim();
// forma wpisu we wzorze użytkownika (sama długość i układ, bez treści)
const formOf = (f) => (f.type === 'table' ? (f.rows ? `tabela ma w druku ${f.rows} ${X.plural(f.rows, 'wiersz', 'wiersze', 'wierszy')} – nie przekraczaj tej liczby bez potrzeby` : '')
  : f.type !== 'long' ? '' : [f.item || f.list ? 'punkty, każdy w osobnej linii, bez punktorów i numerów' : '', f.shape ? `w druku ok. ${f.shape.chars} znaków, ${f.shape.paras} ${X.plural(f.shape.paras, 'akapit', 'akapity', 'akapitów')}` : ''].filter(Boolean).join('; '));
const free = (o) => !o || o.auto !== false || !!o.carried || !val(o);

function collect(doc, { template, previous }) {
  const out = [];
  if (doc.type === 'own') {
    const prev = (previous && previous.data) || {};
    for (const f of template.fields) {
      if (/^(person|doc|wtz)\./.test(f.source || '')) continue;
      const d = (doc.data || {})[f.id] || {};
      if (f.type === 'table') { if (!(d.rows || []).some((r) => r.some((x, i) => String(x || '').trim() && !(f.cols[i] || {}).auto))) out.push({ key: f.id, label: f.label, hint: f.hint, type: 'table', form: formOf(f), cols: f.cols.map((c) => c.label), previous: ((prev[f.id] || {}).rows || []).filter((r) => r.some(Boolean)).map((r) => r.join(' | ')).join('\n') }); continue; }
      if (!['text', 'long'].includes(f.type) || !free(d) || d.mark) continue;
      out.push({ key: f.id, label: f.label, hint: f.hint, type: f.type, form: formOf(f), current: d.carried ? '' : val(d), previous: d.carried ? val(d) : val(prev[f.id]) });
    }
  } else if (doc.type === 'tpl') {
    for (const s of TPL.schema(doc.templateId)) {
      const d = (doc.data || {})[s.id];
      if (s.type === 'text' && !HANDS_OFF.has(s.id) && free(d)) out.push({ key: `t|${s.id}`, label: s.heading, hint: s.hint, type: 'long', current: val(d) });
      if (s.type === 'criteria') for (const g of s.groups) { for (const i of g.items) { const o = ((d || {}).items || {})[i.id]; if (free(o)) out.push({ key: `i|${s.id}|${i.id}`, label: `${g.label}: ${i.text}`, type: 'text', current: val(o) }); } const o = ((d || {}).summary || {})[g.id]; if (free(o)) out.push({ key: `s|${s.id}|${g.id}`, label: `Podsumowanie: ${g.label}`, type: 'long', current: val(o) }); }
    }
  } else if (doc.type === 'iprmod') {
    for (const g of doc.goals || []) if (g.decision !== 'zakonczenie') for (const [k, l] of [['text', 'treść celu'], ['methods', 'metody i formy pracy'], ['effect', 'przewidywany efekt']]) out.push({ key: `g|${g.id}|${k}`, label: `Cel „${X.lower(String(g.text || 'nowy')).slice(0, 60)}” – ${l}`, type: k === 'text' ? 'text' : 'long', current: String(g[k] || '') });
  } else if (doc.months) {
    out.push({ key: 'p|goals', label: 'Cele roczne (każdy w osobnej linii)', type: 'long', current: doc.goals }, { key: 'p|effects', label: 'Przewidywane efekty', type: 'long', current: doc.effects });
    for (const m of doc.months) if (m.goalsAuto !== false) out.push({ key: `m|${m.month}`, label: `Cele miesiąca: ${X.monthLabel(m.month)}`, hint: `Zajęcia: ${m.activities.map((a) => a.title).join(', ')}`, type: 'long', current: m.goals });
  }
  return out;
}

const okText = (x) => typeof x === 'string' && x.length < 20000;
function accept(doc, items) {
  let n = 0;
  for (const { key, text, rows } of items || []) {
    const [k, a, b] = String(key).split('|');
    if (doc.type === 'own') { const D = doc.data || (doc.data = {}); if (Array.isArray(rows)) { const now = (D[key] || {}).rows || []; const next = rows.map((r) => r.map(String)); while (next.length < now.length) next.push(next[0].map(() => '')); D[key] = { rows: next }; } else if (okText(text)) D[key] = { text, auto: false, ai: true }; else continue; n++; continue; }
    if (!okText(text)) continue;
    if (k === 't') doc.data[a] = { ...(doc.data[a] || {}), text, auto: false };
    else if (k === 'i' && doc.data[a]) doc.data[a].items[b] = { text, auto: false };
    else if (k === 's' && doc.data[a]) doc.data[a].summary[b] = { text, auto: false };
    else if (k === 'g') { const g = (doc.goals || []).find((x) => x.id === a); if (!g || !['text', 'methods', 'effect'].includes(b)) continue; g[b] = text; } else if (k === 'p' && ['goals', 'effects'].includes(a)) doc[a] = text;
    else if (k === 'm') { const m = (doc.months || []).find((x) => x.month === a); if (!m) continue; m.goals = text; m.goalsAuto = false; } else continue;
    n++;
  }
  return n;
}

// Fakty dla agenta. Uczestnik: opisy z dziennika, cele, dostosowania; grupa: profil, zajęcia i potrzeby (bez nazwisk).
function facts(doc, { person, group, settings, workshops, marks, role }) {
  const ws = workshops.find((w) => w.id === role) || null; const out = [];
  const add = (name, text) => { if (String(text || '').trim()) out.push({ name, text: String(text).trim() }); };
  const period = doc.from && doc.to ? `${X.fmtDate(doc.from, false)} – ${X.fmtDate(doc.to, false)}` : '';
  add('Okres dokumentu', period);
  if (person) {
    const c = { person, settings, workshops, marks, doc: { ...doc, role } }; const get = (id) => OWN.SOURCE.get(id).get(c);
    add('Niepełnosprawność (z orzeczenia)', DOC.describeDisability(person.disability));
    add('Poziom umiejętności i postępy (z dziennika ocen)', get('marks.areas')); add('Podsumowanie', get('marks.summary')); add('Wnioski do dalszej pracy', get('marks.recommendations'));
    add('Cele indywidualnego programu rehabilitacji', get('person.goals')); add('Dostosowania', get('person.adaptations'));
  } else if (ws) {
    const month = doc.from && doc.to && doc.from.slice(0, 7) === doc.to.slice(0, 7) ? +doc.from.slice(5, 7) : 0;
    add('Profil', `${ws.name}. ${ws.description || ''}`); add('Cele pracy', (ws.goals || []).join('\n'));
    add('Bank zajęć', ws.activities.filter((a) => !month || !a.months || a.months.includes(month)).map((a) => `${a.name}${a.goal ? ` – cel: ${a.goal}` : ''}${a.methods ? `; metody: ${a.methods}` : ''}`).join('\n'));
    add('Liczba osób w grupie', group.length ? String(group.length) : ''); add('Niepełnosprawność osób w grupie', group.map((p, i) => { const d = DOC.describeDisability(p.disability); return d ? `osoba ${i + 1}: ${d}` : ''; }).filter(Boolean).join('\n'));
    if (group.length) { const ctx = PL.makeCtx({ workshop: ws, general: null, participants: group, marks, settings, until: doc.to || X.today() }); add('Umiejętności wymagające największego wsparcia', PL.allSkills(ws).filter((s) => ctx.need.has(s.id)).sort((a, b) => ctx.need.get(b.id) - ctx.need.get(a.id)).slice(0, 6).map((s) => s.name).join(', ')); }
  }
  add('Uwagi autora', doc.notes);
  return out;
}

module.exports = { collect, accept, facts, HANDS_OFF };

'use strict';
// Zestaw dokumentów terapeuty: katalog dokumentów dla roli, wybór (szablon Sheherezady albo własny dokument),
// lekkie zmiany szablonu (tytuł, rozdziały, dopiski), okresy i lista braków przed przygotowaniem kompletu.
// Własny dokument terapeuty zawsze ma pierwszeństwo przed szablonem (template.replaces = id pozycji katalogu).
// Zapis: settings.kits[rola] = { items: ['half', 'tpl:diagnoza', 'own:s-…'], custom: { [id]: { title, sections, extra } } }.
const X = require('./text');
const AS = require('./assessment');
const TPL = require('./templates');
const PL = require('./planner');

const BASE = [
  { id: 'plan-week', type: 'plan', plan: 'week', title: 'Plan tygodniowy', icon: 'list', scope: 'group', group: 'Plany', desc: 'Zajęcia dzień po dniu na jeden tydzień' },
  { id: 'plan-month', type: 'plan', plan: 'month', title: 'Plan miesięczny', icon: 'calendar', scope: 'group', group: 'Plany', desc: 'Dzień po dniu: godziny, zajęcia, cele, metody i praca indywidualna' },
  { id: 'plan-year', type: 'plan', plan: 'year', title: 'Plan roczny', icon: 'route', scope: 'group', group: 'Plany', desc: 'Miesiąc po miesiącu: tematyka, wydarzenia, zajęcia i cele' },
  { id: 'month', type: 'month', title: 'Ocena miesięczna', icon: 'moon', scope: 'participant', group: 'Oceny uczestników', desc: 'Robocza ocena postępów z dziennika za jeden miesiąc' },
  { id: 'half', type: 'half', title: 'Ocena półroczna', icon: 'half', scope: 'participant', group: 'Oceny uczestników', desc: 'Indywidualne efekty rehabilitacji – z dziennika ocen' },
  { id: 'year', type: 'year', title: 'Ocena roczna', icon: 'sun', scope: 'participant', group: 'Oceny uczestników', desc: 'Okresowa ocena realizacji indywidualnego programu rehabilitacji' },
  { id: 'iprmod', type: 'iprmod', title: 'Modyfikacja IPR', icon: 'compass', scope: 'participant', group: 'Oceny uczestników', desc: 'Decyzje o celach i nowe cele w trzech działach programu' },
  { id: 'complex', type: 'complex', title: 'Ocena kompleksowa', icon: 'seal', scope: 'participant', group: 'Oceny uczestników', desc: 'Co 3 lata – z udziałem całej rady programowej' }
];
// propozycja na start – terapeuta zmienia ją na ekranie wyboru
const SUGGESTED = {
  psycholog: ['plan-month', 'half', 'tpl:psych-ocena', 'tpl:psych-ipr', 'tpl:psych-program', 'tpl:sprawozdanie'],
  logopeda: ['plan-month', 'plan-year', 'half', 'year', 'tpl:sprawozdanie'],
  '': ['tpl:plan-pracowni', 'tpl:plan-roczny-pracowni', 'half', 'year', 'iprmod', 'tpl:sprawozdanie']
};

// pozycje katalogu dla roli: gotowe szablony + własne dokumenty, które niczego nie zastępują
function catalog(role, templates = []) {
  const own = templates.filter((t) => !t.archived && (!t.role || !role || t.role === role));
  const byReplaces = new Map(own.filter((t) => t.replaces).map((t) => [t.replaces, t]));
  const tpl = TPL.TEMPLATES.filter((d) => d.scope !== 'all' && (!d.roles || !role || d.roles.includes(role))).map((d) => ({ id: 'tpl:' + d.id, type: 'tpl', templateId: d.id, title: d.title, icon: d.icon, scope: d.scope, group: d.scope === 'group' ? 'Plany' : 'Oceny uczestników', desc: d.desc }));
  const all = [...BASE, ...tpl].map((c) => { const t = byReplaces.get(c.id); return t ? { ...c, own: t.id, ownName: t.name, scope: t.scope } : c; });
  for (const t of own) if (!t.replaces || !all.some((c) => c.own === t.id)) all.push({ id: 'own:' + t.id, type: 'own', own: t.id, ownName: t.name, title: t.name, icon: 'scroll', scope: t.scope, group: 'Moje dokumenty', desc: t.desc || 'Własny dokument' });
  const order = ['Plany', 'Oceny uczestników', 'Moje dokumenty'];
  return all.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}

function kitOf(settings, role) {
  const k = (settings.kits || {})[role || 'all'];
  return k ? { chosen: true, items: k.items || [], custom: k.custom || {} } : { chosen: false, items: SUGGESTED[role] || SUGGESTED[''], custom: {} };
}

// ───────────── okresy ─────────────
// month – miesiąc roboczy (grupa miesiąca): dotyczy planów miesięcznych
const defaultDate = (item, today, month) => {
  const d = X.parseIso(today); const y = d.getFullYear(), m = d.getMonth();
  if (item.plan === 'year') return X.iso(new Date(m >= 9 ? y + 1 : y, 0, 1, 12));
  if (['tpl:plan-roczny-pracowni', 'tpl:psych-program'].includes(item.id)) return X.iso(new Date(m >= 9 ? y + 1 : y, 0, 1, 12));
  if ((item.plan === 'month' || item.id === 'tpl:plan-pracowni') && month) return month === today.slice(0, 7) ? today : `${month}-01`;
  if (item.plan === 'month' || item.id === 'tpl:plan-pracowni') return d.getDate() > 20 ? X.iso(new Date(y, m + 1, 1, 12)) : today;
  return today;
};
function periodOf(item, date) {
  if (item.plan === 'week') return PL.planRange('week', date);
  if (item.type === 'plan') return item.plan === 'year' ? { from: X.iso(new Date(X.parseIso(date).getFullYear(), X.parseIso(date).getMonth(), 1, 12)), to: X.iso(new Date(X.parseIso(date).getFullYear(), X.parseIso(date).getMonth() + 12, 0, 12)) } : AS.periodFor('month', date);
  if (item.type === 'tpl') return TPL.periodFor(TPL.def(item.templateId).period, date);
  if (item.type === 'own' && /tygodn/i.test(item.title)) return PL.planRange('week', date);
  if (item.type === 'own') return AS.periodFor(/miesi/i.test(item.title) ? 'month' : /p[óo]łrocz/i.test(item.title) ? 'half' : 'year', date);
  return AS.periodFor(item.type, date);
}

// ───────────── lekkie zmiany gotowego szablonu ─────────────
const txt = (b) => (b.runs || []).map((r) => r.text).join('');
const NUM = /^((?:[IVX]{1,4}|\d{1,2})[.)]\s*)/;
const keyOf = (t) => String(t || '').replace(NUM, '').replace(/[:\s]+$/, '').toLowerCase().trim();
const isEnd = (b) => ['sign', 'council', 'footnote', 'pagebreak'].includes(b.kind) || (b.kind === 'p' && (b.spaceBefore || 0) >= 14);

const sectionsOf = (model) => { const seen = new Set(); return { title: txt(model.blocks.find((b) => b.kind === 'title') || {}), sections: model.blocks.filter((b) => b.kind === 'heading').map((b) => ({ key: keyOf(txt(b)), label: txt(b).replace(NUM, '').replace(/[:\s]+$/, '') })).filter((s) => s.key && !seen.has(s.key) && seen.add(s.key)) }; };

function applyCustom(model, custom, just = 'left') {
  if (!custom) return model;
  const out = []; let skip = false, n = 0, titled = false;
  const S = custom.sections || {};
  for (const b of model.blocks) {
    if (b.kind === 'title' && !titled) { titled = true; if (String(custom.title || '').trim()) { out.push({ ...b, runs: [{ text: custom.title.trim(), bold: true }] }); continue; } }
    if (b.kind === 'heading') {
      const s = S[keyOf(txt(b))] || {};
      skip = !!s.hide;
      if (skip) continue;
      const m = NUM.exec(txt(b)); const label = String(s.label || '').trim();
      if (!m) { out.push(label ? { ...b, runs: [{ text: label, bold: true }] } : b); continue; }
      n++; // numeracja zostaje ciągła po ukryciu rozdziału
      const num = /^\d/.test(m[1]) ? `${n}. ` : `${roman(n)}. `;
      out.push({ ...b, runs: [{ text: num + (label || txt(b).replace(NUM, '')), bold: true }] }); continue;
    }
    if (skip && isEnd(b)) skip = false;
    if (!skip) out.push(b);
  }
  const extra = (custom.extra || []).filter((e) => String(e.heading || '').trim() || String(e.text || '').trim());
  if (extra.length) {
    let at = out.findIndex((b, i) => i > 0 && ['sign', 'council', 'footnote'].includes(b.kind)); if (at < 0) at = out.length;
    while (at > 1 && out[at - 1].kind === 'p' && (out[at - 1].spaceBefore || 0) >= 14) at--;
    const add = extra.flatMap((e) => [String(e.heading || '').trim() ? { kind: 'heading', align: 'left', runs: [{ text: (n && NUM.test(txt(out.find((b) => b.kind === 'heading' && NUM.test(txt(b))) || {})) ? (/^\d/.test(txt(out.find((b) => b.kind === 'heading' && NUM.test(txt(b))))) ? `${++n}. ` : `${roman(++n)}. `) : '') + e.heading.trim(), bold: true }] } : null,
      ...(String(e.text || '').trim() ? e.text.split(/\r?\n/).filter((l) => l.trim()) : ['……………………………………………………………………………………………', '……………………………………………………………………………………………']).map((l) => ({ kind: 'body', align: String(e.text || '').trim() ? just : 'left', runs: [{ text: l.trim() }] }))]).filter(Boolean);
    out.splice(at, 0, ...add);
  }
  return { ...model, blocks: out };
}
function roman(n) { let s = ''; for (const [v, r] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; }

// id pozycji katalogu dla zapisanego dokumentu
const itemIdOf = (doc) => (doc.workshopId !== undefined && doc.participantIds ? 'plan-' + doc.type : doc.type === 'tpl' ? 'tpl:' + doc.templateId : doc.type);

// ───────────── braki ─────────────
const LABEL_DOC = { terapeuta: 'terapeuta', instruktor: 'instruktor', koszt: 'koszt materiałów', zrodlo: 'źródło finansowania' };
function missingFor(doc, { person, template, settings, workshops, marks }) {
  const out = [];
  if (person) {
    if (!person.birthDate) out.push('data urodzenia');
    if (!(person.disability && person.disability.degree)) out.push('stopień niepełnosprawności');
  }
  if (doc.type === 'own') {
    if (!template) return ['szablon został usunięty'];
    for (const f of template.fields) {
      const v = (doc.data || {})[f.id] || {};
      if (f.type === 'check' || /(^|\s)(uwagi|dopisek|inne)\b/i.test(f.label)) continue; // rubryki nieobowiązkowe
      if (f.type === 'table') { if (!(v.rows || []).some((r) => r.some((x, i) => String(x || '').trim() && !(f.cols[i] || {}).auto))) out.push(f.label); continue; }
      if (v.carried) out.push(`${f.label} (z poprzedniego dokumentu – sprawdź)`); else if (!String(v.text || '').trim()) out.push(f.label); else if (f.inflected && v.auto !== false) out.push(`${f.label} – popraw końcówkę`);
    }
  } else if (person && ['month', 'half', 'year', 'iprmod', 'complex', 'tpl'].includes(doc.type)) {
    const has = marks.some((m) => m.participantId === person.id && m.date >= doc.from && m.date <= doc.to);
    if (!has) out.push('oceny w dzienniku za ten okres');
  }
  if (doc.type === 'tpl' && !person) for (const [k, l] of Object.entries(LABEL_DOC)) if (doc.data[k] && !String(doc.data[k].text || '').trim()) out.push(l);
  return [...new Set(out)];
}

module.exports = { BASE, SUGGESTED, catalog, kitOf, defaultDate, periodOf, sectionsOf, applyCustom, itemIdOf, missingFor, keyOf };

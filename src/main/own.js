'use strict';
// Własne szablony warsztatu – budowane z dotychczasowych dokumentów (Word, skan, zdjęcie, PDF).
//  1) detect() – z wypełnionego dokumentu wyznacza stałą treść i pola: dane uczestnika, daty, kropki i kratki,
//     wartości po etykietach, opisy pod nagłówkami, tabele. Drugi egzemplarz tego samego druku pokazuje dokładnie, co się zmienia.
//  2) apply()  – wstawia znaczniki {{f1}} w plik Worda; układ, czcionki, logo i tabele zostają bez zmian,
//  3) fill()   – wypełnia szablon danymi uczestnika, ustawieniami i ocenami z dziennika.
// Wypełniony dokument ma wyglądać jak wzór: tyle samo wierszy w tabelach (każdy ze swoim formatem), ten sam zapis dat
// i wielkich liter, te same punktory i odstępy między akapitami. Pole pamięta tylko formę (df, up, item, gap, shape), nigdy treść.
// Szablon nie przechowuje danych osoby, z której dokumentu powstał: jej dane stają się polami, a leaks() sprawdza resztę.
const DOCX = require('./docx');
const XML = require('./xml');
const DOC = require('./documents');
const PEOPLE = require('./people');
const X = require('./text');
const AS = require('./assessment');
const CONTENT = require('./own-content');

const plain = PEOPLE.plain;
const squash = (s) => plain(s).replace(/[^a-z0-9]+/g, ' ').trim();

// ───────────── źródła danych pól ─────────────

const dis = (c) => (c.person && c.person.disability) || {};
const kindText = (c) => { const d = dis(c); return d.notes || (d.codes || []).map((x) => DOC.CODES[x]).filter(Boolean).join(', '); };
function marksDoc(c) {
  if (c._marks !== undefined) return c._marks;
  c._marks = null;
  if (c.person && c.person.id && c.doc) {
    try {
      const a = AS.newAssessment('tmp', { type: 'half', participant: c.person, date: c.doc.to || c.doc.date, workshops: c.workshops, role: c.doc.role });
      a.from = c.doc.from; a.to = c.doc.to;
      const { stats } = AS.refreshAuto(a, { workshops: c.workshops, marks: c.marks, settings: c.settings, person: c.person });
      if (stats.rated) c._marks = a;
    } catch (_) { /* brak ocen */ }
  }
  return c._marks;
}
const areaTexts = (c) => { const a = marksDoc(c); return a ? AS.workshopsOf(a, c.workshops).flatMap((w) => w.areas.map((ar) => (a.sections[ar.id] || {}).text)).filter((t) => String(t || '').trim() && !/nie odnotowano/.test(t)).join('\n') : ''; };
const SOURCES = [
  { id: 'person.fullName', group: 'Uczestnik', label: 'Imię i nazwisko', get: (c) => X.fullName(c.person) },
  { id: 'person.lastFirst', group: 'Uczestnik', label: 'Nazwisko i imię', get: (c) => (c.person ? [c.person.lastName, c.person.firstName].filter(Boolean).join(' ') : '') },
  { id: 'person.firstName', group: 'Uczestnik', label: 'Imię', get: (c) => (c.person || {}).firstName },
  { id: 'person.lastName', group: 'Uczestnik', label: 'Nazwisko', get: (c) => (c.person || {}).lastName },
  { id: 'person.title', group: 'Uczestnik', label: 'Pan / Pani', get: (c) => (c.person ? (c.person.gender === 'k' ? 'Pani' : 'Pan') : '') },
  { id: 'person.birthDate', group: 'Uczestnik', label: 'Data urodzenia', get: (c) => X.fmtDate((c.person || {}).birthDate) },
  { id: 'person.pesel', group: 'Uczestnik', label: 'PESEL', get: (c) => (c.person || {}).pesel },
  { id: 'person.address', group: 'Uczestnik', label: 'Adres', get: (c) => (c.person || {}).address },
  { id: 'person.degree', group: 'Uczestnik', label: 'Stopień niepełnosprawności', get: (c) => dis(c).degree },
  { id: 'person.codes', group: 'Uczestnik', label: 'Symbol niepełnosprawności', get: (c) => (dis(c).codes || []).join(', ') },
  { id: 'person.kind', group: 'Uczestnik', label: 'Rodzaj niepełnosprawności', get: kindText },
  { id: 'person.disNumber', group: 'Uczestnik', label: 'Numer orzeczenia', get: (c) => dis(c).number },
  { id: 'person.disIssued', group: 'Uczestnik', label: 'Data wydania orzeczenia', get: (c) => X.fmtDate(dis(c).issued) },
  { id: 'person.disValid', group: 'Uczestnik', label: 'Ważność orzeczenia', get: (c) => X.fmtDate(dis(c).validUntil) || dis(c).validUntil },
  { id: 'person.workshop', group: 'Uczestnik', label: 'Pracownia', get: (c) => ((c.workshops || []).find((w) => w.id === (c.person || {}).workshopId) || {}).name },
  { id: 'person.admission', group: 'Uczestnik', label: 'Data przyjęcia do WTZ', get: (c) => X.fmtDate((c.person || {}).admission) },
  { id: 'person.goals', group: 'Uczestnik', label: 'Cele IPR', get: (c) => ((c.person || {}).iprGoals || []).map((g) => g.text).filter(Boolean).join('\n') },
  { id: 'person.adaptations', group: 'Uczestnik', label: 'Dostosowania', get: (c) => ((c.person || {}).adaptations || []).join('\n') },
  { id: 'marks.areas', group: 'Z dziennika ocen', label: 'Opis funkcjonowania (z ocen)', get: areaTexts },
  { id: 'marks.summary', group: 'Z dziennika ocen', label: 'Podsumowanie (z ocen)', get: (c) => (marksDoc(c) || {}).summary },
  { id: 'marks.recommendations', group: 'Z dziennika ocen', label: 'Wnioski i zalecenia (z ocen)', get: (c) => (marksDoc(c) || {}).recommendations },
  { id: 'marks.strong', group: 'Z dziennika ocen', label: 'Mocne strony (z ocen)', get: (c) => CONTENT.skillList(c, true) },
  { id: 'marks.weak', group: 'Z dziennika ocen', label: 'Wymaga wsparcia (z ocen)', get: (c) => CONTENT.skillList(c, false) },
  { id: 'plan.goals', group: 'Z planu i banku zajęć', label: 'Cele pracy grupy', get: (c) => CONTENT.planText(c, 'goals') },
  { id: 'plan.topics', group: 'Z planu i banku zajęć', label: 'Tematy zajęć', get: (c) => CONTENT.planText(c, 'topics') },
  { id: 'plan.methods', group: 'Z planu i banku zajęć', label: 'Metody i formy pracy', get: (c) => CONTENT.planText(c, 'methods') },
  { id: 'plan.materials', group: 'Z planu i banku zajęć', label: 'Materiały i pomoce', get: (c) => CONTENT.planText(c, 'materials') },
  { id: 'plan.effects', group: 'Z planu i banku zajęć', label: 'Przewidywane efekty', get: (c) => CONTENT.planText(c, 'effects') },
  { id: 'doc.date', group: 'Dokument', label: 'Data dokumentu', get: (c) => X.fmtDate(c.doc.date, false) },
  { id: 'doc.from', group: 'Dokument', label: 'Okres od', get: (c) => X.fmtDate(c.doc.from, false) },
  { id: 'doc.to', group: 'Dokument', label: 'Okres do', get: (c) => X.fmtDate(c.doc.to, false) },
  { id: 'doc.period', group: 'Dokument', label: 'Okres (od – do)', get: (c) => `${X.fmtDate(c.doc.from, false)} – ${X.fmtDate(c.doc.to, false)}` },
  { id: 'doc.year', group: 'Dokument', label: 'Rok', get: (c) => String(c.doc.to || c.doc.date || '').slice(0, 4) },
  { id: 'doc.month', group: 'Dokument', label: 'Miesiąc i rok', get: (c) => X.monthLabel(c.doc.to || c.doc.date) },
  { id: 'wtz.name', group: 'Warsztat', label: 'Nazwa warsztatu', get: (c) => String(c.settings.profile.institution || '').split('\n')[0] },
  { id: 'wtz.header', group: 'Warsztat', label: 'Nazwa i adres warsztatu', get: (c) => c.settings.profile.institution },
  { id: 'wtz.city', group: 'Warsztat', label: 'Miejscowość', get: (c) => c.settings.profile.city },
  { id: 'wtz.author', group: 'Warsztat', label: 'Autor dokumentu', get: (c) => c.settings.profile.name },
  { id: 'wtz.authorTitle', group: 'Warsztat', label: 'Stanowisko autora', get: (c) => c.settings.profile.title }
];
const SOURCE = new Map(SOURCES.map((s) => [s.id, s]));

// etykieta z dokumentu → źródło
const LABEL_SOURCE = [
  [/(matk|ojc|opiekun|rodzic|kurator|telefon|e mail|kontakt)/, ''],
  [/(imie|imiona)( i| oraz)? nazwisko/, 'person.fullName'], [/nazwisko( i| oraz)? (imie|imiona)/, 'person.lastFirst'], [/^imie( |$)/, 'person.firstName'], [/^nazwisko( |$)/, 'person.lastName'],
  [/(^|dane )uczestni(k|czka|ka|czki)$/, 'person.fullName'], [/data (i miejsce )?urodz|^ur$/, 'person.birthDate'], [/pesel/, 'person.pesel'], [/^adres|miejsce zamieszkania|zamieszkal/, 'person.address'],
  [/symbol/, 'person.codes'], [/(rodzaj|przyczyn\w*) niepelnospr|rozpoznanie|schorzeni/, 'person.kind'], [/stopien( i rodzaj)? niepelnospr/, 'person.degree'],
  [/(nr|numer|znak) orzeczenia/, 'person.disNumber'], [/data wydania orzeczenia/, 'person.disIssued'], [/(waznosc|wazne|termin waznosci)( orzeczenia| do)?/, 'person.disValid'],
  [/^(nazwa )?pracowni[ai]?$/, 'person.workshop'], [/data (przyjecia|rozpoczecia|wstapienia)|uczestnik od/, 'person.admission'],
  [/^(\w+ )?cel(e|ow)?( \w+)? (ipr|programu|rehabilitacji|terapii|indywidualn\w+)|cele (szczegolowe|glowne)/, 'person.goals'], [/dostosowani/, 'person.adaptations'],
  [/(mocne|silne) strony|^zasoby/, 'marks.strong'], [/slabe strony|trudnosci|deficyt|(wymaga\w*|obszary) (wsparcia|do pracy|do rozwoju)/, 'marks.weak'],
  [/(opis|poziom|ocena|charakterystyka) (funkcjonowania|postepow|efektow|umiejetnosci)|osiagniete (efekty|postepy)|^postepy/, 'marks.areas'], [/wnioski|zalecenia|rekomendacje|kierunki dalszej/, 'marks.recommendations'], [/podsumowanie/, 'marks.summary'],
  [/^(okres|za okres)( oceny| objety ocena)?$/, 'doc.period'], [/^rok( |$)/, 'doc.year'], [/^miesiac/, 'doc.month'], [/^data( (sporzadzenia|oceny|dokumentu|wypelnienia|opracowania))?$|miejscowosc i data/, 'doc.date'], [/^miejscowosc$/, 'wtz.city'],
  [/^(osoba )?(sporzadz|opracowa|wypelni|oceny dokona|przygotowa|prowadzac)\w*( a)?( przez)?$|^(terapeuta|instruktor|psycholog|logopeda|rehabilitant)( \w+){0,3}$|autor/, 'wtz.author'], [/^(nazwa )?(warsztat|placowk|wtz)/, 'wtz.name']
];
// w planach i programach grupy te same etykiety znaczą co innego niż w karcie uczestnika
const GROUP_SOURCE = [[/(przewidywan|oczekiwan|spodziewan)\w* (efekt|rezultat)|^efekty/, 'plan.effects'], [/(^| )cele?( |$)/, 'plan.goals'], [/temat|tresci|zakres (dzialan|zajec)|(rodzaj|plan|propozycj)\w* zajec|^zajecia/, 'plan.topics'], [/metod|form\w* pracy/, 'plan.methods'], [/material|pomoce|srodki dydaktyczne/, 'plan.materials']];
function forGroup(fields) {
  for (const f of fields) { if (!['text', 'long'].includes(f.type) || (f.source && !/^(marks\.|person\.(goals|adaptations))/.test(f.source))) continue; const l = squash(f.label); f.source = (GROUP_SOURCE.find(([rx]) => rx.test(l)) || [])[1] || ''; if (f.source) f.type = 'long'; }
  return fields;
}
function sourceFor(label) { const l = squash(label); for (const [rx, s] of LABEL_SOURCE) if (rx.test(l)) return s; return ''; }

// ───────────── wykrywanie pól ─────────────

const BOILER = /(ustaw[ayęąi](?![a-ząćęłńóśźż])|rozporządzeni|dz\.\s*u\.|kodeks|art\.\s*\d|rodo|przetwarzani\p{L}* danych)/iu;
const BLANK = /(?:[.…_](?:[ ]?[.…_]){3,}|…{2,}|_{3,})/g;
const BOX = /[☐□☒☑✓✔]/g;
const DATE = '(\\d{1,2}\\s*[.\\-/]\\s*\\d{1,2}\\s*[.\\-/]\\s*\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\s+(?:stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)\\s+\\d{4})';
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cleanLabel = (s) => { const t = String(s || '').replace(/\{\{[^}]*\}\}/g, ' ').replace(/^(?:[\s•*–—▪-]+|\(?(?:[IVX]{1,4}|\d{1,2}(?:\.\d{1,2})*|[a-z])[.)]\s*)+(?=\S)/u, '').replace(BLANK, ' ').replace(/[\s:.,;–—(-]+$/, '').replace(/\s+/g, ' ').trim(); return t.length > 70 ? t.slice(0, 67).replace(/\s\S*$/, '') + '…' : t; };

function detector(person, others) {
  const fields = [];
  const byKey = new Map();
  let nextId = 1;
  // to samo źródło (np. imię i nazwisko w kilku miejscach) = jedno pole
  const field = (label, o = {}) => {
    const source = o.source || '';
    const key = source && !o.inflected && !o.form && o.type !== 'long' ? `s:${source}` : '';
    if (key && byKey.has(key)) return byKey.get(key);
    const f = { id: 'f' + nextId++, label: cleanLabel(label) || (source ? SOURCE.get(source).label : 'Pole'), type: o.type || 'text', source };
    if (o.blank) f.blank = o.blank;
    if (o.inflected) f.inflected = true;
    if (o.form) f.form = o.form;
    if (o.cols) f.cols = o.cols;
    if (o.rows) f.rows = o.rows;
    if (o.type === 'check') f.on = !!o.on;
    fields.push(f);
    if (key) byKey.set(key, f.id);
    return f.id;
  };

  const D0 = (id) => fields.find((f) => f.id === id);
  const P = person || {};
  const full = P.firstName && P.lastName;
  const names = full ? { first: P.firstName.split(/\s+/)[0], last: P.lastName } : null;
  const stem = (w) => { let s = w.replace(/[aeiouyąęó]+$/i, ''); if (s.length < 3) s = w; if (/(ek|ec|eł)$/i.test(w) && w.length > 4) s = w.slice(0, -2); return esc(s); };

  // zakresy pól w tekście akapitu (bez nakładania się); label – podpowiedź nazwy, gdy przed polem nic nie ma
  const inline = (text, hint, opts = {}) => {
    const out = [];
    const take = (from, to, make) => { if (from >= to && !opts.allowEmpty) return; if (out.some((r) => from < r.to && to > r.from)) return; const f = make(); if (f) out.push({ from, to, f }); };
    const each = (rx, fn) => { for (const m of text.matchAll(rx)) fn(m); };
    const before = (i) => { const s = text.slice(0, i); const cut = Math.max(s.lastIndexOf('\n'), s.lastIndexOf('\t'), ...out.filter((r) => r.to <= i).map((r) => r.to - 1)); return s.slice(cut + 1); };
    each(/\{\{\s*([^{}]{1,80}?)\s*\}\}/g, (m) => take(m.index, m.index + m[0].length, () => field(m[1], { source: sourceFor(m[1]) || (SOURCES.find((s) => squash(s.label) === squash(m[1])) || {}).id || '' })));
    if (names) {
      const fw = P.firstName.split(/\s+/).map(esc).join('\\s+'), lw = P.lastName.split(/\s+/).map(esc).join('\\s+');
      each(new RegExp(`(?<!\\p{L})(?:${fw}|${esc(names.first)})\\s+${lw}(?!\\p{L})`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Imię i nazwisko', { source: 'person.fullName' })));
      each(new RegExp(`(?<!\\p{L})${lw}\\s+(?:${fw}|${esc(names.first)})(?!\\p{L})`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Nazwisko i imię', { source: 'person.lastFirst' })));
      each(new RegExp(`(?<!\\p{L})${stem(names.first)}\\p{L}{0,4}\\s+${stem(names.last)}\\p{L}{0,5}(?!\\p{L})`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Imię i nazwisko (odmienione)', { source: 'person.fullName', inflected: true })));
      const single = (w, label, source) => { if (w.length < 3) return; const u = w[0].toUpperCase(); each(new RegExp(`(?<!\\p{L})${esc(u)}${stem(w).slice(esc(w[0]).length)}\\p{L}{0,4}(?!\\p{L})`, 'gu'), (m) => { const exact = plain(m[0]) === plain(w); if (!exact && !(PEOPLE.inflectedName(m[0]) || source === 'person.lastName')) return; take(m.index, m.index + m[0].length, () => field(exact ? label : `${label} (odmienione)`, { source, inflected: !exact })); }); };
      single(names.last, 'Nazwisko', 'person.lastName'); single(names.first, 'Imię', 'person.firstName');
    }
    for (const r of out.filter((x) => /(imie|nazwisko)/.test(plain(D0(x.f).label)) && !D0(x.f).inflected)) { const m = /(?<!\p{L})(Pan|Pani)\s+$/u.exec(text.slice(0, r.from)); if (m) take(m.index, m.index + m[1].length, () => field('Pan / Pani', { source: 'person.title' })); }
    if (P.pesel) each(new RegExp(P.pesel.split('').join('\\s?'), 'g'), (m) => take(m.index, m.index + m[0].length, () => field('PESEL', { source: 'person.pesel' })));
    if (P.address) each(new RegExp(esc(P.address).replace(/\s+/g, '\\s+'), 'gi'), (m) => take(m.index, m.index + m[0].length, () => field('Adres', { source: 'person.address' })));
    if (P.birthDate) each(new RegExp(DATE + '(?:\\s*(?:r\\.|roku))?', 'gi'), (m) => { if (PEOPLE.anyDate(m[1]) === P.birthDate) take(m.index, m.index + m[0].length, () => field('Data urodzenia', { source: 'person.birthDate' })); });
    if (P.disNumber) each(new RegExp(esc(P.disNumber), 'g'), (m) => take(m.index, m.index + m[0].length, () => field('Numer orzeczenia', { source: 'person.disNumber' })));
    if (P.degree) {
      const d = { znaczny: 'znaczn', umiarkowany: 'umiarkowan', lekki: 'lekk' }[P.degree];
      each(new RegExp(`(?<=stopień niepełnosprawności\\W{0,4})${d}\\p{L}*`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Stopień niepełnosprawności', { source: 'person.degree' })));
      each(new RegExp(`${d}\\p{L}*(?=\\s+stopni\\p{L}*\\s+niepełnospr)`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Stopień niepełnosprawności (odmieniony)', { source: 'person.degree', form: /ego$/i.test(m[0]) ? 'ego' : 'ym' })));
    }
    // zdanie z danymi osoby: rozpoznanie i miejsce urodzenia też są danymi wrażliwymi
    if (opts.personal) {
      const pt = text.length === plain(text).length ? plain(text) : '';
      for (const [, rx] of PEOPLE.KINDS) { const m = pt && rx.exec(pt); if (m) { const end = pt.slice(m.index).search(/[,;(.]|\s(?:oraz|i|a)\s|$/); take(m.index, m.index + text.slice(m.index, m.index + Math.max(m[0].length, end)).trimEnd().length, () => field('Rodzaj niepełnosprawności (odmieniony)', { source: 'person.kind', inflected: true })); } }
      each(/(?<=\d{4}\s*(?:r\.|roku)?\s*w(?:e)?\s+)\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?/gu, (m) => take(m.index, m.index + m[0].length, () => field('Miejsce urodzenia')));
    }
    if ((P.codes || []).length) each(/(?<![\d\p{L}])(?:0[1-9]|1[0-2])\s*-\s*[A-Z](?:\s*[,;]\s*(?:0[1-9]|1[0-2])\s*-\s*[A-Z])*(?!\p{L})/gu, (m) => take(m.index, m.index + m[0].length, () => field('Symbol niepełnosprawności', { source: 'person.codes' })));
    if (!BOILER.test(text)) {
      each(new RegExp(`od\\s+(?:dnia\\s+)?${DATE}(\\s*(?:r\\.|roku)?\\s*)do\\s+(?:dnia\\s+)?${DATE}`, 'gi'), (m) => { const a = m.index + m[0].indexOf(m[1]), b = m.index + m[0].lastIndexOf(m[3]); take(a, a + m[1].length, () => field('Okres od', { source: 'doc.from' })); take(b, b + m[3].length, () => field('Okres do', { source: 'doc.to' })); });
      each(new RegExp(`${DATE}\\s*[–—-]\\s*${DATE}`, 'gi'), (m) => { take(m.index, m.index + m[1].length, () => field('Okres od', { source: 'doc.from' })); const b = m.index + m[0].lastIndexOf(m[2]); take(b, b + m[2].length, () => field('Okres do', { source: 'doc.to' })); });
      each(new RegExp(DATE, 'gi'), (m) => { const pre = before(m.index); const head = opts.ri != null && opts.ri < 6; const lab = /[:]\s*$/.test(pre) || squash(pre).split(' ').length <= 5 ? cleanLabel(pre) : ''; const src = sourceFor(lab) || (/(^|[\s,])(dnia|dn\.|data)\s*:?\s*$/i.test(pre) || (head && /^[\p{Lu}][\p{L}\s-]*,\s*$/u.test(pre)) ? 'doc.date' : ''); take(m.index, m.index + m[0].length, () => field(src === 'doc.date' ? 'Data dokumentu' : lab || 'Data', { source: src })); });
      each(/(?<=(?:na|za|w|rok|roku)\s+)(?:19|20)\d{2}(?=\s*(?:r\.|rok|roku|$|\s))/g, (m) => take(m.index, m.index + 4, () => field('Rok', { source: 'doc.year' })));
      each(/(?<=(?:styczeń|luty|marzec|kwiecień|maj|czerwiec|lipiec|sierpień|wrzesień|październik|listopad|grudzień)\s+)(?:19|20)\d{2}/gi, (m) => { const s = text.slice(0, m.index).match(/\p{L}+\s+$/u); if (s) take(m.index - s[0].length, m.index + 4, () => field('Miesiąc i rok', { source: 'doc.month' })); });
    }
    each(BLANK, (m) => { let label = cleanLabel(before(m.index)); if (!label) { const aft = /^\s*\(([^)]{3,60})\)/.exec(text.slice(m.index + m[0].length)); label = aft ? aft[1] : hint; } const sign = /podpis|pieczę|pieczat/i.test(`${label} ${hint || ''} ${opts.next || ''}`); if (sign) return; take(m.index, m.index + m[0].length, () => field(label || 'Do uzupełnienia', { source: sourceFor(label), blank: m[0] })); });
    each(BOX, (m) => { const rest = text.slice(m.index + 1); const label = cleanLabel(rest.split(/[☐□☒☑✓✔\n\t]|\s{3,}/)[0]) || cleanLabel(before(m.index)) || hint; const prev = cleanLabel(text.slice(0, m.index).split(/[☐□☒☑✓✔]/)[0]); take(m.index, m.index + 1, () => field(prev && prev !== label && squash(label).length < 12 ? `${prev}: ${label}` : label, { type: 'check', on: /[☒☑✓✔]/.test(m[0]) })); });
    // „Etykieta: wartość”
    const lv = /^(\s*[^:\n]{2,80}):[ \t]*(\S[^\n]*)$/.exec(text);
    if (lv && !out.length && !BOILER.test(text) && squash(lv[1]).split(' ').length <= 9 && !/podpis/i.test(lv[1]) && !opts.noLabel) { const from = text.length - lv[2].length; const src = sourceFor(lv[1]); take(from, text.replace(/\s+$/, '').length, () => field(lv[1], { source: src, type: lv[2].length > 60 ? 'long' : 'text' })); }
    return out.sort((a, b) => a.from - b.from);
  };

  const count = (text) => { const t = plain(text); return [names && t.includes(plain(names.last).slice(0, 5)), P.birthDate && (text.match(new RegExp(DATE, 'gi')) || []).some((d) => PEOPLE.anyDate(d) === P.birthDate), P.pesel && text.replace(/\s/g, '').includes(P.pesel), P.address && text.includes(P.address), P.disNumber && text.includes(P.disNumber)].filter(Boolean).length; };

  // porównanie z drugim egzemplarzem druku
  const same = others && others.length ? new Set(others.flat().map(squash)) : null;
  const pool = others && others.length ? others.flat() : [];
  const diff = (text) => {
    const w = text.split(/(\s+)/); let best = null;
    for (const o of pool) {
      const v = o.split(/(\s+)/); let a = 0; while (a < w.length && a < v.length && w[a] === v[a]) a++;
      let b = 0; while (b < w.length - a && b < v.length - a && w[w.length - 1 - b] === v[v.length - 1 - b]) b++;
      const pre = w.slice(0, a).join(''), suf = b ? w.slice(w.length - b).join('') : '';
      const score = squash(pre).length + squash(suf).length;
      if (score > (best ? best.score : 0)) best = { pre, suf, score };
    }
    return best && (/[:]\s*$/.test(best.pre) || best.score >= Math.min(12, squash(text).length * 0.4)) ? best : null;
  };
  return { fields, field, inline, same, diff, names, count, get: D0 };
}

const isUpper = (t) => { const l = t.replace(/[^\p{L}]/gu, ''); return l.length > 3 && l === l.toUpperCase(); };
function headingLike(p) {
  const t = p.text.trim();
  if (!t || t.length > 140) return false;
  if (p.heading || isUpper(t)) return true;
  if (/^(?:[IVX]{1,4}|\d{1,2}|[A-Z])[.)]\s+\p{Lu}/u.test(t) && t.length < 110 && !/[.;,]$/.test(t) && (p.bold || /^[IVX]+[.)]/.test(t))) return true;
  if (p.bold && !/[.]$/.test(t)) return true;
  return /:$/.test(t) && t.length < 100;
}

// jak w kolumnie tabeli zapisano dzień: „3.11”, „03.11.2026”, „poniedziałek”
const dayForm = (t) => (/^\d{1,2}\.\d{1,2}\.?$/.test(t || '') ? 'dm' : /^\d{1,2}\.\d{1,2}\.\d{4}( ?r\.)?$/.test(t || '') ? 'dmr' : /^(poniedzia[lł]ek|wtorek|[sś]roda|czwartek|pi[aą]tek)$/i.test(t || '') ? 'dzien' : '');

// structure → { parts (z segs), fields, tables }; person – dane osoby z dokumentu; others – teksty akapitów innych egzemplarzy
function detect(structure, { person = null, others = [] } = {}) {
  const D = detector(person, others);
  const tables = [];
  const set = (p, ranges) => {
    const segs = []; let pos = 0;
    for (const r of ranges) { if (r.from > pos) segs.push({ t: p.text.slice(pos, r.from), n: r.from - pos }); segs.push({ f: r.f, n: r.to - r.from, o: p.text.slice(r.from, r.to) }); pos = r.to; }
    if (pos < p.text.length) segs.push({ t: p.text.slice(pos), n: p.text.length - pos });
    p.segs = segs;
  };
  const whole = (p, f) => { const lead = 0; p.segs = [{ f, n: p.text.length - lead, o: p.text }]; };
  const mentions = (t) => !!(D.names && new RegExp(`(?<!\\p{L})${esc(D.names.first.slice(0, Math.max(3, D.names.first.length - 1)))}\\p{L}{0,4}(?!\\p{L})`, 'u').test(t));

  const flow = (blocks, ctx) => {
    let head = ctx.head || '', run = null, seen = 0, titled = false;
    let runList = false, gap = [], dots = null; // punkty czy zwykły tekst; puste akapity między akapitami opisu; pole z kropkami w poprzednim wierszu
    blocks.forEach((b, bi) => {
      if (b.k === 't') { run = null; tableIn(b, head); return; }
      const t = b.text.trim();
      if (!t) { b.segs = []; if (run) gap.push(b); dots = null; return; }
      seen++; const before = gap; gap = []; const dotted = dots; dots = null;
      const nextText = ((blocks[bi + 1] || {}).text || '');
      const personal = D.count(b.text) >= 2; // zdanie z danymi osoby („Pan … ur. … zam. …”) – pola wewnątrz zdania
      const opts = { ri: ctx.body ? seen : 99, next: nextText, personal };
      if (ctx.fixed || BOILER.test(t)) { set(b, D.inline(b.text, head, { ...opts, noLabel: true })); run = null; return; }
      const isHead = headingLike(b);
      const has = D.same && D.same.has(squash(t));
      if (isHead) { set(b, D.inline(b.text, head, opts)); 
        // pierwszy nagłówek na górze strony to tytuł dokumentu, nie tytuł rozdziału
        if (!titled && ctx.body && !head && seen <= 6 && (b.align === 'center' || isUpper(t)) && !/:$/.test(t)) titled = true; else head = cleanLabel(t) || head;
        run = null; return;
      }
      if (has) { set(b, D.inline(b.text, head, { ...opts, noLabel: true })); run = null; return; }
      const long = t.length >= 60 && !/:\s*[.…_]{4,}/.test(t);
      const item = b.list || /^([-–•*▪]|\d+[.)]|[a-z][)])\s+\S/.test(t);
      const special = BLANK.test(t) || BOX.test(t); BLANK.lastIndex = 0; BOX.lastIndex = 0;
      const signature = /^\(?\s*(podpis|pieczęć|kierownik|psycholog|terapeuta|instruktor|rehabilitant|logopeda|rada programowa)/i.test(t) && t.length < 60 && !/:/.test(t);
      const variable = !personal && !special && !signature && head && (D.same ? !D.diff(b.text) : (long || item || mentions(t) || (/[.!]$/.test(t) && run)));
      if (variable) {
        // kolejne akapity opisu pod tym samym nagłówkiem tworzą jedno pole
        const mark = (/^([-–•*▪]|\d{1,2}[.)]|[a-z][)])\s+/.exec(t) || [])[1] || ''; const list = !!b.list;
        if (run && runList === list) {
          b.removed = true; whole(b, run); const f = D.get(run);
          if (before.length) { f.gap = true; before.forEach((x) => { x.removed = true; x.gapOf = run; }); }
          if (!mark) delete f.item;
          return;
        }
        // opis zwykłym tekstem, a pod nim punkty: dwa pola, żeby każde zachowało swój wygląd
        const next = !!run; run = D.field(next ? `${head} – ${list ? 'punkty' : 'opis'}` : head, { type: 'long', source: next ? '' : sourceFor(head) }); runList = list; whole(b, run); if (list) D.get(run).list = true;
        if (mark) D.get(run).item = /\d/.test(mark) ? '1' + mark.slice(-1) : /[a-z]/.test(mark) ? 'a)' : mark;
        return;
      }
      run = null;
      // kilka wierszy samych kropek pod sobą to jedno miejsce na dłuższy wpis
      if (dotted && special && !t.replace(BLANK, '').trim() && !/podpis|pieczę|pieczat/i.test(nextText)) { const f = D.get(dotted); f.blank += '\n' + t; f.type = 'long'; b.removed = true; whole(b, dotted); dots = dotted; return; }
      let ranges = D.inline(b.text, head, opts);
      const tail = ranges[ranges.length - 1]; if (tail && tail.to >= b.text.trimEnd().length && D.get(tail.f).blank) dots = tail.f;
      if (D.same && !ranges.length && !special && !signature) { const d = D.diff(b.text); if (d && d.pre.length + d.suf.length < b.text.length) { const label = cleanLabel(d.pre) || head; ranges = [{ from: d.pre.length, to: b.text.length - d.suf.length, f: D.field(label, { source: sourceFor(label), type: b.text.length - d.pre.length > 60 ? 'long' : 'text' }) }]; } }
      set(b, ranges);
    });
    return head;
  };
  const cellText = (c) => c.blocks.map((b) => (b.k === 'p' ? b.text : '')).join('\n').trim();
  const cellField = (c, label, extra = {}) => {
    const ps = c.blocks.filter((b) => b.k === 'p');
    if (!ps.length || c.blocks.length !== ps.length) { flow(c.blocks, { head: label, fixed: true }); return; }
    const text = cellText(c);
    if (BOX.test(text) || (BLANK.test(text) && text.replace(BLANK, '').trim())) { BOX.lastIndex = 0; BLANK.lastIndex = 0; ps.forEach((p) => set(p, D.inline(p.text, label))); return; }
    BOX.lastIndex = 0; BLANK.lastIndex = 0;
    const source = sourceFor(label);
    const f = D.field(label, { source, type: !source && (text.length > 60 || ps.length > 1) || /^(marks|person\.(goals|adaptations))/.test(source) ? 'long' : 'text', ...extra });
    ps.forEach((p, i) => { whole(p, f); if (i) p.removed = true; });
  };
  const fixedCell = (c, label) => c.blocks.forEach((b) => { if (b.k === 'p') set(b, D.inline(b.text, label, { noLabel: true })); else tableIn(b, label); });

  function tableIn(tb, head) {
    const R = tb.rows; const texts = R.map((r) => r.map(cellText));
    const cols = Math.max(...R.map((r) => r.length));
    const uniform = R.every((r) => r.length === R[0].length && r.every((c) => c.span === 1 && !c.merged));
    const h0 = texts[0] || [];
    const headRow = R.length >= 2 && R[0].length >= 2 && h0.every((x) => x && x.length < 70 && !BLANK.test(x)) && (R[0].every((c) => c.blocks.every((b) => b.k !== 'p' || !b.text.trim() || b.bold)) && R[1].some((c) => c.blocks.some((b) => b.k === 'p' && (!b.text.trim() || !b.bold))) || /^l\.?\s?p\.?$/i.test(h0[0]) || h0.length >= 3);
    BLANK.lastIndex = 0;
    // pary „etykieta | wartość” (też po dwie w wierszu): etykiety są rozpoznane, mają dwukropek albo wyróżnia je tło lub pogrubienie
    const isLabel = (x) => !!x && x.length < 90 && (/:$/.test(x) || !!sourceFor(x));
    const marked = (c) => !!c.fill || (c.blocks.some((b) => b.k === 'p' && b.text.trim()) && c.blocks.every((b) => b.k !== 'p' || !b.text.trim() || b.bold));
    const even = R.every((r) => r.length % 2 === 0) && cols <= 6; const odd = (r) => r.filter((_, i) => i % 2); const evn = (r) => r.filter((_, i) => !(i % 2));
    const pairs = even && !/podpis/i.test(texts.flat().join(' ')) && texts.every((r) => r[0] && r[0].length < 90) && odd(h0).filter(isLabel).length === 0
      && ((R.length > 1 && R.every((r, ri) => evn(r).every((c, i) => marked(c) || !texts[ri][i * 2]) && odd(r).every((c) => !marked(c)))) || texts.filter((r) => isLabel(r[0])).length >= R.length * 0.6);
    const kv = pairs || !headRow && R.length >= 1 && R.every((r) => r.length % 2 === 0) && R.filter((r) => r.length >= 2).length === R.length && cols <= 4 && texts.filter((r) => r[0] && r[0].length < 90).length >= R.length * 0.7 && !/podpis/i.test(texts.flat().join(' '));
    if (kv) { R.forEach((r, ri) => { for (let c = 0; c + 1 < r.length; c += 2) { const label = texts[ri][c]; fixedCell(r[c], label); if (label) cellField(r[c + 1], label); else fixedCell(r[c + 1], head); } }); return; }
    if (headRow && uniform) {
      const lp = /^(l\.?\s?p\.?|nr)$/i.test(h0[0]) ? 0 : -1; const c0 = lp === 0 ? 1 : 0;
      const first = texts.slice(1).map((r) => r[c0] || '');
      const crit = /(umiej|kryteri|obszar|sfer|czynno|zakres|wskaźnik|element|miesi|dzień|dni |godzin|pytani|aspekt|kompetenc)/i.test(h0[c0]);
      const commonFirst = D.same && first.filter((x) => x && D.same.has(squash(x))).length >= first.length * 0.6;
      const distinct = first.every(Boolean) && new Set(first).size === first.length && first.every((x) => x.length < 90);
      const asForm = D.same ? commonFirst : (crit && distinct) || (distinct && texts.slice(1).every((r) => r.slice(c0 + 1).every((x) => !x)));
      R[0].forEach((c, i) => fixedCell(c, h0[i]));
      if (asForm) { R.slice(1).forEach((r, ri) => r.forEach((c, ci) => (ci <= c0 ? fixedCell(c, h0[ci]) : cellField(c, `${cleanLabel(first[ri])} – ${h0[ci]}`, { source: '', type: 'text' })))); return; }
      const name = cleanLabel(head || h0[c0]); const body = texts.slice(1);
      const f = D.field(D.fields.some((x) => x.label === name) ? `${name} – tabela` : name, { type: 'table', rows: R.length - 1, cols: h0.map((x, i) => { const d = dayForm((body.find((r) => r[i]) || [])[i]); return { label: x.replace(/\s+/g, ' '), auto: i === lp, ...(d ? { d } : {}) }; }) });
      tables.push({ t: tb.t, field: f, header: 1 }); tb.repeat = f;
      R.slice(1).forEach((r) => r.forEach((c) => c.blocks.forEach((b) => { if (b.k === 'p') b.segs = b.text ? [{ t: b.text, n: b.text.length }] : []; })));
      return;
    }
    // inne tabele: puste komórki obok etykiet i długie opisy to pola, reszta zostaje
    R.forEach((r, ri) => r.forEach((c, ci) => {
      if (c.merged) return;
      const t = texts[ri][ci]; const left = ci ? texts[ri][ci - 1] : ''; const up = ri ? (texts[ri - 1][ci] || '') : '';
      if (!t) { const label = left && left.length < 120 ? left : headRow ? h0[ci] : up && up.length < 90 ? up : ''; if (label && !/podpis/i.test(label)) cellField(c, label); else c.blocks.forEach((b) => { if (b.k === 'p') b.segs = []; }); return; }
      const short = left && left.length < 90 && ci > 0;
      if (short && sourceFor(left) && !sourceFor(t)) { cellField(c, left); return; }
      if (D.same ? !D.same.has(squash(t)) && short : short && (t.length > 60 || mentions(t))) { cellField(c, left); return; }
      if (R.length === 1 || t.length > 90 || c.blocks.length > 2) flow(c.blocks, { head: head || left }); else fixedCell(c, left || head);
    }));
  }

  let head = '';
  for (const part of structure) head = flow(part.blocks, { head: part.part === 'body' ? head : '', fixed: part.part !== 'body', body: part.part === 'body' }) || head;
  keepForm(structure, D);
  return { parts: structure, fields: used(structure, D.fields), tables };
}
const paragraphs = (parts) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') out.push(b); else b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); }); parts.forEach((p) => walk(p.blocks)); return out; };
const used = (parts, fields) => { const ids = new Set(paragraphs(parts).flatMap((p) => (p.segs || []).map((s) => s.f).filter(Boolean))); return fields.filter((f) => ids.has(f.id) || f.type === 'table'); };

// ── forma wpisu we wzorze ──
// Zapamiętuje zapis daty („30.06.2026”, „30 czerwca 2026 r.”), wielkie litery i długość opisu – bez samej treści.
const DATED = { 'person.birthDate': (c) => (c.person || {}).birthDate, 'person.disIssued': (c) => dis(c).issued, 'person.disValid': (c) => dis(c).validUntil, 'person.admission': (c) => (c.person || {}).admission, 'doc.date': (c) => c.doc.date, 'doc.from': (c) => c.doc.from, 'doc.to': (c) => c.doc.to };
function formOf(f, text) {
  const t = String(text || '').trim();
  if (DATED[f.source]) {
    const m = /^(?:(\d{4}-\d{2}-\d{2})|\d{1,2}\s*([.\-/])\s*\d{1,2}\s*[.\-/]\s*\d{4}|\d{1,2}\s+\p{L}+\s+\d{4})(\s*(?:r\.|roku))?$/u.exec(t);
    return m ? { df: m[1] ? 'iso' : m[2] || 'slownie', ...(m[3] ? { dr: m[3] } : {}) } : null;
  }
  const l = t.replace(/[^\p{L}]/gu, '');
  return /^(person\.(fullName|lastFirst|firstName|lastName|kind|workshop|degree)|wtz\.|doc\.month)/.test(f.source) && l.length > 2 ? (l === l.toUpperCase() ? { up: true } : {}) : null;
}
const formDate = (iso, f) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return String(iso || ''); const s = f.df === 'iso' ? m[0] : f.df === 'slownie' ? `${+m[3]} ${X.MONTHS_GEN[+m[2] - 1]} ${m[1]}` : [m[3], m[2], m[1]].join(f.df); return s + (f.dr || ''); };
function keepForm(parts, D) {
  const seen = new Map(), size = new Map();
  for (const p of paragraphs(parts)) for (const s of p.segs || []) {
    const f = s.f && D.get(s.f); if (!f || f.type === 'table' || f.type === 'check') continue;
    if (f.type === 'long' && !BLANK.test(s.o || '')) { const z = size.get(f) || { chars: 0, paras: 0 }; z.chars += (s.o || '').trim().length; z.paras++; size.set(f, z); }
    BLANK.lastIndex = 0;
    const form = formOf(f, s.o); if (!form) continue;
    const key = JSON.stringify(form); const known = seen.get(f.id) || new Map(); seen.set(f.id, known);
    if (!known.size) Object.assign(f, form);
    // te same dane zapisane w druku na dwa sposoby (np. NAZWISKO w tytule i Nazwisko w tekście) = dwa pola
    if (known.size && !known.has(key)) { const id = D.field(f.label, { inflected: f.inflected, type: 'text' }); const g = D.get(id); Object.assign(g, { source: f.source, label: `${f.label} (${form.df ? 'inny zapis' : form.up ? 'wielkimi literami' : 'zwykłym pismem'})` }, form); known.set(key, id); }
    if (!known.has(key)) known.set(key, f.id);
    s.f = known.get(key);
  }
  for (const [f, z] of size) f.shape = z;
}

// Odczyt zapisanego szablonu: znaczniki {{f1}} w tekście → segmenty pól
function parseTemplate(structure, tpl) {
  const ids = new Map(tpl.fields.map((f) => [f.id, f]));
  const rep = new Map((tpl.tables || []).map((t) => [t.t, t]));
  const walk = (bs) => bs.forEach((b) => {
    if (b.k === 't') { const r = rep.get(b.t); if (r) { b.repeat = r.field; b.saved = true; } b.rows.forEach((row) => row.forEach((c) => walk(c.blocks))); return; }
    b.segs = []; let pos = 0;
    for (const m of b.text.matchAll(/\{\{(f\d+)(?:\.\d+)?\}\}/g)) { if (!ids.has(m[1])) continue; if (m.index > pos) b.segs.push({ t: b.text.slice(pos, m.index), n: m.index - pos }); b.segs.push({ f: m[1], n: m[0].length }); pos = m.index + m[0].length; }
    if (pos < b.text.length) b.segs.push({ t: b.text.slice(pos), n: b.text.length - pos });
  });
  structure.forEach((p) => walk(p.blocks));
  return { parts: structure, fields: tpl.fields, tables: tpl.tables || [] };
}

// ───────────── zapis szablonu w pliku Worda ─────────────

function setPara(p, segs) {
  const text = DOCX.paraText(p);
  const total = segs.reduce((s, x) => s + (x.n || 0), 0);
  if (total !== text.length) throw new Error('Układ dokumentu nie zgadza się ze szkicem szablonu – wczytaj dokument jeszcze raz.');
  let pos = total;
  for (const s of [...segs].reverse()) {
    const from = pos - (s.n || 0);
    if (s.f) DOCX.replaceRange(p, from, pos, `{{${s.f}}}`); else if (s.t !== text.slice(from, pos)) DOCX.replaceRange(p, from, pos, s.t);
    pos = from;
  }
}
function parentOf(root, node) { for (const k of root.kids || []) { if (k === node) return root; if (k.kids) { const r = parentOf(k, node); if (r) return r; } } return null; }
function removePara(pkg, p) {
  for (const part of pkg.parts) {
    const par = parentOf(part.tree, p);
    if (!par) continue;
    const sect = XML.child(XML.child(p, 'w:pPr'), 'w:sectPr');
    // komórka tabeli i koniec sekcji muszą zachować akapit
    if (sect || (par.n === 'w:tc' && XML.children(par, 'w:p').length < 2)) DOCX.replaceRange(p, 0, DOCX.paraText(p).length, '');
    else par.kids.splice(par.kids.indexOf(p), 1);
    return;
  }
}
// edits: { [nr akapitu]: { segs, removed } }; tables: [{ t, field, header }]
function apply(pkg, edits, fields, tables) {
  const paras = pkg.paras, tbls = pkg.tables;
  const ids = new Set(fields.map((f) => f.id));
  const inRepeat = new Set();
  for (const r of tables || []) {
    const f = fields.find((x) => x.id === r.field); const tbl = tbls[r.t];
    if (!f || !tbl) continue;
    const rows = DOCX.rowsOf(tbl); const n = f.cols.length;
    const data = rows.slice(r.header || 1).filter((tr) => DOCX.cellsOf(tr).length === n);
    if (!data.length) continue;
    data.forEach((tr) => XML.all(tr, 'w:p').forEach((p) => inRepeat.add(p)));
    // zostają wszystkie wiersze wzoru, każdy ze swoją wysokością i tłem; pusta komórka bierze czcionkę z tej samej kolumny
    const look = f.cols.map((_, i) => { for (const tr of data) { const r = XML.all(DOCX.cellsOf(tr)[i], 'w:r').find((x) => XML.child(x, 'w:t')); if (r) return XML.child(r, 'w:rPr') || null; } return null; });
    for (const tr of data) DOCX.cellsOf(tr).forEach((tc, i) => {
      const ps = XML.children(tc, 'w:p'); if (!ps.length) return;
      tc.kids = tc.kids.filter((k) => k.n === 'w:tcPr' || k === ps[0]);
      const old = DOCX.paraText(ps[0]); DOCX.replaceRange(ps[0], 0, old.length, `{{${f.id}.${i}}}`);
      const r = !old && look[i] && XML.all(ps[0], 'w:r').find((x) => XML.child(x, 'w:t')); if (r) r.kids = [XML.clone(look[i]), ...r.kids.filter((k) => k.n !== 'w:rPr')];
    });
    f.rows = data.length;
  }
  const gone = [];
  for (const [i, e] of Object.entries(edits)) {
    const p = paras[Number(i)];
    if (!p || inRepeat.has(p)) continue;
    if (e.removed) { gone.push(p); continue; }
    if (e.segs) setPara(p, e.segs.map((s) => (s.f && !ids.has(s.f) ? { t: '', n: s.n } : s)));
  }
  gone.forEach((p) => removePara(pkg, p));
  DOCX.index(pkg);
  return pkg;
}

// dane osobowe, które zostały w stałej treści: [{ i, text, what }]
const leaks = (pkg, person, known) => leaksIn(pkg.paras.map(DOCX.paraText), person, known);
function leaksIn(texts, person, known = []) {
  const out = [];
  const surnames = known.filter((p) => p.lastName && p.lastName.length > 3 && !(person && p.lastName === person.lastName)).map((p) => p.lastName);
  texts.forEach((raw, i) => {
    const text = raw.replace(/\{\{(?:f\d+(\.\d+)?|=\d+)\}\}/g, ' ');
    if (!text.trim()) return;
    const what = person ? DOC.findLeaks(text, { ...person, disability: person.disNumber ? { number: person.disNumber } : null }) : (/(?<!\d)\d{11}(?!\d)/.test(text) ? ['numer PESEL'] : []);
    if (person) for (const [c, rx] of PEOPLE.KINDS) if ((person.codes || []).includes(c) && rx.test(plain(text)) && DOC.CODES[c] && text.length > 30 && !/symbol|☐|☒/i.test(text)) what.push('rodzaj niepełnosprawności (rozpoznanie)');
    for (const s of surnames) if (new RegExp(`(?<!\\p{L})${esc(s)}(?!\\p{L})`, 'u').test(text)) what.push(`nazwisko innego uczestnika (${s})`);
    if (what.length) out.push({ i, text: text.trim().slice(0, 160), what: [...new Set(what)] });
  });
  return out;
}

// ───────────── wypełnianie ─────────────

const DEG_FORM = { znaczny: 'znaczn', umiarkowany: 'umiarkowan', lekki: 'lekk' };
function fieldAuto(f, ctx) {
  const s = SOURCE.get(f.source); let v = s ? String(s.get(ctx) || '').trim() : '';
  if (v && f.df && DATED[f.source]) v = formDate(DATED[f.source](ctx), f);
  if (f.up) v = v.toLocaleUpperCase('pl');
  return f.form && DEG_FORM[v] ? DEG_FORM[v] + (v === 'lekki' ? { ego: 'iego', ym: 'im' }[f.form] : f.form) : v; // „o znacznym”, „do znacznego”
}

// wartości dokumentu: pola automatyczne odświeżają się, poprawione ręcznie (auto: false) zostają
// Rubryka „Umiejętność – Ocena” w tabeli druku: ostatni poziom tej umiejętności z dziennika ocen (gdy nazwa się zgadza).
const stems = (s) => squash(s).split(' ').filter((w) => w.length > 3).map((w) => w.slice(0, 5));
function markAuto(f, c) {
  const m = /^(.+?)\s+–\s+(ocena|poziom|wynik|punkty|stopień opanowania)\b/i.exec(f.label);
  if (!m || f.source || !c.person || !c.person.id) return '';
  const want = stems(m[1]); if (!want.length) return '';
  const ids = new Set([c.person.workshopId, c.doc.role].filter(Boolean));
  const skills = (c.workshops || []).filter((w) => w.general || ids.has(w.id)).flatMap((w) => w.areas.flatMap((a) => a.skills));
  const hits = skills.filter((s) => { const have = stems(s.name); return have.length === want.length && want.every((w) => have.includes(w)); });
  if (hits.length !== 1) return '';
  const last = (c.marks || []).filter((x) => x.participantId === c.person.id && x.skillId === hits[0].id && x.date >= c.doc.from && x.date <= c.doc.to).sort((a, b) => b.date.localeCompare(a.date))[0];
  return last ? String(last.level) : '';
}
function refresh(doc, tpl, ctx) {
  const D = doc.data || (doc.data = {});
  const c = { ...ctx, doc };
  for (const f of tpl.fields) {
    const cur = D[f.id];
    if (f.type === 'check') { if (!cur) D[f.id] = { on: false }; } else if (f.type === 'table') {
      if (cur && Array.isArray(cur.rows) && !cur.auto) continue;
      const rows = CONTENT.tableRows(f, c) || []; while (rows.length < (f.rows || 3)) rows.push(f.cols.map(() => ''));
      D[f.id] = { rows, auto: true };
    } else if (!cur || cur.auto !== false) { const mk = f.type === 'text' && markAuto(f, c); D[f.id] = { text: mk || CONTENT.fit(f, fieldAuto(f, c), () => SOURCE.get('marks.summary').get(c)), auto: true, ...(mk ? { mark: true } : {}) }; }
  }
  return doc;
}

// Wartość pola w formie ze wzoru: puste miejsce zostaje wykropkowane, wpis w punktach dostaje punktory takie jak w druku.
const ITEM = /^\s*(?:[-–•*▪]|\d{1,2}[.)]|[a-z][)])\s+/;
function valueOf(f, data) {
  const d = (data || {})[f.id] || {};
  if (f.type === 'check') return d.on ? DOCX.BOX_ON : DOCX.BOX_OFF;
  const t = String(d.text == null ? '' : d.text).replace(/\r/g, '').replace(/\s+$/, '');
  if (!t) return f.blank || '';
  if (!f.item) return t;
  return t.split('\n').filter((l) => l.trim()).map((l, i) => `${f.item[0] === '1' ? i + 1 + f.item.slice(1) : f.item[0] === 'a' ? String.fromCharCode(97 + (i % 26)) + f.item.slice(1) : f.item} ${l.replace(ITEM, '').trim()}`).join('\n');
}
// Wiersze tabeli: tyle, ile miał druk (puste też), chyba że wpisano więcej albo użytkownik usunął zbędne.
function rowsFor(f, data) {
  const all = ((data || {})[f.id] || {}).rows || [];
  const rows = all.filter((r) => r.some((x, i) => String(x || '').trim() && !(f.cols[i] || {}).auto));
  const least = f.rows ? Math.min(all.length || f.rows, f.rows) : rows.length ? 0 : 2;
  while (rows.length < least) rows.push(f.cols.map(() => ''));
  return rows;
}
const protoAt = (i, n) => (i < n ? i : n < 2 ? 0 : n - 1 - ((i - n + 1) % 2));
// przybliżona szerokość tekstu w czcionce proporcjonalnej, w szerokościach spacji
const wide = (s) => [...s].reduce((n, c) => n + (/[.\s,:;'|ijlI]/.test(c) ? 1 : c === '…' ? 3.6 : 2), 0);

function fill(pkg, tpl, data) {
  const F = new Map(tpl.fields.map((f) => [f.id, f]));
  const val = (f) => valueOf(f, data);
  const done = new Set();
  // tabele z dowolną liczbą wierszy
  for (const part of pkg.parts) for (const tbl of XML.all(part.tree, 'w:tbl')) for (const tr of DOCX.rowsOf(tbl)) {
    const m = /\{\{(f\d+)\.\d+\}\}/.exec(DOCX.cellsOf(tr).map((tc) => XML.all(tc, 'w:p').map(DOCX.paraText).join('')).join(' '));
    const f = m && F.get(m[1]);
    if (!f || f.type !== 'table') continue;
    if (done.has(f.id)) continue; done.add(f.id);
    const rows = rowsFor(f, data);
    // wzory wierszy w kolejności z druku; ponad ich liczbę powtarzają się dwa ostatnie (żeby naprzemienne tło się zgadzało)
    const tpls = DOCX.rowsOf(tbl).filter((x) => DOCX.cellsOf(x).some((tc) => XML.all(tc, 'w:p').some((p) => new RegExp(`\\{\\{${f.id}\\.\\d+\\}\\}`).test(DOCX.paraText(p)))));
    const par = parentOf(tbl, tr); const at = par.kids.indexOf(tr); par.kids = par.kids.filter((k) => k === tr || !tpls.includes(k));
    const out = rows.map((r, ri) => { const c = XML.clone(tpls[protoAt(ri, tpls.length)]); XML.all(c, 'w:p').forEach((p) => { const t = /\{\{f\d+\.(\d+)\}\}/.exec(DOCX.paraText(p)); if (t) { const i = Number(t[1]); DOCX.replaceRange(p, 0, DOCX.paraText(p).length, (f.cols[i] || {}).auto ? `${ri + 1}.` : String(r[i] || '')); } }); return c; });
    par.kids.splice(at, 1, ...out);
  }
  DOCX.index(pkg);
  for (const p of [...pkg.paras]) {
    const text = DOCX.paraText(p);
    const ms = [...text.matchAll(/\{\{(f\d+)\}\}/g)];
    if (!ms.length) continue;
    // pole zajmujące cały akapit: każda linia wartości = osobny akapit o tym samym formacie
    if (ms.length === 1 && ms[0][0] === text.trim() && F.has(ms[0][1])) {
      const f0 = F.get(ms[0][1]); const lines = val(f0).split('\n').flatMap((l, i) => (f0.gap && i ? ['', l] : [l]));
      if (lines.length > 1) {
        for (const part of pkg.parts) {
          const par = parentOf(part.tree, p); if (!par) continue;
          const at = par.kids.indexOf(p);
          par.kids.splice(at, 1, ...lines.map((l) => { const c = XML.clone(p); DOCX.replaceRange(c, 0, DOCX.paraText(c).length, l); return c; }));
          break;
        }
        continue;
      }
    }
    for (const m of ms.reverse()) {
      const f = F.get(m[1]); let v = f ? val(f) : '';
      // po wykropkowanym miejscu w tym samym wierszu jest następna rubryka („Imię: …… Data: ……”): zostaje tam, gdzie była
      if (f && f.blank && v !== f.blank && !v.includes('\n') && /^(\s{2,}\S|\s*\p{Lu}[^:\n]{1,50}:)/u.test(text.slice(m.index + m[0].length))) v += ' '.repeat(Math.max(0, Math.min(120, wide(f.blank) - wide(v))));
      DOCX.replaceRange(p, m.index, m.index + m[0].length, v);
    }
  }
  DOCX.index(pkg);
  return pkg;
}
// szablon z czytelnymi nazwami pól ({{Imię i nazwisko}}) – do poprawienia w Wordzie i ponownego wczytania
const readable = (pkg, tpl) => fill(pkg, { fields: tpl.fields.map((f) => ({ ...f, blank: '' })) }, Object.fromEntries(tpl.fields.map((f) => [f.id, f.type === 'table' ? { rows: [f.cols.map((c) => c.label)] } : f.type === 'check' ? { on: false } : { text: `{{${f.label.replace(/[{}]/g, '')}}}` }])));

const cleanFields = (fields) => (fields || []).filter((f) => f && /^f\d+$/.test(f.id)).map((f) => { const o = { id: f.id, label: String(f.label || 'Pole').slice(0, 120), type: ['text', 'long', 'check', 'table'].includes(f.type) ? f.type : 'text', source: SOURCE.has(f.source) ? f.source : '' }; if (f.blank) o.blank = String(f.blank).slice(0, 3000); if (['iso', 'slownie', '.', '-', '/'].includes(f.df)) o.df = f.df; if (f.df && /^\s*(r\.|roku)$/.test(f.dr || '')) o.dr = f.dr; if (f.up) o.up = true; if (f.gap) o.gap = true; if (f.list) o.list = true; if (/^([-–•*▪]|1[.)]|a\))$/.test(f.item || '')) o.item = f.item; if (f.shape && f.shape.chars > 0) o.shape = { chars: Math.round(f.shape.chars / 10) * 10 || 10, paras: Math.min(50, Math.round(f.shape.paras) || 1) }; if (f.type === 'table' && f.rows > 0) o.rows = Math.min(200, Math.round(f.rows)); if (f.inflected) o.inflected = true; if (['ym', 'ego'].includes(f.form)) o.form = f.form; if (f.hint) o.hint = String(f.hint).slice(0, 240); if (o.type === 'table') o.cols = (f.cols || []).map((c) => ({ label: String(c.label || '').slice(0, 80), auto: !!c.auto, ...(['dm', 'dmr', 'dzien'].includes(c.d) ? { d: c.d } : {}) })); return o; });

module.exports = { SOURCES, SOURCE, sourceFor, forGroup, detect, parseTemplate, paragraphs, apply, leaks, leaksIn, refresh, fill, valueOf, rowsFor, protoAt, readable, cleanFields, cleanLabel };

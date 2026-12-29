'use strict';
// Trwały magazyn danych w pliku JSON (zapis atomowy): ustawienia, pracownie, uczestnicy, plany, oceny.
const fs = require('fs');
const path = require('path');
const { WORKSHOPS, OLD_SCHEDULES } = require('./workshops-default');
const Groups = require('../renderer/groups');
const MODES = ['none', 'local', 'codex', 'gemini', 'claude-code', 'api'];

// Skala ocen cząstkowych: stopień opanowania umiejętności (0–4).
// „text” to zdanie do oceny opisowej; {lista} = umiejętności na tym poziomie.
const SCALE = [
  { value: 0, label: 'Nie podejmuje', desc: 'nie podejmuje czynności lub odmawia jej wykonania', text: '{osoba} nie podejmuje jeszcze samodzielnych prób w zakresie takich umiejętności, jak: {lista}.' },
  { value: 1, label: 'Pełna pomoc', desc: 'wykonuje czynność z pełną pomocą fizyczną i słowną', text: '{osoba} wymaga pełnej pomocy terapeuty w zakresie takich umiejętności, jak: {lista}.' },
  { value: 2, label: 'Częściowa pomoc', desc: 'wykonuje czynność z częściową pomocą', text: 'Z częściową pomocą terapeuty {osoba} wykonuje zadania w zakresie takich umiejętności, jak: {lista}.' },
  { value: 3, label: 'Ukierunkowanie', desc: 'wykonuje czynność z niewielką pomocą lub podpowiedzią słowną', text: 'Z niewielką pomocą lub po ukierunkowaniu słownym {osoba} wykonuje zadania w zakresie takich umiejętności, jak: {lista}.' },
  { value: 4, label: 'Samodzielnie', desc: 'wykonuje czynność samodzielnie i poprawnie', text: '{osoba} samodzielnie i poprawnie wykonuje zadania w zakresie takich umiejętności, jak: {lista}.' }
];

const PHRASES = {
  progress: 'W porównaniu z {porównanie} {osoba} [osiągnął|osiągnęła] postęp w zakresie takich umiejętności, jak: {lista}.',
  regress: 'Obniżenie poziomu wykonania zaobserwowano w zakresie takich umiejętności, jak: {lista}.',
  stable: 'Poziom pozostałych umiejętności w tym obszarze utrzymuje się bez istotnych zmian.',
  none: 'W ocenianym okresie nie odnotowano ocen cząstkowych w tym obszarze.'
};

// Stanowisko rady programowej po kompleksowej ocenie (art. 10a ust. 5 ustawy o rehabilitacji; opcje jak we wzorze
// „Ocena kompleksowa” ze Standardów funkcjonowania WTZ, PFRON 2024) – treść do edycji.
const STANCES = [
  { id: 'praca', label: 'Zatrudnienie i rehabilitacja zawodowa', text: 'Rada programowa stwierdza, że osiągnięte przez [uczestnika|uczestniczkę] postępy w rehabilitacji uzasadniają skierowanie do zatrudnienia i kontynuowania rehabilitacji zawodowej, w tym w modelu zatrudnienia wspomaganego (w zakładzie aktywności zawodowej, zakładzie pracy chronionej lub na otwartym rynku pracy).' },
  { id: 'kontynuacja', label: 'Kontynuacja uczestnictwa w WTZ', text: 'Rada programowa stwierdza, że osiągnięte przez [uczestnika|uczestniczkę] postępy w rehabilitacji uzasadniają kontynuowanie uczestnictwa w terapii zajęciowej w warsztacie i realizację indywidualnego programu rehabilitacji.',
    subs: [
      { id: 'rokowania', label: 'pozytywne rokowania', text: 'Uzasadnieniem są pozytywne rokowania co do dalszego rozwoju umiejętności niezbędnych do samodzielnego funkcjonowania i podjęcia pracy.' },
      { id: 'brak-zatrudnienia', label: 'okresowy brak możliwości zatrudnienia', text: 'Uzasadnieniem jest okresowy brak możliwości podjęcia zatrudnienia.' },
      { id: 'brak-wsparcia', label: 'okresowy brak innej formy wsparcia', text: 'Uzasadnieniem jest okresowy brak możliwości objęcia [uczestnika|uczestniczki] inną formą wsparcia poza warsztatem.' }
    ] },
  { id: 'inna', label: 'Wsparcie poza warsztatem', text: 'Rada programowa stwierdza, że ze względu na brak postępów w rehabilitacji i niekorzystne rokowania stan funkcjonowania [uczestnika|uczestniczki] uzasadnia skierowanie do innej formy wsparcia poza warsztatem, odpowiedniej do [jego|jej] potrzeb (np. środowiskowego domu samopomocy).' }
];
const OLD_STANCE_TEXTS = [
  'Rada programowa stwierdza, że osiągnięte przez [uczestnika|uczestniczkę] postępy w rehabilitacji uzasadniają podjęcie zatrudnienia i kontynuowanie rehabilitacji zawodowej w warunkach pracy chronionej lub na przystosowanym stanowisku pracy.',
  'Rada programowa stwierdza, że osiągnięte przez [uczestnika|uczestniczkę] postępy w rehabilitacji uzasadniają kontynuowanie uczestnictwa w terapii zajęciowej w warsztacie.',
  'Rada programowa stwierdza, że stan funkcjonowania [uczestnika|uczestniczki] uzasadnia potrzebę skierowania do innej formy wsparcia, odpowiedniej do [jego|jej] potrzeb.'
];

// Powody modyfikacji IPR (Standardy funkcjonowania WTZ) – do zaznaczenia w dokumencie modyfikacji.
const IPR_REASONS = [
  { id: 'osiagniete', label: 'osiągnięcie celów wcześniej niż zakładano' },
  { id: 'trudne', label: 'zaplanowane działania okazały się zbyt trudne' },
  { id: 'zdrowie', label: 'zmiana (pogorszenie) stanu zdrowia uczestnika' },
  { id: 'ocena', label: 'wyniki okresowej oceny realizacji programu' },
  { id: 'pracownia', label: 'zmiana pracowni lub formy zajęć' },
  { id: 'wniosek', label: 'wniosek uczestnika lub jego opiekuna' }
];

// Rozkład dnia: bloki „activity” wypełnia bank zajęć pracowni, „general” – profil Umiejętności ogólne, „fixed” – stały tekst.
// Dzień w warsztacie: od 8:30 przedstawienie planu dnia, wprowadzenie, działania edukacyjne i przygotowanie materiałów
// oraz miejsca pracy; przerwy 10:30–10:45 (śniadaniowa) i 13:30–13:45 (obiadowa) – czasem dłuższe o 5–10 minut;
// po 10:45 praca właściwa, po 13:45 omówienie i wykończenie zadania, porządkowanie materiałów pracowni.
// kind: activity – zajęcia z banku pracowni, general – z profilu Umiejętności ogólne, prep/finish – powiązane z zadaniem dnia, fixed – stały tekst.
const SCHEDULE = [
  { start: '08:30', end: '08:45', kind: 'fixed', label: 'Powitanie i przedstawienie planu dnia' },
  { start: '08:45', end: '09:30', kind: 'general', label: 'Działania edukacyjne' },
  { start: '09:30', end: '10:30', kind: 'prep', label: 'Wprowadzenie do zajęć praktycznych, przygotowanie materiałów i miejsca pracy' },
  { start: '10:30', end: '10:45', kind: 'fixed', label: 'Przerwa śniadaniowa – trening samoobsługi i higieny (bywa dłuższa o 5–10 minut)' },
  { start: '10:45', end: '13:30', kind: 'activity', label: 'Praca właściwa – zajęcia praktyczne w pracowni' },
  { start: '13:30', end: '13:45', kind: 'fixed', label: 'Przerwa obiadowa – trening samoobsługi (bywa dłuższa o 5–10 minut)' },
  { start: '13:45', end: '14:30', kind: 'finish', label: 'Omówienie i wykończenie zadania, porządkowanie materiałów i stanowisk pracy' }
];
// Domyślne rozkłady z wcześniejszych wersji – zmieniane na nowe przy migracji, jeśli nikt ich nie poprawiał.
const OLD_SCHEDULE = [
  { start: '08:00', end: '08:30', kind: 'general', label: 'Powitanie, rozmowa poranna, omówienie planu dnia' },
  { start: '08:30', end: '10:00', kind: 'activity', label: 'Zajęcia w pracowni' },
  { start: '10:00', end: '10:30', kind: 'fixed', label: 'Przerwa śniadaniowa – trening samoobsługi i higieny' },
  { start: '10:30', end: '12:00', kind: 'activity', label: 'Zajęcia w pracowni' },
  { start: '12:00', end: '13:00', kind: 'general', label: 'Trening umiejętności społecznych / zaradności' },
  { start: '13:00', end: '13:30', kind: 'fixed', label: 'Obiad – trening samoobsługi' },
  { start: '13:30', end: '14:00', kind: 'fixed', label: 'Porządkowanie stanowisk pracy, podsumowanie dnia, samoocena uczestników' }
];

// Tematy przewodnie miesięcy – podpowiedzi do planów tygodniowych i miesięcznych.
const THEMES = [
  ['Zima i sporty zimowe', 'Nowy rok – plany i postanowienia', 'Dzień Babci i Dziadka', 'Bezpieczne ferie'],
  ['Walentynki – przyjaźń i życzliwość', 'Tłusty czwartek', 'Zimowa przyroda', 'Dbamy o zdrowie zimą'],
  ['Dzień Kobiet', 'Powitanie wiosny', 'Pierwszy dzień wiosny', 'Wielkanoc – tradycje'],
  ['Wielkanoc – zwyczaje i dekoracje', 'Dzień Ziemi – ekologia', 'Wiosenne porządki', 'Światowy Dzień Autyzmu'],
  ['Święta majowe – Polska', 'Dzień Matki', 'Wiosna w ogrodzie', 'Bezpieczeństwo na co dzień'],
  ['Dzień Ojca', 'Lato – wakacyjne plany', 'Zdrowe odżywianie latem', 'Podsumowanie półrocza'],
  ['Wakacje i wypoczynek', 'Bezpieczne lato', 'Owoce lata', 'Turystyka i podróże'],
  ['Lato w pełni', 'Przetwory na zimę', 'Rocznica Powstania Warszawskiego', 'Pożegnanie lata'],
  ['Powrót po wakacjach – nowe cele', 'Dary jesieni', 'Dzień Chłopaka', 'Jesienne porządki'],
  ['Jesień w przyrodzie', 'Dzień Edukacji Narodowej', 'Zdrowie psychiczne – emocje', 'Wspomnienie bliskich – Wszystkich Świętych'],
  ['Święto Niepodległości', 'Jesień w kuchni', 'Andrzejki', 'Dzień Pluszowego Misia'],
  ['Mikołajki', 'Boże Narodzenie – tradycje', 'Ozdoby świąteczne', 'Podsumowanie roku']
];

const DEFAULT_SETTINGS = {
  profile: { name: '', title: 'terapeuta zajęciowy', institution: '', city: '' },
  kits: {}, // zestawy dokumentów ról (kit.js): { [rola]: { items, custom } }
  role: '', // rola użytkownika = id profilu (psycholog, logopeda, multimedialna, gospodarstwo, artystyczna, ogrodnicza)
  shell: { cover: true, hints: true, month: '', monthSet: '', tiles: {}, source: {} }, // month – miesiąc roboczy (groups.js), tiles – ukryte kafelki: { [rola]: [id] }, source – zapamiętany wybór „mój wzór / od podstaw”: { [rola]: { [id pozycji]: 'own' | 'scratch' } }
  ai: {
    provider: 'none',
    order: ['codex', 'gemini', 'claude-code'],
    fallback: true,
    connected: {}, consent: {}, paths: {}, plans: {}, detected: {},
    paidModels: true,
    model: 'sonnet', codexModel: '', geminiModel: '', apiModel: 'claude-sonnet-5-5', claudePath: '',
    local: { url: 'http://127.0.0.1:11434', model: '' }
  },
  template: {
    titles: {
      day: 'DZIENNY PLAN PRACY',
      week: 'TYGODNIOWY PLAN PRACY',
      month: 'MIESIĘCZNY PLAN PRACY',
      year: 'ROCZNY PLAN PRACY',
      month_a: 'MIESIĘCZNA OCENA POSTĘPÓW UCZESTNIKA',
      half_a: 'PÓŁROCZNA OCENA INDYWIDUALNYCH EFEKTÓW REHABILITACJI',
      year_a: 'OKRESOWA (ROCZNA) OCENA REALIZACJI INDYWIDUALNEGO PROGRAMU REHABILITACJI',
      complex_a: 'KOMPLEKSOWA OCENA REALIZACJI INDYWIDUALNEGO PROGRAMU REHABILITACJI',
      iprmod: 'MODYFIKACJA INDYWIDUALNEGO PROGRAMU REHABILITACJI'
    },
    skeleton: true, skeletonColor: true, // jednolity wygląd dokumentów (skeleton.js): wspólny nagłówek, stopka, czcionka i tabele; linia w kolorze pracowni
    header: '', // puste = nazwa i adres warsztatu z zakładki Ogólne
    council: 'kierownik warsztatu\npsycholog\nterapeuta zajęciowy\nrehabilitant', // skład rady programowej (podpisy pod oceną kompleksową)
    footnote: '',
    skillTable: true, // tabela umiejętności w ocenach
    monthDetail: 'full', // plan miesięczny: 'full' = tabele dzień po dniu, 'compact' = zestawienie dzienne, false = tylko tygodnie
    font: 'Times New Roman', fontSize: 12, lineSpacing: 1.15, marginCm: 2, justify: true, firstLineIndent: false,
    landscapePlans: true
  },
  scale: SCALE,
  phrases: PHRASES,
  stances: STANCES,
  schedule: SCHEDULE,
  themes: THEMES,
  iprReasons: IPR_REASONS,
  planning: { skipHolidays: true, individual: true, yearActivities: 5 },
  ui: { theme: 'system', accent: 'fiolet' }
};

const DATA_VERSION = 4; // 4 – własne szablony warsztatu (templates) i dokumenty typu „own”

const DEFAULT_DATA = {
  version: DATA_VERSION,
  settings: DEFAULT_SETTINGS,
  workshops: null, // null = zestaw startowy
  participants: [],
  plans: [],
  marks: [], // oceny cząstkowe: { id, participantId, workshopId, skillId, date, level }
  assessments: [],
  groups: {}, // grupy miesięczne pracowni: { [id pracowni]: { 'RRRR-MM': [id uczestników] } } – renderer/groups.js
  templates: [] // własne szablony: { id, name, role, scope, fields, tables, file } – pliki .docx w folderze „szablony”
};

const clone = (x) => JSON.parse(JSON.stringify(x));

function deepMerge(base, extra) {
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
      for (const k of Object.keys(extra)) out[k] = k in base ? deepMerge(base[k], extra[k]) : extra[k];
    }
    return out;
  }
  return extra === undefined ? base : extra;
}

// Profil z wcześniejszej wersji (WTZ Helper) + nowy profil startowy o tym samym id: nowa treść, ale bez utraty
// umiejętności i zajęć, do których odwołują się zapisane oceny cząstkowe i plany.
function mergeProfile(old, fresh) {
  const out = clone(fresh);
  out.instructor = old.instructor || '';
  const areaIds = new Set(out.areas.map((a) => a.id));
  const skillIds = new Set(out.areas.flatMap((a) => a.skills.map((s) => s.id)));
  for (const a of old.areas || []) {
    const missing = (a.skills || []).filter((s) => !skillIds.has(s.id));
    if (!missing.length) continue;
    const target = areaIds.has(a.id) ? out.areas.find((x) => x.id === a.id) : null;
    if (target) target.skills.push(...missing);
    else { out.areas.push({ ...a, skills: missing }); areaIds.add(a.id); }
    missing.forEach((s) => skillIds.add(s.id));
  }
  const names = new Set(out.activities.map((x) => x.name.toLowerCase()));
  const actIds = new Set(out.activities.map((x) => x.id));
  for (const x of old.activities || []) {
    if (names.has(String(x.name).toLowerCase())) continue;
    out.activities.push({ ...x, id: actIds.has(x.id) ? `${x.id}-${out.activities.length + 1}` : x.id });
  }
  return out;
}

function migrate(data) {
  const ai = data.settings.ai;
  if (!MODES.includes(ai.provider)) ai.provider = 'none';
  if ((data.version || 1) < 2) {
    // stanowiska rady: nowe treści, jeśli poprzednie nie były zmieniane
    const st = data.settings.stances || [];
    if (st.every((x) => OLD_STANCE_TEXTS.includes(x.text))) data.settings.stances = clone(STANCES);
    if (data.settings.template && data.settings.template.monthDetail === true) data.settings.template.monthDetail = 'full';
    // profile: nowe profile ról, aktualizacja gospodarstwa i ogrodniczej z zachowaniem dotychczasowych umiejętności
    if (Array.isArray(data.workshops)) {
      for (const fresh of WORKSHOPS) {
        const i = data.workshops.findIndex((w) => w.id === fresh.id);
        if (i < 0) data.workshops.push(clone(fresh));
        else if (fresh.general) {
          const w = data.workshops[i];
          for (const a of w.areas) { const f = fresh.areas.find((x) => x.id === a.id); if (f) { if (!a.ipr && f.ipr) a.ipr = f.ipr; if (!a.zat && f.zat) a.zat = f.zat; } }
          w.kind = 'general';
        } else data.workshops[i] = mergeProfile(data.workshops[i], fresh);
      }
      for (const w of data.workshops) if (!w.kind) w.kind = w.general ? 'general' : 'workshop';
    }
  }
  if ((data.version || 1) < 3) {
    // rozkład dnia: przerwy 10:30–10:45 i 13:30–13:45, wprowadzenie od 8:30, praca właściwa od 10:45 (gdy nie był zmieniany)
    const same = (a, b) => JSON.stringify((a || []).map((x) => [x.start, x.end, x.kind, x.label])) === JSON.stringify(b.map((x) => [x.start, x.end, x.kind, x.label]));
    if (!data.settings.schedule || same(data.settings.schedule, OLD_SCHEDULE)) data.settings.schedule = clone(SCHEDULE);
    for (const w of Array.isArray(data.workshops) ? data.workshops : []) {
      const fresh = WORKSHOPS.find((x) => x.id === w.id);
      if (fresh && fresh.schedule && OLD_SCHEDULES[w.id] && same(w.schedule, OLD_SCHEDULES[w.id])) w.schedule = clone(fresh.schedule);
    }
  }
  data.version = DATA_VERSION;
  return data;
}

// Dane z pliku sprowadzone do obecnej wersji (domyślne wartości i migracja) – bez zmiany oryginału.
function normalize(incoming) {
  if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.participants)) throw new Error('Plik nie zawiera danych Sheherezady.');
  if ((incoming.version || 1) > DATA_VERSION) throw new Error('Dane pochodzą z nowszej wersji Sheherezady – zaktualizuj aplikację.');
  const inc = migrate(deepMerge(clone(DEFAULT_DATA), clone(incoming)));
  if (!Array.isArray(inc.workshops)) inc.workshops = clone(WORKSHOPS);
  return inc;
}

const COLLECTIONS = ['participants', 'plans', 'assessments', 'templates'];

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'sheherezada-dane.json');
    // dane z WTZ Helpera (poprzednia nazwa aplikacji) w tym samym folderze
    const legacy = path.join(dir, 'wtzhelper-dane.json');
    if (!fs.existsSync(this.file) && fs.existsSync(legacy)) {
      try { fs.copyFileSync(legacy, this.file); fs.renameSync(legacy, legacy + '.przeniesiono-do-sheherezady'); } catch (_) { /* zostaje kopia */ }
    }
    this.data = this._load();
  }

  _load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return migrate(deepMerge(clone(DEFAULT_DATA), raw));
    } catch (e) {
      if (fs.existsSync(this.file)) {
        try { fs.copyFileSync(this.file, this.file + '.uszkodzony-' + Date.now()); } catch (_) { /* ignore */ }
      }
      return clone(DEFAULT_DATA);
    }
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  get settings() { return this.data.settings; }
  updateSettings(patch) { this.data.settings = deepMerge(this.data.settings, patch); this.save(); return this.data.settings; }

  // ── pracownie ──
  get workshops() {
    if (!Array.isArray(this.data.workshops)) this.data.workshops = clone(WORKSHOPS);
    return this.data.workshops;
  }
  setWorkshops(list) { this.data.workshops = list; this.save(); return list; }
  resetWorkshops() { this.data.workshops = clone(WORKSHOPS); this.save(); return this.data.workshops; }
  // profil przywrócony z zestawu startowego (jeden)
  resetWorkshop(id) {
    const fresh = WORKSHOPS.find((w) => w.id === id);
    if (!fresh) throw new Error('Ten profil nie pochodzi z zestawu startowego.');
    const i = this.workshops.findIndex((w) => w.id === id);
    const w = clone(fresh);
    if (i >= 0) { w.instructor = this.workshops[i].instructor || ''; this.workshops[i] = w; } else this.workshops.push(w);
    this.save();
    return this.workshops;
  }
  workshop(id) { return this.workshops.find((w) => w.id === id) || null; }
  general() { return this.workshops.find((w) => w.general) || null; }

  // ── uczestnicy, plany, oceny ──
  list(kind) { if (!COLLECTIONS.includes(kind)) throw new Error('Nieznany rodzaj danych.'); return this.data[kind]; }
  get(kind, id) { return this.list(kind).find((x) => x.id === id) || null; }
  put(kind, obj) {
    const list = this.list(kind);
    obj.updatedAt = new Date().toISOString();
    if (!obj.createdAt) obj.createdAt = obj.updatedAt;
    const i = list.findIndex((x) => x.id === obj.id);
    if (i >= 0) list[i] = obj; else list.unshift(obj);
    if (kind === 'participants') list.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
    this.save();
    return obj;
  }
  remove(kind, id) { this.list(kind); this.removeMany({ [kind]: [id] }); }
  // Usuwanie wielu pozycji jednym zapisem. Z uczestnikiem znikają jego oceny cząstkowe, oceny okresowe i miejsce w grupach.
  // marks – Set wpisów dziennika, documents – Map: id uczestnika → Set id dokumentów z jego karty.
  removeMany({ marks, documents, ...lists }) {
    const D = this.data;
    for (const kind of COLLECTIONS) if ((lists[kind] || []).length) { const gone = new Set(lists[kind]); D[kind] = D[kind].filter((x) => !gone.has(x.id)); }
    const people = new Set(lists.participants || []);
    if (people.size) {
      D.marks = D.marks.filter((m) => !people.has(m.participantId));
      D.assessments = D.assessments.filter((a) => !people.has(a.participantId));
      for (const months of Object.values(D.groups || {})) for (const [m, ids] of Object.entries(months)) { const left = ids.filter((id) => !people.has(id)); if (left.length || !ids.length) months[m] = left; else delete months[m]; }
    }
    if (marks && marks.size) D.marks = D.marks.filter((m) => !marks.has(m));
    if (documents) for (const p of D.participants) { const gone = documents.get(p.id); if (gone) p.documents = (p.documents || []).filter((d) => !gone.has(d.id)); }
    this.save();
  }

  // ── grupy miesięczne ──
  groupFor(workshopId, from, to) { return Groups.resolve(this.data.groups, this.data.participants, this.workshop(workshopId), from, to); }
  setMonthGroup(workshopId, month, ids) {
    const w = this.workshop(workshopId);
    if (!w || w.general || w.kind === 'specialist') throw new Error('Grupę miesiąca wybiera się tylko dla pracowni.');
    if (!Groups.isMonth(month)) throw new Error('Nieprawidłowy miesiąc.');
    const known = new Set(this.data.participants.map((p) => p.id));
    if (!this.data.groups) this.data.groups = {};
    this.data.groups[workshopId] = { ...(this.data.groups[workshopId] || {}), [month]: [...new Set(ids || [])].filter((id) => known.has(id)) };
    this.save();
    return this.data.groups;
  }

  // Dodaje lub aktualizuje uczestników z importu (klucz: PESEL albo nazwisko + imię + data urodzenia).
  mergeParticipants(list, defaults = {}) {
    const key = (p) => (p.pesel ? 'p:' + p.pesel : `n:${p.lastName}|${p.firstName}|${p.birthDate || ''}`.toLowerCase());
    const map = new Map(this.data.participants.map((p) => [key(p), p]));
    let added = 0, updated = 0;
    const now = new Date().toISOString();
    for (const p of list) {
      const k = key(p);
      const src = { firstName: p.firstName, lastName: p.lastName, gender: p.gender || 'm', birthDate: p.birthDate || '', pesel: p.pesel || '', address: p.address || '' };
      const mergeDis = (cur) => { if (!p.disability) return; const c = cur.disability || { degree: '', codes: [], number: '', issued: '', validUntil: '', therapy: '', notes: '' }; cur.disability = { ...c, degree: p.disability.degree || c.degree, codes: (p.disability.codes || []).length ? p.disability.codes : c.codes || [], notes: p.disability.notes || c.notes || '' }; };
      if (map.has(k)) { Object.assign(map.get(k), src); mergeDis(map.get(k)); updated++; } else {
        const np = { id: p.id, refStyle: 'imie', workshopId: defaults.workshopId || '', admission: '', iprGoals: [], notes: '', active: true, createdAt: now, updatedAt: now, ...src };
        mergeDis(np);
        map.set(k, np); this.data.participants.push(np); added++;
      }
    }
    this.data.participants.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
    this.save();
    return { added, updated, total: this.data.participants.length };
  }

  // ── oceny cząstkowe ──
  // entries: [{ participantId, workshopId, skillId, date, level }], level null = usuń ocenę
  setMarks(entries, newId) {
    let n = 0;
    for (const e of entries) {
      const i = this.data.marks.findIndex((m) => m.participantId === e.participantId && m.skillId === e.skillId && m.date === e.date);
      if (e.level === null || e.level === undefined || e.level === '') { if (i >= 0) { this.data.marks.splice(i, 1); n++; } continue; }
      const level = Number(e.level);
      if (!Number.isInteger(level) || level < 0 || level > 4) throw new Error('Nieprawidłowa ocena cząstkowa.');
      if (i >= 0) this.data.marks[i].level = level;
      else this.data.marks.push({ id: newId(), participantId: e.participantId, workshopId: e.workshopId || '', skillId: e.skillId, date: e.date, level });
      n++;
    }
    this.save();
    return n;
  }
  // ── przeniesienie danych (zaszyfrowany plik) ──
  // Kopia wszystkich danych bez ustawień zależnych od komputera (konta i modele AI, ostatni folder zapisu).
  snapshot() {
    const d = clone(this.data);
    delete d.lastExportDir;
    if (d.settings) delete d.settings.ai;
    return d;
  }
  // Wczytanie danych z innego komputera. mode 'replace' – zastępuje wszystko (oprócz ustawień AI tego komputera);
  // mode 'merge' – dołącza: nowsza wersja dokumentu wygrywa (updatedAt), brakujące oceny cząstkowe i umiejętności się dopisują.
  importData(incoming, mode) {
    const inc = normalize(incoming);
    const ai = clone(this.data.settings.ai);
    const counts = { participants: 0, plans: 0, assessments: 0, marks: 0, workshops: 0, templates: 0 };
    if (mode === 'replace') {
      inc.settings.ai = ai;
      inc.lastExportDir = this.data.lastExportDir;
      this.data = inc;
      for (const k of Object.keys(counts)) counts[k] = (this.data[k] || []).length;
    } else {
      for (const kind of COLLECTIONS) {
        const map = new Map(this.data[kind].map((x) => [x.id, x]));
        for (const x of inc[kind]) {
          const cur = map.get(x.id);
          if (!cur) { this.data[kind].push(x); counts[kind]++; } else if (String(x.updatedAt || '') > String(cur.updatedAt || '')) { Object.keys(cur).forEach((k) => delete cur[k]); Object.assign(cur, x); counts[kind]++; }
        }
      }
      // grupy miesięczne: miesiące, których tu jeszcze nie wybrano
      for (const [wid, months] of Object.entries(inc.groups || {})) this.data.groups[wid] = { ...months, ...(this.data.groups[wid] || {}) };
      this.data.settings.kits = { ...((inc.settings || {}).kits || {}), ...(this.data.settings.kits || {}) };
      this.data.participants.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
      const key = (m) => `${m.participantId}|${m.skillId}|${m.date}`;
      const have = new Set(this.data.marks.map(key));
      for (const m of inc.marks) if (!have.has(key(m))) { this.data.marks.push(m); have.add(key(m)); counts.marks++; }
      if (!Array.isArray(this.data.workshops)) this.data.workshops = clone(WORKSHOPS);
      for (const w of inc.workshops) {
        const i = this.data.workshops.findIndex((x) => x.id === w.id);
        if (i < 0) { this.data.workshops.push(w); counts.workshops++; continue; }
        const local = this.data.workshops[i];
        const merged = mergeProfile(w, local);
        merged.instructor = local.instructor || w.instructor || '';
        if (JSON.stringify(merged) !== JSON.stringify(local)) { this.data.workshops[i] = merged; counts.workshops++; }
      }
    }
    this.save();
    return counts;
  }

  marksFor({ participantId, workshopId, from, to } = {}) {
    return this.data.marks.filter((m) => (!participantId || m.participantId === participantId) && (!workshopId || m.workshopId === workshopId) && (!from || m.date >= from) && (!to || m.date <= to));
  }
}

module.exports = { Store, DEFAULT_SETTINGS, DATA_VERSION, migrate, normalize, mergeProfile, SCALE, PHRASES, STANCES, SCHEDULE, THEMES, IPR_REASONS };

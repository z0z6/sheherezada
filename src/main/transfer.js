'use strict';
// Wczytywanie wybranych danych z pliku .shz (vault.js): które rodzaje danych i których uczestników.
// Dane z innej pracowni nie wchodzą w całości – plany i szablony są wtedy odznaczone, a bank zajęć i grupy miesięczne pomijane.
// Ta sama osoba wpisana na dwóch komputerach ma różne id, dlatego łączymy po PESEL-u albo imieniu, nazwisku i dacie urodzenia.
const crypto = require('crypto');
const { mergeProfile, normalize } = require('./store');
const PEOPLE = require('./people');

const COMPLEX_TPL = 'kwestionariusz';
const CATS = [
  { id: 'participants', person: true, label: 'Karty uczestników', sub: 'dane, orzeczenie, dostosowania, cele IPR' },
  { id: 'documents', person: true, label: 'Wczytane dokumenty i skany', sub: 'orzeczenia, IPR, poprzednie oceny dołączone do kart' },
  { id: 'marks', person: true, label: 'Dziennik ocen', sub: 'oceny cząstkowe – postępy w terapii' },
  { id: 'periodic', person: true, label: 'Oceny efektów terapii', sub: 'miesięczne, półroczne i roczne' },
  { id: 'ipr', person: true, label: 'Modyfikacje IPR', sub: '' },
  { id: 'complex', person: true, label: 'Oceny kompleksowe', sub: 'z kwestionariuszami oceny kompleksowej' },
  { id: 'docs', person: true, label: 'Inne dokumenty uczestników', sub: 'diagnozy, oceny specjalistów, dokumenty z własnych wzorów' },
  { id: 'plans', person: false, label: 'Plany pracy i dokumenty grupy', sub: 'plany, programy roczne, sprawozdania' },
  { id: 'templates', person: false, label: 'Własne wzory dokumentów', sub: '' },
  { id: 'groups', person: false, own: true, label: 'Grupy miesięczne', sub: '' },
  { id: 'profiles', person: false, own: true, label: 'Bank zajęć i profile', sub: '' }
];
const catOf = (a) => (!a.participantId ? 'plans' : ['month', 'half', 'year'].includes(a.type) ? 'periodic' : a.type === 'iprmod' ? 'ipr' : a.type === 'complex' || (a.type === 'tpl' && a.templateId === COMPLEX_TPL) ? 'complex' : 'docs');

const nameKey = (p) => PEOPLE.plain(`${p.lastName || ''}|${p.firstName || ''}`).replace(/\s+/g, ' ').trim();
// sure: ta sama osoba na pewno; bez tego – to samo nazwisko, ale brakuje daty urodzenia (użytkownik potwierdza)
function matchOf(p, local) {
  const same = local.find((x) => x.id === p.id); if (same) return { p: same, sure: true };
  if (p.pesel) { const x = local.find((y) => y.pesel === p.pesel); if (x) return { p: x, sure: true }; }
  const named = local.filter((x) => nameKey(x) === nameKey(p) && !(x.pesel && p.pesel));
  const exact = named.find((x) => x.birthDate && x.birthDate === p.birthDate); if (exact) return { p: exact, sure: true };
  const maybe = named.filter((x) => !x.birthDate || !p.birthDate);
  return maybe.length === 1 ? { p: maybe[0], sure: false } : null;
}

const roleCtx = (data, store) => { const s = store.settings; const role = s.role || ''; const fileRole = (data.settings || {}).role || ''; return { role, fileRole, same: !role || !fileRole || role === fileRole || !!(s.shell && s.shell.allDocs) }; };

// Zawartość pliku do okna wyboru: rodzaje danych z liczbami i lista osób (bez treści dokumentów).
function contents(payload, store) {
  const D = normalize(payload.data); const R = roleCtx(D, store); const local = store.list('participants');
  const per = new Map(D.participants.map((p) => [p.id, { participants: 1, documents: (p.documents || []).length, marks: 0, periodic: 0, ipr: 0, complex: 0, docs: 0 }]));
  for (const m of D.marks) if (per.has(m.participantId)) per.get(m.participantId).marks++;
  for (const a of D.assessments) if (a.participantId && per.has(a.participantId)) per.get(a.participantId)[catOf(a)]++;
  const total = { plans: D.plans.length + D.assessments.filter((a) => !a.participantId).length, templates: D.templates.filter((t) => !t.archived).length, groups: Object.values(D.groups || {}).reduce((n, g) => n + Object.keys(g).length, 0), profiles: (D.workshops || []).length };
  const cats = CATS.filter((c) => !c.own || R.same).map((c) => ({ ...c, count: c.person ? [...per.values()].reduce((n, x) => n + x[c.id], 0) : total[c.id], on: c.person || R.same })).filter((c) => c.count);
  const people = D.participants.map((p) => { const m = matchOf(p, local); return { id: p.id, name: `${p.lastName} ${p.firstName}`.trim(), birthDate: p.birthDate || '', counts: per.get(p.id), match: m ? (m.sure ? 'same' : 'maybe') : 'new', localId: m ? m.p.id : '' }; }).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  return { fileRole: R.fileRole, sameRole: R.same, created: payload.created || '', app: payload.app || '', cats, people };
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const newer = (a, b) => String(a.updatedAt || '') > String(b.updatedAt || '');
const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
// karta z innego komputera uzupełnia tylko puste pola; listy (cele, dostosowania, wsparcie) się sumują
function fillCard(cur, inc) {
  for (const k of ['birthDate', 'pesel', 'address', 'admission', 'workshopId', 'notes', 'gender']) if (empty(cur[k]) && !empty(inc[k])) cur[k] = inc[k];
  if (inc.disability) { cur.disability = cur.disability || {}; for (const [k, v] of Object.entries(inc.disability)) if (empty(cur.disability[k]) && !empty(v)) cur.disability[k] = v; }
  const goals = new Set((cur.iprGoals || []).map((g) => PEOPLE.plain(g.text || ''))); const gid = new Set((cur.iprGoals || []).map((g) => g.id));
  cur.iprGoals = [...(cur.iprGoals || []), ...(inc.iprGoals || []).filter((g) => !gid.has(g.id) && !goals.has(PEOPLE.plain(g.text || '')))];
  for (const k of ['adaptations', 'support']) if ((inc[k] || []).length) cur[k] = [...new Set([...(cur[k] || []), ...inc[k]])];
}

// sel: { cats: [id], people: [id z pliku], link: { [id z pliku]: id w kartotece albo '' (nowa osoba) } }
// Zwraca liczby oraz listę plików (skany, szablony) do zapisania na dysku.
function apply(payload, store, sel) {
  const D = normalize(payload.data); const R = roleCtx(D, store); const L = store.data; store.workshops; // utworzenie profili startowych
  const S = new Set((sel.cats || []).filter((id) => CATS.some((c) => c.id === id && (!c.own || R.same))));
  const want = new Set(sel.people || []); const link = sel.link || {};
  const counts = { added: 0, updated: 0, documents: 0, marks: 0, assessments: 0, plans: 0, templates: 0, groups: 0, workshops: 0, scans: 0 };
  const scans = {}; const files = {}; const now = new Date().toISOString(); const map = new Map();
  const before = L.participants.slice(); const spec = (store.workshop(R.role) || {}).kind === 'specialist'; const marked = spec && before.some((p) => (p.support || []).includes(R.role));

  // ── osoby: karta istniejąca się uzupełnia, nowa powstaje (bez zgody na karty – tylko imię, nazwisko i data urodzenia) ──
  for (const p of S.size && CATS.some((c) => c.person && S.has(c.id)) ? D.participants.filter((x) => want.has(x.id)) : []) {
    const m = matchOf(p, before); const to = m && m.sure ? m.p : p.id in link ? before.find((x) => x.id === link[p.id]) : m && m.p;
    let cur = to || null;
    if (cur) {
      if (S.has('participants')) { if (R.same && cur.id === p.id && newer(p, cur)) { const docs = cur.documents; Object.keys(cur).forEach((k) => delete cur[k]); Object.assign(cur, clone(p), { documents: docs }); } else fillCard(cur, clone(p)); cur.updatedAt = now; }
      counts.updated++;
    } else {
      cur = S.has('participants') ? clone(p) : { firstName: p.firstName, lastName: p.lastName, gender: p.gender || 'm', birthDate: p.birthDate || '', refStyle: p.refStyle || 'imie', workshopId: p.workshopId || '', iprGoals: [], notes: '', active: p.active !== false };
      Object.assign(cur, { id: before.some((x) => x.id === p.id) ? crypto.randomUUID() : p.id, documents: [], createdAt: p.createdAt || now, updatedAt: now });
      if (marked && !(cur.support || []).includes(R.role)) cur.support = [...(cur.support || []), R.role]; // inaczej specjalista nie widziałby wczytanej osoby
      L.participants.push(cur); counts.added++;
    }
    map.set(p.id, cur.id);
    if (S.has('documents')) for (const d of p.documents || []) {
      cur.documents = cur.documents || [];
      if (cur.documents.some((x) => x.id === d.id || (d.text && x.text === d.text))) continue;
      cur.documents.push(clone(d)); counts.documents++;
      for (const f of d.scans || []) { const b = (payload.scans || {})[`${p.id}/${f}`]; if (b) { scans[`${cur.id}/${f}`] = b; counts.scans++; } }
    }
  }
  const anyone = (ids) => [...new Set((ids || []).map((id) => map.get(id) || (L.participants.some((p) => p.id === id) ? id : null)).filter(Boolean))];

  if (S.has('marks')) {
    const key = (m) => `${m.participantId}|${m.skillId}|${m.date}`; const have = new Set(L.marks.map(key)); const used = new Set(L.marks.map((m) => m.id));
    for (const m of D.marks) { if (!map.has(m.participantId)) continue; const x = { ...m, participantId: map.get(m.participantId) }; if (have.has(key(x))) continue; if (used.has(x.id)) x.id = crypto.randomUUID(); L.marks.push(x); have.add(key(x)); used.add(x.id); counts.marks++; }
  }

  // ── dokumenty: z innej roli dostają shared – widać je mimo innego autora ──
  const foreign = (r) => !!(r && R.role && r !== R.role);
  const upsert = (list, x, k) => { const cur = list.find((y) => y.id === x.id); if (cur) { if (!newer(x, cur)) return; Object.keys(cur).forEach((q) => delete cur[q]); Object.assign(cur, x); } else list.push(x); counts[k]++; };
  const needTpl = new Set();
  for (const a of D.assessments) {
    if (!S.has(catOf(a)) || (a.participantId && !map.has(a.participantId))) continue;
    const x = clone(a); if (a.participantId) x.participantId = map.get(a.participantId); if (Array.isArray(a.groupIds)) x.groupIds = anyone(a.groupIds); x.shared = foreign(a.role) || undefined;
    if (a.type === 'own') needTpl.add(a.templateId);
    upsert(L.assessments, x, 'assessments');
  }
  if (S.has('plans')) for (const p of D.plans) {
    const x = clone(p); x.participantIds = anyone(p.participantIds); x.shared = foreign(p.workshopId) || undefined;
    for (const d of x.days || []) for (const b of d.blocks || []) if (Array.isArray(b.individual)) b.individual = b.individual.map((i) => ({ ...i, participantId: map.get(i.participantId) || i.participantId }));
    upsert(L.plans, x, 'plans');
  }

  // ── własne wzory; wzór potrzebny tylko wczytanemu dokumentowi zostaje ukryty (archived) ──
  for (const t of D.templates) {
    const chosen = S.has('templates') && !t.archived; if (!chosen && !needTpl.has(t.id)) continue;
    const cur = L.templates.find((x) => x.id === t.id); if (cur && !chosen) continue;
    const x = clone(t); if (!chosen) x.archived = true; if (foreign(t.role)) x.role = '';
    if (x.replaces && L.templates.some((y) => y.id !== x.id && !y.archived && y.replaces === x.replaces)) x.replaces = '';
    const n = counts.templates; upsert(L.templates, x, 'templates'); if (!chosen) counts.templates = n;
    if ((payload.templates || {})[t.file]) files[t.file] = payload.templates[t.file];
  }

  if (S.has('groups')) for (const [wid, months] of Object.entries(D.groups || {})) for (const [m, ids] of Object.entries(months)) { const g = L.groups[wid] || (L.groups[wid] = {}); if (!g[m]) { const left = anyone(ids); if (left.length) { g[m] = left; counts.groups++; } } }

  // ── profile: w całości tylko na życzenie; bez tego dopisują się same umiejętności innych profili, żeby wczytane oceny miały nazwy ──
  for (const w of D.workshops || []) {
    const i = L.workshops.findIndex((x) => x.id === w.id); const full = S.has('profiles');
    if (!full && (w.id === R.role || w.general || !(counts.marks || counts.assessments))) continue;
    if (i < 0) { L.workshops.push(clone(w)); if (full) counts.workshops++; continue; }
    const cur = L.workshops[i]; const merged = mergeProfile(full ? w : { ...w, activities: [] }, cur); merged.instructor = cur.instructor || w.instructor || '';
    if (JSON.stringify(merged) !== JSON.stringify(cur)) { L.workshops[i] = merged; if (full) counts.workshops++; }
  }
  if (S.has('templates') && R.same) L.settings.kits = { ...((D.settings || {}).kits || {}), ...(L.settings.kits || {}) };

  L.participants.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
  store.save();
  return { counts, scans, files };
}

module.exports = { CATS, catOf, contents, apply, matchOf };

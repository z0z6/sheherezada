'use strict';
// Testy: wybiórcze wczytywanie danych (transfer.js) i agent dokumentów (ai/agent.js, agent-fields.js).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../src/main/store');
const TR = require('../src/main/transfer');
const AG = require('../src/main/ai/agent');
const AF = require('../src/main/agent-fields');
const OWN = require('../src/main/own');
const PL = require('../src/main/planner');

const fresh = (role) => { const st = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'shz-t-'))); st.updateSettings({ role }); return st; };
const P = (id, firstName, lastName, extra) => ({ id, firstName, lastName, gender: 'k', birthDate: '1990-01-02', workshopId: 'gospodarstwo', active: true, iprGoals: [], notes: '', documents: [], ...extra });
const ALL = ['participants', 'documents', 'marks', 'periodic', 'ipr', 'complex', 'docs'];

function source() {
  const st = fresh('gospodarstwo');
  st.put('participants', P('g1', 'Anna', 'Nowak', { address: 'Lipowa 1', iprGoals: [{ id: 'c1', text: 'Kanapki' }], documents: [{ id: 'd1', type: 'orzeczenie', name: 'o.pdf', text: 'treść', scans: ['d1-1.jpg'] }], disability: { degree: 'znaczny', codes: ['01-U'] } }));
  st.put('participants', P('g2', 'Piotr', 'Zieliński', { gender: 'm', birthDate: '' }));
  st.put('participants', P('g3', 'Ewa', 'Lis'));
  st.setMarks([{ participantId: 'g1', workshopId: 'gospodarstwo', skillId: 's1', date: '2026-12-01', level: 3 }, { participantId: 'g2', workshopId: 'gospodarstwo', skillId: 's1', date: '2026-12-01', level: 2 }], (() => { let n = 0; return () => 'm' + n++; })());
  st.put('plans', { id: 'pl1', type: 'week', workshopId: 'gospodarstwo', from: '2026-12-07', to: '2026-12-11', participantIds: ['g1'], days: [{ blocks: [{ individual: [{ participantId: 'g1' }] }] }] });
  st.put('assessments', { id: 'a1', type: 'half', role: 'gospodarstwo', participantId: 'g1' }); st.put('assessments', { id: 'a2', type: 'complex', role: 'gospodarstwo', participantId: 'g1' });
  st.put('assessments', { id: 'a3', type: 'own', templateId: 't1', role: 'gospodarstwo', participantId: 'g1', data: {} }); st.put('assessments', { id: 'a4', type: 'tpl', templateId: 'plan-pracowni', role: 'gospodarstwo', participantId: null, groupIds: ['g1', 'g2'] });
  st.put('templates', { id: 't1', name: 'Druk', role: 'gospodarstwo', replaces: 'half', file: 't1.docx', fields: [] });
  st.setMonthGroup('gospodarstwo', '2026-12', ['g1']);
  return { app: '2.2.0', created: '2026-12-29T10:00:00Z', data: st.snapshot(), scans: { 'g1/d1-1.jpg': 'AAAA' }, templates: { 't1.docx': 'BBBB' } };
}

module.exports = async function transferTests(t) {
  await t('Wczytywanie z innej pracowni: plany i wzory odznaczone, bank zajęć niedostępny, osoby rozpoznane po danych', () => {
    const st = fresh('multimedialna'); st.put('participants', P('x1', 'Anna', 'Nowak')); st.put('participants', P('x2', 'Piotr', 'Zieliński', { gender: 'm' }));
    const C = TR.contents(source(), st); assert.strictEqual(C.sameRole, false); assert.strictEqual(C.fileRole, 'gospodarstwo');
    assert.deepStrictEqual(C.cats.map((c) => [c.id, c.count, c.on]), [['participants', 3, true], ['documents', 1, true], ['marks', 2, true], ['periodic', 1, true], ['complex', 1, true], ['docs', 1, true], ['plans', 2, false], ['templates', 1, false]]);
    assert.deepStrictEqual(C.people.map((p) => [p.id, p.match, p.localId]), [['g3', 'new', ''], ['g1', 'same', 'x1'], ['g2', 'maybe', 'x2']]);
    const same = TR.contents(source(), fresh('gospodarstwo')); assert(same.sameRole && same.cats.every((c) => c.on) && same.cats.some((c) => c.id === 'profiles') && same.cats.some((c) => c.id === 'groups'));
  });

  await t('Wczytywanie wybranych danych: tylko wskazane osoby, id przepisane, karta uzupełniona bez nadpisywania, dokumenty innej roli widoczne', () => {
    const src = source(); const st = fresh('multimedialna'); st.put('participants', P('x1', 'Anna', 'Nowak', { workshopId: 'multimedialna', address: 'Moja 5', iprGoals: [{ id: 'z', text: 'Komputer' }] })); const acts = st.workshop('gospodarstwo').activities.length;
    const r = TR.apply(src, st, { cats: ALL, people: ['g1'], link: {} });
    assert.deepStrictEqual([r.counts.added, r.counts.updated, r.counts.documents, r.counts.marks, r.counts.assessments, r.counts.plans, r.counts.templates], [0, 1, 1, 1, 3, 0, 0]);
    const p = st.list('participants'); assert.strictEqual(p.length, 1); assert.deepStrictEqual([p[0].id, p[0].address, p[0].workshopId, p[0].disability.degree, p[0].iprGoals.map((g) => g.text)], ['x1', 'Moja 5', 'multimedialna', 'znaczny', ['Komputer', 'Kanapki']]);
    assert.deepStrictEqual(Object.keys(r.scans), ['x1/d1-1.jpg']); assert(st.data.marks.every((m) => m.participantId === 'x1'));
    assert(st.list('assessments').every((a) => a.participantId === 'x1' && a.shared)); assert.strictEqual(st.list('plans').length, 0); assert.deepStrictEqual(st.data.groups, {});
    // wzór potrzebny wczytanemu dokumentowi jest, ale ukryty i niczego nie zastępuje w mojej pracowni
    assert(st.get('templates', 't1').archived && r.files['t1.docx'] === 'BBBB'); assert.strictEqual(st.workshop('gospodarstwo').activities.length, acts); assert.strictEqual(st.settings.role, 'multimedialna');
    // drugie wczytanie nic nie dubluje
    const r2 = TR.apply(src, st, { cats: ALL, people: ['g1'], link: {} }); assert.deepStrictEqual([r2.counts.documents, r2.counts.marks, r2.counts.assessments, st.list('participants').length], [0, 0, 0, 1]);
  });

  await t('Wczytywanie: niepewne dopasowanie rozstrzyga użytkownik, plany na życzenie, sama kartoteka bez zgody na karty', () => {
    const src = source(); const a = fresh('multimedialna'); a.put('participants', P('x2', 'Piotr', 'Zieliński', { gender: 'm' }));
    TR.apply(src, a, { cats: ['marks'], people: ['g2', 'g3'], link: { g2: '' } }); assert.strictEqual(a.list('participants').length, 3); assert.strictEqual(a.data.marks[0].participantId, 'g2');
    const b = fresh('multimedialna'); b.put('participants', P('x2', 'Piotr', 'Zieliński', { gender: 'm' })); TR.apply(src, b, { cats: ['marks'], people: ['g2'], link: { g2: 'x2' } }); assert.deepStrictEqual([b.list('participants').length, b.data.marks[0].participantId], [1, 'x2']);
    const c = fresh('multimedialna'); TR.apply(src, c, { cats: ['marks'], people: ['g1'], link: {} }); const n = c.list('participants')[0]; assert.deepStrictEqual([n.lastName, n.address, n.disability, n.documents, n.iprGoals], ['Nowak', undefined, undefined, [], []]);
    const d = fresh('multimedialna'); d.put('participants', P('x1', 'Anna', 'Nowak')); TR.apply(src, d, { cats: ['participants', 'plans', 'templates', 'profiles', 'groups'], people: ['g1'], link: {} });
    const pl = d.list('plans')[0]; assert(pl.shared && pl.participantIds[0] === 'x1' && pl.days[0].blocks[0].individual[0].participantId === 'x1'); assert.deepStrictEqual(d.list('assessments').map((x) => [x.id, x.groupIds]), [['a4', ['x1']]]); assert.strictEqual(d.get('templates', 't1').role, ''); assert.deepStrictEqual(d.data.groups, {});
    // specjalista, który ma zaznaczonych podopiecznych, widzi też osoby wczytane
    const s = fresh('psycholog'); s.put('participants', P('q', 'Jan', 'Kot', { support: ['psycholog'] })); TR.apply(src, s, { cats: ['participants'], people: ['g3'], link: {} }); assert.strictEqual(s.groupFor('psycholog', '2026-12').list.length, 2);
  });

  const say = (json) => { const p = { prompts: [], run: async ({ prompt }) => { p.prompts.push(prompt); return { text: '```json\n' + JSON.stringify(json) + '\n```' }; } }; return p; };
  await t('Agent odwzorowuje druk: tylko znane pola i źródła, wskazówka bez cytatów, poprawki odczytu nie zmieniają treści', async () => {
    const paras = [{ i: 0, text: 'Pracowma: ogrodnicza' }, { i: 1, text: 'Opis: ⟦f1⟧' }, { i: 2, text: 'Ocena za 2026 rok 2026' }];
    const fields = [{ id: 'f1', label: 'Opis', type: 'long', source: '', sample: 'Pani bardzo chętnie sadzi kwiaty w doniczkach i podlewa rośliny' }];
    const p = say({ pola: [{ id: 'f1', nazwa: 'Opis funkcjonowania', zrodlo: 'marks.areas', rodzaj: 'long', wskazowka: 'Np. bardzo chętnie sadzi kwiaty w doniczkach' }, { id: 'f9', nazwa: 'Obce' }], dodatkowe: [{ akapit: 0, tekst: 'ogrodnicza', nazwa: 'Pracownia', zrodlo: 'person.workshop' }, { akapit: 2, tekst: '2026', nazwa: 'Rok' }, { akapit: 1, tekst: '⟦f1⟧', nazwa: 'X' }], poprawki: [{ akapit: 0, bylo: 'Pracowma', jest: 'Pracownia' }, { akapit: 0, bylo: 'ogrodnicza', jest: 'zupełnie inna' }] });
    const r = await AG.refineTemplate(p, { title: 'Ocena', paras, fields, sources: OWN.SOURCES, scan: true });
    assert.deepStrictEqual(r.fields, [{ id: 'f1', label: 'Opis funkcjonowania', source: 'marks.areas', type: 'long', hint: '' }]); assert.deepStrictEqual(r.extra.map((x) => x.text), ['ogrodnicza']); assert.deepStrictEqual(r.fixes, [{ i: 0, from: 'Pracowma', to: 'Pracownia' }]);
    assert.strictEqual(OWN.cleanFields([{ id: 'f1', label: 'A', type: 'long', hint: 'Dwa zdania.' }])[0].hint, 'Dwa zdania.');
  });

  await t('Agent wypełnia dokument: bez danych osobowych w zapytaniu, poprawek ręcznych i pól z karty nie rusza', async () => {
    const st = fresh('gospodarstwo'); const person = st.put('participants', P('g1', 'Anna', 'Nowak', { pesel: '90010212345', address: 'Lipowa 1', refStyle: 'imie', iprGoals: [{ id: 'c', text: 'Anna samodzielnie robi zakupy' }], disability: { degree: 'znaczny', codes: ['01-U'] } }));
    const skill = st.workshop('gospodarstwo').areas[0].skills[0]; st.setMarks([{ participantId: 'g1', workshopId: 'gospodarstwo', skillId: skill.id, date: '2026-12-01', level: 3 }], () => 'm1');
    const template = { id: 't', name: 'Druk', fields: [{ id: 'f1', label: 'Imię i nazwisko', type: 'text', source: 'person.fullName' }, { id: 'f2', label: 'Opis', type: 'long', source: '' }, { id: 'f3', label: 'Wnioski', type: 'long', source: '' }, { id: 'f4', label: 'Zadania', type: 'table', cols: [{ label: 'Co' }, { label: 'Kiedy' }] }, { id: 'f5', label: 'Uwagi', type: 'text', source: '' }] };
    const doc = { id: 'd', type: 'own', participantId: 'g1', role: 'gospodarstwo', from: '2026-07-01', to: '2026-12-31', data: { f1: { text: 'Anna Nowak' }, f2: { text: 'Pani Nowak lubi gotować', carried: true, auto: false }, f3: { text: 'Moje własne', auto: false } } };
    const fields = AF.collect(doc, { template }); assert.deepStrictEqual(fields.map((f) => [f.key, f.previous || '']), [['f2', 'Pani Nowak lubi gotować'], ['f4', ''], ['f5', '']]);
    const facts = AF.facts(doc, { person, group: [], settings: st.settings, workshops: st.workshops, marks: st.data.marks, role: 'gospodarstwo' }); assert(facts.some((f) => /dziennika/.test(f.name) && f.text.toLowerCase().includes(skill.name.toLowerCase())));
    const p = say({ pola: [{ nr: 1, tekst: '«OSOBA» gotuje.' }, { nr: 2, wiersze: [['Zakupy', 'maj', 'nadmiar'], ['', '']] }, { nr: 3, tekst: '' }, { nr: 7, tekst: 'x' }] });
    const items = await AG.fillFields(p, { title: 'Druk', scope: 'participant', own: true, fields, facts, person, refName: 'Anna' });
    assert(!/Ann|Nowak|90010212345|1990|Lipowa/.test(p.prompts[0]), p.prompts[0]); assert.deepStrictEqual(items.map((x) => [x.key, x.text || x.rows]), [['f2', 'Anna gotuje.'], ['f4', [['Zakupy', 'maj']]]]);
    assert.strictEqual(AF.accept(doc, items), 2); assert.deepStrictEqual(doc.data.f2, { text: 'Anna gotuje.', auto: false, ai: true }); assert.strictEqual(doc.data.f3.text, 'Moje własne');
    await assert.rejects(() => AG.fillFields(say({ pola: [] }), { title: 'D', scope: 'participant', fields, facts, person, refName: 'Anna' }), /nic/);
  });

  await t('Agent: wzory warsztatu, modyfikacja IPR i plan roczny – nazwisk, kwot i cudzych pól nie dotyka', () => {
    const plan = AF.collect({ type: 'tpl', templateId: 'plan-roczny-pracowni', data: {} }, {}).map((f) => f.key); assert(plan.length && !plan.some((k) => /koszt|zrodlo|instruktor|terapeuta/.test(k)));
    const q = AF.collect({ type: 'tpl', templateId: 'kwestionariusz', data: {} }, {}); assert(q.length >= 40 && q.some((f) => f.key.startsWith('s|')));
    const m = { type: 'iprmod', goals: [{ id: 'g', text: 'Cel', methods: '', effect: '', decision: 'nowy' }, { id: 'h', text: 'Stary', decision: 'zakonczenie' }] }; assert.deepStrictEqual(AF.collect(m, {}).map((f) => f.key), ['g|g|text', 'g|g|methods', 'g|g|effect']); AF.accept(m, [{ key: 'g|g|effect', text: 'E' }, { key: 'g|g|decision', text: 'zakonczenie' }, { key: 'g|brak|text', text: 'x' }]); assert.deepStrictEqual([m.goals[0].effect, m.goals[0].decision], ['E', 'nowy']);
    const st = fresh('gospodarstwo'); const y = PL.generateYearPlan({ id: 'y', start: '2027-01-01', workshop: st.workshop('gospodarstwo'), settings: st.settings }); assert.strictEqual(AF.collect(y, {}).length, 14); AF.accept(y, [{ key: `m|${y.months[0].month}`, text: 'Cel stycznia' }, { key: 'p|goals', text: 'Cele' }, { key: 'p|workshopId', text: 'x' }]); assert.deepStrictEqual([y.goals, y.workshopId], ['Cele', 'gospodarstwo']); assert.deepStrictEqual([y.months[0].goals, y.months[0].goalsAuto], ['Cel stycznia', false]);
  });
};

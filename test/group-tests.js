'use strict';
// Testy: grupa miesiąca (groups.js, store), usuwanie zbiorcze (cleanup.js), miesiąc roboczy w zestawie.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../src/main/store');
const G = require('../src/renderer/groups');
const KIT = require('../src/main/kit');
const X = require('../src/main/text');
const registerCleanup = require('../src/main/cleanup');

const ws = { id: 'multimedialna', kind: 'workshop' };
const P = (id, extra) => ({ id, firstName: 'Jan', lastName: id.toUpperCase(), gender: 'm', workshopId: 'multimedialna', active: true, iprGoals: [], ...extra });
const ids = (r) => r.list.map((p) => p.id);

module.exports = async function groupTests(t) {
  await t('Miesiąc roboczy: po 20. dniu następny, wybór ręczny obowiązuje do końca miesiąca', () => {
    assert.strictEqual(G.workMonth({}, '2026-12-10'), '2026-12');
    assert.strictEqual(G.workMonth({}, '2026-12-29'), '2027-01');
    assert.strictEqual(G.workMonth({ month: '2026-11', monthSet: '2026-12' }, '2026-12-29'), '2026-11');
    assert.strictEqual(G.workMonth({ month: '2026-11', monthSet: '2026-12' }, '2027-01-04'), '2027-01');
    assert.strictEqual(G.shift('2026-12', 1), '2027-01'); assert.strictEqual(G.shift('2026-01', -1), '2025-12');
    const month = { id: 'plan-month', type: 'plan', plan: 'month' };
    assert.strictEqual(KIT.defaultDate(month, '2026-12-29', '2027-02'), '2027-02-01');
    assert.strictEqual(KIT.defaultDate(month, '2026-12-29', '2026-12'), '2026-12-29');
    assert(KIT.catalog('multimedialna').some((c) => c.id === 'month'));
  });

  await t('Grupa miesiąca: wybór, propozycja z najbliższego miesiąca, suma w okresie, specjaliści bez miesięcy', () => {
    const people = [P('a'), P('b'), P('c', { workshopId: 'ogrodnicza' }), P('d', { active: false })];
    assert.deepStrictEqual([ids(G.resolve({}, people, ws, '2027-01')), G.resolve({}, people, ws, '2027-01').source], [['a', 'b'], 'assigned']);
    const g = { multimedialna: { '2027-01': ['a', 'c', 'd'], '2027-02': ['b'], '2027-06': [] } };
    assert.deepStrictEqual(ids(G.resolve(g, people, ws, '2027-01-15', '2027-01-15')), ['a', 'c']);
    assert.deepStrictEqual(ids(G.resolve(g, people, ws, '2027-01', '2027-12')), ['a', 'b', 'c']);
    const near = G.resolve(g, people, ws, '2027-04'); assert.deepStrictEqual([ids(near), near.source, near.month], [['b'], 'near', '2027-02']);
    assert.strictEqual(G.resolve(g, people, ws, '2026-12').month, '2027-01');
    assert.deepStrictEqual([ids(G.resolve(g, people, ws, '2027-06')), G.resolve(g, people, ws, '2027-06').source], [[], 'chosen']);
    assert.deepStrictEqual(ids(G.resolve(g, [P('a', { support: ['psycholog'] }), P('b')], { id: 'psycholog', kind: 'specialist' }, '2027-02')), ['a']);
  });

  await t('Grupy w danych: zapis tylko dla pracowni, przeniesienie i dołączenie z innego komputera', () => {
    const st = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'shz-g-')));
    ['a', 'b'].forEach((id) => st.put('participants', P(id)));
    st.setMonthGroup('multimedialna', '2027-01', ['a', 'a', 'obcy']);
    assert.deepStrictEqual(st.data.groups.multimedialna['2027-01'], ['a']);
    assert.throws(() => st.setMonthGroup('psycholog', '2027-01', ['a'])); assert.throws(() => st.setMonthGroup('multimedialna', '2027-13', []));
    const other = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'shz-g-')));
    ['a', 'b'].forEach((id) => other.put('participants', P(id)));
    other.setMonthGroup('multimedialna', '2027-01', ['b']);
    const snap = st.snapshot(); snap.groups.multimedialna['2027-02'] = ['b'];
    other.importData(snap, 'merge'); assert.deepStrictEqual(other.data.groups.multimedialna, { '2027-01': ['b'], '2027-02': ['b'] });
    other.importData(snap, 'replace'); assert.deepStrictEqual(other.data.groups.multimedialna['2027-01'], ['a']);
    const old = st.snapshot(); delete old.groups; other.importData(old, 'replace'); assert.deepStrictEqual(other.data.groups, {});
  });

  await t('Usuwanie zbiorcze: tylko swoja rola, kaskada z uczestnikiem, skany, kopie i całe dane', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shz-c-')); const st = new Store(dir); const scans = path.join(dir, 'skany');
    const H = {}; const role = { id: 'multimedialna' };
    registerCleanup({ handle: (c, fn) => { H[c] = fn; }, store: st, visibleTo: (r) => !role.id || !r || r === role.id, dataDir: dir, scansDir: () => scans, planItem: (p) => ({ id: p.id }), assessItem: (a) => ({ id: a.id }), nameOf: X.fullName });
    const doc = (id) => ({ id, type: 'orzeczenie', name: id, scans: [`${id}-1.jpg`] });
    for (const id of ['a', 'b', 'c']) { st.put('participants', P(id, { documents: [doc(id + '1'), doc(id + '2')] })); fs.mkdirSync(path.join(scans, id), { recursive: true }); for (const n of [1, 2]) fs.writeFileSync(path.join(scans, id, `${id}${n}-1.jpg`), 'x'); }
    st.setMonthGroup('multimedialna', '2027-01', ['a', 'b']); st.setMonthGroup('multimedialna', '2027-02', ['a']);
    const mk = (kind, id, x) => st.put(kind, { id, ...x });
    mk('plans', 'p1', { workshopId: 'multimedialna' }); mk('plans', 'p2', { workshopId: 'multimedialna' }); mk('plans', 'obcy', { workshopId: 'ogrodnicza' });
    mk('assessments', 'o1', { type: 'half', role: 'multimedialna', participantId: 'a' }); mk('assessments', 'o2', { type: 'half', role: 'psycholog', participantId: 'a' }); mk('assessments', 'o3', { type: 'half', role: 'psycholog', participantId: 'b' });
    mk('templates', 's1', { name: 'Druk', role: 'multimedialna', file: 's1.docx' }); mk('assessments', 'o4', { type: 'own', templateId: 's1', role: 'multimedialna', participantId: 'b' });
    fs.mkdirSync(path.join(dir, 'szablony')); fs.writeFileSync(path.join(dir, 'szablony', 's1.docx'), 'x');
    let n = 0; const m = (pid, wid, date) => ({ participantId: pid, workshopId: wid, skillId: 's' + n++, date, level: 2 });
    st.setMarks([m('a', 'multimedialna', '2026-11-03'), m('b', 'multimedialna', '2026-11-04'), m('b', 'multimedialna', '2026-12-04'), m('b', 'psycholog', '2026-11-04')], () => 'm' + n++);
    const copy = 'sheherezada-dane.przed-wczytaniem-2026-12-01T10-00-00-000Z.json'; fs.writeFileSync(path.join(dir, copy), '{}'); fs.writeFileSync(path.join(dir, 'klucz.bin'), 'x');

    const L = H['cleanup:list'](); assert.deepStrictEqual(L.plans.map((x) => x.id).sort(), ['p1', 'p2']); assert.deepStrictEqual(L.marks.map((x) => [x.id, x.count]), [['2026-12|multimedialna', 1], ['2026-11|multimedialna', 2]]); assert.deepStrictEqual(L.files.map((x) => x.id), [copy]);
    // podgląd niczego nie usuwa
    assert.deepStrictEqual(H['cleanup:preview']({ participants: ['a'] }).counts, { participants: 1, documents: 2, scans: 2, plans: 0, assessments: 2, cascade: 2, otherRoles: 1, marks: 1, templates: 0, files: 0 });
    assert.strictEqual(st.list('participants').length, 3);
    // cudzego planu nie da się usunąć przez podanie id
    H['cleanup:remove']({ plans: ['p1', 'obcy'], documents: ['b/b1'] });
    assert.deepStrictEqual(st.list('plans').map((x) => x.id).sort(), ['obcy', 'p2']); assert.deepStrictEqual(st.get('participants', 'b').documents.map((d) => d.id), ['b2']);
    assert(!fs.existsSync(path.join(scans, 'b', 'b1-1.jpg')) && fs.existsSync(path.join(scans, 'b', 'b2-1.jpg')));
    // dziennik: jeden miesiąc jednej roli
    H['cleanup:remove']({ marks: ['2026-11|multimedialna'] }); assert.deepStrictEqual(st.data.marks.map((x) => [x.workshopId, x.date]), [['multimedialna', '2026-12-04'], ['psycholog', '2026-11-04']]);
    // uczestnik znika z grup, a miesiąc bez nikogo wraca do propozycji
    H['cleanup:remove']({ participants: ['a'] }); assert.deepStrictEqual(st.data.groups.multimedialna, { '2027-01': ['b'] }); assert.deepStrictEqual(st.list('assessments').map((x) => x.id).sort(), ['o3', 'o4']); assert(!fs.existsSync(path.join(scans, 'a')));
    // szablon używany przez dokument tylko znika z listy; plik ginie razem z ostatnim dokumentem
    H['cleanup:remove']({ templates: ['s1'] }); assert(st.get('templates', 's1').archived && fs.existsSync(path.join(dir, 'szablony', 's1.docx')));
    // pliki, do których nic nie prowadzi, są na liście i dają się usunąć
    assert(!H['cleanup:list']().files.some((x) => x.count)); fs.mkdirSync(path.join(scans, 'dawny')); fs.writeFileSync(path.join(scans, 'dawny', 'x-1.jpg'), 'x'); fs.writeFileSync(path.join(scans, 'b', 'zbedny.jpg'), 'x'); fs.writeFileSync(path.join(dir, 'szablony', 'stary.docx'), 'x');
    assert.strictEqual(H['cleanup:list']().files.find((x) => x.count).count, 3); H['cleanup:remove']({ files: ['#osierocone'] }); assert(!fs.existsSync(path.join(scans, 'dawny')) && !fs.existsSync(path.join(scans, 'b', 'zbedny.jpg')) && !fs.existsSync(path.join(dir, 'szablony', 'stary.docx')) && fs.existsSync(path.join(scans, 'b', 'b2-1.jpg')) && fs.existsSync(path.join(dir, copy)));
    // wszystko (widok kierownika)
    role.id = ''; const all = H['cleanup:list'](); const r = H['cleanup:remove'](Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.map((x) => x.id)])));
    assert.deepStrictEqual(r.failed, []); const raw = JSON.parse(fs.readFileSync(st.file, 'utf8'));
    for (const k of ['participants', 'plans', 'assessments', 'marks', 'templates']) assert.strictEqual(raw[k].length, 0, k);
    assert(!fs.existsSync(path.join(dir, copy)) && !fs.existsSync(path.join(dir, 'szablony', 's1.docx')) && fs.existsSync(path.join(dir, 'klucz.bin')) && raw.settings);
  });
};

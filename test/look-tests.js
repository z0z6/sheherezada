'use strict';
// Własny druk zachowuje wygląd: ten sam układ strony, tabele, czcionki i forma wpisów – zmienia się tylko treść.
// Testy przechodzą przez te same kanały co okno (own:analyze → own:save → dokument → plik), na zmyślonych danych.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const { Store } = require('../src/main/store');
const { seed } = require('./seed');
const DOCX = require('../src/main/docx');
const OWN = require('../src/main/own');
const PLAIN = require('../src/main/plain');
const CONTENT = require('../src/main/own-content');
const XML = require('../src/main/xml');
const AF = require('../src/main/agent-fields');
const OFFICE = require('../src/main/office');

const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n));
const ANNA = { id: 'p2', firstName: 'Anna', lastName: 'Nowak', gender: 'k', birthDate: '1991-07-02', pesel: '', address: '', workshopId: 'gospodarstwo', active: true, disability: { degree: 'znaczny', codes: ['02-P'], notes: '' }, iprGoals: [], adaptations: [] };

function app(store, group = []) {
  const H = {}; const out = {}; let n = 0;
  const own = require('../src/main/ipc-own')({ handle: (k, f) => { H[k] = f; }, store, uid: () => 'u' + (++n), dataDir: store.dir, visibleTo: () => true, groupOf: () => group, exportFile: async (name, ext, make) => { out[`${name}.${ext}`] = await make(); return { path: name }; }, htmlToPdf: async (html) => Buffer.from(html), attachDocument() {}, aiChain() {}, others: () => [] });
  return { H, own, out };
}
const fresh = () => { const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'shz-look-'))); s.updateSettings({ role: 'gospodarstwo', profile: { name: 'Ewa Lis', title: 'terapeuta', city: 'Kraków', institution: 'Warsztat Terapii Zajęciowej „Promyk”' } }); s.put('participants', { ...ANNA }); return s; };
const flat = (parts) => { const paras = [], tables = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') paras.push(b); else { tables.push(b); b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); } }); parts.forEach((p) => walk(p.blocks)); return { paras, tables }; };
const payload = (E, o = {}) => { const { paras, tables } = flat(E.parts); return { token: E.token, name: E.name, role: 'gospodarstwo', scope: E.scope, fields: E.fields, tables: tables.filter((t) => t.repeat).map((t) => ({ t: t.t, field: t.repeat, header: 1 })), edits: Object.fromEntries(paras.filter((p) => p.removed || p.segs.some((s) => s.f || s.edited)).map((p) => [p.i, p.removed ? { removed: true } : { segs: p.segs }])), force: true, ...o }; };
// treść wrzuconego dokumentu w polach (jak ownSample() w oknie)
function sampleOf(E) {
  const V = {}; const { paras, tables } = flat(E.parts);
  for (const p of paras) for (const s of p.segs) { const f = s.f && E.fields.find((x) => x.id === s.f); if (!f || f.type === 'table') continue; if (f.type === 'check') { V[f.id] = { on: !!f.on }; continue; } const o = s.o.trim(); if (/^[.…_\s]*$/.test(o)) continue; if (V[f.id] && f.type === 'long') V[f.id].text += '\n' + o; else V[f.id] = { text: o, auto: false }; }
  for (const t of tables) if (t.repeat) V[t.repeat] = { rows: t.rows.slice(1).map((r) => r.map((c) => c.blocks.map((b) => b.text).join(' ').trim())) };
  return V;
}
async function make(name, store = fresh(), group) {
  const A = app(store, group); const E = await A.H['own:analyze']({ name, data: fx(name) }); const sample = sampleOf(E);
  const { template } = await A.H['own:save'](payload(E)); return { ...A, E, sample, template, store };
}
const by = (t, label) => t.fields.find((f) => f.label === label);
const xmlOf = async (buf, n = 'word/document.xml') => (await JSZip.loadAsync(buf)).file(n).async('string');
// wygląd bez treści: strona, tabele, wiersze i komórki oraz format każdego stałego akapitu
function skeleton(xml) {
  const S = (n) => (n ? XML.serialize(n) : ''); const C = XML.child; const root = XML.parse(xml);
  return { page: XML.all(root, 'w:sectPr').map(S), tables: XML.all(root, 'w:tbl').map((t) => ({ pr: S(C(t, 'w:tblPr')), grid: S(C(t, 'w:tblGrid')), rows: DOCX.rowsOf(t).map((r) => [S(C(r, 'w:trPr')), DOCX.cellsOf(r).map((c) => S(C(c, 'w:tcPr')))]) })) };
}
const formats = (xml) => new Map(XML.all(XML.parse(xml), 'w:p').filter((p) => DOCX.paraText(p).trim()).map((p) => [DOCX.paraText(p), [XML.child(p, 'w:pPr'), ...XML.all(p, 'w:rPr')].filter(Boolean).map(XML.serialize).join('')]));

module.exports = async function run(t) {
  await t('Własny druk Word: strona, tabele, wiersze, cieniowanie, nagłówek i stopka jak w oryginale', async () => {
    const { own, template, H } = await make('karta-uklad.docx');
    assert.strictEqual(template.look, 'druk'); assert.strictEqual(by(template, 'Realizacja celów').rows, 5);
    const doc = own.create({ templateId: template.id, participantId: 'p2', date: '2026-12-28', from: '2026-07-01', to: '2026-12-31' });
    const buf = (await own.render(doc, 'docx')).buffer; const xml = await xmlOf(buf), orig = await xmlOf(fx('karta-uklad.docx'));
    assert.deepStrictEqual(skeleton(xml), skeleton(orig));
    for (const n of ['word/styles.xml', 'word/header1.xml', 'word/footer1.xml', 'word/numbering.xml']) assert.strictEqual(await xmlOf(buf, n), await xmlOf(fx('karta-uklad.docx'), n), n);
    const a = formats(orig), b = formats(xml); for (const s of ['KARTA OCENY UCZESTNIKA', 'Imię i nazwisko', 'Stopień niepełnosprawności', 'Symbol', 'Terapeuta', '1. Opis funkcjonowania', 'Działania', '(podpis terapeuty)']) assert.strictEqual(b.get(s), a.get(s), s);
    assert(b.has('Anna Nowak') && b.get('Anna Nowak') === a.get('Jan Kowalski') && b.has('02.07.1991') && b.has('za okres od 01.07.2026 do 31.12.2026'), 'dane nowej osoby w zapisie ze wzoru');
    assert(!/Kowalsk|kanapk|Parzenie herbaty|\{\{/.test(xml)); assert(!/rIdShz/.test(xml));
    // wzór z poprzedniej wersji miał domyślnie „jednolity” – też zachowuje wygląd druku; wspólny wygląd tylko na życzenie
    template.look = 'jednolity'; assert.deepStrictEqual(skeleton(await xmlOf((await own.render(doc, 'docx')).buffer)), skeleton(orig));
    H['own:look'](template.id, 'wspolny'); assert(/rIdShz/.test(await xmlOf((await own.render(doc, 'docx')).buffer)));
  });
  await t('Własny druk Word: wypełniony tymi samymi danymi daje z powrotem ten sam dokument', async () => {
    for (const name of ['karta-uklad.docx', 'plan-uklad.docx', 'ocena-1.docx']) {
      const { own, sample, template } = await make(name); const got = await xmlOf((await own.render({ templateId: template.id, participantId: 'p2', date: '', data: sample }, 'docx')).buffer);
      const text = (x) => XML.all(XML.parse(x), 'w:p').map((p) => DOCX.paraText(p).trim()); const pkg = await DOCX.load(fx(name), { cleanUp: true }); const orig = XML.serialize(pkg.parts.find((p) => p.name === 'word/document.xml').tree);
      assert.deepStrictEqual(text(got), text(orig), name); assert.deepStrictEqual(skeleton(got), skeleton(orig), name);
    }
  });
  await t('Własny druk: tabela rośnie z naprzemiennym tłem, usunięte wiersze nie wracają, punkty zostają punktami', async () => {
    const { own, template } = await make('karta-uklad.docx'); const f = by(template, 'Realizacja celów'), m = by(template, 'Mocne strony');
    const render = async (rows) => { const xml = await xmlOf((await own.render({ templateId: template.id, participantId: 'p2', data: { [f.id]: { rows }, [m.id]: { text: 'raz\ndwa\ntrzy\ncztery' } } }, 'docx')).buffer); return { xml, rows: skeleton(xml).tables[1].rows }; };
    const row = (x) => ['', x, '', '']; const big = await render(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(row));
    assert.strictEqual(big.rows.length, 8); const fill = (r) => (/w:fill="(\w+)"/.exec(r[1][0]) || [])[1] || ''; assert.deepStrictEqual(big.rows.slice(1).map(fill), ['', 'DDEBF7', '', 'DDEBF7', '', 'DDEBF7', '']);
    assert(/7\./.test(big.xml)); assert.strictEqual((await render([row('a'), row('b')])).rows.length, 3); assert.strictEqual((big.xml.match(/w:val="ListBullet"/g) || []).length, 4);
  });
  await t('Forma wpisu: zapis dat, wielkie litery, punktory z klawiatury, odstępy i wiersze kropek jak we wzorze', async () => {
    const pkg = await DOCX.load(await DOCX.build([
      { k: 'p', text: 'KARTA: JAN KOWALSKI', align: 'center', bold: true }, { k: 'p', text: 'Uczestnik: Jan Kowalski, ur. 12 marca 1985 r.' }, { k: 'p', text: 'Zalecenia:', bold: true }, { k: 'p', text: '1) praca w małej grupie' }, { k: 'p', text: '' }, { k: 'p', text: '2) krótkie polecenia' },
      { k: 'p', text: 'Uwagi: ......................' }, { k: 'p', text: '..............................' }, { k: 'p', text: 'Miejscowość: ............ Data wizyty: ............' }]));
    const d = OWN.detect(await DOCX.structure(pkg), { person: { firstName: 'Jan', lastName: 'Kowalski', birthDate: '1985-03-12' } });
    OWN.apply(pkg, Object.fromEntries(OWN.paragraphs(d.parts).map((q) => [q.i, { segs: q.segs, removed: q.removed }])), d.fields, d.tables);
    const tpl = { fields: OWN.cleanFields(d.fields) }; const doc = { date: '2026-12-28', from: '2026-07-01', to: '2026-12-31', data: {} };
    OWN.refresh(doc, tpl, { person: ANNA, settings: { profile: { city: 'Łódź' } }, workshops: [], marks: [] });
    const z = tpl.fields.find((f) => f.item); assert.strictEqual(z.item, '1)'); assert.strictEqual(tpl.fields.filter((f) => f.label === 'Uwagi').length, 1);
    doc.data[z.id] = { text: '- pokaz\n- cisza\n- przerwy', auto: false };
    const text = OWN.paragraphs(await DOCX.structure(OWN.fill(pkg, tpl, doc.data))).map((p) => p.text);
    assert.deepStrictEqual(text.slice(0, 8), ['KARTA: ANNA NOWAK', 'Uczestnik: Anna Nowak, ur. 2 lipca 1991 r.', 'Zalecenia:', '1) pokaz', '', '2) cisza', '', '3) przerwy']);
    assert.strictEqual(text[8], 'Uwagi: ......................\n..............................'); assert(/^Miejscowość: Łódź {4,}Data wizyty: \.{12}$/.test(text[9]), text[9]);
    assert(!/Kowalsk|1985|grupie/.test(JSON.stringify(tpl)), 'wzór pamięta formę, nie treść');
  });
  await t('Plik .txt: ten sam układ, ramki tabel i kodowanie; zawijanie w kolumnach', async () => {
    const name = 'karta-uklad.txt'; const { own, H, out, sample, template, E, store } = await make(name); const orig = fx(name).toString('utf8');
    assert(E.plain && E.exact && template.plain.box); assert.strictEqual(own.template({ templateId: template.id }).fields.filter((f) => f.type === 'check').length, 2);
    const same = (await own.render({ templateId: template.id, participantId: 'p2', data: sample }, 'txt')).buffer.toString('utf8'); assert.strictEqual(same, orig, 'te same dane = ten sam plik');
    const doc = own.create({ templateId: template.id, participantId: 'p2', date: '2026-12-28', from: '2026-07-01', to: '2026-12-31' }); const cele = by(template, 'REALIZACJA CELÓW');
    doc.data[cele.id] = { rows: [['', 'Samodzielne robienie zakupów z listą', 'wyjście', 'tak'], ['', 'b', '', ''], ['', 'c', '', ''], ['', 'd', '', '']] };
    const lines = (await own.render(doc, 'txt')).buffer.toString('utf8').split('\n'); const table = lines.slice(lines.indexOf('2. REALIZACJA CELÓW') + 1, lines.indexOf('3. MOCNE STRONY') - 1);
    assert(new Set(table.map((l) => l.length)).size === 1, 'ramka równa'); assert(table.every((l) => /^[+|].*[+|]$/.test(l))); assert.strictEqual(table.filter((l) => /^\| \d\./.test(l)).length, 4); assert(table.some((l) => /^\|     \| zakupów z listą/.test(l)));
    assert(lines.includes('| Imię i nazwisko            | Anna Nowak                                    |')); assert(lines.some((l) => /^Miejscowość: Kraków {17}Data: 28\.12\.2026/.test(l))); assert(!/Kowalsk|\{\{/.test(lines.join('\n')));
    const x = (await own.render(doc, 'docx')).buffer; assert.strictEqual((await DOCX.load(x)).paras.map(DOCX.paraText).join('\n').trimEnd(), lines.join('\n').trimEnd()); assert(/Courier New/.test(await xmlOf(x, 'word/styles.xml')));
    // ponowna edycja zapisanego wzoru nie rozjeżdża ramek
    const again = await H['own:open'](template.id); const p = flat(again.parts).paras.find((q) => q.text === '3. MOCNE STRONY'); p.segs = [{ t: '3. ZASOBY', n: p.text.length, edited: true }]; const saved = (await H['own:save'](payload(again))).template;
    assert.strictEqual(saved.fields.length, template.fields.length); assert.strictEqual((await own.render({ templateId: saved.id, participantId: 'p2', data: sample }, 'txt')).buffer.toString('utf8'), orig.replace('3. MOCNE STRONY', '3. ZASOBY'));
    await H['own:export'](saved.id); const file = Object.entries(out).find(([k]) => /\.txt$/.test(k)); assert(file && /\{\{Imię i nazwisko\}\}/.test(file[1].toString('utf8')));
    assert(!/Kowalsk/.test(fs.readFileSync(path.join(store.dir, 'szablony', saved.file)).toString('latin1')));
  });
  await t('Plik .txt: kodowanie Windows, końce wierszy i tabela bez kresek między wierszami', async () => {
    const cp = Buffer.from([0xaf, 0xf3, 0xb3, 0x77, 0x0d, 0x0a, 0x9c, 0x0d, 0x0a]); const d = PLAIN.decode(cp); assert.deepStrictEqual(d.lines, ['Żółw', 'ś']); assert.deepStrictEqual([d.meta.enc, d.meta.eol], ['cp1250', 'crlf']); assert(PLAIN.encode(d.lines, d.meta).equals(cp));
    const T = PLAIN.structure(['| Umiejętność | Ocena | Uwagi   |', '|-------------|-------|---------|', '| Komunikacja | 3     | mówi    |', '|             |       | zdaniem |', '| Samoobsługa | 4     |         |']).tables[0];
    assert.deepStrictEqual(T.rows.map((r) => r.map((c) => c.blocks[0].text)), [['Umiejętność', 'Ocena', 'Uwagi'], ['Komunikacja', '3', 'mówi zdaniem'], ['Samoobsługa', '4', '']]);
  });
  await t('Treść w układzie druku: plan grupy wypełnia tabelę według nagłówków kolumn, cele i efekty z planu', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shz-look-')); const store = seed(dir, 'gospodarstwo'); const group = store.list('participants').filter((p) => p.workshopId === 'gospodarstwo');
    const { own, template } = await make('plan-uklad.docx', store, group); assert.strictEqual(template.scope, 'group'); assert.strictEqual(by(template, 'Cele szczegółowe').source, 'plan.goals');
    const doc = own.create({ templateId: template.id, date: '2026-12-01', from: '2026-12-01', to: '2026-12-31', role: 'gospodarstwo' }); const f = template.fields.find((x) => x.type === 'table'); const rows = doc.data[f.id].rows; const bank = new Set(store.workshop('gospodarstwo').activities.map((a) => a.name));
    assert(rows.length > 10 && rows.every((r) => /^\d\d\.12$/.test(r[0]) && bank.has(r[1]) && r[2] && r[3] && !r[4]), JSON.stringify(rows[0])); assert(doc.data[by(template, 'Przewidywane efekty').id].text.split('\n').length > 3);
    const again = JSON.stringify(doc.data); own.refresh(doc); assert.strictEqual(JSON.stringify(doc.data), again, 'odświeżenie nie losuje od nowa');
    doc.data[f.id] = { rows: [['1', 'moje', '', '', '']], auto: false }; own.refresh(doc); assert.strictEqual(doc.data[f.id].rows[0][1], 'moje');
  });
  await t('Treść w układzie druku: cele uczestnika w tabeli, opis nie dłuższy niż miejsce we wzorze, agent zna formę', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shz-look-')); const store = seed(dir, 'gospodarstwo'); const { own, template } = await make('karta-uklad.docx', store); const p = store.list('participants').find((x) => x.workshopId === 'gospodarstwo');
    const doc = own.create({ templateId: template.id, participantId: p.id, date: '2026-12-28', from: '2026-07-01', to: '2026-12-31', role: 'gospodarstwo' }); const cele = doc.data[by(template, 'Realizacja celów').id].rows;
    assert.strictEqual(cele.length, 5); assert.deepStrictEqual(cele.slice(0, 2).map((r) => r[1]), p.iprGoals.map((g) => g.text)); assert(cele[0][2] && cele[0][3]);
    const opis = doc.data[by(template, 'Opis funkcjonowania').id].text; assert(opis.length > 50 && opis.split('\n').length <= 2, opis);
    const c = AF.collect({ ...doc, data: {} }, { template }); assert(/ok\. \d+ znaków, 2 akapity/.test(c.find((x) => x.label === 'Opis funkcjonowania').form)); assert(/5 wierszy/.test(c.find((x) => x.type === 'table').form));
    const k = by(template, 'Realizacja celów').id; AF.accept(doc, [{ key: k, rows: [['', 'x', 'y', 'z']] }]); assert.strictEqual(doc.data[k].rows.length, 5);
    assert.strictEqual(CONTENT.tableRows({ cols: [{ label: 'Kwota' }, { label: 'Telefon' }] }, { person: p, doc, settings: store.settings, workshops: store.workshops, marks: [] }), null);
  });
  await t('Podgląd i PDF bez LibreOffice: spacje w wierszu zostają, nagłówek i numer strony w marginesie', async () => {
    const pkg = await DOCX.load(await DOCX.build([{ k: 'p', text: 'Data:      podpis' }]));
    pkg.parts.push({ name: 'word/footer1.xml', tree: XML.parse('<w:ftr><w:p><w:r><w:t>Strona </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>7</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>') }); DOCX.index(pkg);
    const r = await DOCX.toHtml(pkg, { pages: true }); assert(/white-space:pre-wrap/.test(r.body) && r.body.includes('Data:      podpis')); assert(/class="pageNumber"/.test(r.foot) && !/>7</.test(r.foot) && !/Strona/.test(r.body)); assert(/Strona/.test((await DOCX.toHtml(pkg)).body));
  });
  await t('Starsze formaty: z LibreOffice pełny układ, bez niego – odtworzony i wyraźnie oznaczony', async () => {
    const run = async () => { const E = await app(fresh()).H['own:analyze']({ name: 'ocena-1.doc', data: fx('ocena-1.doc') }); return E; };
    const old = process.env.SHZ_OFFICE; process.env.SHZ_OFFICE = 'off'; try { const E = await run(); assert.strictEqual(E.exact, false); assert(E.fields.length > 10); } finally { if (old == null) delete process.env.SHZ_OFFICE; else process.env.SHZ_OFFICE = old; }
    if (OFFICE.available()) { const E = await run(); assert.strictEqual(E.exact, true); assert(E.fields.length > 10); }
  });
};

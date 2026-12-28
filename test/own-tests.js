'use strict';
// Testy odczytu dotychczasowych dokumentów i własnych szablonów (uruchamiane z run-tests.js).
// Wszystkie osoby i dokumenty w test/fixtures są zmyślone.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const READ = require('../src/main/readers');
const PEOPLE = require('../src/main/people');
const DOCX = require('../src/main/docx');
const OWN = require('../src/main/own');
const XML = require('../src/main/xml');
const imp = require('../src/main/import');
const SKEL = require('../src/main/skeleton');
const KIT = require('../src/main/kit');

const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n));
const read = async (n) => { const r = await READ.readDocument(n, fx(n)); return { ...r, rows: READ.rowsOf(r.blocks), text: READ.textOf(r.blocks) }; };
const people = (text, fileName = 'dokument.docx') => PEOPLE.extractPeople({ rows: READ.rowsOf(READ.readTxt(text)), text, fileName }).people;
const brief = (p) => [p.fields.name.value.lastName, p.fields.name.value.firstName, p.fields.birthDate.value, p.fields.degree.value, p.fields.kind.value.codes.join('+')].join('|');

async function template(name, others = []) {
  const r = await read(name);
  const pkg = await DOCX.load(r.kind === 'docx' ? fx(name) : await DOCX.build(r.blocks), { cleanUp: true });
  const p = PEOPLE.extractPeople({ rows: r.rows, text: r.text, fileName: name }).people[0]; const f = p.fields;
  const person = { ...f.name.value, birthDate: f.birthDate.value, pesel: p.pesel, address: p.address, degree: f.degree.value, codes: f.kind.value.codes };
  const samples = []; for (const o of others) samples.push((await read(o)).blocks.flatMap(function walk(b) { return b.k === 'p' ? [b.text] : b.rows.flatMap((row) => row.flatMap((c) => c.blocks.flatMap(walk))); }));
  const d = OWN.detect(await DOCX.structure(pkg), { person, others: samples });
  return { pkg, d, person, edits: Object.fromEntries(OWN.paragraphs(d.parts).map((q) => [q.i, q.removed ? { removed: true } : { segs: q.segs }])) };
}
const src = (d) => d.fields.map((f) => f.source).filter(Boolean);

module.exports = async function run(t) {
  await t('Odczyt plików: .docx i stary .doc dają ten sam tekst i tabele', async () => {
    const a = await read('ocena-1.docx'), b = await read('ocena-1.doc');
    assert.strictEqual(b.kind, 'doc');
    const body = (r) => r.text.split('\n').map((l) => l.trim()).filter((l) => l && !/^Warsztat Terapii/.test(l)); // nagłówek strony jest tylko w .docx
    assert.deepStrictEqual(body(b), body(a));
    assert(b.blocks.filter((x) => x.k === 't').length === 2);
  });
  await t('Odczyt plików: RTF i HTML z polskimi znakami i tabelą, uszkodzony plik daje czytelny błąd', async () => {
    const rtf = Buffer.from("{\\rtf1\\ansi\\ansicpg1250{\\fonttbl{\\f0 Arial;}}\\pard\\qc\\b Ocena\\b0\\par\\pard Imi\\'ea i nazwisko: \\u321?ukasz Zi\\'eaba\\par\\trowd\\intbl Data urodzenia\\cell 03.02.1991\\cell\\row\\pard koniec\\par}", 'latin1');
    const r = await READ.readDocument('a.rtf', rtf);
    assert.strictEqual(r.blocks[0].align, 'center'); assert(r.blocks[0].bold);
    assert.strictEqual(r.blocks[1].text, 'Imię i nazwisko: Łukasz Zięba');
    assert.deepStrictEqual(READ.rowsOf(r.blocks)[2].slice(), ['Data urodzenia', '03.02.1991']);
    const h = await READ.readDocument('a.html', Buffer.from('<html><body><p>Uczestnik:&nbsp;Anna Lis</p><table><tr><td>PESEL</td><td>x</td></tr></table></body></html>'));
    assert(h.blocks.some((b) => b.k === 't'));
    await assert.rejects(() => READ.readDocument('a.docx', Buffer.from('PK\u0003\u0004zepsute')), /uszkodzony|hasłem/);
    await assert.rejects(() => READ.readDocument('a.bin', Buffer.from([1, 0, 2, 0, 3])), /Nieobsługiwany/);
  });
  await t('Dane uczestnika z dokumentu: imię i nazwisko, data urodzenia, stopień, symbol', async () => {
    for (const f of ['ocena-1.docx', 'ocena-1.doc']) {
      const r = await read(f); const x = PEOPLE.extractPeople({ rows: r.rows, text: r.text, fileName: f });
      assert.strictEqual(x.type, 'ocena'); assert.strictEqual(brief(x.people[0]), 'Kowalski|Jan|1985-03-12|umiarkowany|01-U');
      assert(/intelektualna/.test(x.people[0].fields.kind.value.desc));
    }
    const orz = fs.readFileSync(path.join(__dirname, 'fixtures', 'orzeczenie-wtz.txt'), 'utf8');
    assert.strictEqual(brief(people(orz)[0]), 'Kowalski|Jan|1990-01-07|znaczny|01-U+12-C');
  });
  await t('Dane uczestnika: różne zapisy (odmiana, OCR, kratki, grupa inwalidzka, dwie osoby w tekście)', () => {
    const cases = [
      ['Opinia o funkcjonowaniu Pani Anny Nowakowskiej\nRozpoznanie: zespół Downa, niedosłuch.\nPsycholog: mgr Ewa Lis', 'Nowakowska|Anna|||01-U+03-L'],
      ['Nazwisko: KOWALCZYK\nImię: ZBIGNIEW\nImię ojca: Stefan\nur. dn. 3.V.1975 r.', 'Kowalczyk|Zbigniew|1975-05-03||'],
      ['Nazwisko i imię: Maria Wrona\nData i miejsce urodzenia: 14.02.1969, Nowy Targ\nZaliczona do II grupy inwalidzkiej', 'Wrona|Maria|1969-02-14|umiarkowany|'],
      ['Pan Tomasz Bąk urodzony 21-09-1998 posiada orzeczenie o umiarkowanym stopniu niepełnosprawności, niepełnosprawność intelektualna w stopniu znacznym', 'Bąk|Tomasz|1998-09-21|umiarkowany|01-U'],
      ['Uczestnik: Jan Nowak  Data urodzenia: 01.01.1980  Stopień: lekki\nTerapeuta: Anna Kot', 'Nowak|Jan|1980-01-01|lekki|'],
      ['Imie i nazwisko:  Lukasz  Zielinski\nData urodzenia:  17 . 06 . 1993\nStopien niepelnosprawnosci: Znaczny\nSymbol: O1-U', 'Zielinski|Łukasz|1993-06-17|znaczny|01-U'],
      ['Stopień niepełnosprawności: ☐ lekki ☒ umiarkowany ☐ znaczny\nImię i nazwisko: Katarzyna Zych', 'Zych|Katarzyna||umiarkowany|'],
      ['Zaświadczenie dla Pana Piotra Kowalskiego, ur. 02.02.1990', 'Kowalski|Piotr|1990-02-02||'],
      ['Stopień niepełnosprawności: lekki, umiarkowany, znaczny*\nImię i nazwisko: Adam Małysz-Kot', 'Małysz-Kot|Adam|||'],
      ['Pan Marek Wojciechowski, ur. 7 września 1982 r. w Tarnowie, z powodu schizofrenii', 'Wojciechowski|Marek|1982-09-07||02-P']
    ];
    for (const [text, want] of cases) assert.strictEqual(brief(people(text)[0]), want, text);
    assert.strictEqual(people('Protokół posiedzenia\nKierownik: Adam Nowicki\nPsycholog: Anna Zych').length, 0);
    assert(people('Zaświadczenie dla Pana Piotra Kowalskiego')[0].fields.name.conf < 0.7, 'odmienione nazwisko – do sprawdzenia');
  });
  await t('Wykaz uczestników: tabela ze stopniem i symbolem, import listy zapisuje orzeczenie', () => {
    const tb = { k: 't', rows: [['Lp.', 'Nazwisko i imię', 'Data urodzenia', 'Stopień niepełnosprawności', 'Symbol'], ['1', 'Zając Krystyna', '1.02.1979', 'znaczny', '02-P'], ['2', 'Lis Adam', '15.12.1990', 'umiarkowany', '05-R, 10-N']].map((r) => r.map((text) => ({ text }))) };
    const x = PEOPLE.extractPeople({ rows: READ.rowsOf([tb]), text: READ.textOf([tb]) });
    assert.deepStrictEqual(x.people.map(brief), ['Zając|Krystyna|1979-02-01|znaczny|02-P', 'Lis|Adam|1990-12-15|umiarkowany|05-R+10-N']);
    const p = imp.textToPeople('Nazwisko;Imię;Stopień niepełnosprawności;Symbol\nLis;Ola;umiarkowany;01-U')[0];
    assert.deepStrictEqual([p.disability.degree, p.disability.codes], ['umiarkowany', ['01-U']]);
  });
  await t('Łączenie plików tej samej osoby: braki się uzupełniają, sprzeczności są oznaczane, orzeczenie ma pierwszeństwo', () => {
    const mk = (file, type, text) => ({ file, type, person: people(text)[0] });
    const rows = PEOPLE.groupPeople([
      mk(1, 'ocena', 'Imię i nazwisko: Jan Kowalski\nStopień niepełnosprawności: umiarkowany'),
      mk(2, 'orzeczenie', 'Imię i nazwisko: Jan Kowalski\nData urodzenia: 12.03.1985\nStopień niepełnosprawności: znaczny'),
      mk(3, 'inny', 'Imię i nazwisko: Anna Nowak'),
      mk(4, 'ocena', 'Imię i nazwisko: Jan Kowalski\nStopień niepełnosprawności: umiarkowany')
    ], [{ id: 'p9', firstName: 'Anna', lastName: 'Nowak' }]);
    assert.strictEqual(rows.length, 2);
    assert.deepStrictEqual(rows[0].files, [1, 2, 4]);
    assert.strictEqual(rows[0].fields.birthDate.value, '1985-03-12');
    assert.strictEqual(rows[0].fields.degree.value, 'znaczny'); assert(rows[0].fields.degree.conf < 0.7 && /umiarkowany/.test(rows[0].fields.degree.note));
    assert.strictEqual(rows[1].existingId, 'p9');
  });
  await t('XML dokumentu Worda zapisuje się bez zmian, zamiana tekstu działa w poprzek fragmentów', async () => {
    const zip = await JSZip.loadAsync(fx('karta-word.docx')); const xml = await zip.file('word/document.xml').async('string');
    assert.strictEqual(XML.serialize(XML.parse(xml)), xml);
    const p = XML.parse('<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Jan Ko</w:t></w:r><w:r><w:t>wal</w:t></w:r><w:r><w:t>ski &amp; syn</w:t></w:r></w:p>').kids[0];
    DOCX.replaceRange(p, 4, 12, 'X<Y'); assert.strictEqual(DOCX.paraText(p), 'Jan X<Y & syn');
    assert(XML.serialize(p).includes('X&lt;Y'));
    DOCX.replaceRange(p, 0, 0, 'Pan '); assert.strictEqual(DOCX.paraText(p), 'Pan Jan X<Y & syn');
  });
  await t('Szablon z wypełnionego dokumentu: dane osoby, daty, opisy, kratki i tabela stają się polami', async () => {
    const { pkg, d, edits, person } = await template('ocena-1.docx');
    for (const s of ['person.fullName', 'person.birthDate', 'person.degree', 'person.codes', 'person.kind', 'person.workshop', 'doc.date', 'doc.from', 'doc.to', 'marks.areas', 'marks.recommendations', 'wtz.author']) assert(src(d).includes(s), s);
    assert.strictEqual(d.fields.filter((f) => f.type === 'check').length, 2);
    assert(d.fields.some((f) => f.label === 'Współpraca w grupie – Ocena'));
    OWN.apply(pkg, edits, d.fields, d.tables);
    assert.deepStrictEqual(OWN.leaks(pkg, person), []);
    const zip = await JSZip.loadAsync(await DOCX.save(pkg, { template: true }));
    for (const n of Object.keys(zip.files)) if (/\.(xml|rels)$/.test(n)) { const s = await zip.file(n).async('string'); assert(!/Kowalsk|12\.03\.1985|kanapki/.test(s), `dane osoby w ${n}`); }
  });
  await t('Drugi egzemplarz druku wskazuje, co jest stałe (nazwisko autora zostaje, opisy to pola)', async () => {
    const { d } = await template('ocena-1.docx', ['ocena-2.docx']);
    assert(!src(d).includes('wtz.author')); assert(src(d).includes('marks.areas') && src(d).includes('person.fullName'));
  });
  await t('Szablon z Worda: komentarze, śledzone zmiany i pola tekstowe nie przenoszą danych osoby', async () => {
    const { pkg, d, edits, person } = await template('karta-word.docx');
    assert.strictEqual(`${person.firstName} ${person.lastName}`, 'Zofia Bąk'); assert(d.fields.some((f) => f.inflected));
    OWN.apply(pkg, edits, d.fields, d.tables);
    const zip = await JSZip.loadAsync(await DOCX.save(pkg, { template: true }));
    assert(!zip.file('word/comments.xml'));
    for (const n of Object.keys(zip.files)) if (!zip.files[n].dir) assert(!/Zofi|Bąk/.test(await zip.file(n).async('string')), n);
    assert(OWN.leaks(await DOCX.load(await DOCX.build([{ k: 'p', text: 'Pani Zofia Bąk lubi gotować.' }])), person).length === 1, 'strażnik wykrywa nazwisko w stałym tekście');
  });
  await t('Wypełnianie szablonu: dane z karty, wieloliniowy opis, kratki, tabela z dowolną liczbą wierszy, puste kropki', async () => {
    const pkg = await DOCX.load(await DOCX.build([
      { k: 'p', text: 'KARTA CELÓW', align: 'center', bold: true }, { k: 'p', text: 'Uczestnik: {{Imię i nazwisko}}, do {{Stopień niepełnosprawności}} stopnia' }, { k: 'p', text: 'Uwagi: ..........' }, { k: 'p', text: 'Opis', bold: true }, { k: 'p', text: '{{Opis}}' }, { k: 'p', text: '☐ zgoda' },
      { k: 't', rows: [['Lp.', 'Cel', 'Termin'], ['1.', 'a', 'b'], ['2.', 'c', 'd']].map((r, i) => r.map((text) => ({ text, bold: !i }))) }
    ]));
    const d = OWN.detect(await DOCX.structure(pkg), {});
    const rep = d.fields.find((f) => f.type === 'table'); assert(rep && rep.cols[0].auto && d.tables.length === 1);
    d.fields.find((f) => f.source === 'person.degree').form = 'ego';
    OWN.apply(pkg, Object.fromEntries(OWN.paragraphs(d.parts).map((q) => [q.i, { segs: q.segs, removed: q.removed }])), d.fields, d.tables);
    const tpl = { fields: OWN.cleanFields(d.fields), tables: d.tables }; const doc = { date: '2026-12-28', from: '2026-07-01', to: '2026-12-31', role: '', data: {} };
    OWN.refresh(doc, tpl, { person: { firstName: 'Ewa', lastName: 'Lis', gender: 'k', disability: { degree: 'lekki', codes: [] } }, settings: { profile: {} }, workshops: [], marks: [], group: [] });
    const by = (l) => tpl.fields.find((f) => f.label === l);
    doc.data[by('Opis').id] = { text: 'pierwszy\ndrugi', auto: false }; doc.data[by('zgoda').id] = { on: true }; doc.data[rep.id] = { rows: [['', 'x', '1'], ['', 'y', '2'], ['', 'z', '3'], ['', '', '']] };
    const text = (await DOCX.structure(OWN.fill(pkg, tpl, doc.data)))[0].blocks; const flat = READ.textOf(text);
    assert(flat.includes('Uczestnik: Ewa Lis, do lekkiego stopnia')); assert(flat.includes('Uwagi: ..........')); assert(flat.includes('pierwszy\ndrugi')); assert(flat.includes('☒ zgoda'));
    assert(flat.includes('1.\tx\t1\n2.\ty\t2\n3.\tz\t3') && !/\n4\./.test(flat)); assert(!/\{\{/.test(flat));
    const html = await DOCX.toHtml(pkg); assert(/Ewa Lis/.test(html.body) && /<table/.test(html.body));
  });

  // ───────── zestaw dokumentów i jednolity wygląd ─────────
  const { WORKSHOPS } = require('../src/main/workshops-default'); const { DEFAULT_SETTINGS } = require('../src/main/store');
  const settings = () => { const s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)); s.profile = { name: 'Ewa Lis', title: 'terapeuta', city: 'Kraków', institution: 'Warsztat Terapii Zajęciowej „Promyk”\nul. Nowa 1' }; return s; };
  await t('Jednolity wygląd: własny dokument dostaje wspólny nagłówek i stopkę, a treść zostaje', async () => {
    for (const [name, role] of [['ocena-1.docx', 'gospodarstwo'], ['karta-word.docx', 'psycholog']]) {
      const before = (await read(name)).text; const pkg = await DOCX.load(fx(name), { cleanUp: true });
      await SKEL.applyPkg(pkg, SKEL.skeletonFor(settings(), WORKSHOPS, role, { title: 'Test' }));
      const buf = await DOCX.save(pkg); const zip = await JSZip.loadAsync(buf);
      const after = READ.textOf((await DOCX.structure(await DOCX.load(buf))).find((p) => p.part === 'body').blocks);
      for (const l of before.split('\n').map((x) => x.trim()).filter((x) => x && !/^Warsztat Terapii/.test(x))) assert(after.includes(l), `${name}: zniknęło „${l}”`);
      assert((await zip.file('word/headerShz.xml').async('string')).includes('Promyk')); assert(/NUMPAGES/.test(await zip.file('word/footerShz.xml').async('string')));
      const xml = await zip.file('word/document.xml').async('string'); assert.strictEqual((xml.match(/w:headerReference/g) || []).length, 1); assert(xml.includes('<w:titlePg/>'));
      const rels = await zip.file('word/_rels/document.xml.rels').async('string'); for (const m of rels.matchAll(/Target="((?:header|footer)[^"]*)"/g)) assert(zip.file('word/' + m[1]), m[1]);
      assert(new RegExp(role === 'psycholog' ? 'Psycholog' : 'Pracownia gospodarstwa domowego').test((await DOCX.toHtml(pkg)).body));
    }
    const off = settings(); off.template.skeleton = false; assert.strictEqual(SKEL.skeletonFor(off, WORKSHOPS, 'psycholog'), null);
  });
  await t('Jednolity wygląd: dopisek ze starego nagłówka druku („Załącznik nr 3”) nie ginie', async () => {
    const pkg = await DOCX.load(await DOCX.build([{ k: 'p', text: 'KARTA', align: 'center', bold: true }, { k: 'p', text: 'Treść' }]));
    pkg.parts.unshift({ name: 'word/header1.xml', tree: XML.parse('<w:hdr><w:p><w:r><w:t>Załącznik nr 3 do Regulaminu</w:t></w:r></w:p><w:p><w:r><w:t>Strona 1 z 2</w:t></w:r></w:p></w:hdr>') }); DOCX.index(pkg);
    await SKEL.applyPkg(pkg, SKEL.skeletonFor(settings(), WORKSHOPS, 'logopeda'));
    const body = READ.textOf((await DOCX.structure(await DOCX.load(await DOCX.save(pkg)))).find((p) => p.part === 'body').blocks);
    assert(body.includes('Załącznik nr 3 do Regulaminu') && !body.includes('Strona 1'));
  });
  await t('Zestaw: rola widzi swoje szablony, własny dokument terapeuty ma pierwszeństwo', () => {
    const own = [{ id: 's1', name: 'Moja ocena', role: 'gospodarstwo', scope: 'participant', replaces: 'half' }, { id: 's2', name: 'Karta BHP', role: 'gospodarstwo', scope: 'group', replaces: '' }, { id: 's3', name: 'Cudzy', role: 'psycholog', scope: 'participant', replaces: 'half' }];
    const c = KIT.catalog('gospodarstwo', own); const half = c.find((x) => x.id === 'half');
    assert.strictEqual(half.own, 's1'); assert(c.some((x) => x.id === 'own:s2') && !c.some((x) => /s3/.test(x.id) || x.id === 'tpl:psych-ocena'));
    assert(KIT.kitOf(DEFAULT_SETTINGS, 'gospodarstwo').items.every((id) => c.some((x) => x.id === id)));
    for (const x of c) { const p = KIT.periodOf(x, KIT.defaultDate(x, '2026-12-28')); assert(p.from <= p.to, x.id); }
    assert.deepStrictEqual(KIT.periodOf(half, '2026-12-28'), { from: '2026-07-01', to: '2026-12-31' });
  });
  await t('Zestaw: zmiany szablonu – tytuł, ukryty i nazwany rozdział, własny punkt przed podpisem, ciągła numeracja', () => {
    const b = (kind, text) => ({ kind, runs: [{ text }] }); const txt = (m) => m.blocks.map((x) => x.runs[0].text);
    const model = { blocks: [b('title', 'OCENA'), b('heading', '1. Cele'), b('body', 'a'), b('heading', '2. Opis'), b('body', 'b'), b('heading', '3. Wnioski'), b('body', 'c'), b('sign', '……')], format: {} };
    const out = KIT.applyCustom(model, { title: 'MOJA OCENA', sections: { opis: { hide: true }, wnioski: { label: 'Co dalej' } }, extra: [{ heading: 'Uwagi opiekuna', text: 'x' }] });
    assert.deepStrictEqual(txt(out), ['MOJA OCENA', '1. Cele', 'a', '2. Co dalej', 'c', '3. Uwagi opiekuna', 'x', '……']);
  });
  await t('Rubryka „Umiejętność – Ocena” w druku wypełnia się z dziennika, braki są wypisane', () => {
    const w = JSON.parse(JSON.stringify(WORKSHOPS)); const sk = w.find((x) => x.general).areas.flatMap((a) => a.skills).find((x) => x.name === 'Współpraca w grupie');
    const tpl = { fields: [{ id: 'f1', label: 'Współpraca w grupie – Ocena', type: 'text', source: '' }, { id: 'f2', label: 'Lot na Księżyc – Ocena', type: 'text', source: '' }, { id: 'f3', label: 'Współpraca w grupie – Uwagi', type: 'text', source: '' }] };
    const person = { id: 'p1', firstName: 'Jan', lastName: 'Kot', gender: 'm', birthDate: '1990-01-01', workshopId: 'gospodarstwo', disability: { degree: 'lekki', codes: [] } }; const doc = { type: 'own', date: '2026-12-28', from: '2026-07-01', to: '2026-12-31', role: 'gospodarstwo', data: {} };
    const marks = [{ participantId: 'p1', skillId: sk.id, date: '2026-10-01', level: 2 }, { participantId: 'p1', skillId: sk.id, date: '2026-12-01', level: 3 }, { participantId: 'p1', skillId: sk.id, date: '2027-01-05', level: 4 }];
    OWN.refresh(doc, tpl, { person, settings: settings(), workshops: w, marks, group: [] });
    assert.strictEqual(doc.data.f1.text, '3');
    assert.deepStrictEqual(KIT.missingFor(doc, { person, template: tpl, settings: settings(), workshops: w, marks }), ['Lot na Księżyc – Ocena']);
  });
};

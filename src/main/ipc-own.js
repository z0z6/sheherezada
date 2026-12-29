'use strict';
// IPC: szybkie wprowadzanie uczestników z dokumentów (intake:*) i własne szablony warsztatu (own:*).
// Pliki czytane są w procesie głównym, skany – w oknie (OCR); do okna wracają tylko rozpoznane bloki tekstu.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const READ = require('./readers');
const PEOPLE = require('./people');
const DOCX = require('./docx');
const OWN = require('./own');
const DOC = require('./documents');
const X = require('./text');
const { parsePeopleFile } = require('./import');
const SKEL = require('./skeleton');
const PLAIN = require('./plain');
const OFFICE = require('./office');
const AGENT = require('./ai/agent');

const MAX_FILE = 80 * 1024 * 1024;
const toBuffer = (d) => { const b = Buffer.isBuffer(d) ? d : ArrayBuffer.isView(d) ? Buffer.from(d.buffer, d.byteOffset, d.byteLength) : Buffer.from(d || []); if (b.length > MAX_FILE) throw new Error('Plik jest za duży (limit 80 MB).'); return b; };
const lookOf = (x) => (x === 'wspolny' ? 'wspolny' : 'druk');
const okBlocks = (list) => (Array.isArray(list) ? list : []).filter((b) => b && ((b.k === 'p' && typeof b.text === 'string') || (b.k === 't' && Array.isArray(b.rows)) || b.k === 'break'));

module.exports = function register({ handle, store, uid, dataDir, visibleTo, groupOf, exportFile, htmlToPdf, attachDocument, aiChain, others }) {
  const dir = path.join(dataDir, 'szablony');
  const fileOf = (tpl) => path.join(dir, path.basename(String(tpl.file || '')));
  const drafts = new Map(); // szkice szablonów – plik źródłowy tylko w pamięci, do zapisania szablonu
  const keepDraft = (d) => { if (drafts.size > 4) drafts.delete(drafts.keys().next().value); const token = crypto.randomBytes(12).toString('hex'); drafts.set(token, d); return token; };
  const draft = (token) => { const d = drafts.get(token); if (!d) throw new Error('Szkic szablonu wygasł – wczytaj dokument jeszcze raz.'); return d; };

  // ───────────── wprowadzanie uczestników z dokumentów ─────────────
  // { name, data } – plik z tekstem; { name, blocks, confidence } – strony odczytane przez OCR w oknie
  handle('intake:file', async ({ name, data, blocks, confidence }) => {
    const known = store.list('participants');
    if (!blocks && READ.isSheet(name)) {
      const people = await parsePeopleFile(toBuffer(data));
      const f = (value, ok, q) => ({ value, conf: ok ? 0.95 : 0, quote: q, note: '' });
      return { name, kind: 'lista', type: 'inny', list: true, text: '', people: people.map((p) => { const d = p.disability || {}; const q = `wiersz listy: ${p.lastName} ${p.firstName}`; return { gender: p.gender, pesel: p.pesel, address: p.address, disability: { ...DOC.emptyDisability(), ...d }, fields: { name: f({ firstName: p.firstName, lastName: p.lastName }, true, q), birthDate: f(p.birthDate, p.birthDate, q), degree: f(d.degree || '', d.degree, q), kind: f({ codes: d.codes || [], desc: d.notes || '' }, (d.codes || []).length, q) } }; }) };
    }
    let list = okBlocks(blocks), kind = 'skan', images = [];
    if (data) { const r = await READ.readDocument(name, toBuffer(data)); kind = r.kind; images = r.images; list = [...r.blocks, ...list]; }
    const text = READ.textOf(list);
    const r = PEOPLE.extractPeople({ rows: READ.rowsOf(list), text, fileName: name, known, confidence: confidence == null ? 1 : confidence < 55 ? 0.6 : confidence < 75 ? 0.85 : 1 });
    const p = r.people[0];
    // skan wklejony do Worda: za mało tekstu albo brak danych – okno odczyta obrazy
    const needImages = !blocks && images.length && (text.trim().length < 300 || !p || !p.fields.name.value.lastName);
    return { name, kind, type: r.type, list: r.people.length > 1, text, people: r.people, images: needImages ? images : [] };
  });
  handle('intake:group', (items) => PEOPLE.groupPeople(items || [], store.list('participants')));
  // rows: [{ existingId, overwrite, firstName, lastName, gender, birthDate, pesel, address, degree, codes, desc, workshopId, disability, files }]
  // docs: { [nr pliku]: { type, name, text, scans } } – dołączane do kart osób, których dotyczą
  handle('intake:save', ({ rows, docs }) => {
    if (!Array.isArray(rows) || !rows.length) throw new Error('Zaznacz co najmniej jedną osobę.');
    for (const r of rows) if (!String(r.firstName || '').trim() || !String(r.lastName || '').trim()) throw new Error('Uzupełnij imię i nazwisko w zaznaczonych wierszach.');
    let added = 0, updated = 0; const ids = [];
    for (const r of rows) {
      const list = (r.files || []).map((i) => (docs || {})[i]).filter(Boolean);
      const personal = { firstName: r.firstName, lastName: r.lastName, gender: r.gender, birthDate: r.birthDate, pesel: r.pesel, address: r.address, workshopId: r.workshopId };
      const disability = { ...DOC.emptyDisability(), ...(r.disability || {}), degree: r.degree || '', codes: r.codes || [], notes: r.desc || '' };
      let pid = r.existingId || null;
      if (pid) updated++; else added++;
      if (!list.length) list.push(null);
      for (const d of list) { const res = attachDocument({ participantId: pid, personal, disability, doc: d ? { type: DOC.DOC_TYPES[d.type] ? d.type : 'inny', name: d.name, date: d.date || '', text: d.text || '', anonText: null } : null, scans: d ? d.scans : [], overwrite: !!r.overwrite }); pid = res.participant.id; }
      ids.push(pid);
    }
    return { added, updated, ids };
  });

  // ───────────── własne szablony ─────────────
  const list = () => store.list('templates').filter((t) => !t.archived && visibleTo(t.role)).map((t) => ({ ...t, docs: store.list('assessments').filter((a) => a.type === 'own' && a.templateId === t.id).length }));
  const tplOf = (id) => { const t = store.get('templates', id); if (!t) throw new Error('Nie znaleziono szablonu – mógł zostać usunięty.'); return t; };
  const loadTpl = async (t) => { let buf; try { buf = fs.readFileSync(fileOf(t)); } catch (_) { throw new Error(`Brakuje pliku szablonu „${t.name}” w folderze danych (szablony).`); } return DOCX.load(buf); };
  const view = (r) => { const own = (bs) => bs.forEach((b) => { delete b.src; delete b.at; if (b.k === 't') b.rows.forEach((row) => row.forEach((c) => own(c.blocks))); }); r.parts.forEach((p) => own(p.blocks)); return { parts: r.parts, fields: r.fields, tables: r.tables }; };
  const linesOf = (pkg) => pkg.paras.map(DOCX.paraText); // szablon z pliku .txt: jeden akapit = jeden wiersz

  // Dokument użytkownika w postaci, z której powstaje wzór. exact = układ pochodzi wprost z pliku, a nie jest odtworzony z odczytanego tekstu.
  async function source({ name, data, blocks, landscape }) {
    if (!data) { const list = okBlocks(blocks); return { kind: 'skan', blocks: list, buffer: await DOCX.build(list, { landscape: !!landscape }), exact: false }; }
    const raw = toBuffer(data); const src = await READ.readDocument(name, raw);
    if (src.kind === 'docx') return { kind: 'docx', blocks: src.blocks, buffer: raw, exact: true };
    if (src.kind === 'txt') { const plain = PLAIN.decode(raw); return { kind: 'txt', blocks: PLAIN.structure(plain.lines).parts[0].blocks, plain, exact: true }; }
    if (['doc', 'odt', 'rtf'].includes(src.kind)) { const buffer = await OFFICE.convert(raw, src.kind, 'docx'); if (buffer) { try { return { kind: src.kind, blocks: (await READ.readDocument(`${name}.docx`, buffer)).blocks, buffer, exact: true }; } catch (_) { /* odczyt własny */ } } }
    return { kind: src.kind, blocks: src.blocks, buffer: await DOCX.build(src.blocks), exact: false };
  }

  handle('own:list', list);
  handle('own:get', tplOf);

  // Nowy szkic z dokumentu; others – inne egzemplarze tego samego druku (porównanie wskazuje, co się zmienia)
  handle('own:analyze', async ({ name, data, blocks, landscape, others }) => {
    const src = await source({ name, data, blocks, landscape });
    if (!src.blocks.some((b) => b.k === 't' || (b.text || '').trim())) throw new Error('W dokumencie nie ma tekstu. Jeśli to skan wklejony do Worda, zapisz go jako zdjęcie lub PDF i wczytaj ponownie.');
    const pkg = src.plain ? null : await DOCX.load(src.buffer, { cleanUp: true });
    const structure = src.plain ? PLAIN.structure(src.plain.lines).parts : await DOCX.structure(pkg);
    const text = READ.textOf(src.blocks);
    const found = PEOPLE.extractPeople({ rows: READ.rowsOf(src.blocks), text, fileName: name, known: store.list('participants') });
    let person = null;
    if (found.people.length === 1) {
      const p = found.people[0], f = p.fields;
      person = { ...(f.name.conf >= 0.4 ? f.name.value : {}), birthDate: f.birthDate.value, pesel: p.pesel, address: p.address, degree: f.degree.value, codes: f.kind.value.codes, disNumber: p.disability.number };
    }
    const samples = [];
    for (const o of others || []) { const r = o.data ? await READ.readDocument(o.name, toBuffer(o.data)) : { blocks: okBlocks(o.blocks) }; if (r.kind === 'txt') r.blocks = PLAIN.structure(PLAIN.decode(toBuffer(o.data)).lines).parts[0].blocks; const texts = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') { if (b.text.trim()) texts.push(b.text); } else if (b.k === 't') b.rows.forEach((row) => row.forEach((c) => (c.blocks ? walk(c.blocks) : texts.push(c.text || '')))); }); walk(r.blocks); samples.push(texts); }
    const r = OWN.detect(structure, { person, others: samples });
    const pictures = pkg ? (await DOCX.images(pkg, 1)).length : 0;
    const token = keepDraft({ ...(src.plain ? { plain: src.plain } : { buffer: await DOCX.save(pkg, { template: true }) }), person, templateId: '', scan: src.kind === 'skan' });
    const title = OWN.cleanLabel(titleOf(structure) || name.replace(/\.[^.]+$/, ''));
    // plan albo program pracy grupy: „Cele”, „Metody” i „Efekty” dotyczą zajęć, nie jednej osoby
    const personal = !!person || r.fields.some((f) => /^person\.(?!goals|adaptations|workshop)/.test(f.source));
    const scope = personal || (!/(^|\s)(plan|program|harmonogram|rozkład)/i.test(title) && r.fields.some((f) => /^(person|marks)\./.test(f.source))) ? 'participant' : 'group';
    if (scope === 'group') OWN.forGroup(r.fields);
    // osoba z dokumentu, jeśli jest w kartotece – jej wypełniony druk można zachować jako poprzedni dokument
    const key = person && person.lastName && PEOPLE.nameKey(person); const known = key ? store.list('participants').filter((p) => PEOPLE.nameKey(p) === key && (!p.birthDate || !person.birthDate || p.birthDate === person.birthDate)) : [];
    return { token, sampleOf: known.length === 1 ? { id: known[0].id, name: X.fullName(known[0]) } : null, name: title, kind: src.kind, exact: src.exact, plain: !!src.plain, scope, pictures, people: found.people.length, compared: samples.length, ...view(r) };
  });
  const titleOf = (structure) => { const body = structure.find((p) => p.part === 'body'); const ps = OWN.paragraphs([body]).filter((p) => p.text.trim() && !/^warsztat\w* terapii/i.test(p.text.trim())).slice(0, 8); const c = ps.find((p) => p.align === 'center' && p.text.length < 120 && (p.bold || p.text === p.text.toUpperCase())) || ps.find((p) => p.bold && p.text.length < 120); const t = c ? c.text.replace(/\s+/g, ' ').trim() : ''; return t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };

  handle('own:open', async (id) => {
    const t = tplOf(id);
    const pkg = await loadTpl(t);
    const token = keepDraft({ ...(t.plain ? { plain: { lines: linesOf(pkg), meta: t.plain } } : { buffer: fs.readFileSync(fileOf(t)) }), person: null, templateId: id });
    return { token, id, name: t.name, desc: t.desc, role: t.role, scope: t.scope, replaces: t.replaces || '', look: lookOf(t.look), exact: true, plain: !!t.plain, kind: t.plain ? 'txt' : 'docx', pictures: 0, people: 0, compared: 0, ...view(OWN.parseTemplate(t.plain ? PLAIN.structure(linesOf(pkg)).parts : await DOCX.structure(pkg), t)) };
  });

  const compose = async ({ token, edits, fields, tables }) => {
    const d = draft(token);
    const fs2 = OWN.cleanFields(fields);
    if (d.plain) return composePlain(d, edits || {}, fs2, tables || []);
    const pkg = await DOCX.load(d.buffer);
    // przy ponownej edycji tabele powtarzalne są już sprowadzone do jednego wiersza ze znacznikami
    const isNew = (t) => pkg.tables[t.t] && !DOCX.rowsOf(pkg.tables[t.t]).some((tr) => new RegExp(`\\{\\{${t.field}\\.\\d+\\}\\}`).test(DOCX.cellsOf(tr).map((c) => require('./xml').all(c, 'w:p').map(DOCX.paraText).join('')).join('')));
    const reps = (tables || []).filter((t) => fs2.some((f) => f.id === t.field && f.type === 'table'));
    // wiersz ze znacznikami {{f1.0}} w zapisanym szablonie zostaje nietknięty
    const own = Object.fromEntries(Object.entries(edits || {}).filter(([i]) => !(pkg.paras[Number(i)] && /\{\{f\d+\.\d+\}\}/.test(DOCX.paraText(pkg.paras[Number(i)])))));
    OWN.apply(pkg, own, fs2, reps.filter(isNew));
    // pola, które nie występują w dokumencie, odpadają
    const text = pkg.paras.map(DOCX.paraText).join('\n');
    const usedIds = new Set([...text.matchAll(/\{\{(f\d+)(?:\.\d+)?\}\}/g)].map((m) => m[1]));
    const kept = fs2.filter((f) => usedIds.has(f.id));
    const at = []; pkg.tables.forEach((tbl, i) => { const m = /\{\{(f\d+)\.\d+\}\}/.exec(DOCX.rowsOf(tbl).map((tr) => DOCX.cellsOf(tr).map((c) => require('./xml').all(c, 'w:p').map(DOCX.paraText).join('')).join('')).join('')); if (m) at.push({ t: i, field: m[1], header: 1 }); });
    const pos = (f) => text.indexOf(`{{${f.id}`);
    return { d, pkg, fields: kept.sort((a, b) => pos(a) - pos(b)), tables: at };
  };
  function composePlain(d, edits, fs2, reps) {
    const S = PLAIN.structure(d.plain.lines); const lines = PLAIN.template(d.plain.lines, S, edits, fs2, reps.filter((t) => fs2.some((f) => f.id === t.field && f.type === 'table')));
    const text = lines.join('\n'); const pos = (f) => text.search(new RegExp(`\\{\\{${f.id}[.}]`));
    const left = S.paras.map((p) => { const e = edits[p.i]; return !e ? p.text : e.removed ? '' : e.segs.map((s) => (s.f ? ' ' : s.t)).join(''); });
    const T = PLAIN.structure(lines).tables; const at = T.map((t) => ({ t: t.t, field: (/\{\{(f\d+)\.\d+\}\}/.exec(t.rows.flatMap((r) => r.map((c) => c.blocks[0].text)).join(' ')) || [])[1], header: 1 })).filter((x) => x.field);
    const inTable = new Set(at.map((x) => x.field));
    return { d, lines, left, fields: fs2.filter((f) => pos(f) >= 0 && (f.type === 'table') === inTable.has(f.id)).sort((a, b) => pos(a) - pos(b)), tables: at };
  }
  const plainFill = (lines, tpl, data) => PLAIN.fill(lines, tpl, { val: (f) => OWN.valueOf(f, data), rows: (f) => OWN.rowsFor(f, data), protoAt: OWN.protoAt });
  const plainPkg = async (lines, meta) => DOCX.load(await PLAIN.toDocx(lines, meta));
  handle('own:preview', async (payload) => {
    const { d, pkg, lines, fields } = await compose(payload);
    const sample = Object.fromEntries(fields.map((f) => [f.id, f.type === 'table' ? { rows: [f.cols.map((c) => `[${c.label}]`), f.cols.map((c) => `[${c.label}]`)] } : f.type === 'check' ? { on: false } : { text: f.blank ? '' : `[${f.label}]` }]));
    if (d.plain) return htmlPreview(await plainPkg(plainFill(lines, { fields, plain: d.plain.meta }, sample), d.plain.meta));
    OWN.fill(pkg, { fields }, sample);
    return htmlPreview(lookOf(payload.look) === 'wspolny' ? await SKEL.applyPkg(pkg, skel(payload.role || store.settings.role, payload.name)) : pkg);
  });
  // force = użytkownik potwierdził, że wskazane fragmenty mają zostać w szablonie
  handle('own:save', async (payload) => {
    const name = String(payload.name || '').trim();
    if (!name) throw new Error('Nadaj szablonowi nazwę.');
    const { d, pkg, lines, left, fields, tables } = await compose(payload); const people = store.list('participants');
    const leaks = d.plain ? OWN.leaksIn(left, d.person, people) : OWN.leaks(pkg, d.person, people);
    if (leaks.length && !payload.force) return { leaks };
    if (!fields.length) throw new Error('Szablon nie ma żadnego pola do wypełnienia. Kliknij w dokumencie tekst, który się zmienia.');
    const cur = d.templateId ? store.get('templates', d.templateId) : null;
    const id = cur ? cur.id : 's-' + uid();
    const file = `${id}-${Date.now().toString(36)}.docx`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, file), d.plain ? await PLAIN.toDocx(lines, d.plain.meta) : await DOCX.save(pkg, { template: true }), { mode: 0o600 });
    const old = cur && cur.file;
    const t = store.put('templates', { ...(cur || {}), id, name, desc: String(payload.desc || '').trim(), role: payload.role || '', scope: payload.scope === 'group' ? 'group' : 'participant', replaces: String(payload.replaces || ''), look: d.plain ? 'druk' : lookOf(payload.look), plain: d.plain ? d.plain.meta : undefined, fields, tables, file });
    // jedna pozycja zestawu = jeden własny dokument
    if (t.replaces) for (const o of store.list('templates')) if (o.id !== t.id && o.replaces === t.replaces && (o.role || '') === (t.role || '')) { o.replaces = ''; store.put('templates', o); }
    if (old && old !== file) { try { fs.unlinkSync(path.join(dir, path.basename(old))); } catch (_) { /* brak */ } }
    if (payload.sample) keepSample(t, payload.sample);
    drafts.delete(payload.token);
    return { template: t };
  });
  // Wypełniony druk, z którego powstał wzór, zapisany jako wcześniejszy dokument tej osoby: następny przejmie z niego
  // to, czego nie ma w karcie ani w dzienniku (z oznaczeniem „sprawdź”).
  function keepSample(t, { participantId, values }) {
    if (t.scope !== 'participant' || !store.get('participants', participantId) || !values) return;
    const data = {}; const date = (src) => { const f = t.fields.find((x) => x.source === src); return (f && values[f.id] && PEOPLE.anyDate(String(values[f.id].text || ''))) || ''; };
    for (const f of t.fields) { const v = values[f.id]; if (!v || (f.type === 'table') !== Array.isArray(v.rows)) continue; data[f.id] = f.type === 'check' ? { on: !!v.on } : f.type === 'table' ? { rows: v.rows.map((r) => f.cols.map((_, i) => String(r[i] || ''))) } : { text: String(v.text || ''), auto: false }; }
    const to = date('doc.to') || date('doc.date'); store.put('assessments', { id: uid(), type: 'own', templateId: t.id, participantId, groupIds: [], role: t.role || store.settings.role || '', date: date('doc.date') || to, from: date('doc.from') || to, to, data, notes: '', imported: true });
  }
  // Agent AI: nazwy i źródła pól, wskazówki, przeoczone miejsca i błędy odczytu skanu. Do modelu idzie tekst po pseudonimizacji;
  // gdy nie wiadomo, czyje dane są w dokumencie, tekst najpierw zatwierdza użytkownik (chyba że model działa na tym komputerze).
  handle('own:agent', async ({ token, name, paras, fields, confirmed }) => {
    const d = draft(token); const local = store.settings.ai.provider === 'local'; const person = d.person && d.person.lastName && { ...d.person, disability: d.person.disNumber ? { number: d.person.disNumber } : null }; const rest = others();
    const hide = (s) => DOC.pseudonymize(String(s || ''), person || {}, rest).text;
    const P = (paras || []).slice(0, 1500).map((p) => ({ i: Number(p.i), text: (p.segs || []).map((s) => (s.f ? AGENT.mark(s.f) : hide(s.t))).join('') })).filter((p) => p.text.trim());
    const F = OWN.cleanFields(fields).map((f) => ({ ...f, sample: hide((fields.find((x) => x.id === f.id) || {}).sample) }));
    const text = [...P.map((p) => p.text), ...F.map((f) => (f.sample ? `${f.label}: ${f.sample}` : ''))].filter(Boolean).join('\n');
    const leaks = DOC.findLeaks(text, person || {}, rest);
    if (leaks.length && !local) throw new Error(`Strażnik prywatności zatrzymał wysyłkę: w dokumencie zostały dane osobowe (${leaks.join(', ')}). Pola rozpoznane bez AI zostają – popraw je ręcznie.`);
    const chain = aiChain(store.list('participants'));
    if (!person && !d.templateId && !confirmed && !local) return { review: text };
    const r = await AGENT.refineTemplate(chain, { title: hide(name), paras: P, fields: F.filter((f) => f.type === 'text' || f.type === 'long'), sources: OWN.SOURCES, scan: !!d.scan });
    return { ...r, provider: chain.used.label };
  });
  handle('own:remove', (id) => {
    const t = tplOf(id);
    // dokumenty utworzone z szablonu nadal go potrzebują – wtedy szablon tylko znika z listy
    if (store.list('assessments').some((a) => a.type === 'own' && a.templateId === id)) { t.archived = true; store.put('templates', t); return true; }
    try { fs.unlinkSync(fileOf(t)); } catch (_) { /* brak */ }
    store.remove('templates', id);
    return true;
  });
  handle('own:export', async (id) => { const t = tplOf(id); const pkg = await loadTpl(t);
    if (t.plain) { const named = { ...t, plain: { ...t.plain, width: 0 }, fields: t.fields.map((f) => ({ ...f, item: '', gap: false })) }; return exportFile(`Szablon – ${X.safeFile(t.name)}`, 'txt', () => PLAIN.encode(PLAIN.fill(linesOf(pkg), named, { val: (f) => (f.type === 'check' ? DOCX.BOX_OFF : `{{${f.label}}}`), rows: (f) => [f.cols.map((c) => c.label)], protoAt: OWN.protoAt }), t.plain)); }
    return exportFile(`Szablon – ${X.safeFile(t.name)}`, 'docx', () => DOCX.save(OWN.readable(pkg, t))); });
  handle('own:replaces', (id, slot) => { const t = tplOf(id); t.replaces = String(slot || ''); return store.put('templates', t); });
  handle('own:look', (id, look) => { const t = tplOf(id); t.look = lookOf(look); return store.put('templates', t); });
  // sama zamiana na Word: skan, zdjęcie, PDF, .doc, .odt, .rtf, .txt → .docx w układzie wrzuconego pliku (look 'wspolny' – w wyglądzie warsztatu)
  handle('own:convert', async ({ name, data, blocks, landscape, look }) => {
    const src = await source({ name, data, blocks, landscape });
    if (!src.blocks.some((b) => b.k === 't' || (b.text || '').trim())) throw new Error('W dokumencie nie ma tekstu do odczytania.');
    const pkg = src.plain ? await plainPkg(src.plain.lines, src.plain.meta) : await DOCX.load(src.buffer);
    const title = String(name).replace(/\.[^.]+$/, '');
    if (look === 'wspolny' && !src.plain) await SKEL.applyPkg(pkg, skel(store.settings.role, title));
    return exportFile(X.safeFile(`${title} – Word`), 'docx', () => DOCX.save(pkg));
  });
  handle('own:cancel', (token) => drafts.delete(token));

  // ───────────── dokumenty z własnych szablonów ─────────────
  const ctxOf = (a) => ({ person: a.participantId ? store.get('participants', a.participantId) : null, group: (a.groupIds || []).map((id) => store.get('participants', id)).filter(Boolean), settings: store.settings, workshops: store.workshops, marks: store.data.marks, plans: store.list('plans') });
  async function htmlPreview(pkg) { const r = await DOCX.toHtml(pkg); return { html: r.body, format: { landscape: r.landscape, size: 11, marginCm: Math.min(2.5, parseFloat(r.page.margin) || 2), margin: r.page.margin }, fontCss: r.fontCss }; }
  const skel = (role, title) => SKEL.skeletonFor(store.settings, store.workshops, role, { title });
  // Własny druk zostaje taki, jaki dostarczył użytkownik. Wspólny wygląd warsztatu nakłada się tylko, gdy wybrano go dla tego wzoru
  // („jednolity” ze starszych wersji był ustawieniem domyślnym, nie wyborem – też oznacza wygląd oryginału).
  const plainLines = async (a, t) => plainFill(linesOf(await loadTpl(t)), t, a.data);
  const filled = async (a) => { const t = tplOf(a.templateId); if (t.plain) return plainPkg(await plainLines(a, t), t.plain); const pkg = OWN.fill(await loadTpl(t), t, a.data); return lookOf(t.look) === 'wspolny' ? SKEL.applyPkg(pkg, skel(a.role || store.settings.role, t.name)) : pkg; };
  // PDF: najwierniej składa go LibreOffice; gdy go nie ma – okno aplikacji z podglądu HTML
  async function pdf(pkg, title) {
    if (!pkg.skeleton) { const out = await OFFICE.convert(await DOCX.save(pkg), 'docx', 'pdf'); if (out) return out; }
    const r = await DOCX.toHtml(pkg, { pages: true }); return htmlToPdf(DOCX.htmlPage(r, title), pkg.skeleton ? SKEL.footerHtml(pkg.skeleton) : r.foot, r.head);
  }
  const buffer = async (a, format) => {
    if (format === 'txt') { const t = tplOf(a.templateId); if (!t.plain) throw new Error('Ten wzór powstał z dokumentu Word – zapisz go jako Word albo PDF.'); return PLAIN.encode(await plainLines(a, t), t.plain); }
    const pkg = await filled(a); return format === 'pdf' ? pdf(pkg, docTitle(a)) : DOCX.save(pkg);
  };
  const docTitle = (a) => { const t = store.get('templates', a.templateId); const p = a.participantId && store.get('participants', a.participantId); return [t ? t.name : 'Dokument', p ? X.fullName(p) : 'grupa', X.fmtDate(a.date, false)].filter(Boolean).join(' – '); };

  return {
    create({ templateId, participantId, date, from, to, role }) {
      const t = tplOf(templateId);
      if (t.scope === 'participant' && !store.get('participants', participantId)) throw new Error('Wybierz uczestnika.');
      const day = date || X.today(); const r = role || store.settings.role || '';
      const a = { id: uid(), type: 'own', templateId, participantId: t.scope === 'participant' ? participantId : null, groupIds: t.scope === 'group' ? groupOf(r, from || day, to || day).map((p) => p.id) : [], role: r, date: day, from: from || day, to: to || day, data: {}, notes: '' };
      OWN.refresh(a, t, ctxOf(a));
      // to, czego nie ma w karcie ani w ocenach, przechodzi z poprzedniego dokumentu tej osoby – z oznaczeniem „sprawdź”
      const prev = store.list('assessments').filter((x) => x.type === 'own' && x.templateId === templateId && (x.participantId || null) === a.participantId).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0];
      if (prev) for (const f of t.fields) { if ((a.data[f.id] || {}).mark) continue; const v = (prev.data || {})[f.id]; if (['text', 'long'].includes(f.type) && !f.source && v && String(v.text || '').trim()) a.data[f.id] = { text: v.text, auto: false, carried: true }; }
      return a;
    },
    refresh: (a) => OWN.refresh(a, tplOf(a.templateId), ctxOf(a)),
    template: (a) => store.get('templates', a.templateId),
    title: docTitle,
    preview: async (a) => htmlPreview(await filled(a)),
    render: async (a, format) => ({ name: docTitle(a), buffer: await buffer(a, format) }),
    export: (a, format) => exportFile(X.safeFile(docTitle(a)), format, () => buffer(a, format)),
    // pliki szablonów w zaszyfrowanym pliku z danymi (.shz)
    readFiles() { const out = {}; for (const t of store.list('templates')) { try { out[path.basename(t.file)] = fs.readFileSync(fileOf(t)).toString('base64'); } catch (_) { /* brak pliku */ } } return out; },
    writeFiles(files) { let n = 0; for (const [f, b64] of Object.entries(files || {})) { if (path.basename(f) !== f || !/^[\w-]+\.docx$/.test(f)) continue; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, f), Buffer.from(String(b64), 'base64'), { mode: 0o600 }); n++; } return n; }
  };
};

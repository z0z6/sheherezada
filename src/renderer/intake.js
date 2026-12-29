'use strict';
/* global UI, icon, api, state, render, go, field, errToast, fullName, fmtDate, plural, realWorkshops, roleId, myWsId, allDocs, Bulk, editParticipant, reloadData, OCR, Layout, codesToggles, openDocs, wsById */
// Dodawanie uczestników z dotychczasowych dokumentów: wrzucasz wiele plików naraz (Word, LibreOffice, PDF, skany,
// zdjęcia, listy z Excela), aplikacja odczytuje imię i nazwisko, datę urodzenia, rodzaj i stopień niepełnosprawności,
// łączy pliki tej samej osoby i pokazuje jedną tabelę do sprawdzenia. Wszystko na tym komputerze, bez AI.

const TEXT_EXT = /\.(docx|docm|dotx|doc|dot|odt|ott|rtf|txt|html?|xlsx|csv|tsv|xml|xls)$/i;
const SCAN_EXT = /\.(jpe?g|png|webp|bmp|gif|tiff?|pdf|heic)$/i;
const ANY_ACCEPT = '.docx,.docm,.dotx,.doc,.dot,.odt,.ott,.rtf,.txt,.html,.htm,.xlsx,.csv,.xml,image/*,application/pdf';
const isTextFile = (f) => TEXT_EXT.test(f.name);
const bytesOf = async (f) => new Uint8Array(await f.arrayBuffer());
const b64File = (im) => { const bin = atob(im.data); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new File([a], im.name, { type: im.mime }); };

// pliki z upuszczenia (także całe foldery)
async function filesFromDrop(dt) {
  const entries = [...(dt.items || [])].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return [...dt.files];
  const out = [];
  const walk = async (e, depth) => {
    if (out.length > 500 || depth > 6) return;
    if (e.isFile) { out.push(await new Promise((res, rej) => e.file(res, rej))); return; }
    const rd = e.createReader(); let part;
    do { part = await new Promise((res, rej) => rd.readEntries(res, rej)); for (const x of part) await walk(x, depth + 1); } while (part.length);
  };
  for (const e of entries) await walk(e, 0);
  return out;
}
function dropArea(el, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async (e) => { e.preventDefault(); el.classList.remove('over'); try { onFiles(await filesFromDrop(e.dataTransfer)); } catch (er) { errToast(er); } });
  return el;
}
function pickFiles(onFiles, attrs = {}) {
  const inp = UI.h('input', { type: 'file', accept: ANY_ACCEPT, multiple: true, style: { display: 'none' }, ...attrs });
  inp.addEventListener('change', () => { onFiles([...inp.files]); inp.remove(); });
  document.body.append(inp); inp.click();
}

const newIntake = () => ({ files: [], rows: null, running: false, workshopId: myWsId() });
function openIntake() { if (!state.intake) state.intake = newIntake(); return go('intake'); }

let intakeSeq = 0;
const intakeFileOf = (S, id) => S.files.find((x) => x.id === id);

async function intakeAdd(files) {
  const S = state.intake || (state.intake = newIntake());
  const list = files.filter((f) => !/^(~\$|\.)/.test(f.name) && (TEXT_EXT.test(f.name) || SCAN_EXT.test(f.name) || /^image\//.test(f.type)));
  const skipped = files.length - list.length;
  if (skipped) UI.toast(`Pominięto ${skipped} ${plural(skipped, 'plik', 'pliki', 'plików')} innego rodzaju.`, 'info', 4000);
  for (const f of list) if (!S.files.some((x) => x.name === f.name && x.size === f.size)) S.files.push({ id: ++intakeSeq, name: f.name, size: f.size, file: f, status: 'wait', msg: '', people: [], scans: [] });
  render();
  if (!S.running) await intakeRun(S);
}

// jeden plik: tekst czyta proces główny, skany i PDF-y – OCR w oknie; obrazy wklejone do Worda też przechodzą OCR
async function intakeRead(x, onProgress) {
  const scanned = async (files, base) => {
    const blocks = []; let conf = 0; const scans = [];
    for (const f of files) { const r = await Layout.readFile(f, { onProgress }); blocks.push(...r.blocks); conf += r.confidence; if (r.confidence < 99) for (const c of r.pages) if (scans.length < 20) scans.push(OCR.toJpeg(c, 1800, 0.82).split(',')[1]); }
    return { ...(await api.intakeFile({ name: x.name, ...(base || {}), blocks, confidence: conf / Math.max(1, files.length) })), scans };
  };
  if (!isTextFile(x.file)) return scanned([x.file]);
  const data = await bytesOf(x.file);
  const r = await api.intakeFile({ name: x.name, data });
  if (r.images && r.images.length) return scanned(r.images.map(b64File), { data });
  return { ...r, scans: [] };
}

async function intakeRun(S) {
  S.running = true;
  for (let x = S.files.find((f) => f.status === 'wait'); x; x = S.files.find((f) => f.status === 'wait')) {
    x.status = 'work'; intakeDraw();
    try {
      const r = await intakeRead(x, (p) => { x.progress = p; const b = document.querySelector(`[data-bar="${x.id}"]`); if (b) b.style.width = `${Math.round(p * 100)}%`; });
      Object.assign(x, { type: r.type, kind: r.kind, list: r.list, text: r.text, people: r.people, scans: r.scans, file: null });
      const named = r.people.filter((p) => p.fields.name.value.lastName).length;
      x.status = r.people.length ? 'ok' : 'empty';
      x.msg = !r.people.length ? 'nie znalazłam danych uczestnika' : r.list ? `lista: ${r.people.length} ${plural(r.people.length, 'osoba', 'osoby', 'osób')}` : named ? '' : 'brak nazwiska – wpisz je w tabeli';
    } catch (e) { x.status = 'error'; x.msg = e.message || String(e); }
    intakeDraw();
  }
  S.running = false;
  await intakeGroup(S);
}

async function intakeGroup(S) {
  const items = S.files.flatMap((x) => x.people.map((person) => ({ file: x.id, type: x.type, person })));
  try {
    const kept = new Map((S.rows || []).filter((r) => r.touched).map((r) => [r.files.join(), r])); // poprawione ręcznie wiersze zostają
    const rows = await api.intakeGroup(items);
    S.rows = rows.map((r) => {
      const old = kept.get(r.files.join()); if (old && S.rows.filter((q) => q.files.join() === r.files.join()).length === 1) return old;
      const f = r.fields;
      return { ...r, on: !!(f.name.value.lastName && f.name.value.firstName), overwrite: false, v: { firstName: f.name.value.firstName, lastName: f.name.value.lastName, birthDate: f.birthDate.value, degree: f.degree.value, codes: [...(f.kind.value.codes || [])], desc: f.kind.value.desc || '', gender: r.gender, workshopId: '' } };
    });
  } catch (e) { errToast(e); }
  intakeDraw();
}
const intakeDraw = () => { if (state.view === 'intake') { const c = document.getElementById('content'); const y = c.scrollTop; render(); c.scrollTop = y; } };

const KIND_LABEL = { docx: 'Word', doc: 'Word 97–2003', odt: 'LibreOffice', rtf: 'RTF', txt: 'tekst', html: 'HTML', lista: 'lista', skan: 'skan / PDF' };

function viewIntake() {
  const { h, iconEl, select, spinner } = UI;
  const S = state.intake || (state.intake = newIntake());
  const add = (fs) => intakeAdd(fs);
  const many = allDocs(); // pracownię wybiera tylko widok kierownika; terapeuta dodaje osoby do swojej
  const empty = !S.files.length;
  const dz = dropArea(h('div', { class: 'dropzone' + (empty ? '' : ' slim'), onclick: () => pickFiles(add) },
    empty ? h('div', { class: 'dz-ic', html: icon('upload', 30) }) : null,
    h('h2', null, empty ? 'Upuść tutaj dotychczasowe dokumenty uczestników' : 'Dorzuć kolejne pliki'),
    empty ? h('p', { class: 'muted' }, 'Wiele plików naraz albo cały folder: Word (.docx, .doc), LibreOffice, RTF, PDF, skany i zdjęcia, listy z Excela. Odczytam imię i nazwisko, datę urodzenia oraz rodzaj i stopień niepełnosprawności.') : null,
    h('div', { class: 'dz-actions' },
      h('button', { class: 'btn primary', onclick: (e) => { e.stopPropagation(); pickFiles(add); } }, iconEl('upload', 15), 'Wybierz pliki'),
      h('button', { class: 'btn', onclick: (e) => { e.stopPropagation(); pickFiles(add, { webkitdirectory: true }); } }, iconEl('folder', 15), 'Wybierz folder'))), add);

  // pliki na liście można usuwać po kilka (zaznaczone) – nic z nich nie jest jeszcze zapisane
  const fids = S.files.filter((x) => x.status !== 'work').map((x) => String(x.id));
  const dropFiles = async (ids) => { S.files = S.files.filter((x) => !ids.includes(String(x.id)) || x.status === 'work'); Bulk.clear('intake'); if (S.running) { intakeDraw(); return; } if (!S.files.length) { S.rows = null; intakeDraw(); return; } await intakeGroup(S); };
  const stat = (x, i) => h('div', { class: 'in-file st-' + x.status, title: x.msg || x.name },
    x.status === 'work' ? null : Bulk.box('intake', String(x.id), fids, x.name, intakeDraw),
    h('span', { class: 'in-ic' }, x.status === 'work' ? spinner(14) : iconEl(x.status === 'ok' ? 'checkCircle' : x.status === 'wait' ? 'clock' : x.status === 'empty' ? 'info' : 'warn', 15)),
    h('span', { class: 'in-name' }, x.name, x.msg ? h('small', null, x.msg) : x.kind ? h('small', null, `${KIND_LABEL[x.kind] || x.kind}${x.type && x.type !== 'inny' ? ' · ' + { orzeczenie: 'orzeczenie', ocena: 'arkusz ocen', ipr: 'IPR' }[x.type] : ''}`) : x.status === 'work' ? h('span', { class: 'progress' }, h('span', { 'data-bar': x.id, style: { width: `${Math.round((x.progress || 0) * 100)}%` } })) : null),
    h('button', { class: 'icon-btn', title: 'Usuń z listy', disabled: x.status === 'work', onclick: async () => { S.files.splice(i, 1); if (S.running) { intakeDraw(); return; } await intakeGroup(S); }, html: icon('x', 12) }));

  const rows = S.rows || [];
  const chosen = rows.filter((r) => r.on);
  const ws = [{ value: '', label: '— pracownia —' }, ...realWorkshops().map((w) => ({ value: w.id, label: w.short || w.name }))];
  const level = (f, val) => (!val || (Array.isArray(val) && !val.length) ? 'miss' : f && f.conf < 0.7 ? 'low' : 'ok');
  const tip = (f) => [f.note, f.quote ? `W dokumencie: „${f.quote}”` : ''].filter(Boolean).join('\n');
  const rowEl = (r, ri) => {
    const F = r.fields, V = r.v; const ex = r.existingId && state.participants.find((p) => p.id === r.existingId);
    const cell = (k, el) => { const f = F[k]; const val = k === 'kind' ? (V.codes.length ? V.codes : V.desc) : k === 'name' ? V.lastName : V[k]; el.classList.add('in-c', r.touched && r.touched[k] ? 'ok' : level(f, val)); if (tip(f)) el.title = tip(f); return el; };
    const touch = (k, el) => { (r.touched = r.touched || {})[k] = true; if (el) { el.classList.remove('low', 'miss'); el.classList.add('ok'); } };
    const inp = (k, key, attrs) => cell(key, h('input', { class: 'input', value: V[k] || '', ...attrs, oninput: (e) => { V[k] = e.target.value; touch(key, e.target); }, onchange: () => { if (key === 'name' && !r.on && V.firstName && V.lastName) { r.on = true; intakeDraw(); } } }));
    const notes = Object.entries(F).filter(([k, f]) => f.note && !(r.touched && r.touched[k])).map(([, f]) => f.note);
    return [h('tr', { class: r.on ? '' : 'off' },
      h('td', null, h('input', { type: 'checkbox', checked: r.on, title: 'Dodaj do kartoteki', onchange: (e) => { r.on = e.target.checked; intakeDraw(); } })),
      h('td', null, inp('firstName', 'name', { placeholder: 'imię' })), h('td', null, inp('lastName', 'name', { placeholder: 'nazwisko' })),
      h('td', null, inp('birthDate', 'birthDate', { type: 'date' })),
      h('td', null, cell('degree', select([{ value: '', label: '— stopień —' }, { value: 'lekki', label: 'lekki' }, { value: 'umiarkowany', label: 'umiarkowany' }, { value: 'znaczny', label: 'znaczny' }], V.degree, (v) => { V.degree = v; touch('degree'); intakeDraw(); }))),
      h('td', null, cell('kind', h('button', { class: 'input in-kind', onclick: () => intakeKindSheet(r, touch) }, V.codes.length ? V.codes.join(', ') : V.desc ? V.desc : '— rodzaj —'))),
      !many ? null : h('td', null, select(ws, V.workshopId || S.workshopId, (v) => { V.workshopId = v; })),
      h('td', { class: 'in-src' }, ex ? h('span', { class: 'chip blue', title: 'Ta osoba jest już w kartotece – puste pola zostaną uzupełnione, a dokumenty dołączone' }, 'w kartotece') : h('span', { class: 'chip green' }, 'nowa'),
        h('button', { class: 'btn plain sm', onclick: () => intakeDetails(S, r) }, iconEl('eye', 13), `${r.files.length} ${plural(r.files.length, 'plik', 'pliki', 'plików')}`))),
    notes.length ? h('tr', { class: 'in-note' }, h('td', null), h('td', { colspan: many ? 7 : 6 }, iconEl('warn', 12), ' ', [...new Set(notes)].join(' · '))) : null];
  };
  const table = rows.length ? h('div', { class: 'card', style: { overflow: 'auto', marginTop: '14px' } }, h('table', { class: 'tbl intake' },
    h('thead', null, h('tr', null, h('th', null, h('input', { type: 'checkbox', checked: chosen.length === rows.length, onchange: (e) => { rows.forEach((r) => { r.on = e.target.checked && !!(r.v.firstName && r.v.lastName); }); intakeDraw(); } })), ['Imię', 'Nazwisko', 'Data urodzenia', 'Stopień', 'Rodzaj niepełnosprawności', many && 'Pracownia', 'Źródło'].filter(Boolean).map((t) => h('th', null, t)))),
    h('tbody', null, rows.map(rowEl)))) : null;
  const done = S.files.filter((x) => !['wait', 'work'].includes(x.status)).length;

  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Dodaj uczestników z dokumentów'), h('div', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => editParticipant(null) }, iconEl('plus', 14), 'Dodaj ręcznie'),
      h('button', { class: 'btn', title: 'Pełny odczyt jednego dokumentu: poziomy umiejętności, cele IPR, analiza AI', onclick: () => openDocs('') }, iconEl('scan', 14), 'Jeden dokument – szczegółowo'),
      S.files.length ? h('button', { class: 'btn', disabled: S.running, onclick: () => { state.intake = newIntake(); render(); } }, 'Wyczyść') : null),
    h('div', { class: 'page' },
      dz,
      fids.length > 1 ? h('label', { class: 'in-all' }, Bulk.allBox('intake', fids, intakeDraw), 'Zaznacz wszystkie pliki') : null,
      S.files.length ? h('div', { class: 'in-files' }, S.files.map(stat)) : null,
      Bulk.bar('intake', fids, dropFiles, { inline: true, after: intakeDraw, verb: 'Zdejmij z listy' }),
      S.running ? h('p', { class: 'muted small' }, `Odczytano ${done} z ${S.files.length}. Rozpoznawanie skanów trwa kilka sekund na stronę; pliki nie opuszczają tego komputera.`) : null,
      table,
      rows.length ? h('p', { class: 'muted small in-legend' }, h('i', { class: 'low' }), 'sprawdź – odczyt niepewny (najedź, żeby zobaczyć fragment dokumentu)', h('i', { class: 'miss' }), 'nie znaleziono w dokumencie') : null,
      rows.length ? h('div', { class: 'action-bar' },
        !many ? h('div', { class: 'muted small', style: { flex: 1 } }, 'Powstaną karty uczestników, a dokumenty dołączą się do nich.') : field('Nowych uczestników bez wybranej pracowni przypisz do', select([{ value: '', label: '— bez przypisania —' }, ...realWorkshops().map((w) => ({ value: w.id, label: w.name }))], S.workshopId, (v) => { S.workshopId = v; intakeDraw(); }), { flex: 1, margin: 0 }),
        h('button', { class: 'btn primary lg', id: 'intake-save', disabled: S.running || !chosen.length, onclick: (e) => UI.busy(e.currentTarget, () => intakeSave(S), 'Zapisuję…') }, iconEl('check', 16), `Zapisz ${chosen.length} ${plural(chosen.length, 'osobę', 'osoby', 'osób')} w kartotece`)) : null,
      empty ? h('div', { class: 'grid grid-3', style: { marginTop: '18px' } },
        intakeStep('1', 'upload', 'Wrzuć pliki', 'Orzeczenia, IPR, oceny, opinie, wykazy – takie, jakie masz. Kilka dokumentów jednej osoby połączy się w jeden wiersz.'),
        intakeStep('2', 'eye', 'Sprawdź tabelę', 'Niepewne i brakujące dane są podświetlone. Przy każdej zobaczysz fragment dokumentu, z którego pochodzi.'),
        intakeStep('3', 'people', 'Zapisz w kartotece', 'Powstaną karty uczestników z orzeczeniem i dostosowaniami, a dokumenty dołączą się do kart.')) : null));
}
function intakeStep(n, ic, title, text) { const { h } = UI; return h('div', { class: 'card step-card' }, h('div', { class: 'step-n' }, n), h('div', { class: 'step-ic', html: icon(ic, 22) }), h('h3', null, title), h('p', { class: 'muted small' }, text)); }

function intakeKindSheet(r, touch) {
  const { h } = UI; const d = { codes: [...r.v.codes], desc: r.v.desc };
  UI.sheet({ title: 'Rodzaj niepełnosprawności', wide: true, subtitle: r.fields.kind.quote ? `W dokumencie: „${r.fields.kind.quote}”` : 'W dokumencie nie znalazłam symbolu ani rozpoznania.',
    body: h('div', null, field('Symbole przyczyny (najwyżej 3)', codesToggles(d, () => {})), field('Opis z dokumentu (opcjonalnie)', h('input', { class: 'input full', value: d.desc, oninput: (e) => { d.desc = e.target.value; } }))),
    actions: [{ label: 'Anuluj' }, { label: 'Gotowe', kind: 'primary', onClick: () => { r.v.codes = d.codes.slice(0, 3); r.v.desc = d.desc.trim(); touch('kind'); intakeDraw(); } }] });
}

function intakeDetails(S, r) {
  const { h, select } = UI; const F = r.fields;
  const line = (label, f, val) => h('tr', null, h('td', null, h('b', null, label)), h('td', null, val || h('span', { class: 'muted' }, 'brak')), h('td', { class: 'muted small' }, f.quote ? `„${f.quote}”` : '—', f.note ? h('div', { class: 'in-warn' }, f.note) : null));
  let link = r.existingId || '', over = !!r.overwrite;
  UI.sheet({ title: [r.v.firstName, r.v.lastName].filter(Boolean).join(' ') || 'Osoba bez nazwiska', wide: true, subtitle: 'Skąd pochodzą odczytane dane',
    body: h('div', null,
      h('table', { class: 'tbl' }, h('tbody', null, line('Imię i nazwisko', F.name, `${F.name.value.firstName} ${F.name.value.lastName}`.trim()), line('Data urodzenia', F.birthDate, F.birthDate.value && fmtDate(F.birthDate.value)), line('Stopień', F.degree, F.degree.value), line('Rodzaj', F.kind, [(F.kind.value.codes || []).join(', '), F.kind.value.desc].filter(Boolean).join(' – ')), r.pesel ? line('PESEL', { quote: '' }, r.pesel) : null)),
      F.name.others && F.name.others.length ? h('p', { class: 'muted small' }, `W dokumencie są też: ${F.name.others.join(', ')}.`) : null,
      h('div', { class: 'form-grid two', style: { marginTop: '12px' } },
        field('Zapisz jako', select([{ value: '', label: '＋ nowa osoba' }, ...state.participants.map((p) => ({ value: p.id, label: `${p.lastName} ${p.firstName}` }))], link, (v) => { link = v; }, { style: 'width:100%' })),
        field('Gdy osoba jest w kartotece', select([{ value: '', label: 'uzupełnij tylko puste pola' }, { value: '1', label: 'nadpisz dane z karty' }], over ? '1' : '', (v) => { over = !!v; }, { style: 'width:100%' }))),
      r.files.map((id) => intakeFileOf(S, id)).filter(Boolean).map((x) => h('details', { class: 'raw' }, h('summary', null, x.name), (x.scans || []).slice(0, 3).map((b) => h('img', { class: 'in-scan', src: `data:image/jpeg;base64,${b}`, alt: '' })), h('pre', { class: 'mono-sm' }, x.text || '(lista osób)')))),
    actions: [{ label: 'Anuluj' }, { label: 'Gotowe', kind: 'primary', onClick: () => { r.existingId = link; r.overwrite = over; (r.touched = r.touched || {}).link = true; intakeDraw(); } }] });
}

async function intakeSave(S) {
  const rows = (S.rows || []).filter((r) => r.on);
  try {
    // wykazy z danymi wielu osób nie są dołączane do kart
    const docs = {};
    S.files.forEach((x) => { if (!x.list && x.people.length) docs[x.id] = { type: x.type, name: x.name, text: x.text, scans: x.scans }; });
    const r = await api.intakeSave({ docs, rows: rows.map((q) => ({ existingId: q.existingId || null, overwrite: q.overwrite, pesel: q.pesel, address: q.address, disability: q.disability, files: q.files, firstName: q.v.firstName.trim(), lastName: q.v.lastName.trim(), gender: q.touched && q.touched.name && !q.pesel ? (/a$/i.test(q.v.firstName.trim()) && !/^(kuba|barnaba|kosma)$/i.test(q.v.firstName.trim()) ? 'k' : 'm') : q.gender, birthDate: q.v.birthDate, degree: q.v.degree, codes: q.v.codes, desc: q.v.desc, workshopId: q.v.workshopId || S.workshopId })) });
    UI.toast(`Dodano: ${r.added}, uzupełniono: ${r.updated}`, 'success', 5000);
    state.intake = null; await reloadData(); go(window.Shell.inSetup() ? 'intake' : 'participants');
  } catch (e) { errToast(e); }
}

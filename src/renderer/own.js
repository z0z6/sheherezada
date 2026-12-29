'use strict';
/* global aiReady, aiOn, needAi, agentRun, agentSwitch, agentBtn, agentStart, UI, icon, api, state, render, go, field, errToast, fullName, fmtDate, plural, roleId, roleWs, wsShort, wsById, groupOf, todayIso, isoDate, parseIso, reloadData, autoGrow, touchAssess, saveAssessSoon, showAssess, previewAssess, exportAssess, exportedToast, rerenderKeep, keepScroll, allDocs, Layout, dropArea, pickFiles, isTextFile, bytesOf */
// Moje szablony: z dotychczasowego dokumentu warsztatu (Word, skan, zdjęcie, PDF) powstaje szablon z polami.
// 1) ownNew – wczytanie dokumentu (i opcjonalnie drugiego egzemplarza do porównania),
// 2) ownEdit – poprawianie pól wprost na podglądzie dokumentu (układ zostaje taki, jak we wrzuconym pliku),
// 3) ownDoc – wypełnianie: dane z karty uczestnika, ustawień i dziennika ocen wpisują się same.

const ownNewState = (slot) => ({ main: null, others: [], busy: null, slot: slot || null, agent: aiReady() });
// slot – pozycja zestawu, którą ma zastąpić dokument terapeuty (bez niej: dodatkowy dokument)
function openOwnNew(slot) { state.ownNew = ownNewState(slot && slot.id ? slot : null); return go('ownNew'); }
const ownBack = () => (state.ownNew && state.ownNew.slot && state.ownNew.slot.flow ? window.Shell.goHome() : go('kit'));

// plik → { name, data } albo { name, blocks } (skan po OCR; nieczytelne odręczne wpisy zamieniają się w kropki)
async function ownRead(f, onProgress) {
  if (isTextFile(f)) return { name: f.name, data: await bytesOf(f) };
  const r = await Layout.readFile(f, { onProgress, blankLow: true });
  if (!r.blocks.length) throw new Error(`${f.name}: nie widzę tekstu na obrazie. Zrób wyraźniejsze zdjęcie – całą kartkę, z góry, przy dobrym świetle.`);
  return { name: f.name, blocks: r.blocks, landscape: r.landscape, confidence: r.confidence };
}

function viewOwnNew() {
  const { h, iconEl, spinner } = UI;
  const S = state.ownNew || (state.ownNew = ownNewState());
  const ok = (f) => { if (/\.(xlsx|xls|csv)$/i.test(f.name)) { UI.toast('Arkusza Excela nie zamienię na szablon – zapisz go jako PDF albo Word.', 'error', 6000); return false; } return true; };
  const zone = (title, text, files, onFiles, multiple, ic) => dropArea(h('div', { class: 'dropzone own-zone' + (files.length ? ' has' : ''), onclick: () => pickFiles((fs) => onFiles(fs.filter(ok)), { multiple }) },
    h('div', { class: 'dz-ic', html: icon(files.length ? 'check' : ic, 28) }), h('h2', null, title), h('p', { class: 'muted' }, text),
    files.map((f, i) => h('div', { class: 'own-file' }, iconEl('doc', 14), h('span', null, f.name), h('button', { class: 'icon-btn', title: 'Usuń', onclick: (e) => { e.stopPropagation(); files.splice(i, 1); if (files === S.others) S.others = files; else S.main = null; render(); }, html: icon('x', 12) })))), (fs) => onFiles(fs.filter(ok)));
  const run = async () => {
    S.busy = 'Czytam dokument…'; render();
    try {
      const tick = (p) => { const b = document.getElementById('own-bar'); if (b) b.style.width = `${Math.round(p * 100)}%`; };
      const main = await ownRead(S.main, tick); const others = [];
      for (const f of S.others) { S.busy = `Porównuję z: ${f.name}`; render(); others.push(await ownRead(f, tick)); }
      const r = await api.ownAnalyze({ ...main, others });
      const useAgent = S.agent && aiReady();
      openOwnEdit({ ...r, flow: S.slot && S.slot.flow, agentAfter: useAgent, name: S.slot ? S.slot.title : r.name, scope: S.slot ? S.slot.scope : r.scope, role: roleId(), desc: '', replaces: S.slot ? S.slot.id : '', look: 'druk', confidence: main.confidence });
      if (useAgent) await ownAgent(state.ownEdit);
    } catch (e) { errToast(e); S.busy = null; render(); }
  };
  // sama zamiana pliku na Word (bez robienia szablonu)
  const convert = async () => {
    S.busy = 'Zamieniam na Word…'; render();
    try { exportedToast(await api.ownConvert(await ownRead(S.main, (p) => { const b = document.getElementById('own-bar'); if (b) b.style.width = `${Math.round(p * 100)}%`; })), 'docx'); } catch (e) { errToast(e); }
    S.busy = null; render();
  };
  return h('div', null,
    h('div', { class: 'toolbar' }, h('button', { class: 'icon-btn', title: 'Wróć do moich dokumentów', onclick: ownBack, html: icon('chevronL', 18) }), h('h1', null, S.slot ? `Mój wzór: ${S.slot.title}` : 'Mój wzór dokumentu')),
    h('div', { class: 'page editor' },
      S.busy ? h('div', { class: 'card card-pad', style: { display: 'flex', gap: '12px', alignItems: 'center' } }, spinner(20), h('div', { style: { flex: 1 } }, h('b', null, S.busy), h('div', { class: 'muted small' }, 'Odczyt działa na tym komputerze – dokument nie jest nigdzie wysyłany.'), h('div', { class: 'progress' }, h('div', { id: 'own-bar', style: { width: '0%' } })))) : [
        h('div', { class: 'own-zones' },
          zone('1. Wrzuć dokument obowiązujący w Twoim WTZ', 'Word (.docx, .doc), LibreOffice, RTF, plik tekstowy (.txt), PDF, skan albo zdjęcie. Może być wypełniony – dane osoby zamienią się na pola.', S.main ? [S.main] : [], (fs) => { if (fs[0]) { S.main = fs[0]; if (fs.length > 1) S.others.push(...fs.slice(1, 4)); render(); } }, true, 'doc'),
          zone('2. Drugi taki sam druk (opcjonalnie)', 'Ten sam dokument innej osoby. Porównanie pokaże dokładnie, co jest stałe, a co się zmienia.', S.others, (fs) => { S.others = [...S.others, ...fs].slice(0, 4); render(); }, true, 'copy')),
        agentSwitch(S.agent, (v) => { S.agent = v; }, 'Agent AI rozpozna pola, poprawi ich nazwy i podpowie, skąd brać dane. Dostaje tekst bez nazwisk, dat urodzenia, PESEL-u i adresów.', 'Pola rozpozna sama Sheherezada, bez AI. Agent AI może jej pomóc.'),
        h('div', { class: 'action-bar' }, h('div', { class: 'muted small', style: { flex: 1 } }, iconEl('info', 13), ' Nowe dokumenty będą wyglądać jak ten plik: te same tabele, układ strony i czcionki – zmieni się tylko treść. Dokładnie tak działa Word (.docx) i plik tekstowy (.txt). Ze skanu, zdjęcia i PDF-a odtwarzam tekst, tabele i miejsca do wpisania.'),
          h('button', { class: 'btn lg', id: 'own-convert', disabled: !S.main, title: 'Tylko zamień ten plik na dokument Word, bez robienia wzoru', onclick: convert }, iconEl('doc', 16), 'Tylko zamień na Word'),
          h('button', { class: 'btn primary lg', id: 'own-run', disabled: !S.main, onclick: run }, iconEl('wand', 16), 'Odwzoruj dokument'))]));
}

// ───────── edytor szablonu ─────────
function openOwnEdit(r) { state.ownEdit = { ...r, sel: null, leaks: {}, dirty: true }; state.ownNew = null; state.view = 'ownEdit'; render(); document.getElementById('content').scrollTop = 0; }
async function editOwn(id) { try { openOwnEdit(await api.ownOpen(id)); } catch (e) { errToast(e); } }

const TYPE_LABEL = { text: 'krótki tekst', long: 'dłuższy opis', check: 'kratka', table: 'wiersze tabeli' };
const ownParas = (E) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') out.push(b); else b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); }); E.parts.forEach((p) => walk(p.blocks)); return out; };
const ownTables = (E) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 't') { out.push(b); b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); } }); E.parts.forEach((p) => walk(p.blocks)); return out; };
const ownField = (E, id) => E.fields.find((f) => f.id === id);
function ownAddField(E, o) { const n = Math.max(0, ...E.fields.map((f) => Number(f.id.slice(1)) || 0)) + 1; const f = { id: 'f' + n, label: 'Pole', type: 'text', source: '', ...o }; E.fields.push(f); return f; }
// sąsiednie fragmenty stałego tekstu łączą się w jeden
function ownMerge(p) { const out = []; for (const s of p.segs) { const l = out[out.length - 1]; if (l && l.f == null && s.f == null && !l.edited && !s.edited) { l.t += s.t; l.n += s.n; } else if (s.f != null || s.n || s.t) out.push(s); } p.segs = out; }
function ownPrune(E) { const used = new Set(ownParas(E).flatMap((p) => p.segs.map((s) => s.f).filter(Boolean))); ownTables(E).forEach((t) => t.repeat && used.add(t.repeat)); E.fields = E.fields.filter((f) => used.has(f.id)); if (E.sel && !used.has(E.sel)) E.sel = null; }
// pole → stały tekst (z powrotem tekst z dokumentu)
function ownUnfield(E, id) {
  for (const p of ownParas(E)) { if (!p.segs.some((s) => s.f === id)) continue; p.segs = p.segs.map((s) => (s.f === id ? { t: s.o || '', n: s.n, edited: !s.o && s.n > 0 } : s)); p.removed = false; ownMerge(p); }
  for (const p of ownParas(E)) if (p.gapOf === id) { p.removed = false; delete p.gapOf; } // puste wiersze między akapitami opisu
  ownPrune(E);
}
const ownNoNumber = (t) => t.replace(/^(?:[\s•*–—-]+|\(?(?:[IVX]{1,4}|\d{1,2}|[a-z])[.)]\s*)+(?=\S)/u, '').replace(/[:.\s]+$/, '').trim();
// podpowiedź nazwy pola: najbliższy wcześniejszy akapit ze stałym tekstem (etykieta albo nagłówek)
const paraHint = (E, p) => { const all = ownParas(E); for (let i = all.indexOf(p) - 1; i >= 0; i--) { if (all[i].segs.some((s) => s.f)) continue; const t = all[i].segs.map((s) => s.t || '').join('').trim(); if (t) return ownNoNumber(t).slice(0, 60); } return 'Pole'; };

function viewOwnEdit() {
  const { h, iconEl, segmented, select } = UI;
  const E = state.ownEdit;
  const redraw = () => keepScroll(render);
  const change = (fn) => { fn(); redraw(); };
  const pick = (id) => { E.sel = E.sel === id ? null : id; redraw(); };

  // ── dokument ──
  const segEl = (p, s, si) => {
    if (s.f) { const f = ownField(E, s.f) || { label: '?' }; return h('span', { class: `fchip t-${f.type}${E.sel === s.f ? ' on' : ''}${f.source ? ' auto' : ''}`, 'data-field': s.f, title: `${TYPE_LABEL[f.type] || ''}${f.source ? ' · wypełnia się samo' : ' · do wpisania'}${s.o ? `\nW dokumencie było: ${s.o.slice(0, 200)}` : ''}`, onclick: (e) => { e.stopPropagation(); pick(s.f); } }, f.type === 'check' ? '☐' : f.label); }
    return h('span', { 'data-p': p.i, 'data-s': si }, s.t);
  };
  const act = (title, ic, fn) => h('button', { class: 'pa', title, onclick: (e) => { e.stopPropagation(); fn(); }, html: icon(ic, 12) });
  const paraEl = (p, inRepeat) => {
    if (p.removed) return null;
    const text = p.segs.map((s) => s.t || '').join('');
    const whole = p.segs.length === 1 && p.segs[0].f;
    return h('div', { class: `op${p.align ? ' a-' + p.align : ''}${p.bold ? ' b' : ''}${E.leaks[p.i] ? ' leak' : ''}${!p.segs.length ? ' blank' : ''}`, style: { fontSize: `${Math.min(16, p.size)}pt`, color: p.color || '', fontFamily: p.font ? `'${p.font.replace(/[^\p{L}\d \-]/gu, '')}', 'Liberation Serif', serif` : '' }, title: E.leaks[p.i] ? `Dane osobowe: ${E.leaks[p.i].join(', ')}` : null },
      p.segs.length ? p.segs.map((s, i) => segEl(p, s, i)) : '\u00a0',
      inRepeat ? null : h('span', { class: 'pacts' },
        !whole ? act('Cały akapit jako pole', 'pen', () => change(() => { const n = p.segs.reduce((a, s) => a + s.n, 0); const o = p.segs.map((s) => s.t || s.o || '').join(''); const f = ownAddField(E, { label: paraHint(E, p), type: o.length > 60 || !o ? 'long' : 'text' }); p.segs = [{ f: f.id, n, o }]; ownPrune(E); E.sel = f.id; })) : null,
        text ? act('Popraw stały tekst', 'quill', () => ownTextSheet(E, p, redraw)) : null,
        act('Usuń z szablonu', 'trash', () => change(() => { p.removed = true; p.segs = [{ t: '', n: p.segs.reduce((a, s) => a + s.n, 0), edited: true }]; ownPrune(E); }))));
  };
  const blockEl = (b, inRepeat) => {
    if (b.k === 'p') return paraEl(b, inRepeat);
    const simple = b.rows.length >= 2 && b.rows.every((r) => r.length === b.rows[0].length && r.every((c) => c.span === 1 && !c.merged)) && b.rows[0].length >= 2;
    const rep = !!b.repeat; const rows = rep ? b.rows.slice(0, 1) : b.rows;
    const saved = rep && b.saved; // w zapisanym szablonie wiersze mają już znaczniki
    return h('div', { class: 'ot-wrap' },
      simple && !saved ? h('div', { class: 'ot-bar' }, 'Wiersze tabeli: ', segmented([{ value: 'form', label: 'stałe, jak w druku' }, { value: 'rep', label: 'dowolna liczba' }], rep ? 'rep' : 'form', (v) => change(() => ownRepeat(E, b, v === 'rep')))) : null,
      h('table', { class: 'ot' }, h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => (c.merged ? h('td', { class: 'merged' }) : h('td', { colspan: c.span > 1 ? c.span : null, style: c.fill ? { background: `#${c.fill}` } : null }, c.blocks.map((x) => blockEl(x, inRepeat))))))),
        rep ? h('tr', { class: 'ot-rep' + (E.sel === b.repeat ? ' on' : ''), onclick: () => pick(b.repeat) }, b.rows[0].map((c, i) => h('td', null, h('span', { class: 'fchip t-table' }, ((ownField(E, b.repeat) || {}).cols || [])[i] && ownField(E, b.repeat).cols[i].auto ? '1., 2., …' : 'wpis')))) : null)));
  };
  const paper = h('div', { class: 'own-paper' + (E.plain ? ' mono' : ''), onmouseup: () => setTimeout(() => ownSelection(E, redraw), 0) },
    E.parts.map((part) => h('div', { class: 'opart ' + part.part }, part.part !== 'body' ? h('div', { class: 'opart-l' }, part.part === 'header' ? 'nagłówek strony' : 'stopka strony') : null, part.blocks.map((b) => blockEl(b)))));

  // ── pola ──
  const srcSelect = (f) => { const groups = [...new Set(state.info.ownSources.map((s) => s.group))]; const el = h('select', { class: 'input full', onchange: (e) => { f.source = e.target.value; if (/^(marks|person\.(goals|adaptations))/.test(f.source)) f.type = 'long'; redraw(); } }, h('option', { value: '' }, '— wpisuję ręcznie —'), groups.map((g) => h('optgroup', { label: g }, state.info.ownSources.filter((s) => s.group === g).map((s) => h('option', { value: s.id }, s.label))))); el.value = f.source || ''; return el; };
  const fieldRow = (f) => {
    const on = E.sel === f.id;
    return h('div', { class: 'of' + (on ? ' on' : ''), 'data-of': f.id },
      h('div', { class: 'of-head', onclick: () => { pick(f.id); const el = document.querySelector(`[data-field="${f.id}"]`); if (el && E.sel) el.scrollIntoView({ block: 'center' }); } }, h('span', { class: `of-dot t-${f.type}${f.source ? ' auto' : ''}` }), h('span', { class: 'of-name' }, f.label), h('span', { class: 'muted small' }, f.source ? 'samo' : TYPE_LABEL[f.type])),
      on ? h('div', { class: 'of-body' },
        field('Nazwa pola', h('input', { class: 'input full', value: f.label, onchange: (e) => { f.label = e.target.value.trim() || f.label; redraw(); } })),
        f.type === 'table' ? field('Kolumny', h('div', { class: 'muted small' }, f.cols.map((c) => c.label + (c.auto ? ' (numer sam)' : '')).join(' · '))) : null,
        f.type === 'text' || f.type === 'long' ? [field('Skąd wartość?', srcSelect(f)), field('Rodzaj', segmented([{ value: 'text', label: 'krótki tekst' }, { value: 'long', label: 'dłuższy opis' }], f.type, (v) => { f.type = v; redraw(); }))] : null,
        f.type === 'text' || f.type === 'long' ? field('Wskazówka przy wypełnianiu', h('textarea', { class: 'input full', rows: 2, placeholder: 'np. 3–4 zdania o samodzielności przy posiłkach', value: f.hint || '', onchange: (e) => { f.hint = e.target.value.trim(); } })) : null,
        f.inflected ? h('p', { class: 'muted small' }, 'W dokumencie to słowo było odmienione – przy wypełnianiu popraw końcówkę (np. „Jana Kowalskiego”).') : null,
        f.type !== 'table' ? h('button', { class: 'btn plain sm', onclick: () => change(() => ownUnfield(E, f.id)) }, iconEl('x', 12), 'To nie pole – przywróć stały tekst') : null) : null);
  };
  const auto = E.fields.filter((f) => f.source).length;
  const scopeSeg = segmented([{ value: 'participant', label: 'uczestnika' }, { value: 'group', label: 'grupy' }], E.scope, (v) => { E.scope = v; });
  const r = roleWs();
  const save = async (force) => {
    try {
      const res = await api.ownSave({ ...ownPayload(E), name: E.name, desc: E.desc, role: E.role, scope: E.scope, replaces: E.replaces, look: E.look, force, sample: E.sampleOf && E.keepSample !== false && E.scope === 'participant' ? { participantId: E.sampleOf.id, values: ownSample(E) } : null });
      if (res.leaks) { E.leaks = Object.fromEntries(res.leaks.map((l) => [l.i, l.what])); redraw(); ownLeaksSheet(res.leaks, () => save(true)); return; }
      const flow = E.flow; state.ownEdit = null; if (roleId()) { await loadKit(); const id = E.replaces || 'own:' + res.template.id; const c = state.kit.catalog.find((x) => x.own === res.template.id); if (c && !c.on) await api.kit.save([...state.kit.items, c.id]); else if (!c) await api.kit.save([...state.kit.items, id]); } UI.toast(flow ? 'Wzór gotowy – teraz wypełnimy pierwszy dokument' : 'Gotowe – ten dokument jest w Twoim zestawie', 'success', 3000); await go(flow ? 'assessments' : roleId() ? 'kit' : 'templates');
      if (flow) ownDocSheet(state.own.find((x) => x.id === res.template.id) || res.template, { agent: E.agentAfter });
    } catch (e) { errToast(e); }
  };
  return h('div', null,
    h('div', { class: 'toolbar' }, h('button', { class: 'icon-btn', title: 'Wróć bez zapisywania', onclick: () => UI.sheet({ title: 'Wyjść bez zapisywania?', body: h('p', null, 'Zmiany w szablonie przepadną.'), actions: [{ label: 'Zostań' }, { label: 'Wyjdź', kind: 'danger', onClick: () => { api.ownCancel(E.token); state.ownEdit = null; go(roleId() ? 'kit' : 'templates'); } }] }), html: icon('chevronL', 18) }),
      h('h1', null, E.id ? 'Popraw szablon' : 'Sprawdź szablon'), h('div', { class: 'spacer' }),
      aiOn() ? h('button', { class: 'btn ai', id: 'own-agent', title: 'Agent AI poprawi nazwy pól, dobierze źródła danych i wskaże przeoczone miejsca', onclick: () => { if (needAi()) ownAgent(E); } }, iconEl('sparkles', 14), 'Rozpoznaj z AI') : null,
      h('button', { class: 'btn', onclick: async () => { try { ownPreviewSheet(await api.ownPreview({ ...ownPayload(E), name: E.name, role: E.role, look: E.look })); } catch (e) { errToast(e); } } }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn primary', id: 'own-save', onclick: (e) => UI.busy(e.currentTarget, () => save(false), 'Zapisuję…') }, iconEl('check', 14), E.flow ? 'Zapisz i wypełnij' : 'Zapisz szablon')),
    h('div', { class: 'page own-page' },
      E.confidence && E.confidence < 70 ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'Skan jest słabo czytelny – sprawdź tekst uważnie. Ołówek przy akapicie pozwala poprawić pomyłki.')) : null,
      E.exact === false && E.kind !== 'skan' ? h('div', { class: 'note-box warn', id: 'own-rebuilt' }, iconEl('warn', 16), h('div', null, 'Z tego rodzaju pliku umiem odczytać treść i tabele, ale nie czcionki, marginesy i szerokości kolumn. Żeby dokument wyglądał dokładnie jak Twój, otwórz go w Wordzie, wybierz Zapisz jako → Dokument programu Word (.docx) i wrzuć ten nowy plik.')) : null,
      E.exact === false && E.kind === 'skan' ? h('div', { class: 'note-box', id: 'own-rebuilt' }, iconEl('info', 16), h('div', null, 'Układ odtworzyłam ze skanu, zdjęcia albo PDF-a, więc odstępy i czcionka mogą się różnić. Jeśli masz ten dokument w Wordzie, wrzuć plik .docx – wtedy wygląd zostanie taki sam.')) : null,
      E.people > 1 ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'W dokumencie są dane kilku osób. Upewnij się, że żadne nazwisko nie zostało w stałym tekście.')) : null,
      E.pictures ? h('div', { class: 'note-box' }, iconEl('photo', 16), h('div', null, `Dokument zawiera ${E.pictures} ${plural(E.pictures, 'obraz, który zostanie', 'obrazy, które zostaną', 'obrazów, które zostaną')} w szablonie (np. logo). Jeśli to zdjęcie albo podpis uczestnika, usuń je najpierw w Wordzie.`)) : null,
      h('div', { class: 'own-grid' },
        h('div', null, h('p', { class: 'muted small own-help' }, h('span', { class: 'fchip auto' }, 'wypełni się samo'), h('span', { class: 'fchip' }, 'do wpisania'), ' Kliknij pole, żeby je zmienić. Zaznacz myszką tekst, żeby zrobić z niego pole.'), paper),
        h('div', { class: 'own-side' }, h('div', { class: 'card card-pad' },
          field('Nazwa szablonu', h('input', { class: 'input full', id: 'own-name', value: E.name, oninput: (e) => { E.name = e.target.value; } })),
          field('Dokument dotyczy', scopeSeg),
          E.plain ? null : field('Wygląd', segmented([{ value: 'druk', label: 'jak w moim pliku' }, { value: 'wspolny', label: 'wspólny' }], E.look === 'wspolny' ? 'wspolny' : 'druk', (v) => { E.look = v; })),
          roleId() && state.kit ? field('Używaj zamiast szablonu', select([{ value: '', label: '— dodatkowy dokument —' }, ...state.kit.catalog.filter((c) => c.type !== 'own').map((c) => ({ value: c.id, label: c.title }))], E.replaces || '', (v) => { E.replaces = v; }, { style: 'width:100%' })) : null,
          r ? field('Kto go używa', select([{ value: roleId(), label: `tylko moja rola (${wsShort(r)})` }, { value: '', label: 'wszystkie role' }], E.role || '', (v) => { E.role = v; }, { style: 'width:100%' })) : null,
          E.sampleOf ? h('label', { class: 'check own-keep' }, h('input', { type: 'checkbox', checked: E.keepSample !== false, onchange: (e) => { E.keepSample = e.target.checked; } }), h('span', null, `Zachowaj wrzucony dokument jako poprzedni: ${E.sampleOf.name}`)) : null,
          h('div', { class: 'of-title' }, `Pola (${E.fields.length})`, h('span', { class: 'muted small' }, ` ${auto} ${plural(auto, 'wypełni się samo', 'wypełnią się same', 'wypełni się samo')}`)),
          h('div', { class: 'of-list' }, E.fields.length ? E.fields.map(fieldRow) : h('p', { class: 'muted small' }, 'Brak pól. Zaznacz w dokumencie tekst, który się zmienia.')))))));
}

const ownPayload = (E) => ({ token: E.token, fields: E.fields, tables: ownTables(E).filter((t) => t.repeat).map((t) => ({ t: t.t, field: t.repeat, header: 1 })), edits: Object.fromEntries(ownParas(E).filter((p) => p.removed || p.segs.some((s) => s.f || s.edited)).map((p) => [p.i, p.removed ? { removed: true } : { segs: p.segs.map((s) => (s.f ? { f: s.f, n: s.n } : { t: s.t, n: s.n })) }])) });

// wartości z wrzuconego, wypełnionego dokumentu (pole → treść) – do zachowania jako poprzedni dokument tej osoby
function ownSample(E) {
  const V = {};
  for (const p of ownParas(E)) for (const s of p.segs) { if (!s.f) continue; const f = ownField(E, s.f); if (!f || f.type === 'table') continue; if (f.type === 'check') { V[f.id] = { on: !!f.on }; continue; } const o = String(s.o || '').trim(); if (/^[.…_\s]*$/.test(o)) continue; const cur = V[f.id]; if (!cur) V[f.id] = { text: o }; else if (f.type === 'long' && !cur.text.split('\n').includes(o)) cur.text += '\n' + o; }
  for (const t of ownTables(E)) if (t.repeat) V[t.repeat] = { rows: t.rows.slice(1).map((r) => r.map((c) => c.blocks.map((b) => b.text || '').join(' ').trim())) };
  return V;
}

// Agent AI poprawia rozpoznanie pól: nazwy, źródła, wskazówki, przeoczone miejsca i błędy odczytu skanu.
async function ownAgent(E, confirmed) {
  const samples = ownSample(E);
  const paras = ownParas(E).filter((p) => !p.removed && p.segs.length).map((p) => ({ i: p.i, segs: p.segs.map((s) => (s.f ? { f: s.f } : { t: s.t })) }));
  const r = await agentRun('Agent AI czyta Twój dokument', 'Rozpoznaje pola i sprawdza, skąd brać dane. Dostaje tekst bez danych osobowych.', () => api.ownAgent({ token: E.token, name: E.name, paras, fields: E.fields.map((f) => ({ ...f, sample: (samples[f.id] || {}).text || '' })), confirmed: !!confirmed }));
  if (!r || state.ownEdit !== E) return;
  if (r.review) { ownReviewSheet(E, r.review); return; }
  for (const x of r.fields) { const f = ownField(E, x.id); if (!f) continue; f.label = x.label; f.hint = x.hint; if (x.source && !f.source) f.source = x.source; if (!f.source) f.type = x.type; }
  let added = 0;
  const seg = (i, t) => { const p = ownParas(E).find((q) => q.i === i && !q.removed); const s = p && p.segs.find((q) => q.t != null && q.t.split(t).length === 2); return s ? { p, s } : null; };
  for (const x of r.fixes) { const h = seg(x.i, x.from); if (h) { h.s.t = h.s.t.replace(x.from, () => x.to); h.s.edited = true; } }
  for (const x of r.extra) { const h = seg(x.i, x.text); if (!h) continue; const a = h.s.t.indexOf(x.text); ownMakeField(E, h.p, h.s, a, a + x.text.length); const f = ownField(E, E.sel); Object.assign(f, { label: x.label, source: x.source, type: x.type }); added++; }
  E.sel = null; keepScroll(render);
  UI.toast(`Agent sprawdził ${r.fields.length} ${plural(r.fields.length, 'pole', 'pola', 'pól')}${added ? `, dodał ${added}` : ''}${r.fixes.length ? `, poprawił ${r.fixes.length} ${plural(r.fixes.length, 'błąd', 'błędy', 'błędów')} odczytu` : ''}. Obejrzyj wynik i zapisz.`, 'success', 5500);
}
function ownReviewSheet(E, text) {
  const { h } = UI;
  UI.sheet({ title: 'Sprawdź tekst przed wysłaniem do AI', wide: true, subtitle: 'Nie udało się ustalić, czyje dane są w dokumencie, więc mogło zostać w nim nazwisko. Ten tekst trafi do agenta:',
    body: h('pre', { class: 'mono-sm own-review' }, text),
    actions: [{ label: 'Zostań bez AI' }, { label: 'Nie ma tu danych osobowych – wyślij', kind: 'primary', onClick: () => { ownAgent(E, true); } }] });
}

// tabela o stałych wierszach ↔ tabela z dowolną liczbą wierszy
function ownRepeat(E, b, on) {
  const head = b.rows[0].map((c) => c.blocks.map((p) => (p.segs || []).map((s) => s.t || '').join('')).join(' ').trim());
  const cells = b.rows.slice(1).flatMap((r) => r.map((c, ci) => ({ r, c, ci })));
  if (on) {
    cells.forEach(({ c }) => c.blocks.forEach((p) => { if (p.k !== 'p') return; const o = p.segs.map((s) => s.t || s.o || '').join(''); p.removed = false; p.segs = p.text ? [{ t: o, n: p.text.length }] : []; }));
    ownPrune(E);
    const f = ownAddField(E, { label: head.find((x) => x && !/^l\.?\s?p/i.test(x)) || 'Tabela', type: 'table', rows: b.rows.length - 1, cols: head.map((x) => ({ label: x, auto: /^l\.?\s?p\.?$/i.test(x) })) }); b.repeat = f.id; E.sel = f.id;
  } else {
    b.repeat = null; const lp = /^l\.?\s?p\.?$/i.test(head[0]) ? 1 : 0;
    cells.forEach(({ r, c, ci }) => { if (ci <= lp) return; const ps = c.blocks.filter((p) => p.k === 'p'); if (!ps.length) return; const row = r[lp].blocks.map((p) => p.text || '').join(' ').trim(); const f = ownAddField(E, { label: [row.slice(0, 50), head[ci]].filter(Boolean).join(' – ') }); ps.forEach((p, i) => { p.segs = [{ f: f.id, n: p.text.length, o: p.text }]; p.removed = i > 0; }); });
    ownPrune(E);
  }
}

// zaznaczenie tekstu na podglądzie → przycisk „Zrób pole”
function ownSelection(E, redraw) {
  document.querySelectorAll('.own-float').forEach((x) => x.remove());
  const sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const rg = sel.getRangeAt(0); const span = rg.startContainer.parentElement && rg.startContainer.parentElement.closest('[data-p]');
  if (!span) return;
  const same = rg.endContainer.parentElement && rg.endContainer.parentElement.closest('[data-p]') === span;
  const p = ownParas(E).find((x) => x.i === Number(span.dataset.p)); const s = p && p.segs[Number(span.dataset.s)];
  if (!s || s.t == null) return;
  let a = rg.startOffset, z = same ? rg.endOffset : s.t.length;
  while (a < z && /\s/.test(s.t[a])) a++; while (z > a && /\s/.test(s.t[z - 1])) z--;
  if (z <= a) return;
  const box = rg.getBoundingClientRect();
  const btn = UI.h('button', { class: 'btn primary sm own-float', style: { left: `${Math.max(8, box.left)}px`, top: `${Math.max(60, box.top - 32)}px` }, onclick: () => { btn.remove(); ownMakeField(E, p, s, a, z); redraw(); } }, 'Zrób pole z zaznaczenia');
  document.body.append(btn);
  const off = (e) => { if (e.target !== btn) { btn.remove(); document.removeEventListener('mousedown', off); } }; document.addEventListener('mousedown', off);
}
function ownMakeField(E, p, s, a, z) {
  const text = s.t.slice(a, z); const before = p.segs.slice(0, p.segs.indexOf(s)).map((x) => x.t || '').join('') + s.t.slice(0, a);
  const label = (/([^:.;\n\t]{2,60})[:\s]*$/.exec(before) || [])[1]; const f = ownAddField(E, { label: ownNoNumber(label || '') || paraHint(E, p), type: text.length > 60 ? 'long' : 'text' });
  // tekst poprawiony ręcznie ma inną długość niż w pliku – wtedy cały fragment zamienia się na nowe kawałki
  const parts = s.edited ? [{ t: s.t.slice(0, a), n: 0, edited: true }, { f: f.id, n: s.n, o: text }, { t: s.t.slice(z), n: 0, edited: true }] : [{ t: s.t.slice(0, a), n: a }, { f: f.id, n: z - a, o: text }, { t: s.t.slice(z), n: s.t.length - z }];
  p.segs.splice(p.segs.indexOf(s), 1, ...parts.filter((x) => x.f || x.t)); E.sel = f.id;
}
function ownTextSheet(E, p, redraw) {
  const { h } = UI; const vals = p.segs.map((s) => s.t);
  UI.sheet({ title: 'Popraw stały tekst', wide: true, body: h('div', null, p.segs.map((s, i) => (s.f ? h('div', { style: { margin: '6px 0' } }, h('span', { class: 'fchip' }, (ownField(E, s.f) || {}).label)) : h('textarea', { class: 'input full', rows: Math.min(6, 1 + Math.floor(s.t.length / 80)), value: s.t, oninput: (e) => { vals[i] = e.target.value; } })))),
    actions: [{ label: 'Anuluj' }, { label: 'Zapisz', kind: 'primary', onClick: () => { p.segs.forEach((s, i) => { if (!s.f && vals[i] !== s.t) { s.t = vals[i]; s.edited = true; } }); delete E.leaks[p.i]; redraw(); } }] });
}
function ownLeaksSheet(leaks, force) {
  const { h, iconEl } = UI;
  UI.sheet({ title: 'W stałym tekście zostały dane osobowe', wide: true, subtitle: 'Szablon posłuży wielu osobom, więc nie powinno w nim być danych konkretnego uczestnika. Te miejsca są zaznaczone w dokumencie na czerwono.',
    body: h('div', null, leaks.map((l) => h('div', { class: 'note-box warn' }, iconEl('warn', 15), h('div', null, h('b', null, l.what.join(', ')), h('div', null, `„${l.text}”`))))),
    actions: [{ label: 'To nie są dane uczestnika – zapisz', onClick: () => { force(); } }, { label: 'Wróć i popraw', kind: 'primary' }] });
}
function ownPreviewSheet(r, sub) {
  const { h } = UI; const s = UI.sheet({ title: 'Podgląd szablonu', subtitle: sub || 'W nawiasach kwadratowych – miejsca, które wypełnisz.', wide: true, body: h('div', { class: 'paper-wrap' }, h('div', { class: 'paper' + (r.format.landscape ? ' landscape' : ''), style: { fontFamily: r.fontCss, padding: r.format.margin || `${r.format.marginCm}cm` }, html: r.html })), actions: [{ label: 'Zamknij', kind: 'primary' }] });
  s.panel.classList.add('preview-sheet');
}

// ───────── lista szablonów (w Bibliotece wzorów) ─────────
function ownSection() {
  const { h, iconEl } = UI; const list = state.own || [];
  const menu = (t) => UI.sheet({ title: t.name, body: h('div', { class: 'own-menu' },
    h('button', { class: 'btn', onclick: () => { closeTop(); editOwn(t.id); } }, iconEl('pen', 14), 'Popraw pola i tekst'),
    h('button', { class: 'btn', onclick: async () => { try { exportedToast(await api.ownExport(t.id), t.plain ? 'txt' : 'docx'); } catch (e) { errToast(e); } } }, iconEl('doc', 14), t.plain ? 'Zapisz szablon jako plik tekstowy' : 'Zapisz szablon jako plik Word'),
    h('p', { class: 'muted small' }, 'Plik z polami w podwójnych klamrach, np. {{Imię i nazwisko}}, możesz przerobić i wczytać ponownie jako nowy szablon.'),
    h('button', { class: 'btn danger', onclick: () => { closeTop(); UI.sheet({ title: 'Usunąć szablon?', body: h('p', null, `„${t.name}” zniknie z listy.${t.docs ? ' Dokumenty już z niego utworzone zostaną.' : ''}`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: async () => { try { await api.ownRemove(t.id); await reloadData(); render(); } catch (e) { errToast(e); } } }] }); } }, iconEl('trash', 14), 'Usuń szablon')), actions: [{ label: 'Zamknij' }] });
  const closeTop = () => { const o = [...document.querySelectorAll('.sheet-overlay')].pop(); if (o) o.querySelector('.sheet-head .icon-btn').click(); };
  return h('section', { class: 'own-section' },
    h('div', { class: 'own-head-row' }, h('h3', { class: 'group-title' }, 'Moje szablony'), h('div', { class: 'spacer' }), h('button', { class: 'btn primary', id: 'own-new', onclick: () => openOwnNew() }, iconEl('plus', 14), 'Nowy szablon z dokumentu')),
    list.length ? h('div', { class: 'tpl-grid' }, list.map((t) => { const a = t.fields.filter((f) => f.source).length; return h('div', { class: 'tpl-card card own-card', 'data-own': t.id }, h('div', { class: 'tpl-ic', html: icon('scroll', 22) }), h('div', { class: 'tpl-txt' }, h('b', null, t.name), h('div', { class: 'muted small' }, `${t.fields.length} ${plural(t.fields.length, 'pole', 'pola', 'pól')}, ${a} ${plural(a, 'wypełnia się samo', 'wypełniają się same', 'wypełnia się samo')}`), h('div', { class: 'tpl-meta' }, h('span', { class: 'chip' }, t.scope === 'group' ? 'dla grupy' : 'dla uczestnika'), h('button', { class: 'btn plain sm', onclick: () => menu(t) }, 'Zmień…'))), h('button', { class: 'btn primary sm', onclick: () => ownDocSheet(t) }, iconEl('plus', 12), 'Utwórz')); }))
      : h('button', { class: 'own-empty', onclick: () => openOwnNew() }, h('span', { class: 'tpl-ic', html: icon('scan', 24) }), h('span', null, h('b', null, 'Masz swoje druki? Zrób z nich szablony.'), h('small', null, 'Wrzuć dotychczasowy dokument – plik Word, tekstowy, skan albo zdjęcie. Dane osoby zamienią się na pola, a wygląd zostanie taki sam.'))));
}

const PERIODS = (date) => { const d = parseIso(date) || new Date(); const y = d.getFullYear(), m = d.getMonth(); const D = (...a) => isoDate(new Date(...a, 12)); return { week: [D(y, m, d.getDate() - ((d.getDay() + 6) % 7)), D(y, m, d.getDate() - ((d.getDay() + 6) % 7) + 4)], month: [D(y, m, 1), D(y, m + 1, 0)], half: m < 6 ? [D(y, 0, 1), D(y, 5, 30)] : [D(y, 6, 1), D(y, 11, 31)], year: [D(y, 0, 1), D(y, 11, 31)] }; };
function ownDocSheet(t, opts = {}) {
  const { h, segmented } = UI; const role = roleWs(); const group = role ? groupOf(role.id) : []; const people = state.participants.filter((p) => p.active !== false);
  if (t.scope === 'participant' && !people.length) return UI.sheet({ title: 'Brak uczestników', body: h('p', null, 'Najpierw dodaj uczestników – najszybciej z ich dokumentów.'), actions: [{ label: 'OK' }] });
  const item = state.kit && state.kit.catalog.find((c) => c.own === t.id); // data jak w zestawie (plany miesięczne – miesiąc roboczy)
  const v = { date: (item && item.date) || todayIso(), per: /tygodn/i.test(t.name) || t.replaces === 'plan-week' ? 'week' : /miesi/i.test(t.name) || ['plan-month', 'month', 'tpl:plan-pracowni'].includes(t.replaces) ? 'month' : /p[óo]łrocz/i.test(t.name) ? 'half' : 'year', who: new Set() }; const list = [...group, ...people.filter((p) => !group.includes(p))];
  const dates = h('div', { class: 'form-grid two' }); const rng = { from: '', to: '' };
  const setPer = () => { [rng.from, rng.to] = PERIODS(v.date)[v.per]; dates.replaceChildren(field('Okres od', h('input', { class: 'input full', type: 'date', value: rng.from, onchange: (e) => { rng.from = e.target.value; } })), field('Okres do', h('input', { class: 'input full', type: 'date', value: rng.to, onchange: (e) => { rng.to = e.target.value; } }))); }; setPer();
  return UI.sheet({ title: t.name, wide: true, subtitle: t.scope === 'group' ? 'Dokument dla grupy' : 'Zaznacz jedną osobę albo kilka – dla każdej powstanie osobny dokument.',
    body: h('div', null, t.scope === 'group' ? null : field('Uczestnicy', h('div', null, h('div', { class: 'people-checks own-people' }, list.map((p) => h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-pid': p.id, onchange: (e) => { if (e.target.checked) v.who.add(p.id); else v.who.delete(p.id); } }), `${p.lastName} ${p.firstName}`))),
        group.length > 1 ? h('button', { class: 'btn plain sm', type: 'button', onclick: (e) => { const box = e.currentTarget.parentElement; group.forEach((p) => { v.who.add(p.id); box.querySelector(`[data-pid="${CSS.escape(p.id)}"]`).checked = true; }); } }, `Zaznacz moją grupę (${group.length})`) : null)),
      h('div', { class: 'form-grid two' }, field('Data dokumentu', h('input', { class: 'input full', type: 'date', value: v.date, onchange: (e) => { v.date = e.target.value; setPer(); } })), field('Okres', segmented([{ value: 'week', label: 'tydzień' }, { value: 'month', label: 'miesiąc' }, { value: 'half', label: 'półrocze' }, { value: 'year', label: 'rok' }], v.per, (x) => { v.per = x; setPer(); }))), dates),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz', kind: 'primary', onClick: async () => {
      const who = t.scope === 'group' ? [null] : [...v.who];
      if (!who.length) { UI.toast('Zaznacz uczestnika.', 'error'); return false; }
      try { let last; for (const pid of who) last = await api.createAssessment({ type: 'own', templateId: t.id, participantId: pid, date: v.date, from: rng.from, to: rng.to, role: roleId() }); state.assessments = await api.listAssessments(); if (who.length === 1) { await showAssess(last); if (opts.agent) agentStart(); } else { UI.toast(`Utworzono ${who.length} ${plural(who.length, 'dokument', 'dokumenty', 'dokumentów')}`, 'success', 4000); go('templates'); } } catch (e) { errToast(e); return false; }
    } }] });
}

// ───────── wypełnianie dokumentu ─────────
function viewOwnDoc() {
  const { h, iconEl } = UI; const a = state.assess; const t = state.ownTpl;
  if (!t) return h('div', { class: 'page' }, h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'Szablon tego dokumentu został usunięty.')));
  const person = state.participants.find((p) => p.id === a.participantId); const D = a.data;
  const val = (f) => D[f.id] || (D[f.id] = f.type === 'check' ? { on: false } : f.type === 'table' ? { rows: [f.cols.map(() => '')] } : { text: '', auto: true });
  const srcLabel = (f) => (state.info.ownSources.find((s) => s.id === f.source) || {}).label || '';
  const auto = (f, o) => (f.source ? h('span', { class: 'chip ' + (o.auto !== false ? (o.text ? 'blue' : '') : 'orange'), title: `Źródło: ${srcLabel(f)}` }, o.auto !== false ? (o.text ? 'automatyczny' : 'brak danych') : 'poprawiony') : null);
  const set = (o) => (e) => { o.text = e.target.value; o.auto = false; delete o.carried; touchAssess(); };
  const carried = (o) => (o.carried ? h('span', { class: 'chip orange', title: 'Treść z poprzedniego dokumentu tej osoby. Popraw ją albo kliknij, jeśli się zgadza.', style: { cursor: 'pointer' }, onclick: (e) => { delete o.carried; e.currentTarget.remove(); touchAssess(); } }, 'z poprzedniego – sprawdź') : null);
  const reload = async () => { try { await saveAssessSoon.flush(); state.assess = await api.saveAssessment(a, true); rerenderKeep(); UI.toast('Odświeżono dane z karty i ocen', 'success', 2000); } catch (e) { errToast(e); } };
  const short = t.fields.filter((f) => f.type === 'text' && !/^doc\./.test(f.source)), // daty i okres ustawia się wyżej
     checks = t.fields.filter((f) => f.type === 'check');
  const autoShort = short.filter((f) => f.source), hand = short.filter((f) => !f.source);
  const inputs = (list) => h('div', { class: 'form-grid own-inputs' }, list.map((f) => { const o = val(f); return field(o.carried ? h('span', null, f.label, ' ', carried(o)) : f.label, h('input', { class: 'input full' + (f.source && !o.text ? ' in-c miss' : ''), 'data-in': f.id, value: o.text || '', title: f.inflected ? 'W druku to słowo jest odmienione – popraw końcówkę' : f.source ? `Źródło: ${srcLabel(f)}` : '', placeholder: f.inflected ? 'odmień, np. Jana Kowalskiego' : f.blank ? 'puste = kropki do wpisania ręcznie' : '', oninput: set(o) })); }));
  const missing = autoShort.filter((f) => !val(f).text).length;
  const inflected = short.filter((f) => f.inflected && val(f).auto !== false).length;
  return h('div', null,
    h('div', { class: 'toolbar' }, h('button', { class: 'icon-btn', title: 'Wróć do wzorów', onclick: () => go('templates'), html: icon('chevronL', 18) }),
      h('h1', null, person ? fullName(person) : `Grupa – ${wsShort(wsById(a.role)) || 'warsztat'}`), h('span', { class: 'chip gold' }, t.name), h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'), h('div', { class: 'spacer' }), agentBtn('assessments', a.id),
      h('button', { class: 'btn', title: 'Pobierz ponownie dane z karty uczestnika, ustawień i dziennika ocen (poprawione ręcznie zostają)', onclick: reload }, iconEl('refresh', 14), 'Odśwież'),
      h('button', { class: 'btn', onclick: previewAssess }, iconEl('eye', 14), 'Podgląd'), h('button', { class: 'btn', onclick: (e) => exportAssess(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF'), h('button', { class: 'btn' + (t.plain ? '' : ' primary'), onclick: (e) => exportAssess(e.currentTarget, 'docx') }, iconEl('doc', 14), 'Word'),
      t.plain ? h('button', { class: 'btn primary', id: 'own-txt', title: 'Zapisz w takim samym pliku tekstowym, jaki był wzorem', onclick: (e) => exportAssess(e.currentTarget, 'txt') }, iconEl('doc', 14), 'Plik .txt') : null),
    h('div', { class: 'page editor' },
      inflected ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'W tym druku imię i nazwisko (lub inne słowo) jest odmienione. Popraw końcówki w polach z dopiskiem „odmienione”.')) : null,
      h('div', { class: 'card card-pad ed-card' }, h('div', { class: 'card-title' }, iconEl('person', 16), 'Dane, które wpisały się same', h('div', { class: 'spacer' }), missing ? h('span', { class: 'chip orange' }, `${missing} do uzupełnienia`) : null),
        h('div', { class: 'form-grid' }, field('Data dokumentu', h('input', { class: 'input full', type: 'date', value: a.date || '', onchange: (e) => { a.date = e.target.value; reload(); } })), field('Okres od', h('input', { class: 'input full', type: 'date', value: a.from || '', onchange: (e) => { a.from = e.target.value; reload(); } })), field('Okres do', h('input', { class: 'input full', type: 'date', value: a.to || '', onchange: (e) => { a.to = e.target.value; reload(); } }))),
        autoShort.length ? inputs(autoShort) : null),
      hand.length ? h('div', { class: 'card card-pad ed-card' }, h('div', { class: 'card-title' }, iconEl('pen', 16), 'Do wpisania'), inputs(hand)) : null,
      t.fields.filter((f) => f.type === 'long').map((f) => { const o = val(f); return h('div', { class: 'card card-pad ed-card' }, h('div', { class: 'card-title' }, h('span', null, f.label), h('div', { class: 'spacer' }), carried(o), o.ai ? h('span', { class: 'chip purple' }, 'agent AI') : auto(f, o)), f.hint ? h('p', { class: 'muted small', style: { margin: '0 0 6px' } }, f.hint) : null, autoGrow(h('textarea', { class: 'input', rows: 3, 'data-in': f.id, value: o.text || '', placeholder: 'Każda linia będzie osobnym akapitem', oninput: set(o) }))); }),
      t.fields.filter((f) => f.type === 'table').map((f) => { const o = val(f); const cols = f.cols; return h('div', { class: 'card card-pad ed-card' }, h('div', { class: 'card-title' }, h('span', null, f.label), h('div', { class: 'spacer' }), o.auto && o.rows.some((r) => r.some(Boolean)) ? h('span', { class: 'chip blue', title: 'Z karty, dziennika ocen albo planu i banku zajęć – według nagłówków kolumn. Możesz wszystko poprawić.' }, 'automatyczna') : null, h('button', { class: 'btn plain sm', onclick: () => { o.rows.push(cols.map(() => '')); o.auto = false; touchAssess(); rerenderKeep(); } }, iconEl('plus', 12), 'Dodaj wiersz')),
        h('table', { class: 'tbl edit-tbl' }, h('thead', null, h('tr', null, cols.map((c) => h('th', null, c.label)), h('th', null, ''))), h('tbody', null, o.rows.map((r, ri) => h('tr', null, cols.map((c, ci) => h('td', null, c.auto ? `${ri + 1}.` : autoGrow(h('textarea', { class: 'input', rows: 1, value: r[ci] || '', oninput: (e) => { r[ci] = e.target.value; o.auto = false; touchAssess(); } })))), h('td', null, h('button', { class: 'icon-btn', title: 'Usuń wiersz', onclick: () => { o.rows.splice(ri, 1); o.auto = false; touchAssess(); rerenderKeep(); }, html: icon('x', 13) }))))))); }),
      checks.length ? h('div', { class: 'card card-pad ed-card' }, h('div', { class: 'card-title' }, iconEl('check', 16), 'Kratki do zaznaczenia'), h('div', { class: 'checks' }, checks.map((f) => { const o = val(f); return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!o.on, onchange: (e) => { o.on = e.target.checked; touchAssess(); } }), f.label); }))) : null,
      h('p', { class: 'muted small' }, t.plain ? 'Plik .txt ma dokładnie układ Twojego wzoru. W Wordzie i PDF-ie ten sam układ jest zapisany pismem maszynowym.' : t.look !== 'wspolny' ? 'Plik Word ma dokładnie układ Twojego wzoru. Podgląd (i PDF, gdy na komputerze nie ma LibreOffice) odtwarza go w aplikacji, więc drobne odstępy mogą się różnić.' : 'Treść i tabele pochodzą z Twojego druku, a wygląd (nagłówek, czcionka, stopka) jest wspólny dla warsztatu. Zmienisz to w szablonie: Wygląd → jak w moim pliku.')));
}

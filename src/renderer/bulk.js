'use strict';
/* global UI, icon, api, state, render, field, errToast, fmtDate, plural, cap, monthLabel, flushAll, reloadData, rerenderKeep, PLAN_KIND, planPeriod, assessKind, assessPeriod, vaultExportSheet, allDocs, roleId */
// Zaznaczanie wielu pozycji na listach i usuwanie danych: kilka zaznaczonych, cała lista albo wszystko naraz
// (widok „Usuwanie danych”). Kasowanie robi proces główny (cleanup.js); tu – pola wyboru, pasek i potwierdzenie.

const Bulk = (() => {
  const sets = {}; const last = {};
  const of = (k) => sets[k] || (sets[k] = new Set());
  // zaznaczenie obejmuje tylko pozycje widoczne na liście – po zmianie filtra nic ukrytego nie zostaje zaznaczone
  const sync = (k, ids) => { const S = of(k); for (const id of [...S]) if (!ids.includes(id)) S.delete(id); return S; };
  const clear = (k) => { if (k) of(k).clear(); else for (const x of Object.keys(sets)) sets[x].clear(); };
  const setAll = (k, ids, on) => { const S = of(k); ids.forEach((id) => (on ? S.add(id) : S.delete(id))); };
  // Shift + klik zaznacza cały zakres
  function toggle(k, id, ids, shift) {
    const S = of(k); const on = !S.has(id); const a = ids.indexOf(last[k]); const b = ids.indexOf(id);
    if (shift && a >= 0) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => (on ? S.add(x) : S.delete(x))); else if (on) S.add(id); else S.delete(id);
    last[k] = id;
  }
  // po przerysowaniu listy fokus wraca na to samo pole (obsługa z klawiatury)
  const redrawAt = (sel, after) => { (after || rerenderKeep)(); const el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); };
  const box = (k, id, ids, label, after) => UI.h('input', { type: 'checkbox', class: 'bulk-box', 'data-bulk': id, 'aria-label': label || 'Zaznacz', checked: of(k).has(id), onclick: (e) => { e.stopPropagation(); toggle(k, id, ids, e.shiftKey); redrawAt(`[data-bulk="${CSS.escape(id)}"]`, after); } });
  function allBox(k, ids, after) {
    const n = sync(k, ids).size;
    const el = UI.h('input', { type: 'checkbox', class: 'bulk-box', 'data-bulk-all': k, title: 'Zaznacz wszystko na liście', 'aria-label': 'Zaznacz wszystko na liście', checked: !!ids.length && n === ids.length, onclick: (e) => { e.stopPropagation(); setAll(k, ids, n !== ids.length); redrawAt(`[data-bulk-all="${k}"]`, after); } });
    el.indeterminate = n > 0 && n < ids.length;
    return el;
  }
  // komórki tabeli: cała komórka jest polem kliknięcia, żeby nie otwierać dokumentu przez pomyłkę
  const th = (k, ids) => UI.h('th', { class: 'bulk-c' }, UI.h('label', null, allBox(k, ids)));
  const td = (k, id, ids, label) => UI.h('td', { class: 'bulk-c', onclick: (e) => e.stopPropagation() }, UI.h('label', null, box(k, id, ids, label)));
  function bar(k, ids, onDelete, opts = {}) {
    const n = sync(k, ids).size; if (!n) return null;
    const { h, iconEl } = UI; const redraw = opts.after || rerenderKeep;
    return h('div', { class: 'bulk-bar' + (opts.inline ? ' inline' : ''), role: 'status' }, h('b', null, `Zaznaczono ${n} z ${ids.length}`),
      n < ids.length ? h('button', { class: 'btn plain sm', onclick: () => { setAll(k, ids, true); redraw(); } }, 'Zaznacz wszystko') : null,
      h('button', { class: 'btn plain sm', onclick: () => { clear(k); redraw(); } }, 'Odznacz'),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn danger primary', 'data-bulk-del': k, onclick: () => onDelete([...of(k)]) }, iconEl('trash', 14), `${opts.verb || 'Usuń'} zaznaczone (${n})`));
  }
  return { of, sync, clear, setAll, toggle, redrawAt, box, allBox, th, td, bar };
})();

const COUNT_WORDS = {
  participants: ['uczestnik', 'uczestników', 'uczestników'], documents: ['wczytany dokument', 'wczytane dokumenty', 'wczytanych dokumentów'], scans: ['strona skanu', 'strony skanów', 'stron skanów'],
  plans: ['plan pracy', 'plany pracy', 'planów pracy'], assessments: ['ocena lub dokument', 'oceny i dokumenty', 'ocen i dokumentów'], marks: ['ocena cząstkowa z dziennika', 'oceny cząstkowe z dziennika', 'ocen cząstkowych z dziennika'],
  templates: ['własny szablon', 'własne szablony', 'własnych szablonów'], files: ['kopia danych na dysku', 'kopie danych na dysku', 'kopii danych na dysku']
};

// Potwierdzenie i usunięcie. sel = { participants: [id], plans: [id], … }. Przy dużej liczbie pozycji albo usuwaniu wszystkiego
// trzeba wpisać słowo USUŃ – danych nie da się przywrócić.
async function removeData(sel, { all = false, note } = {}) {
  const { h, iconEl } = UI; let P;
  try { await flushAll(); P = await api.cleanup.preview(sel); } catch (e) { errToast(e); return; }
  const C = P.counts; const rows = Object.entries(COUNT_WORDS).filter(([k]) => C[k]);
  if (!rows.length) { UI.toast('Nie ma czego usuwać.', 'info'); return; }
  const total = ['participants', 'documents', 'plans', 'assessments', 'templates'].reduce((n, k) => n + C[k], 0);
  const strict = all || C.participants >= 5 || total >= 25; let word = '';
  const names = P.names.slice(0, 12).join(', ') + (P.names.length > 12 ? ` i ${P.names.length - 12} więcej` : '');
  const s = UI.sheet({
    title: all ? 'Usunąć wszystkie dane?' : 'Usunąć zaznaczone?', subtitle: 'Tego nie da się cofnąć.',
    body: h('div', { class: 'del-sheet' },
      h('ul', { class: 'del-list' }, rows.map(([k, w]) => h('li', null, h('b', null, String(C[k])), ' ', plural(C[k], ...w)))),
      names ? h('p', { class: 'muted small' }, `Osoby: ${names}.`) : null,
      C.participants && (C.cascade || C.marks) ? h('p', { class: 'small' }, 'Razem z uczestnikiem znikają jego oceny, dokumenty i skany.') : null,
      C.otherRoles ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, `W tym ${C.otherRoles} ${plural(C.otherRoles, 'dokument innej roli', 'dokumenty innych ról', 'dokumentów innych ról')} na tym komputerze.`)) : null,
      note ? h('p', { class: 'muted small' }, note) : null,
      strict ? field('Wpisz USUŃ, żeby potwierdzić', h('input', { class: 'input full', id: 'del-word', autocomplete: 'off', oninput: (e) => { word = e.target.value; } })) : null),
    actions: [{ label: 'Anuluj' }, { label: 'Usuń na zawsze', kind: 'danger primary', onClick: async () => {
      if (strict && word.trim().toLocaleUpperCase('pl') !== 'USUŃ') { UI.toast('Wpisz słowo USUŃ, żeby potwierdzić.', 'error'); document.getElementById('del-word').focus(); return false; }
      try {
        const r = await api.cleanup.remove(sel);
        // otwarte dokumenty i wyniki kompletu mogą wskazywać na usunięte dane
        Object.assign(state, { plan: null, assess: null, stats: null, prep: null, doc: null, deadlines: null }); Bulk.clear();
        await reloadData(); if (state.view === 'cleanup') state.cleanup = await api.cleanup.list();
        render(); if (document.body.classList.contains('mode-home')) window.Shell.renderHome();
        if (r.failed.length) UI.toast(`Dane usunięte, ale tych plików nie udało się skasować: ${r.failed.slice(0, 3).join(', ')}. Zamknij je w innym programie i usuń z folderu danych.`, 'error', 9000);
        else UI.toast('Usunięto', 'success', 2500);
      } catch (e) { errToast(e); return false; }
    } }]
  });
  if (strict) setTimeout(() => { const i = s.panel.querySelector('#del-word'); if (i) i.focus(); }, 60);
}

// ───────── widok: Usuwanie danych ─────────
const CLEAN = [
  { id: 'participants', icon: 'people', title: 'Uczestnicy', sub: 'z kartami, dokumentami, skanami i ocenami', row: (x) => [x.name, x.active ? '' : 'nieaktywny'] },
  { id: 'documents', icon: 'scan', title: 'Wczytane dokumenty i skany', sub: 'orzeczenia, IPR i oceny dołączone do kart', row: (x) => [`${x.who} – ${x.name || state.info.docTypes[x.type] || 'dokument'}`, [x.date ? fmtDate(x.date) : '', x.scans ? `${x.scans} ${plural(x.scans, 'skan', 'skany', 'skanów')}` : ''].filter(Boolean).join(' · ')] },
  { id: 'plans', icon: 'calendar', title: 'Plany pracy', sub: '', row: (x) => [`${PLAN_KIND[x.type]} – ${planPeriod(x)}`, x.workshop] },
  { id: 'assessments', icon: 'doc', title: 'Oceny, IPR i dokumenty ze wzorów', sub: '', row: (x) => [`${assessKind(x)} – ${x.name}`, assessPeriod(x)] },
  { id: 'marks', icon: 'check', title: 'Dziennik ocen', sub: 'oceny cząstkowe, całymi miesiącami', row: (x) => [cap(monthLabel(x.month + '-01')), [(allDocs() || x.id.split('|')[1] !== roleId()) && x.workshop, `${x.count} ${plural(x.count, 'ocena', 'oceny', 'ocen')}`].filter(Boolean).join(' · ')] },
  { id: 'templates', icon: 'scroll', title: 'Własne szablony', sub: '', row: (x) => [x.name, fmtDate(x.date)] },
  { id: 'files', icon: 'folder', title: 'Kopie danych na dysku', sub: 'zostają po wczytaniu pliku .shz albo po starszej wersji', row: (x) => (x.count ? ['Skany i wzory po zastąpionych danych', `${x.count} ${plural(x.count, 'plik', 'pliki', 'plików')}`] : [x.id, `${fmtDate(x.date)} · ${Math.max(1, Math.round(x.size / 1024))} KB`]) }
];
const cleanKey = (id) => 'cl-' + id;
const cleanSel = () => Object.fromEntries(CLEAN.map((c) => [c.id, [...Bulk.of(cleanKey(c.id))]]));

function viewCleanup() {
  const { h, iconEl, spinner } = UI; const D = state.cleanup;
  const bar = h('div', { class: 'toolbar' }, h('h1', null, 'Usuwanie danych'), h('div', { class: 'spacer' }), h('button', { class: 'btn', onclick: () => vaultExportSheet() }, iconEl('lock', 14), 'Najpierw zapisz kopię…'));
  if (!D) { api.cleanup.list().then((r) => { state.cleanup = r; if (state.view === 'cleanup') render(); }).catch(errToast); return h('div', null, bar, h('div', { class: 'page' }, h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, spinner(16), ' Liczę dane…')))); }
  const open = state.cleanOpen || (state.cleanOpen = {});
  const cats = CLEAN.map((c) => ({ ...c, items: D[c.id], ids: D[c.id].map((x) => x.id) })).filter((c) => c.items.length);
  const total = cats.reduce((n, c) => n + c.ids.length, 0); const picked = cats.reduce((n, c) => n + Bulk.sync(cleanKey(c.id), c.ids).size, 0); const all = total > 0 && picked === total;
  if (!total) return h('div', null, bar, h('div', { class: 'page' }, h('div', { class: 'card card-pad' }, h('div', { class: 'empty big' }, h('div', { class: 'empty-ic', html: icon('check', 30) }), h('h2', null, 'Nie ma tu żadnych wprowadzonych danych'), h('p', null, 'Ustawienia warsztatu i bank zajęć zostają – nie zawierają danych uczestników.')))));
  const everything = h('input', { type: 'checkbox', class: 'bulk-box', id: 'clean-all', checked: all, onclick: () => { cats.forEach((c) => Bulk.setAll(cleanKey(c.id), c.ids, !all)); rerenderKeep(); } }); everything.indeterminate = picked > 0 && !all;
  return h('div', { class: 'kit-view' }, bar,
    h('div', { class: 'page clean-page' },
      h('p', { class: 'kit-lead' }, 'Zaznacz pojedyncze pozycje, całe grupy albo wszystko. Rozwiń grupę, żeby wybrać kilka; Shift + klik zaznacza zakres.'),
      h('label', { class: 'clean-all card' }, everything, h('span', null, h('b', null, 'Wszystkie wprowadzone dane'), h('small', null, `${total} ${plural(total, 'pozycja', 'pozycje', 'pozycji')}. Ustawienia warsztatu i bank zajęć zostają.`))),
      cats.map((c) => { const k = cleanKey(c.id); const n = Bulk.of(k).size;
        return h('section', { class: 'clean-cat card', 'data-clean': c.id },
          h('div', { class: 'clean-head' }, h('label', null, Bulk.allBox(k, c.ids)), h('button', { class: 'clean-open', 'aria-expanded': open[c.id] ? 'true' : 'false', onclick: () => { open[c.id] = !open[c.id]; rerenderKeep(); } }, h('span', { class: 'kit-ic', html: icon(c.icon, 20) }), h('span', { class: 'kit-txt' }, h('b', null, c.title), c.sub ? h('small', null, c.sub) : null), h('span', { class: 'chip' + (n ? ' red' : '') }, n ? `${n} z ${c.ids.length}` : String(c.ids.length)), h('span', { class: 'clean-chev' + (open[c.id] ? ' on' : ''), html: icon('chevronR', 15) }))),
          open[c.id] ? h('div', { class: 'clean-rows' }, c.items.map((x) => { const [a, b] = c.row(x); return h('label', { class: 'clean-row' }, Bulk.box(k, x.id, c.ids, a), h('span', null, a), b ? h('small', null, b) : null); })) : null); }),
      roleId() && !allDocs() ? h('p', { class: 'muted small' }, 'Lista obejmuje plany, oceny i dziennik Twojej roli. Uczestnicy są wspólni dla wszystkich ról na tym komputerze.') : null),
    h('div', { class: 'kit-foot' }, h('span', null, picked ? h('b', null, `Zaznaczono ${picked} z ${total}`) : 'Nic nie jest zaznaczone.'), h('div', { class: 'spacer' }),
      h('button', { class: 'btn danger primary lg', id: 'clean-run', disabled: !picked, onclick: () => removeData(cleanSel(), { all }) }, iconEl('trash', 15), all ? 'Usuń wszystko' : 'Usuń zaznaczone')));
}

'use strict';
/* global UI, icon, api, state, render, go, field, errToast, fullName, fmtDate, plural, roleId, roleDef, roleWs, wsShort, wsById, groupOf, workMonth, hasMonthGroups, showPreview, rerenderKeep, openAssess, openPlan, openOwnNew, editOwn, openIntake, editParticipant, autoGrow, cap, monthLabel, ownPreviewSheet, saveAssessSoon, savePlanSoon */
// Trzy proste kroki: 1) kit – Moje dokumenty (zaznaczam, co mnie obowiązuje: gotowy szablon albo mój dokument),
// 2) dane uczestników (intake.js), 3) prepare – Przygotuj komplet: wszystkie dokumenty dla wszystkich osób jednym kliknięciem.

const kitItems = () => (state.kit ? state.kit.catalog.filter((c) => c.on) : []);
async function loadKit() { state.kit = await api.kit.get(); return state.kit; }
// własny dokument terapeuty zamiast gotowego szablonu (pierwszeństwo w całej aplikacji)
const kitOwnFor = (id) => { const c = state.kit && state.kit.catalog.find((x) => x.id === id && x.own); return c ? (state.own || []).find((t) => t.id === c.own) || null : null; };
const perText = (p) => { const a = p.from, b = p.to; if (a.slice(0, 7) === b.slice(0, 7)) return cap(monthLabel(a)); if (a.slice(5) === '01-01' && b.slice(5) === '12-31' && a.slice(0, 4) === b.slice(0, 4)) return `rok ${a.slice(0, 4)}`; return `${fmtDate(a)} – ${fmtDate(b)}`; };
const needRole = (title, text) => UI.h('div', null, UI.h('div', { class: 'toolbar' }, UI.h('h1', null, title)), UI.h('div', { class: 'page' }, UI.h('div', { class: 'card card-pad' }, UI.h('div', { class: 'empty big' }, UI.h('div', { class: 'empty-ic', html: icon('person', 30) }), UI.h('h2', null, 'Najpierw wybierz, kim jesteś'), UI.h('p', null, text), UI.h('button', { class: 'btn primary lg', onclick: () => window.Shell.pickRole(() => go(state.view)) }, 'Wybierz rolę')))));

// ───────── krok 1: Moje dokumenty ─────────
async function kitToggle(id, on) {
  const items = new Set(state.kit.items); if (on) items.add(id); else items.delete(id);
  try { state.kit = await api.kit.save([...items]); rerenderKeep(); } catch (e) { errToast(e); }
}
async function kitUseTemplate(c) {
  const { h } = UI;
  UI.sheet({ title: 'Wrócić do gotowego szablonu?', body: h('p', null, `„${c.title}” będzie znów powstawać z szablonu Sheherezady. Twój dokument „${c.ownName}” zostanie na liście „Moje dokumenty”, na dole.`),
    actions: [{ label: 'Anuluj' }, { label: 'Wróć do szablonu', kind: 'primary', onClick: async () => { try { await api.ownReplaces(c.own, ''); await loadKit(); state.own = await api.ownList(); render(); } catch (e) { errToast(e); } } }] });
}
async function kitPreview(c) {
  try {
    if (c.own) { const E = await api.ownOpen(c.own); const r = await api.ownPreview({ token: E.token, name: E.name, role: E.role, look: E.look, fields: E.fields, tables: E.tables, edits: {} }); api.ownCancel(E.token); ownPreviewSheet(r); return; }
    const r = await api.kit.samplePreview(c.id, state.kit.custom[c.id] || null);
    const s = UI.sheet({ title: c.title, subtitle: 'Przykład – tak będzie wyglądał dokument.', wide: true, body: UI.h('div', { class: 'paper-wrap' }, UI.h('div', { class: 'paper' + (r.format.landscape ? ' landscape' : ''), style: { fontFamily: r.fontCss, fontSize: r.format.size + 'pt', padding: `${r.format.marginCm}cm` }, html: r.html })), actions: [{ label: 'Zmień pod siebie', onClick: () => { kitCustomSheet(c); } }, { label: 'W porządku', kind: 'primary' }] });
    s.panel.classList.add('preview-sheet');
  } catch (e) { errToast(e); }
}
// lekka zmiana szablonu: tytuł, nazwy i ukrywanie rozdziałów, własne punkty
async function kitCustomSheet(c) {
  const { h, iconEl } = UI; let S;
  try { S = await api.kit.sections(c.id); } catch (e) { errToast(e); return; }
  const cur = S.custom || {}; const v = { title: cur.title || '', sections: JSON.parse(JSON.stringify(cur.sections || {})), extra: JSON.parse(JSON.stringify(cur.extra || [])) };
  const extraBox = h('div');
  const drawExtra = () => extraBox.replaceChildren(...v.extra.map((x, i) => h('div', { class: 'kc-extra' }, h('div', { class: 'kc-row' }, h('input', { class: 'input full', placeholder: 'Tytuł punktu, np. Uwagi opiekuna', value: x.heading || '', oninput: (e) => { x.heading = e.target.value; } }), h('button', { class: 'icon-btn', title: 'Usuń punkt', onclick: () => { v.extra.splice(i, 1); drawExtra(); }, html: icon('trash', 14) })), h('textarea', { class: 'input full', rows: 2, placeholder: 'Treść (puste = kropki do wpisania ręcznie)', value: x.text || '', oninput: (e) => { x.text = e.target.value; } }))));
  drawExtra();
  const rows = S.sections.map((s) => {
    const o = v.sections[s.key] || (v.sections[s.key] = {});
    const inp = h('input', { class: 'input full', value: o.label || s.label, disabled: !!o.hide, oninput: (e) => { o.label = e.target.value.trim() === s.label ? '' : e.target.value; } });
    return h('div', { class: 'kc-row' }, h('input', { type: 'checkbox', checked: !o.hide, title: 'Pokaż rozdział w dokumencie', onchange: (e) => { o.hide = !e.target.checked; inp.disabled = o.hide; } }), inp);
  });
  UI.sheet({ title: `Zmień: ${c.title}`, wide: true, subtitle: 'Zmiana zostaje w Twoim zestawie i działa w każdym następnym dokumencie. Treść wpisuje się dalej sama.',
    body: h('div', { class: 'kc' },
      field('Tytuł dokumentu', h('input', { class: 'input full', id: 'kc-title', value: v.title || S.title, oninput: (e) => { v.title = e.target.value.trim() === S.title ? '' : e.target.value; } })),
      rows.length ? field('Rozdziały – odznacz zbędne, wpisz własną nazwę', h('div', null, rows)) : null,
      field('Własne punkty na końcu', h('div', null, extraBox, h('button', { class: 'btn sm', onclick: () => { v.extra.push({ heading: '', text: '' }); drawExtra(); } }, iconEl('plus', 12), 'Dodaj punkt')))),
    actions: [
      ...(S.custom ? [{ label: 'Przywróć oryginał', onClick: async () => { try { state.kit = await api.kit.custom(c.id, null); render(); } catch (e) { errToast(e); return false; } } }] : [{ label: 'Anuluj' }]),
      { label: 'Podgląd', onClick: async () => { try { const r = await api.kit.samplePreview(c.id, v); ownPreviewSheet(r, 'Przykład z Twoimi zmianami.'); } catch (e) { errToast(e); } return false; } },
      { label: 'Zapisz', kind: 'primary', onClick: async () => { try { state.kit = await api.kit.custom(c.id, v); UI.toast('Szablon zmieniony', 'success', 2000); render(); } catch (e) { errToast(e); return false; } } }] });
}
function kitRow(c) {
  const { h, iconEl } = UI;
  const src = !c.on ? null : c.own ? h('span', { class: 'chip green', title: c.ownName }, 'mój dokument') : h('span', { class: 'chip ' + (c.changed ? 'orange' : 'blue') }, c.changed ? 'szablon zmieniony' : 'gotowy szablon');
  const b = (label, ic, fn, title) => h('button', { class: 'btn plain sm', title, onclick: fn }, iconEl(ic, 13), label);
  return h('div', { class: 'kit-row' + (c.on ? ' on' : ''), 'data-kit': c.id },
    h('label', { class: 'kit-main' }, h('input', { type: 'checkbox', checked: c.on, onchange: (e) => kitToggle(c.id, e.target.checked) }), h('span', { class: 'kit-ic', html: icon(c.icon, 20) }), h('span', { class: 'kit-txt' }, h('b', null, c.title), h('small', null, c.own && c.type !== 'own' ? `Twój dokument: ${c.ownName}` : c.desc))),
    c.on ? h('div', { class: 'kit-acts' }, src, b('Zobacz', 'eye', () => kitPreview(c)),
      c.own ? [b('Popraw', 'pen', () => editOwn(c.own)), c.type !== 'own' ? b('Wróć do szablonu', 'refresh', () => kitUseTemplate(c)) : null]
        : [b('Zmień', 'pen', () => kitCustomSheet(c), 'Tytuł, rozdziały i własne punkty'), b('Mam swój', 'upload', () => openOwnNew(c), 'Wgraj swój dokument: Word, PDF, skan albo zdjęcie')]) : null);
}
function viewKit() {
  const { h, iconEl } = UI;
  if (!roleId()) return needRole('Moje dokumenty', 'Od roli zależy, które dokumenty zobaczysz na liście.');
  const K = state.kit; const groups = [...new Set(K.catalog.map((c) => c.group))]; const n = kitItems().length;
  return h('div', { class: 'kit-view' },
    h('div', { class: 'toolbar' }, h('h1', null, 'Moje dokumenty'), h('div', { class: 'spacer' }), h('button', { class: 'btn', onclick: () => openOwnNew() }, iconEl('plus', 14), 'Dodaj inny dokument')),
    h('div', { class: 'page kit-page' },
      h('p', { class: 'kit-lead' }, 'Zaznacz dokumenty, które Cię obowiązują. Szablon możesz przyjąć, zmienić albo zastąpić swoim – ', h('b', null, 'Twój dokument ma zawsze pierwszeństwo'), '.'),
      groups.map((g) => h('section', { class: 'kit-group card' }, h('h3', null, g), K.catalog.filter((c) => c.group === g).map(kitRow)))),
    h('div', { class: 'kit-foot' }, h('span', null, h('b', null, String(n)), ` ${plural(n, 'dokument', 'dokumenty', 'dokumentów')} w zestawie`), h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary lg', id: 'kit-next', disabled: !n, onclick: async () => { try { state.kit = await api.kit.save(state.kit.items); await go('prepare'); } catch (e) { errToast(e); } } }, 'Dalej: przygotuj komplet', iconEl('chevronR', 15))));
}

// ───────── krok 3: Przygotuj komplet ─────────
function prepState() {
  const ids = kitItems().map((c) => c.id); const grp = groupOf(roleId()).map((p) => p.id); // osoby z grupy miesiąca roboczego
  // zmiana roli albo zestawu = nowy wybór
  const key = `${roleId()}|${workMonth()}|${ids.join()}|${grp.join()}`;
  if (!state.prep || state.prep.key !== key) state.prep = { key, docs: new Set(ids.filter((id) => id !== 'complex')), dates: {}, periods: {}, people: new Set(grp), result: null, busy: null };
  return state.prep;
}
async function prepRun() {
  const P = state.prep; await savePlanSoon.flush(); await saveAssessSoon.flush();
  P.busy = { text: 'Zaczynam…', done: 0, total: 1 }; render();
  try {
    const r = await api.kit.run({ jobs: [...P.docs].map((id) => ({ id, date: P.dates[id] || null })), people: [...P.people] });
    P.result = r.docs; P.errors = r.errors; [state.plans, state.assessments] = await Promise.all([api.listPlans(), api.listAssessments()]);
  } catch (e) { errToast(e); }
  P.busy = null; render(); document.getElementById('content').scrollTop = 0;
}
async function prepExport(format) {
  const P = state.prep; P.busy = { text: 'Zapisuję…', done: 0, total: P.result.length }; render();
  let r = null; try { r = await api.kit.export({ docs: P.result, format }); } catch (e) { errToast(e); }
  P.busy = null; render();
  if (!r) return;
  const { h, iconEl } = UI;
  UI.sheet({ title: r.errors.length ? 'Zapisano część dokumentów' : 'Komplet zapisany', body: h('div', null, h('p', null, `${r.saved} ${plural(r.saved, 'plik', 'pliki', 'plików')} ${format === 'pdf' ? 'PDF' : 'Word'} – każda osoba ma swój folder.`), r.errors.map((x) => h('div', { class: 'note-box warn' }, iconEl('warn', 15), h('div', null, x)))), actions: [{ label: 'Zamknij' }, { label: 'Pokaż folder', kind: 'primary', onClick: () => { api.openFile(r.path); } }] });
}
const prepOpen = (d) => { state.prep.at = d.id; return d.kind === 'plan' ? openPlan(d.id) : openAssess(d.id); };
async function prepBack() { try { await savePlanSoon.flush(); await saveAssessSoon.flush(); state.prep.result = await api.kit.recheck(state.prep.result); } catch (e) { errToast(e); } state.prep.at = null; await go('prepare'); }
// pasek w edytorze dokumentu otwartego z kompletu
function prepBar() {
  const P = state.prep; if (!P || !P.at || !P.result || !['plan', 'assess', 'iprmod', 'tpl', 'ownDoc'].includes(state.view)) return null;
  const { h, iconEl } = UI; const i = P.result.findIndex((d) => d.id === P.at); if (i < 0) return null;
  const todo = P.result.filter((d, k) => k !== i && d.missing.length); const next = P.result.slice(i + 1).find((d) => d.missing.length) || todo[0]; const cur = P.result[i];
  return h('div', { class: 'prep-bar' }, h('button', { class: 'btn sm', id: 'prep-back', onclick: prepBack }, iconEl('chevronL', 13), 'Wróć do kompletu'), h('span', null, cur.missing.length ? `Brakuje: ${cur.missing.slice(0, 4).join(', ')}${cur.missing.length > 4 ? ` i ${cur.missing.length - 4} więcej` : ''}` : 'Ten dokument jest gotowy.'), h('div', { class: 'spacer' }), next ? h('button', { class: 'btn primary sm', onclick: async () => { await saveAssessSoon.flush(); P.result = await api.kit.recheck(P.result); prepOpen(next); } }, 'Następny do uzupełnienia', iconEl('chevronR', 13)) : null);
}

function viewPrepare() {
  const { h, iconEl, spinner } = UI;
  if (!roleId()) return needRole('Przygotuj komplet', 'Od roli zależy zestaw dokumentów i grupa uczestników.');
  const P = prepState(); const items = kitItems();
  const bar = (extra) => h('div', { class: 'toolbar' }, h('h1', null, 'Przygotuj komplet'), h('div', { class: 'spacer' }), extra);
  if (P.busy) return h('div', null, bar(), h('div', { class: 'page editor' }, h('div', { class: 'card card-pad prep-busy' }, spinner(22), h('div', { style: { flex: 1 } }, h('b', { id: 'prep-text' }, P.busy.text), h('div', { class: 'progress' }, h('div', { id: 'prep-pct', style: { width: '0%' } }))))));
  if (P.result) return viewPrepResult(bar);
  if (!items.length) return h('div', null, bar(), h('div', { class: 'page' }, h('div', { class: 'card card-pad' }, h('div', { class: 'empty big' }, h('div', { class: 'empty-ic', html: icon('list', 30) }), h('h2', null, 'Zestaw jest pusty'), h('p', null, 'Najpierw zaznacz dokumenty, które Cię obowiązują.'), h('button', { class: 'btn primary lg', onclick: () => go('kit') }, 'Wybierz dokumenty')))));
  const all = state.participants.filter((p) => p.active !== false); const grp = groupOf(roleId()); const list = [...grp, ...all.filter((p) => !grp.includes(p))];
  const docs = items.filter((c) => P.docs.has(c.id)); const per = docs.filter((c) => c.scope === 'participant').length; const total = docs.length - per + per * P.people.size;
  const lack = (p) => [!p.birthDate && 'data urodzenia', !(p.disability && p.disability.degree) && 'stopień'].filter(Boolean);
  const S = state.settings.profile; const wtz = [!String(S.institution || state.settings.template.header || '').trim() && 'nazwa warsztatu', !String(S.name || '').trim() && !(roleWs() || {}).instructor && 'Twoje imię i nazwisko'].filter(Boolean);
  const setDate = (c) => async (e) => { if (!e.target.value) return; P.dates[c.id] = e.target.value; try { P.periods[c.id] = await api.kit.period(c.id, e.target.value); } catch (x) { errToast(x); } rerenderKeep(); };
  const ppl = (on) => { P.people = new Set(on ? list.map((p) => p.id) : []); rerenderKeep(); };
  return h('div', { class: 'kit-view' }, bar(h('button', { class: 'btn', onclick: () => go('kit') }, iconEl('list', 14), 'Zmień zestaw')),
    h('div', { class: 'page prep-page' },
      wtz.length ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, `Do nagłówka i podpisu brakuje: ${wtz.join(', ')}. `, h('button', { class: 'btn sm', onclick: () => { state.settingsTab = 'general'; go('settings'); } }, 'Uzupełnij raz na zawsze'))) : null,
      h('div', { class: 'prep-grid' },
        h('section', { class: 'card card-pad' }, h('h3', null, '1. Dokumenty'),
          items.map((c) => h('div', { class: 'prep-doc', 'data-prep': c.id }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: P.docs.has(c.id), onchange: (e) => { if (e.target.checked) P.docs.add(c.id); else P.docs.delete(c.id); rerenderKeep(); } }), h('span', null, h('b', null, c.own ? c.ownName : c.title), h('small', null, `${c.scope === 'group' ? 'dla grupy' : 'dla każdej osoby'} · ${perText(P.periods[c.id] || c.period)}`))),
            h('input', { class: 'input prep-date', type: 'date', title: 'Dowolny dzień z okresu, którego dotyczy dokument', value: P.dates[c.id] || c.date, onchange: setDate(c) })))),
        h('section', { class: 'card card-pad' }, h('div', { class: 'prep-head' }, h('h3', null, hasMonthGroups() ? `2. Uczestnicy – ${monthLabel(workMonth() + '-01')}` : '2. Uczestnicy'), h('div', { class: 'spacer' }), hasMonthGroups() ? h('button', { class: 'btn plain sm', onclick: () => go('month') }, 'zmień grupę') : null, list.length ? [h('button', { class: 'btn plain sm', onclick: () => ppl(true) }, 'wszyscy'), h('button', { class: 'btn plain sm', onclick: () => ppl(false) }, 'nikt')] : null),
          list.length ? h('div', { class: 'prep-people' }, list.map((p) => { const l = lack(p); return h('div', { class: 'prep-person' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-who': p.id, checked: P.people.has(p.id), onchange: (e) => { if (e.target.checked) P.people.add(p.id); else P.people.delete(p.id); rerenderKeep(); } }), `${p.lastName} ${p.firstName}`), l.length ? h('button', { class: 'chip orange', title: 'Uzupełnij kartę uczestnika', onclick: () => editParticipant(p) }, `brak: ${l.join(', ')}`) : null); }))
            : h('div', { class: 'empty' }, h('p', null, 'Nie ma jeszcze uczestników. Wrzuć ich dotychczasowe dokumenty, a karty wypełnią się same.')),
          h('button', { class: 'btn sm', onclick: () => openIntake() }, iconEl('upload', 13), 'Dodaj z dokumentów')))),
    h('div', { class: 'kit-foot' }, h('span', null, 'Dane, okresy i oceny wpiszą się same. Zmienisz wszystko przed zapisem.'), h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary lg', id: 'prep-run', disabled: !total, onclick: prepRun }, iconEl('wand', 16), total ? `Przygotuj ${total} ${plural(total, 'dokument', 'dokumenty', 'dokumentów')}` : 'Zaznacz dokumenty')));
}
function viewPrepResult(bar) {
  const { h, iconEl } = UI; const P = state.prep; const R = P.result; const ok = R.filter((d) => !d.missing.length).length; const names = [...new Set(R.map((d) => d.name))];
  return h('div', { class: 'kit-view' }, bar(h('button', { class: 'btn', onclick: () => { P.result = null; render(); } }, iconEl('chevronL', 13), 'Zmień wybór')),
    h('div', { class: 'page prep-page' },
      (P.errors || []).map((x) => h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, x))),
      h('p', { class: 'kit-lead' }, h('b', null, `Gotowe: ${ok} z ${R.length}.`), ok < R.length ? ' Pozostałe mają puste miejsca – kliknij i dopisz albo zapisz tak, jak jest.' : ' Możesz zapisać wszystko naraz.'),
      names.map((n) => h('section', { class: 'kit-group card' }, h('h3', null, n === 'grupa' ? `Grupa – ${wsShort(roleWs())}` : n),
        R.filter((d) => d.name === n).map((d) => h('button', { class: 'prep-res', 'data-res': d.id, onclick: () => prepOpen(d) }, h('span', { class: 'pr-ic ' + (d.missing.length ? 'todo' : 'ok'), html: icon(d.missing.length ? 'pen' : 'check', 14) }), h('span', { class: 'kit-txt' }, h('b', null, d.title), h('small', null, d.missing.length ? `Uzupełnij: ${d.missing.slice(0, 3).join(', ')}${d.missing.length > 3 ? ` i ${d.missing.length - 3} więcej` : ''}` : perText(d.period))), d.own ? h('span', { class: 'chip green' }, 'mój dokument') : null, h('span', { class: 'pr-go', html: icon('chevronR', 14) })))))),
    h('div', { class: 'kit-foot' }, h('span', null, 'Zapis do jednego folderu, osobny podfolder dla każdej osoby.'), h('div', { class: 'spacer' }), h('button', { class: 'btn lg', id: 'prep-pdf', onclick: () => prepExport('pdf') }, 'Zapisz PDF'), h('button', { class: 'btn primary lg', id: 'prep-docx', onclick: () => prepExport('docx') }, iconEl('doc', 15), 'Zapisz wszystkie do Worda')));
}
api.on('kit:progress', (p) => { const t = document.getElementById('prep-text'), b = document.getElementById('prep-pct'); if (t) t.textContent = p.text; if (b) b.style.width = `${Math.round((p.done / Math.max(1, p.total)) * 100)}%`; });

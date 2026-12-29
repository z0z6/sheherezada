'use strict';
/* global UI, icon, api, state, render, go, errToast, plural, cap, monthLabel, MONTHS, todayIso, Groups, roleId, roleWs, isSpec, saveSettings, groupOf, openIntake, editParticipant, rerenderKeep, describeDis, loadKit */
// Miesiąc roboczy i grupa miesiąca: terapeuta pracowni zaznacza, kto ma u niego zajęcia np. w styczniu – plany, oceny
// i komplet powstają potem dla tych osób. Psycholog i logopeda pracują ze wszystkimi swoimi uczestnikami.

const workMonth = () => Groups.workMonth(state.settings.shell, todayIso());
const hasMonthGroups = () => !!roleWs() && !isSpec(roleWs());
// data nowego dokumentu miesięcznego: dziś, a gdy miesiąc roboczy jest inny – jego pierwszy dzień
const workDate = () => { const m = workMonth(); return m === Groups.ym(todayIso()) ? todayIso() : `${m}-01`; };
const monthName = (m) => cap(monthLabel(m + '-01'));
const IN_MONTH = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const inMonth = (m) => `${m.slice(5) === '09' ? 'we' : 'w'} ${IN_MONTH[+m.slice(5) - 1]}`;
const groupInfo = (m = workMonth()) => Groups.resolve(state.groups, state.participants, roleWs(), m, m);

async function setWorkMonth(m) {
  await saveSettings({ shell: { month: m, monthSet: Groups.ym(todayIso()) } }, true);
  state.prep = null;
  try { await loadKit(); } catch (e) { errToast(e); }
}
const monthNav = (redraw) => { const { h } = UI; const m = workMonth(); const step = (n) => async () => { await setWorkMonth(Groups.shift(m, n)); redraw(); };
  return h('div', { class: 'month-nav' }, h('button', { class: 'icon-btn', title: 'Poprzedni miesiąc', 'data-month': '-1', onclick: step(-1), html: icon('chevronL', 16) }), h('b', null, monthName(m)), h('button', { class: 'icon-btn', title: 'Następny miesiąc', 'data-month': '1', onclick: step(1), html: icon('chevronR', 16) })); };

async function saveGroup(ids) { try { state.groups = await api.setGroup(roleId(), workMonth(), ids); state.prep = null; } catch (e) { errToast(e); } }

function viewMonth() {
  const { h, iconEl } = UI;
  const m = workMonth(); const G = groupInfo(m); const on = new Set(G.list.map((p) => p.id));
  const all = state.participants.filter((p) => p.active !== false); const n = on.size;
  const save = async (ids, at) => { await saveGroup([...ids]); rerenderKeep(); const el = at && document.querySelector(`[data-person="${CSS.escape(at)}"] input`); if (el) el.focus({ preventScroll: true }); };
  const prev = Object.keys((state.groups || {})[roleId()] || {}).filter((k) => k < m).sort().pop();
  const bar = h('div', { class: 'toolbar' }, h('h1', null, 'Kto ma u Ciebie zajęcia?'), h('div', { class: 'spacer' }), monthNav(render));
  if (!all.length) return h('div', null, bar, h('div', { class: 'page' }, h('div', { class: 'card card-pad' }, h('div', { class: 'empty big' }, h('div', { class: 'empty-ic', html: icon('people', 30) }), h('h2', null, 'Najpierw dodaj uczestników'), h('p', null, 'Wrzuć ich dokumenty albo wpisz dane ręcznie. Potem zaznaczysz, kto ma zajęcia w danym miesiącu.'), h('button', { class: 'btn primary lg', onclick: openIntake }, iconEl('upload', 15), 'Dodaj uczestników')))));
  return h('div', { class: 'kit-view' }, bar,
    h('div', { class: 'page month-page' },
      h('p', { class: 'kit-lead' }, `Zaznacz osoby, które są pod Twoją opieką ${inMonth(m)}. Dla nich powstaną plany, oceny i komplet dokumentów.`),
      G.source !== 'chosen' ? h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, G.source === 'near' ? `To propozycja: tak samo jak ${inMonth(G.month)}. Popraw ją i zatwierdź.` : 'To propozycja: osoby przypisane do Twojej pracowni. Popraw ją i zatwierdź.')) : null,
      h('div', { class: 'month-tools' }, h('button', { class: 'btn sm', id: 'month-all', onclick: () => save(all.map((p) => p.id)) }, 'Zaznacz wszystkich'), h('button', { class: 'btn sm', id: 'month-none', onclick: () => save([]) }, 'Odznacz wszystkich'),
        prev && G.source === 'chosen' ? h('button', { class: 'btn sm', onclick: () => save(state.groups[roleId()][prev]) }, iconEl('copy', 12), `Tak jak ${inMonth(prev)}`) : null),
      h('div', { class: 'month-grid' }, all.map((p) => h('label', { class: 'month-card' + (on.has(p.id) ? ' on' : ''), 'data-person': p.id },
        h('input', { type: 'checkbox', checked: on.has(p.id), onchange: (e) => { if (e.target.checked) on.add(p.id); else on.delete(p.id); save(on, p.id); } }),
        h('span', { class: 'kit-txt' }, h('b', null, `${p.lastName} ${p.firstName}`), h('small', null, describeDis(p.disability) || 'brak danych z orzeczenia'))))),
      h('button', { class: 'btn plain sm', onclick: openIntake }, iconEl('plus', 12), 'Brakuje kogoś? Dodaj uczestników')),
    h('div', { class: 'kit-foot' }, h('span', null, h('b', null, String(n)), ` ${plural(n, 'osoba', 'osoby', 'osób')} ${inMonth(m)}`), h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary lg', id: 'month-ok', onclick: async () => { await saveGroup([...on]); window.Shell.setupDone(); } }, iconEl('check', 15), G.source === 'chosen' ? 'Gotowe' : 'Zatwierdź grupę')));
}

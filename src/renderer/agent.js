'use strict';
/* global UI, icon, api, state, go, render, errToast, plural, aiReady, aiOn, aiName, needAi, saveSettings, roleId, kitOwnFor, openOwnNew, rerenderKeep, savePlanSoon, saveAssessSoon, aiPlan, wsById */
// Wybór przy kafelku dokumentu („mam swój wzór” / „od podstaw”) i praca agenta AI nad dokumentem.
// Agent zawsze tylko proponuje – do dokumentu trafia to, co użytkownik zostawi zaznaczone.

// Okno „agent pracuje”: zamknięcie przerywa czekanie (wynik zostaje pominięty). Zwraca wynik albo null.
async function agentRun(title, text, fn) {
  const { h, spinner } = UI; let closed = false;
  const s = UI.sheet({ title, body: h('div', { class: 'agent-busy' }, spinner(22), h('div', null, h('p', null, text), h('p', { class: 'muted small' }, 'Zwykle trwa to od kilkunastu sekund do paru minut.'))), actions: [{ label: 'Nie czekaj – dokończę bez AI' }], onClose: () => { closed = true; } });
  try { const r = await fn(); if (closed) return null; s.close(); return r; } catch (e) { if (!closed) { s.close(); errToast(e); } return null; }
}
// przełącznik „użyj agenta” albo informacja, że AI jest wyłączone
function agentSwitch(on, onChange, textOn, textOff) {
  const { h, iconEl } = UI;
  if (aiReady()) return h('label', { class: 'agent-line' }, h('input', { type: 'checkbox', id: 'agent-on', checked: on, onchange: (e) => onChange(e.target.checked) }), h('span', null, h('b', null, `Użyj agenta AI (${aiName()}). `), textOn));
  return h('div', { class: 'agent-line off' }, iconEl('sparkles', 15), h('span', null, textOff, ' ', h('button', { class: 'btn plain sm', type: 'button', onclick: () => { document.querySelectorAll('.sheet-overlay').forEach((x) => x.remove()); window.Shell.openTask({ run: () => go('ai') }); } }, 'Włącz w Centrum AI')));
}

// ───────── pytanie przy kafelku ─────────
const sourceMem = (slot) => (((state.settings.shell.source || {})[roleId()]) || {})[slot] || '';
// slot – id pozycji zestawu (plan-month, half, tpl:diagnoza…); scratch(opts) – otwarcie okna tworzenia
function askSource({ slot, title, scratch }) {
  const { h } = UI; const item = (state.kit && state.kit.catalog.find((c) => c.id === slot)) || { id: slot, title, scope: 'participant' }; const mine = kitOwnFor(slot);
  let remember = false, agent = aiReady();
  const useOwn = () => scratch({ agent }); // własny wzór ma pierwszeństwo w oknach tworzenia
  const useScratch = () => scratch({ agent, builtin: true });
  const upload = () => window.Shell.openTask({ title, run: () => openOwnNew({ ...item, flow: true }) });
  const mem = sourceMem(slot); if (mem === 'scratch') return useScratch(); if (mem === 'own' && mine) return useOwn();
  const keep = (v) => { if (remember) saveSettings({ shell: { source: { [roleId()]: { [slot]: v } } } }, true); };
  let s;
  const card = (id, ic, head, text, fn) => h('button', { class: 'source-card', id, onclick: () => { s.close(); fn(); } }, h('span', { class: 'source-ic', html: icon(ic, 28) }), h('b', null, head), h('span', null, text));
  s = UI.sheet({ title: mine ? 'Jak przygotować ten dokument?' : 'Masz gotowy wzór tego dokumentu?', subtitle: title, wide: true,
    body: h('div', null, h('div', { class: 'source-cards' },
      mine ? card('source-own', 'scroll', 'Użyj mojego wzoru', `„${mine.name}”`, () => { keep('own'); useOwn(); })
        : card('source-upload', 'scan', 'Tak, mam swój wzór', 'Wrzucę dokument, który obowiązuje w naszym WTZ: Word, plik tekstowy, PDF, skan albo zdjęcie. Nowy będzie wyglądał tak samo.', () => { keep('own'); upload(); }),
      card('source-scratch', 'wand', mine ? 'Przygotuj od podstaw' : 'Nie, przygotuj od podstaw', 'Dokument powstanie z danych uczestników, dziennika ocen i banku zajęć.', () => { keep('scratch'); useScratch(); })),
    mine ? h('button', { class: 'btn plain', id: 'source-other', onclick: () => { s.close(); upload(); } }, 'Wgraj inny wzór') : null,
    agentSwitch(agent, (v) => { agent = v; }, 'Dopracuje treść, a Ty zdecydujesz, co przyjąć.', 'Dokument powstanie bez AI.'),
    h('label', { class: 'check source-keep' }, h('input', { type: 'checkbox', id: 'source-keep', onchange: (e) => { remember = e.target.checked; } }), 'Nie pytaj więcej o ten dokument')) });
}

// ───────── praca agenta nad otwartym dokumentem ─────────
const agentBtn = (kind, id) => (aiOn() ? UI.h('button', { class: 'btn ai', id: 'agent-fill', title: 'Agent AI zaproponuje treść pól na podstawie danych z programu', onclick: () => { if (needAi()) agentFill(kind, id); } }, UI.iconEl('sparkles', 14), 'Wypełnij z AI') : null);

// po utworzeniu dokumentu z kafelka: plan – dobór zajęć, ocena – opisy i wnioski, pozostałe – pola
function agentStart() {
  if (!aiReady()) return null;
  if (state.view === 'plan') return state.plan.type === 'year' ? agentFill('plans', state.plan.id) : aiPlan(document.createElement('button'));
  if (state.view === 'assess') return agentAssess(state.assess);
  if (['iprmod', 'tpl', 'ownDoc'].includes(state.view)) return agentFill('assessments', state.assess.id);
  return null;
}

// propozycje z polami wyboru; accept(wybrane) zapisuje dokument
function agentSheet({ items, provider, accept }) {
  const { h } = UI; const on = new Set(items.map((_, i) => i));
  UI.sheet({ title: 'Propozycja agenta AI', wide: true, subtitle: `${provider ? provider + ' · ' : ''}Sprawdź treść. Odznacz to, czego nie chcesz przyjąć.`,
    body: h('div', { class: 'agent-items' }, items.map((x, i) => h('label', { class: 'agent-item' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { if (e.target.checked) on.add(i); else on.delete(i); } }),
      h('div', null, h('b', null, x.label), x.old ? h('div', { class: 'diff-old pre' }, x.old) : null, h('div', { class: 'diff-new pre' }, x.rows ? x.rows.map((r) => r.join(' | ')).join('\n') : x.text))))),
    actions: [{ label: 'Odrzuć wszystko' }, { label: 'Przyjmij zaznaczone', kind: 'primary', onClick: async () => { const sel = items.filter((_, i) => on.has(i)); if (!sel.length) { UI.toast('Zaznacz co najmniej jedną pozycję.', 'error'); return false; } try { await accept(sel); rerenderKeep(); UI.toast(`Przyjęto ${sel.length} ${plural(sel.length, 'propozycję', 'propozycje', 'propozycji')}`, 'success', 2200); } catch (e) { errToast(e); return false; } } }] });
}
async function agentFill(kind, id) {
  await savePlanSoon.flush(); await saveAssessSoon.flush();
  const r = await agentRun('Agent AI wypełnia dokument', 'Korzysta z karty uczestnika, dziennika ocen i poprzedniego dokumentu. Nie dostaje danych osobowych.', () => api.aiFill(kind, id));
  const cur = () => (kind === 'plans' ? state.plan : state.assess);
  if (!r || !cur() || cur().id !== id) return;
  agentSheet({ ...r, accept: async (sel) => { await savePlanSoon.flush(); await saveAssessSoon.flush(); const doc = await api.aiFillAccept(kind, id, sel.map(({ key, text, rows }) => ({ key, text, rows }))); if (kind === 'plans') state.plan = doc; else state.assess = doc; } });
}
// ocena okresowa: redakcja opisów obszarów oraz podsumowanie i zalecenia w jednym oknie
async function agentAssess(a) {
  await saveAssessSoon.flush();
  const r = await agentRun('Agent AI pisze ocenę', 'Redaguje opisy z dziennika ocen, potem układa podsumowanie i zalecenia. Nie dostaje danych osobowych.', async () => {
    const p = await api.aiPolishAssessment(a.id); const c = await api.aiConclusions(a.id).catch(() => null); return { p, c };
  });
  if (!r || !state.assess || state.assess.id !== a.id) return;
  const names = new Map(state.workshops.flatMap((w) => w.areas).map((x) => [x.id, x.name]));
  const items = [...Object.entries(r.p.items).map(([id, text]) => ({ label: names.get(id) || id, old: (a.sections[id] || {}).text, text, set: () => { a.sections[id] = { text, auto: false }; } })),
    ...(r.c && r.c.summary ? [{ label: 'Podsumowanie', old: a.summary, text: r.c.summary, set: () => { a.summary = r.c.summary; a.summaryAuto = false; } }] : []),
    ...(r.c && r.c.recommendations ? [{ label: 'Zalecenia', old: a.recommendations, text: r.c.recommendations, set: () => { a.recommendations = r.c.recommendations; a.recommendationsAuto = false; } }] : []),
    ...(r.c && r.c.stance && a.stance ? [{ label: 'Uzasadnienie stanowiska rady programowej', text: r.c.stance, set: () => { a.stance.text = [a.stance.text, r.c.stance].filter(Boolean).join(' '); a.stance.auto = false; } }] : [])];
  agentSheet({ items, provider: r.p.provider, accept: async (sel) => { sel.forEach((x) => x.set()); state.assess = await api.saveAssessment(a); } });
}

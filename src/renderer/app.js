'use strict';
/* global viewIntake, openIntake, viewOwnNew, viewOwnEdit, viewOwnDoc, ownSection, UI, icon, api, h, iconEl, toast, sheet, toggle, segmented, select, spinner, group, row, busy, settingsAi, refreshAccounts, refreshLocal, bindAiEvents, ACCOUNTS, viewDocs, openDocs, participantDisabilitySection, participantDocsSection, describeDis */

const state = {
  info: null, settings: null, hasApiKey: false, claudePath: null,
  view: 'plans',
  workshops: [], participants: [], plans: [], assessments: [],
  plan: null, planProblems: [],
  assess: null, stats: null,
  marks: { workshopId: null, date: null, mode: 'plan' },
  planFilter: '', assessFilter: 'all', peopleFilter: '',
  wsId: null, openDays: {}, doc: null,
  settingsTab: 'general',
  accounts: {}, acc: {}, local: { status: null, pulling: null, installing: false, log: '' }, aiView: null, aiAdvanced: false,
  deadlines: null, openMonths: {},
  groups: {}, cleanup: null,
  intake: null, own: [], ownNew: null, ownEdit: null, ownTpl: null
};

// ───────────────────────── narzędzia ─────────────────────────
const pad2 = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayIso = () => isoDate(new Date());
const fmtDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : '—'; };
const DAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const parseIso = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; };
const dayLabel = (s) => { const d = parseIso(s); return d ? `${DAYS[d.getDay()]}, ${fmtDate(s)}` : ''; };
const monthLabel = (s) => { const d = parseIso(s); return d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : ''; };
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, a, b, c) => { if (n === 1) return a; const d = n % 10, t = n % 100; return d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? b : c; };
const fullName = (p) => [p && p.firstName, p && p.lastName].filter(Boolean).join(' ');
const shortName = (p) => [p && p.firstName, p && p.lastName ? p.lastName.charAt(0) + '.' : ''].filter(Boolean).join(' ');
function errToast(e) { toast(e.message || String(e), 'error', 7000); }
const PLAN_KIND = { day: 'Dzienny', week: 'Tygodniowy', month: 'Miesięczny', year: 'Roczny' };
const ASSESS_KIND = { month: 'Miesięczna', half: 'Półroczna', year: 'Roczna', complex: 'Kompleksowa', iprmod: 'Modyfikacja IPR', tpl: 'Wzór', own: 'Własny szablon' };
const KIND_CHIP = { day: 'teal', week: 'blue', month: 'purple', year: 'blue', half: 'teal', complex: 'orange', iprmod: 'pink', tpl: 'gold', own: 'gold' };
const tplDef = (id) => (state.info.templates || []).find((t) => t.id === id) || null;
const assessKind = (a) => (a.type === 'tpl' ? (tplDef(a.templateId) || {}).title || 'Wzór' : a.type === 'own' ? a.ownName || 'Własny szablon' : ASSESS_KIND[a.type]);
const PLAN_CHIP = { day: 'teal', week: 'blue', month: 'purple', year: 'orange' };

const aiOn = () => state.settings.ai.provider !== 'none';
function aiReady() {
  const ai = state.settings.ai;
  if (ai.provider === 'none') return false;
  if (ai.provider === 'api') return state.hasApiKey;
  if (ai.provider === 'local') { const L = state.local.status; return !!(ai.local.model && (!L || (L.running && L.models.some((m) => m.name === ai.local.model)))); }
  const st = state.accounts[ai.provider];
  if (st && st.loggedIn && ai.provider === 'claude-code' && st.tier !== 'paid') return false;
  return st ? !!st.loggedIn : !!(ai.connected || {})[ai.provider];
}
function aiName() {
  const ai = state.settings.ai;
  if (ai.provider === 'local') return 'Lokalny model';
  if (ai.provider === 'api') return 'Klucz API Claude';
  const d = ACCOUNTS.find((x) => x.id === ai.provider);
  return d ? d.name : 'AI';
}

function autoGrow(ta) {
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight + 2, 34) + 'px'; };
  ta.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return ta;
}

function debounce(fn, ms) {
  let timer = null, pending = null;
  const run = () => { timer = null; pending = Promise.resolve(fn()).catch(errToast); return pending; };
  const d = () => { clearTimeout(timer); timer = setTimeout(run, ms); };
  d.flush = async () => { if (timer) { clearTimeout(timer); await run(); } else if (pending) await pending; };
  return d;
}

const field = (label, control, style) => h('div', { class: 'field', style }, h('label', null, label), control);
const keepScroll = (fn) => { const c = document.getElementById('content'); const y = c.scrollTop; fn(); c.scrollTop = y; };
const rerenderKeep = () => keepScroll(render);

const wsById = (id) => state.workshops.find((w) => w.id === id) || null;
// profile z bankiem zajęć: pracownie oraz psycholog i logopeda (bez profilu wspólnego)
const workWorkshops = () => state.workshops.filter((w) => !w.general);
// pracownie, do których przypisuje się uczestników (bez specjalistów)
const realWorkshops = () => state.workshops.filter((w) => !w.general && w.kind !== 'specialist');
const isSpec = (w) => !!(w && w.kind === 'specialist');
const generalWs = () => state.workshops.find((w) => w.general) || null;
const skillsOf = (w) => (w ? w.areas.flatMap((a) => a.skills) : []);
// grupa profilu: osoby wybrane w pracowni na miesiące from–to (bez okresu – na miesiąc roboczy);
// u psychologa i logopedy – osoby objęte ich wsparciem (albo wszyscy aktywni). Liczy to groups.js, tak samo jak proces główny.
function groupOf(wid, from, to) { const a = from || workMonth(); return Groups.resolve(state.groups, state.participants, wsById(wid), a, to || a).list; }
const roleId = () => (state.settings && state.settings.role) || '';
const roleDef = () => (state.info.roles || []).find((r) => r.id === roleId()) || null;
const roleWs = () => wsById(roleId());
const wsShort = (w) => (w ? w.short || w.name : '');
const scaleLabel = (v) => { const s = state.settings.scale[v]; return s ? s.label : ''; };

// ───────────────────────── motyw (jak w Djinie) ─────────────────────────
const ACCENTS = [
  { value: 'fiolet', label: 'Fiolet', color: '#7048e8' },
  { value: 'klasyczny', label: 'Klasyczny', color: '#007aff' },
  { value: 'morski', label: 'Morski', color: '#0c8599' },
  { value: 'zielony', label: 'Zielony', color: '#2f9e44' },
  { value: 'pomarancz', label: 'Pomarańcza', color: '#e8590c' },
  { value: 'malina', label: 'Malina', color: '#d6336c' }
];
function applyTheme() {
  const ui = (state.settings && state.settings.ui) || {};
  const root = document.documentElement;
  if (ui.theme === 'light' || ui.theme === 'dark') root.dataset.theme = ui.theme; else delete root.dataset.theme;
  root.dataset.accent = ACCENTS.some((a) => a.value === ui.accent) ? ui.accent : 'fiolet';
}

// ───────────────────────── widoczność dokumentów ─────────────────────────
// Po wybraniu roli listy pokazują tylko dokumenty tej roli (proces główny filtruje plany i oceny);
// tu – profile, wzory i wybór pracowni. Widok kierownika (Ustawienia) pokazuje wszystko.
const allDocs = () => !roleId() || !!(state.settings.shell && state.settings.shell.allDocs);
const myWorkshops = () => (allDocs() || !roleWs() ? workWorkshops() : [roleWs()]);
const myProfiles = () => (allDocs() ? state.workshops : state.workshops.filter((w) => w.id === roleId() || w.general));
// pracownia, do której trafiają nowi uczestnicy terapeuty (psycholog i logopeda – bez przypisania)
const myWsId = () => (realWorkshops().some((w) => w.id === roleId()) ? roleId() : '');
// pracownie do wyboru w karcie uczestnika: terapeuta widzi tylko swoją (i tę, która już jest wpisana)
const cardWorkshops = (cur) => (allDocs() || isSpec(roleWs()) ? realWorkshops() : realWorkshops().filter((w) => w.id === roleId() || w.id === cur));

// ───────────────────────── start ─────────────────────────
async function init() {
  state.info = await api.info();
  document.body.classList.add('platform-' + state.info.platform);
  await loadSettings();
  applyTheme();
  await reloadData();
  state.marks.date = todayIso();
  state.marks.workshopId = roleId() || (workWorkshops()[0] || {}).id || null;
  window.addEventListener('blur', () => document.body.classList.add('window-blur'));
  window.addEventListener('focus', () => document.body.classList.remove('window-blur'));
  document.getElementById('content').addEventListener('scroll', (e) => e.target.classList.toggle('scrolled', e.target.scrollTop > 4));

  bindAiEvents();
  render();
  Shell.init();
  refreshAccounts();
  if (state.settings.ai.provider === 'local') refreshLocal();
}

async function reloadData() {
  [state.workshops, state.participants, state.plans, state.assessments, state.own, state.kit, state.groups] = await Promise.all([api.getWorkshops(), api.listParticipants(), api.listPlans(), api.listAssessments(), api.ownList(), api.kit.get(), api.getGroups()]);
}

async function loadSettings() {
  const r = await api.getSettings();
  state.settings = r.settings; state.hasApiKey = r.hasApiKey; state.claudePath = r.claudePath;
}

async function saveSettings(patch, quiet) {
  try { state.settings = await api.setSettings(patch); if (!quiet) toast('Zapisano ustawienia', 'success', 1600); } catch (e) { errToast(e); }
}

async function flushAll() { await savePlanSoon.flush(); await saveAssessSoon.flush(); await saveWorkshopsSoon.flush(); await saveMarksSoon.flush(); }

async function go(view) {
  await flushAll();
  Bulk.clear(); state.cleanup = null; // zaznaczenie nie przechodzi między ekranami
  if (['month', 'cleanup', 'plans', 'assessments', 'participants', 'marks', 'deadlines', 'templates', 'intake', 'kit', 'prepare'].includes(view)) await reloadData();
  state.view = view;
  render();
  document.getElementById('content').scrollTop = 0;
}

// ───────────────────────── pasek boczny ─────────────────────────
function renderSidebar() {
  const sb = document.getElementById('sidebar');
  const items = [
    ['plans', 'calendar', 'Plany pracy', state.plans.length || null],
    ['assessments', 'doc', 'Oceny i IPR', state.assessments.length || null],
    ['deadlines', 'clock', 'Terminy ocen', state.deadlines ? overdueCount() || null : null],
    ['marks', 'check', 'Dziennik ocen'],
    ['templates', 'books', 'Wzory warsztatu']
  ];
  const simple = [
    ['kit', 'check', 'Moje dokumenty', state.kit ? kitItems().length || null : null],
    ['prepare', 'wand', 'Przygotuj komplet']
  ];
  const data = [
    ['participants', 'people', 'Uczestnicy', state.participants.length || null],
    ...(hasMonthGroups() ? [['month', 'calendar', 'Grupa miesiąca', groupInfo().list.length || null]] : []),
    ['intake', 'upload', 'Dodaj z dokumentów'],
    ['docs', 'scan', 'Dokumenty i skany'],
    ['workshops', 'home', 'Profile i zajęcia', allDocs() ? myProfiles().filter((w) => !w.general).length || null : null],
    ['cleanup', 'trash', 'Usuwanie danych']
  ];
  const ai = state.settings.ai;
  const ok = aiReady();
  const acc = state.accounts[ai.provider];
  const checking = ACCOUNTS.some((d) => d.id === ai.provider) && !acc;
  const dot = ai.provider === 'none' ? 'off' : ok ? '' : checking ? 'busy' : 'off';
  const t1 = ai.provider === 'none' ? 'Bez AI' : ok ? `AI: ${aiName()}` : checking ? 'Sprawdzam połączenie…' : `${aiName()} – niepołączone`;
  const t2 = ai.provider === 'none' ? 'Dokumenty z profili i ocen'
    : ai.provider === 'local' ? (ai.local.model || 'Wybierz model').replace(/^SpeakLeash\//, '')
      : ai.provider === 'api' ? 'Rozliczany za zużycie'
        : acc && acc.loggedIn ? (acc.tier === 'paid' ? `Plan płatny${acc.planName && acc.planName !== 'darmowy' ? ' · ' + acc.planName : ''}` : 'Plan darmowy – tryb próbny') : 'Opcjonalnie – pomoc w redakcji';
  const active = (v) => state.view === v || (v === 'plans' && state.view === 'plan') || (v === 'assessments' && (state.view === 'assess' || state.view === 'iprmod')) || (v === 'templates' && ['tpl', 'ownDoc'].includes(state.view)) || (v === 'kit' && ['ownNew', 'ownEdit'].includes(state.view));
  const nav = ([v, ic, label, badge]) => h('div', { class: 'nav-item' + (active(v) ? ' active' : ''), onclick: () => go(v) }, h('span', { html: icon(ic, 17) }), label, badge ? h('span', { class: 'nav-count' + (v === 'deadlines' ? ' alert' : '') }, badge) : null);
  const r = roleDef();
  sb.replaceChildren(
    h('div', { class: 'brand' },
      h('div', { class: 'brand-logo', style: r ? { background: r.color } : null, html: icon(r ? r.icon : 'sparkles', 20) }),
      h('div', null, h('div', { class: 'brand-name' }, r ? r.label : 'Wybierz rolę'), h('div', { class: 'brand-sub' }, r ? (r.kind === 'specialist' ? 'specjalista' : 'terapeuta zajęciowy') : 'psycholog, logopeda, pracownia'))),
    h('div', { class: 'nav-section' }, 'Zestaw'), ...simple.map(nav),
    h('div', { class: 'nav-section' }, 'Praca'), ...items.map(nav),
    h('div', { class: 'nav-section' }, 'Dane'), ...data.map(nav),
    h('div', { class: 'nav-section' }, 'Aplikacja'),
    nav(['ai', 'sparkles', 'Centrum AI']),
    nav(['settings', 'gear', 'Ustawienia']),
    h('div', { class: 'sidebar-spacer' }),
    h('div', { class: 'agent-pill', title: 'Centrum AI', onclick: () => go('ai') },
      h('span', { class: 'agent-dot ' + dot }),
      h('div', { style: { minWidth: 0 } }, h('div', { class: 't1' }, t1), h('div', { class: 't2' }, t2))));
}

function render() {
  renderSidebar();
  const c = document.getElementById('content');
  const views = { plans: viewPlans, plan: viewPlan, marks: viewMarks, assessments: viewAssessments, assess: viewAssess, iprmod: viewIprMod, tpl: viewTemplate, templates: viewTemplates, deadlines: viewDeadlines, ai: viewAiCenter, participants: viewParticipants, workshops: viewWorkshops, settings: viewSettings, docs: viewDocs, intake: viewIntake, ownNew: viewOwnNew, ownEdit: viewOwnEdit, ownDoc: viewOwnDoc, kit: viewKit, prepare: viewPrepare, month: viewMonth, cleanup: viewCleanup };
  const el = views[state.view]();
  el.classList.add('fade-in');
  const pb = prepBar() || (window.Shell && Shell.setupBar()); if (pb) el.prepend(pb);
  c.replaceChildren(el);
  const title = VIEW_TITLES[state.view] || '';
  document.title = title + ' — Sheherezada';
  if (window.Shell) Shell.renderTopbar();
}
// liczba uczestników z zaległą oceną – w grupie mojej roli (albo wszystkich, gdy rola niewybrana)
function overdueCount() {
  const mine = roleId() ? new Set(groupOf(roleId()).map((p) => p.id)) : null;
  return (state.deadlines || []).filter((r) => (!mine || mine.has(r.participantId)) && r.items.some((x) => x.status === 'overdue')).length;
}
const VIEW_GROUP = { month: 'Dane', cleanup: 'Dane', kit: 'Zestaw', prepare: 'Zestaw', intake: 'Dane', ownNew: 'Wzory warsztatu', ownEdit: 'Wzory warsztatu', ownDoc: 'Wzory warsztatu', plans: 'Plany pracy', plan: 'Plany pracy', assessments: 'Oceny i IPR', assess: 'Oceny i IPR', iprmod: 'Oceny i IPR', deadlines: 'Oceny i IPR', templates: 'Wzory warsztatu', tpl: 'Wzory warsztatu', marks: 'Dane', participants: 'Dane', docs: 'Dane', workshops: 'Dane', ai: 'Aplikacja', settings: 'Aplikacja' };
const VIEW_TITLES = { month: 'Grupa miesiąca', cleanup: 'Usuwanie danych', kit: 'Moje dokumenty', prepare: 'Przygotuj komplet', intake: 'Dodaj z dokumentów', ownNew: 'Nowy szablon', ownEdit: 'Szablon', ownDoc: 'Dokument z szablonu', templates: 'Biblioteka wzorów', tpl: 'Wzór dokumentu', plans: 'Plany pracy', plan: 'Plan pracy', marks: 'Dziennik ocen', assessments: 'Oceny i IPR', assess: 'Ocena', iprmod: 'Modyfikacja IPR', deadlines: 'Terminy ocen', ai: 'Centrum AI', participants: 'Uczestnicy', workshops: 'Profile i zajęcia', settings: 'Ustawienia', docs: 'Dokumenty i skany' };

function needAi() {
  if (aiReady()) return true;
  sheet({
    title: state.settings.ai.provider === 'local' ? 'Lokalny model nie jest gotowy' : 'Połącz aplikację z AI',
    body: h('p', null, state.settings.ai.provider === 'local'
      ? 'Uruchom program Ollama i wybierz pobrany model w Ustawieniach → AI → Lokalny model.'
      : 'Ta funkcja wymaga połączenia z kontem AI (na start wystarczy darmowe konto ChatGPT lub Google) albo modelu lokalnego. To opcjonalne: plany i oceny tworzysz i zapisujesz bez AI.'),
    actions: [{ label: 'Nie teraz' }, { label: 'Otwórz Centrum AI', kind: 'primary', onClick: () => go('ai') }]
  });
  return false;
}

function exportedToast(r, format) {
  if (!r) return;
  const root = document.getElementById('toast-root');
  const el = h('div', { class: 'toast success show' }, iconEl('checkCircle', 18), h('span', null, `Zapisano ${format.toUpperCase()}`),
    h('button', { class: 'btn sm', onclick: () => api.openFile(r.path) }, 'Otwórz'),
    h('button', { class: 'btn sm', onclick: () => api.showFile(r.path) }, 'Pokaż w folderze'));
  root.appendChild(el);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 9000);
}

function showPreview(r, title, onExport) {
  const paper = h('div', { class: 'paper' + (r.format.landscape ? ' landscape' : ''), style: { fontFamily: r.fontCss, fontSize: r.format.size + 'pt', padding: r.format.margin || `${r.format.marginCm}cm` }, html: r.html });
  const s = sheet({ title, subtitle: 'Tak będzie wyglądał dokument. Podział na strony może się nieznacznie różnić.', wide: true, body: h('div', { class: 'paper-wrap' }, paper),
    actions: [{ label: 'Zamknij' }, { label: 'Zapisz DOCX', onClick: () => { onExport('docx'); } }, { label: 'Zapisz PDF', kind: 'primary', onClick: () => { onExport('pdf'); } }] });
  s.panel.classList.add('preview-sheet');
}

function emptyState(ic, title, text, btn) {
  return h('div', { class: 'card card-pad' }, h('div', { class: 'empty big' }, h('div', { class: 'empty-ic', html: icon(ic, 30) }), h('h2', null, title), h('p', null, text), btn || null));
}

// ───────────────────────── PLANY (lista) ─────────────────────────
const planPeriod = (p) => (p.type === 'day' ? dayLabel(p.from) : p.type === 'month' ? cap(monthLabel(p.from)) : p.type === 'year' ? `${cap(monthLabel(p.from))} – ${monthLabel(p.to)}` : `${fmtDate(p.from)} – ${fmtDate(p.to)}`);

function viewPlans() {
  const ws = myWorkshops();
  const rows = state.plans.filter((p) => !state.planFilter || p.workshopId === state.planFilter).sort((a, b) => b.from.localeCompare(a.from) || a.workshop.localeCompare(b.workshop, 'pl'));
  const ids = rows.map((p) => p.id);
  let body;
  if (!state.plans.length) body = emptyState('calendar', 'Utwórz pierwszy plan pracy', 'Wybierz profil (pracownię, psychologa lub logopedę) i okres – Sheherezada ułoży plan miesięczny szczegółowy albo roczny ogólny wyłącznie z zajęć zapisanych w profilu, z uwzględnieniem potrzeb grupy (na podstawie ocen).',
    h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'center' } }, h('button', { class: 'btn primary lg', onclick: () => newPlanSheet({ type: 'month' }) }, iconEl('plus', 15), 'Plan miesięczny'), h('button', { class: 'btn lg', onclick: () => newPlanSheet({ type: 'year' }) }, iconEl('plus', 15), 'Plan roczny')));
  else if (!rows.length) body = h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, 'Brak planów dla wybranego profilu.'));
  else body = h('div', { class: 'card', style: { overflow: 'hidden' } }, h('table', { class: 'tbl list' },
    h('thead', null, h('tr', null, Bulk.th('plans', ids), h('th', null, 'Plan'), h('th', null, 'Profil'), h('th', null, 'Okres'), h('th', null, 'Temat przewodni'), h('th', null, 'Zmieniono'), h('th', null, ''))),
    h('tbody', null, rows.map((p) => h('tr', { class: 'clickable', onclick: () => openPlan(p.id) },
      Bulk.td('plans', p.id, ids, `${PLAN_KIND[p.type]} – ${planPeriod(p)}`),
      h('td', null, h('span', { class: 'chip ' + PLAN_CHIP[p.type] }, PLAN_KIND[p.type])),
      h('td', null, h('b', null, p.workshop)),
      h('td', null, planPeriod(p)),
      h('td', { class: 'muted' }, p.theme || '—'),
      h('td', { class: 'muted' }, fmtDate(p.updatedAt)),
      h('td', { style: { textAlign: 'right', whiteSpace: 'nowrap' } },
        h('button', { class: 'icon-btn', title: 'Powiel plan', onclick: async (e) => { e.stopPropagation(); try { await api.duplicatePlan(p.id); state.plans = await api.listPlans(); render(); toast('Utworzono kopię planu', 'success'); } catch (er) { errToast(er); } }, html: icon('copy', 15) }),
        h('button', { class: 'icon-btn', title: 'Usuń', onclick: (e) => { e.stopPropagation(); sheet({ title: 'Usunąć plan?', body: h('p', null, `Plan ${PLAN_KIND[p.type].toLowerCase()} „${p.workshop}” (${planPeriod(p)}) zostanie usunięty.`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: async () => { await api.removePlan(p.id); state.plans = await api.listPlans(); render(); } }] }); }, html: icon('trash', 15) })))))));
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Plany pracy'), h('div', { class: 'spacer' }),
      state.plans.length && ws.length > 1 ? select([{ value: '', label: 'Wszystkie profile' }, ...ws.map((w) => ({ value: w.id, label: w.name }))], state.planFilter, (v) => { state.planFilter = v; render(); }) : null,
      h('button', { class: 'btn', onclick: () => newPlanSheet({ type: 'year' }) }, iconEl('plus', 14), 'Plan roczny'),
      h('button', { class: 'btn primary', onclick: () => newPlanSheet({ type: 'month' }) }, iconEl('plus', 14), 'Plan miesięczny')),
    h('div', { class: 'page' }, body, Bulk.bar('plans', ids, (x) => removeData({ plans: x }))));
}

// Domyślna data planu: miesięczny – miesiąc roboczy (po 20. dniu następny), roczny – od stycznia (od października: przyszły rok).
function defaultPlanDate(type) {
  const d = new Date();
  if (type === 'year') return isoDate(new Date(d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear(), 0, 1));
  if (type === 'month') return workDate();
  // tydzień i dzień: dziś, chyba że miesiąc roboczy ustawiono ręcznie
  return state.settings.shell.month && state.settings.shell.month === workMonth() ? workDate() : todayIso();
}

function newPlanSheet(opts = {}) {
  const mine = kitOwnFor('plan-' + (opts.type || 'month')); if (mine && !opts.builtin) return ownDocSheet(mine, opts);
  const ws = myWorkshops();
  if (!ws.length) return sheet({ title: 'Brak profili', body: h('p', null, 'Najpierw dodaj profil (zakładka Profile i zajęcia).'), actions: [{ label: 'OK' }] });
  const start = [opts.workshopId, roleId(), state.planFilter].find((id) => id && ws.some((w) => w.id === id)) || ws[0].id;
  const d = { type: opts.type || 'month', workshopId: start, date: defaultPlanDate(opts.type || 'month'), dateTouched: false, theme: '', people: new Set() };
  // grupa na okres planu: roczny obejmuje wszystkie wybrane miesiące; zmiana daty wczytuje grupę tego miesiąca
  const groupNow = () => { const from = d.date.slice(0, 7); d.people = new Set(groupOf(d.workshopId, from, d.type === 'year' ? Groups.shift(from, 11) : from).map((p) => p.id)); };
  groupNow();
  const info = h('div', { class: 'note-box' });
  const dateInput = h('input', { class: 'input full', type: 'date', value: d.date, onchange: (e) => { if (!e.target.value) { e.target.value = d.date; return; } d.date = e.target.value; d.dateTouched = true; groupNow(); drawPeople(); drawInfo(); } });
  const dateLabel = h('label', null);
  const themeField = field('Temat przewodni (opcjonalnie – puste = tematy z kalendarza)', h('input', { class: 'input full', placeholder: 'np. Andrzejki', oninput: (e) => { d.theme = e.target.value; } }));
  const peopleBox = h('div', { class: 'checks people-checks' });
  const drawPeople = () => {
    const act = state.participants.filter((p) => p.active !== false);
    peopleBox.replaceChildren(...(act.length ? act.map((p) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: d.people.has(p.id), onchange: (e) => { if (e.target.checked) d.people.add(p.id); else d.people.delete(p.id); drawInfo(); } }), shortName(p), allDocs() && wsById(p.workshopId) && !isSpec(wsById(d.workshopId)) && p.workshopId !== d.workshopId ? h('span', { class: 'muted small' }, ' · ' + wsShort(wsById(p.workshopId))) : null))
      : [h('span', { class: 'muted small' }, 'Brak uczestników – plan powstanie bez indywidualizacji. Dodasz ich w zakładce Uczestnicy.')]));
  };
  const drawInfo = () => {
    const w = wsById(d.workshopId);
    const acts = w ? w.activities.filter((a) => a.skills.length).length : 0;
    const n = d.people.size;
    dateLabel.textContent = d.type === 'year' ? 'Pierwszy miesiąc planu (plan obejmuje 12 miesięcy)' : d.type === 'month' ? 'Dowolny dzień miesiąca' : d.type === 'week' ? 'Dowolny dzień tygodnia' : 'Dzień';
    themeField.style.display = d.type === 'year' ? 'none' : '';
    info.replaceChildren(iconEl('info', 16), h('div', null,
      `Profil „${w ? w.name : ''}” ma ${acts} ${plural(acts, 'zajęcie', 'zajęcia', 'zajęć')} w banku i ${skillsOf(w).length} ${plural(skillsOf(w).length, 'umiejętność', 'umiejętności', 'umiejętności')}. `,
      d.type === 'year' ? 'Plan roczny rozpisze miesiąc po miesiącu tematykę, wydarzenia, zajęcia (z uwzględnieniem pór roku) i cele. ' : d.type === 'month' ? 'Plan miesięczny szczegółowy rozpisze każdy dzień: godziny, zajęcia, cele, metody, materiały i pracę indywidualną. ' : '',
      n ? `Uwzględni potrzeby ${n} ${plural(n, 'uczestnika', 'uczestników', 'uczestników')} (na podstawie ich ocen).` : 'Bez wybranych uczestników plan powstanie bez indywidualizacji.',
      isSpec(w) ? ' Dzień specjalisty: zajęcia grupowe z banku profilu i bloki zajęć indywidualnych.' : ''));
  };
  drawPeople(); drawInfo();
  sheet({
    title: 'Nowy plan pracy',
    subtitle: 'Plan składa się wyłącznie z zajęć zapisanych w profilu. Weekendy i dni ustawowo wolne są pomijane.',
    wide: true,
    body: h('div', null,
      field('Rodzaj planu', segmented([{ value: 'month', label: 'Miesięczny szczegółowy' }, { value: 'year', label: 'Roczny ogólny' }, { value: 'week', label: 'Tygodniowy' }, { value: 'day', label: 'Dzienny' }], d.type, (v) => { d.type = v; if (!d.dateTouched) { d.date = defaultPlanDate(v); dateInput.value = d.date; } groupNow(); drawPeople(); drawInfo(); })),
      h('div', { class: 'form-grid two' },
        ws.length > 1 ? field('Profil (pracownia albo specjalista)', select(ws.map((w) => ({ value: w.id, label: w.name })), d.workshopId, (v) => { d.workshopId = v; groupNow(); drawPeople(); drawInfo(); }, { style: 'width:100%' })) : null,
        h('div', { class: 'field' }, dateLabel, dateInput)),
      themeField,
      field('Grupa uczestników', peopleBox),
      info),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz plan', kind: 'primary', onClick: async () => {
      try { const plan = await api.createPlan({ type: d.type, workshopId: d.workshopId, date: d.date, theme: d.theme.trim() || null, participantIds: [...d.people] }); state.plans = await api.listPlans(); await showPlan(plan); if (opts.agent) agentStart(); } catch (e) { errToast(e); return false; }
    } }]
  });
}

async function openPlan(id) { try { showPlan(await api.getPlan(id)); } catch (e) { errToast(e); } }
async function showPlan(plan) {
  state.plan = plan; state.openDays = {}; state.view = 'plan';
  try { state.planProblems = await api.validatePlan(plan.id); } catch (_) { state.planProblems = []; }
  render(); document.getElementById('content').scrollTop = 0;
}

const savePlanSoon = debounce(async () => {
  if (!state.plan) return;
  await api.savePlan(state.plan);
  const el = document.getElementById('save-state');
  if (el) { el.textContent = 'Zapisano'; el.classList.remove('dirty'); }
}, 500);
function touchPlan() { const el = document.getElementById('save-state'); if (el) { el.textContent = 'Zapisuję…'; el.classList.add('dirty'); } savePlanSoon(); }

// ───────────────────────── PLAN (edytor) ─────────────────────────
function viewPlan() {
  const plan = state.plan;
  if (plan.type === 'year') return viewPlanYear();
  const w = wsById(plan.workshopId);
  const g = isSpec(w) ? null : generalWs();
  const T = (key, rows, ph) => autoGrow(h('textarea', { class: 'input', rows, placeholder: ph || '', value: plan[key] || '', oninput: (e) => { plan[key] = e.target.value; touchPlan(); } }));
  const period = plan.type === 'day' ? dayLabel(plan.from) : plan.type === 'month' ? `${cap(monthLabel(plan.from))} (${fmtDate(plan.from)} – ${fmtDate(plan.to)})` : `${fmtDate(plan.from)} – ${fmtDate(plan.to)}`;
  const people = plan.participantIds.map((id) => state.participants.find((p) => p.id === id)).filter(Boolean);

  const info = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('calendar', 16), `${PLAN_KIND[plan.type]} plan pracy · ${period}`),
    plan.type !== 'month' ? field('Temat przewodni', h('input', { class: 'input full', value: plan.theme || '', placeholder: 'np. Jesień w kuchni', oninput: (e) => { plan.theme = e.target.value; touchPlan(); } })) : null,
    plan.type === 'month' ? field('Tematy tygodni', h('div', { class: 'week-themes' }, (plan.weeks || []).map((wk) => h('div', { class: 'week-theme' },
      h('span', { class: 'muted small' }, `${fmtDate(wk.from)} – ${fmtDate(wk.to)}`),
      h('input', { class: 'input full', value: wk.theme || '', oninput: (e) => { wk.theme = e.target.value; touchPlan(); } }))))) : null,
    field({ day: 'Cele dnia', week: 'Cele tygodnia', month: 'Cele miesiąca' }[plan.type] + ' (każdy w osobnej linii)', T('goals', 2)),
    field('Uwagi (trafiają na koniec dokumentu)', T('notes', 1, 'np. wyjście do sklepu w środę, zajęcia z udziałem rodziców…')),
    h('div', { class: 'people-line' }, h('span', { class: 'muted small' }, people.length ? 'Uczestnicy: ' : 'Plan bez wybranych uczestników.'), people.map((p) => h('span', { class: 'chip person', title: describeDis(p.disability) || 'brak danych z orzeczenia' }, shortName(p), p.disability && p.disability.codes && p.disability.codes.length ? ` · ${p.disability.codes.join(', ')}` : '')), planGroupBtn(plan)),
    people.some((p) => (p.adaptations || []).length || (p.disability && (p.disability.degree || (p.disability.codes || []).length))) ? h('div', { class: 'muted small', style: { marginTop: '6px' } }, iconEl('info', 12), ' Dostosowania do rodzaju i stopnia niepełnosprawności uczestników trafią do dokumentu planu (tabela) i do zapytania „Dobierz z AI”. Uzupełnisz je w karcie uczestnika lub z dokumentów.') : null);

  const ok = !state.planProblems.length;
  const banner = h('div', { class: 'note-box' + (ok ? ' ok' : ' warn') }, iconEl(ok ? 'checkCircle' : 'warn', 16),
    h('div', null, ok ? h('span', null, h('b', null, 'Plan w pełni zgodny z profilem. '), `Wszystkie zajęcia pochodzą z banku „${w ? w.name : ''}”${g ? ' i profilu Umiejętności ogólne' : ''}, a rozwijane umiejętności – z tego profilu.`)
      : h('span', null, h('b', null, 'Uwaga: część planu nie odpowiada profilowi pracowni. '), state.planProblems.slice(0, 5).join('; '), '. Wybierz zajęcia z banku albo uzupełnij profil.')));

  const days = plan.days.map((d) => dayCard(d, w, g));
  const ins = h('div', { class: 'toolbar' },
    h('button', { class: 'icon-btn', title: 'Wróć do listy planów', onclick: () => go('plans'), html: icon('chevronL', 18) }),
    h('h1', null, w ? w.name : 'Plan'),
    h('span', { class: 'chip ' + PLAN_CHIP[plan.type] }, PLAN_KIND[plan.type]),
    h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'),
    h('div', { class: 'spacer' }),
    aiOn() ? h('button', { class: 'btn ai', title: aiReady() ? `${aiName()} dobierze zajęcia do tematu – wyłącznie z banku profilu` : 'Wymaga połączenia z AI (Centrum AI)', onclick: (e) => aiPlan(e.currentTarget) }, iconEl('sparkles', 14), 'Dobierz z AI') : null,
    h('button', { class: 'btn', title: 'Ułóż plan od nowa (tematy, cele i uwagi zostają)', onclick: (e) => regenerate(e.currentTarget) }, iconEl('refresh', 14), 'Ułóż ponownie'),
    h('button', { class: 'btn', onclick: () => previewPlan() }, iconEl('eye', 14), 'Podgląd'),
    h('button', { class: 'btn', onclick: (e) => exportPlan(e.currentTarget, 'docx') }, iconEl('doc', 14), 'DOCX'),
    h('button', { class: 'btn primary', onclick: (e) => exportPlan(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF'));
  return h('div', null, ins, h('div', { class: 'page editor' }, info, banner, days));
}

// Grupa miesiąca zmieniona po utworzeniu planu: jednym kliknięciem zastępuje uczestników i odświeża pracę indywidualną.
function planGroupBtn(plan) {
  const G = Groups.resolve(state.groups, state.participants, wsById(plan.workshopId), plan.from, plan.to); if (G.source !== 'chosen') return null;
  const ids = G.list.map((p) => p.id); const have = plan.participantIds.filter((id) => state.participants.some((p) => p.id === id && p.active !== false));
  if (ids.length === have.length && ids.every((id) => have.includes(id))) return null;
  return h('button', { class: 'btn sm', id: 'plan-group', title: 'Grupa wybrana na ten miesiąc jest inna niż w planie', onclick: async () => { try { await savePlanSoon.flush(); plan.participantIds = ids; state.plan = await api.savePlan(plan, true); rerenderKeep(); toast('Plan ma teraz grupę tego miesiąca', 'success', 2200); } catch (e) { errToast(e); } } }, iconEl('refresh', 12), 'Wczytaj grupę miesiąca');
}

// ───────────────────────── PLAN ROCZNY (edytor) ─────────────────────────
function viewPlanYear() {
  const plan = state.plan;
  const w = wsById(plan.workshopId);
  const T = (key, rows, ph) => autoGrow(h('textarea', { class: 'input', rows, placeholder: ph || '', value: plan[key] || '', oninput: (e) => { plan[key] = e.target.value; touchPlan(); } }));
  const people = plan.participantIds.map((id) => state.participants.find((p) => p.id === id)).filter(Boolean);
  const skills = new Map(skillsOf(w).map((s) => [s.id, s.name]));
  const bank = w ? w.activities.filter((a) => a.skills.length) : [];
  const ok = !state.planProblems.length;
  const head = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('calendar', 16), `Roczny plan pracy · ${planPeriod(plan)}`),
    field('Cele roczne (każdy w osobnej linii)', T('goals', 3)),
    h('div', { class: 'form-grid two' }, field('Przewidywane efekty', T('effects', 3)), field('Sposób monitorowania postępów i oceny', T('evaluation', 3))),
    field('Uwagi (trafiają na koniec dokumentu)', T('notes', 1, 'opcjonalnie')),
    h('div', { class: 'people-line' }, h('span', { class: 'muted small' }, people.length ? `Grupa (${people.length}): ` : 'Plan bez wybranych uczestników.'), people.map((p) => h('span', { class: 'chip person' }, shortName(p)))));
  const banner = h('div', { class: 'note-box' + (ok ? ' ok' : ' warn') }, iconEl(ok ? 'checkCircle' : 'warn', 16),
    h('div', null, ok ? h('span', null, h('b', null, 'Plan zgodny z profilem. '), `Zajęcia pochodzą z banku „${w ? w.name : ''}”; zajęcia sezonowe trafiają tylko do swoich miesięcy.`) : h('span', null, h('b', null, 'Uwaga: '), state.planProblems.slice(0, 5).join('; '))));
  const months = plan.months.map((m) => {
    const open = state.openMonths[m.month] === true;
    const card = h('div', { class: 'card ed-card cat' + (open ? '' : ' collapsed') });
    const mon = parseIso(m.month).getMonth() + 1;
    const add = select([{ value: '', label: '+ dodaj zajęcia z banku…' }, ...bank.filter((a) => !m.activities.some((x) => x.activityId === a.id)).map((a) => ({ value: a.id, label: a.name + (a.months && !a.months.includes(mon) ? ' (poza sezonem)' : '') }))], '', (v) => {
      const a = bank.find((x) => x.id === v); if (!a) return;
      m.activities.push({ activityId: a.id, title: a.name, skills: [...a.skills], methods: a.methods || '' }); m.goalsAuto = false; touchPlan(); rerenderKeep();
    }, { class: 'input' });
    card.append(
      h('div', { class: 'cat-head', onclick: () => { state.openMonths[m.month] = !open; rerenderKeep(); } },
        h('span', { class: 'cat-chev', html: icon('chevronR', 14) }),
        h('h3', null, cap(monthLabel(m.month))),
        !open ? h('span', { class: 'muted small day-sum' }, m.activities.map((a) => a.title).join(' · ')) : null,
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn sm', title: 'Dobierz inne zajęcia na ten miesiąc', onclick: (e) => { e.stopPropagation(); regenerate(e.currentTarget, m.month); } }, iconEl('refresh', 12), 'Inne zajęcia')),
      h('div', { class: 'cat-body' },
        h('div', { class: 'form-grid two' },
          field('Tematyka', h('input', { class: 'input full', value: m.theme || '', oninput: (e) => { m.theme = e.target.value; touchPlan(); } })),
          field('Wydarzenia', h('input', { class: 'input full', value: m.events || '', oninput: (e) => { m.events = e.target.value; touchPlan(); } }))),
        field('Planowane zajęcia', h('div', { class: 'year-acts' },
          m.activities.map((a, i) => h('div', { class: 'year-act' },
            h('div', { class: 'year-act-main' }, h('b', null, a.title), h('div', { class: 'muted small' }, (a.skills || []).map((x) => skills.get(x)).filter(Boolean).join(' · '))),
            h('button', { class: 'icon-btn', title: 'Usuń z miesiąca', onclick: () => { m.activities.splice(i, 1); m.goalsAuto = false; touchPlan(); rerenderKeep(); }, html: icon('x', 13) }))),
          add)),
        field('Cele miesiąca', autoGrow(h('textarea', { class: 'input', rows: 1, value: m.goals || '', oninput: (e) => { m.goals = e.target.value; m.goalsAuto = false; touchPlan(); } }))),
        field('Notatka', h('input', { class: 'input full', value: m.note || '', placeholder: 'opcjonalnie', oninput: (e) => { m.note = e.target.value; touchPlan(); } }))));
    return card;
  });
  const tb = h('div', { class: 'toolbar' },
    h('button', { class: 'icon-btn', title: 'Wróć do listy planów', onclick: () => go('plans'), html: icon('chevronL', 18) }),
    h('h1', null, w ? w.name : 'Plan'), h('span', { class: 'chip orange' }, 'Roczny'),
    h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'), h('div', { class: 'spacer' }),
    agentBtn('plans', plan.id),
    h('button', { class: 'btn', onclick: () => { const all = plan.months.every((m) => state.openMonths[m.month]); plan.months.forEach((m) => { state.openMonths[m.month] = !all; }); rerenderKeep(); } }, iconEl('list', 14), 'Rozwiń / zwiń'),
    h('button', { class: 'btn', title: 'Ułóż cały rok od nowa (uwagi zostają)', onclick: (e) => regenerate(e.currentTarget) }, iconEl('refresh', 14), 'Ułóż ponownie'),
    h('button', { class: 'btn', onclick: () => previewPlan() }, iconEl('eye', 14), 'Podgląd'),
    h('button', { class: 'btn', onclick: (e) => exportPlan(e.currentTarget, 'docx') }, iconEl('doc', 14), 'DOCX'),
    h('button', { class: 'btn primary', onclick: (e) => exportPlan(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF'));
  return h('div', null, tb, h('div', { class: 'page editor' }, head, banner, months));
}

function dayCard(d, w, g) {
  const plan = state.plan;
  const many = plan.days.length > 5;
  const open = many ? !!state.openDays[d.date] : state.openDays[d.date] !== false;
  const card = h('div', { class: 'card ed-card cat' + (open ? '' : ' collapsed') });
  const acts = d.blocks.filter((b) => b.kind === 'activity').map((b) => b.title);
  const head = h('div', { class: 'cat-head', onclick: () => { state.openDays[d.date] = !open; rerenderKeep(); } },
    h('span', { class: 'cat-chev', html: icon('chevronR', 14) }),
    h('h3', null, cap(dayLabel(d.date))),
    !open ? h('span', { class: 'muted small day-sum' }, acts.join(' · ')) : null,
    h('div', { class: 'spacer' }),
    h('button', { class: 'btn sm', title: 'Wystaw oceny cząstkowe za ten dzień', onclick: (e) => { e.stopPropagation(); state.marks = { workshopId: plan.workshopId, date: d.date, mode: 'plan' }; go('marks'); } }, iconEl('check', 12), 'Oceń zajęcia'),
    h('button', { class: 'btn sm', title: 'Wylosuj inne zajęcia na ten dzień', onclick: (e) => { e.stopPropagation(); regenerate(e.currentTarget, d.date); } }, iconEl('refresh', 12), 'Inne zajęcia'));
  const body = h('div', { class: 'cat-body' }, d.blocks.map((b) => blockRow(b, w, g)),
    h('div', { class: 'sub' }, h('div', { class: 'sub-head' }, h('div', { class: 'sub-name' }, 'Uwagi do dnia')),
      autoGrow(h('textarea', { class: 'input', rows: 1, value: d.note || '', placeholder: 'opcjonalnie', oninput: (e) => { d.note = e.target.value; touchPlan(); } }))));
  card.append(head, body);
  return card;
}

function blockRow(b, w, g) {
  const wrap = h('div', { class: 'sub block-row k-' + b.kind });
  const time = h('div', { class: 'block-time' }, `${b.start}–${b.end}`);
  if (b.kind === 'prep' || b.kind === 'finish') {
    wrap.append(time, h('div', { class: 'block-main' },
      h('div', { class: 'block-top' }, h('span', { class: 'chip ' + (b.kind === 'prep' ? 'purple' : 'orange') }, b.kind === 'prep' ? 'wprowadzenie' : 'zakończenie'),
        h('input', { class: 'input full', value: b.title || '', title: 'Treść podąża za zadaniem dnia, dopóki jej nie zmienisz', oninput: (e) => { b.title = e.target.value; b.custom = true; touchPlan(); } })),
      h('div', { class: 'muted small', style: { marginTop: '4px' } }, b.goal || '')));
    return wrap;
  }
  if (b.kind === 'fixed' || (b.kind === 'general' && !g) || (!b.activityId && b.kind !== 'activity')) {
    wrap.append(time, h('div', { class: 'block-main' }, h('input', { class: 'input full', value: b.title || '', oninput: (e) => { b.title = e.target.value; touchPlan(); } })));
    return wrap;
  }
  const src = b.kind === 'activity' ? w : g;
  const skills = new Map(skillsOf(src).map((s) => [s.id, s.name]));
  const pick = select([{ value: '', label: '— wybierz zajęcia z banku —' }, ...src.activities.filter((a) => a.skills.length).map((a) => ({ value: a.id, label: a.name }))], b.activityId || '', async (v) => {
    const a = src.activities.find((x) => x.id === v);
    if (!a) return;
    Object.assign(b, { activityId: a.id, title: a.name, goal: a.goal || '', methods: a.methods || '', materials: a.materials || '', skills: [...a.skills] });
    try { await savePlanSoon.flush(); state.plan = await api.savePlan(state.plan, true); rerenderKeep(); } catch (e) { errToast(e); }
  }, { class: 'input full' });
  const inp = (key, ph) => h('input', { class: 'input full', value: b[key] || '', placeholder: ph, oninput: (e) => { b[key] = e.target.value; touchPlan(); } });
  const indiv = (b.individual || []).map((x) => {
    const p = state.participants.find((pp) => pp.id === x.participantId);
    if (!p) return null;
    const txt = [x.skillId && skills.get(x.skillId) ? `${skills.get(x.skillId)} (${x.level})` : '', x.supervision ? 'nadzór przy narzędziach' : ''].filter(Boolean).join(' · ');
    return txt ? h('span', { class: 'chip' + (x.supervision ? ' warn' : ''), title: x.supervision ? 'Rodzaj lub stopień niepełnosprawności wymaga nadzoru przy narzędziach ostrych, gorących i maszynach' : `obecnie: ${scaleLabel(x.level).toLowerCase()}` }, `${shortName(p)}: ${txt}`) : null;
  }).filter(Boolean);
  wrap.append(time, h('div', { class: 'block-main' },
    h('div', { class: 'block-top' }, h('span', { class: 'chip ' + (b.kind === 'activity' ? 'blue' : 'teal') }, b.kind === 'activity' ? (isSpec(w) ? 'zajęcia grupowe' : 'pracownia') : 'ogólne'), pick),
    field('Tytuł zajęć w planie', inp('title')),
    field('Cel', autoGrow(h('textarea', { class: 'input', rows: 1, value: b.goal || '', oninput: (e) => { b.goal = e.target.value; touchPlan(); } }))),
    h('div', { class: 'form-grid two' }, field('Metody i formy', inp('methods')), field('Materiały', inp('materials'))),
    h('div', { class: 'skill-chips' }, h('span', { class: 'muted small' }, 'Rozwijane umiejętności: '), (b.skills || []).map((s) => h('span', { class: 'chip green' }, skills.get(s) || '(spoza profilu)'))),
    indiv.length ? h('div', { class: 'skill-chips' }, h('span', { class: 'muted small' }, 'Praca indywidualna: '), indiv) : null,
    b.note || b.kind === 'activity' ? field('Notatka (przebieg, związek z tematem)', inp('note', 'opcjonalnie')) : null));
  return wrap;
}

async function regenerate(btn, date) {
  const plan = state.plan;
  await busy(btn, async () => {
    try { await savePlanSoon.flush(); state.plan = await api.regeneratePlan(plan.id, date); state.planProblems = await api.validatePlan(plan.id); rerenderKeep(); toast(date ? (plan.type === 'year' ? 'Dobrano inne zajęcia na ten miesiąc' : 'Wylosowano inne zajęcia na ten dzień') : 'Plan ułożony ponownie', 'success', 2000); } catch (e) { errToast(e); }
  }, 'Układam…');
}

async function aiPlan(btn) {
  if (!needAi()) return;
  const plan = state.plan;
  await busy(btn, async () => {
    try {
      await savePlanSoon.flush();
      const ask = () => api.aiPlan(plan.id); // po utworzeniu z kafelka (bez przycisku) – okno „agent pracuje”
      const r = btn.isConnected ? await ask() : await agentRun('Agent AI układa plan', 'Dobiera zajęcia do tematu i potrzeb grupy, wyłącznie z banku zajęć. Nie dostaje danych osobowych.', ask);
      if (!r || state.plan !== plan) return;
      const w = wsById(plan.workshopId), g = generalWs();
      const all = new Map([...w.activities, ...(g ? g.activities : [])].map((a) => [a.id, a]));
      const changes = [];
      for (const d of plan.days) for (const b of d.blocks) if (r.blocks[b.id]) changes.push({ d, b, x: r.blocks[b.id] });
      sheet({
        title: 'Propozycja AI – dobór zajęć',
        subtitle: `${r.provider ? r.provider + ' · ' : ''}Wszystkie zajęcia pochodzą z banku pracowni. Przyjęcie zastąpi zajęcia w ${changes.length} ${plural(changes.length, 'bloku', 'blokach', 'blokach')}.`,
        wide: true,
        body: h('div', null, changes.slice(0, 60).map(({ d, b, x }) => h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, `${dayLabel(d.date)} · ${b.start}`), h('div', { class: 'diff-old' }, b.title), h('div', { class: 'diff-new' }, x.title + (x.note ? ' – ' + x.note : ''))))),
        actions: [{ label: 'Odrzuć' }, { label: 'Przyjmij', kind: 'primary', onClick: async () => {
          for (const { b, x } of changes) { const a = all.get(x.activityId); if (!a) continue; Object.assign(b, { activityId: a.id, title: x.title || a.name, goal: a.goal || '', methods: a.methods || '', materials: a.materials || '', skills: [...a.skills], note: x.note || b.note || '' }); }
          state.plan = await api.savePlan(plan, true); state.planProblems = await api.validatePlan(plan.id); rerenderKeep();
        } }]
      });
    } catch (e) { errToast(e); }
  }, 'AI planuje…');
}

async function previewPlan() {
  try { await savePlanSoon.flush(); const r = await api.previewPlan(state.plan.id); showPreview(r, 'Podgląd planu', (f) => exportPlan(null, f)); } catch (e) { errToast(e); }
}
async function exportPlan(btn, format) {
  const work = async () => { try { await savePlanSoon.flush(); exportedToast(await api.exportPlan(state.plan.id, format), format); } catch (e) { errToast(e); } };
  if (btn) await busy(btn, work, 'Zapisuję…'); else await work();
}

// ───────────────────────── OCENY CZĄSTKOWE ─────────────────────────
const marksQueue = new Map();
const saveMarksSoon = debounce(async () => {
  const entries = [...marksQueue.values()];
  marksQueue.clear();
  if (entries.length) await api.setMarks(entries);
  const el = document.getElementById('save-state');
  if (el) { el.textContent = 'Zapisano'; el.classList.remove('dirty'); }
}, 400);

function viewMarks() {
  const M = state.marks;
  const ws = myWorkshops();
  if (!M.workshopId || !ws.some((w) => w.id === M.workshopId)) M.workshopId = roleId() || (ws[0] || {}).id || null;
  const w = wsById(M.workshopId);
  const g = isSpec(w) ? null : generalWs();
  const people = groupOf(M.workshopId, M.date);
  const body = h('div', null, h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, spinner(16), ' Wczytuję…')));
  const tb = h('div', { class: 'toolbar' }, h('h1', null, 'Dziennik ocen'), h('span', { class: 'save-state', id: 'save-state' }, ''), h('div', { class: 'spacer' }),
    ws.length > 1 ? select(ws.map((x) => ({ value: x.id, label: x.name })), M.workshopId || '', (v) => { M.workshopId = v; render(); }) : null,
    h('input', { class: 'input', type: 'date', value: M.date, onchange: (e) => { M.date = e.target.value || todayIso(); render(); } }),
    segmented([{ value: 'plan', label: 'Zajęcia z planu' }, { value: 'all', label: 'Wszystkie umiejętności' }], M.mode, (v) => { M.mode = v; render(); }));
  const view = h('div', null, tb, h('div', { class: 'page' },
    h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, h('b', null, 'Ocena cząstkowa = stopień opanowania umiejętności w danym dniu. '),
      state.settings.scale.map((s) => `${s.value} – ${s.label.toLowerCase()}`).join(' · '), '. Kliknij pole i wybierz poziom; zmiany zapisują się same. Z ocen cząstkowych powstają oceny półroczne, roczne, kompleksowe i propozycje modyfikacji IPR.')),
    body));
  if (!w) { body.replaceChildren(emptyState('home', 'Brak profilu', 'Dodaj profil w zakładce Profile i zajęcia.')); return view; }
  if (!people.length) { body.replaceChildren(emptyState('people', 'Brak uczestników w tej grupie', isSpec(w) ? 'Dodaj uczestników, a tu wystawisz im oceny.' : 'Zaznacz, kto ma u Ciebie zajęcia w tym miesiącu, a tu wystawisz tym osobom oceny.', isSpec(w) ? h('button', { class: 'btn primary', onclick: () => go('participants') }, 'Przejdź do uczestników') : h('button', { class: 'btn primary', onclick: async () => { await setWorkMonth(M.date.slice(0, 7)); go('month'); } }, 'Wybierz grupę miesiąca'))); return view; }

  (async () => {
    try {
      const [marks, plans] = await Promise.all([api.getMarks({ from: M.date, to: M.date }), Promise.all(state.plans.filter((p) => p.workshopId === M.workshopId && p.from <= M.date && p.to >= M.date).map((p) => api.getPlan(p.id)))]);
      let planSkills = null, planActs = [];
      for (const p of plans) { const d = p.days.find((x) => x.date === M.date); if (d) { planSkills = planSkills || new Set(); for (const b of d.blocks) if (b.activityId) { (b.skills || []).forEach((s) => planSkills.add(s)); planActs.push(b.title); } } }
      const useFilter = M.mode === 'plan' && planSkills && planSkills.size;
      const val = new Map(marks.map((m) => [`${m.participantId}|${m.skillId}`, m.level]));
      const sources = [w, g && g.id !== w.id ? g : null].filter(Boolean);
      const rows = [];
      for (const src of sources) for (const ar of src.areas) {
        const sk = ar.skills.filter((s) => !useFilter || planSkills.has(s.id));
        if (!sk.length) continue;
        rows.push(h('tr', { class: 'area-row' }, h('td', { class: 'sticky-col', colspan: people.length + 2 }, h('b', null, ar.name), src.general ? h('span', { class: 'muted small' }, '  · umiejętności ogólne') : null)));
        for (const s of sk) {
          const cells = people.map((p) => {
            const k = `${p.id}|${s.id}`;
            const cur = val.has(k) ? val.get(k) : '';
            const sel = h('select', { class: 'mark-sel lv' + cur, title: `${fullName(p)} – ${s.name}` },
              h('option', { value: '' }, '·'), state.settings.scale.map((x) => h('option', { value: String(x.value), selected: String(x.value) === String(cur) ? 'selected' : null }, `${x.value}`)));
            sel.value = String(cur);
            sel.addEventListener('change', () => {
              const v = sel.value === '' ? null : Number(sel.value);
              sel.className = 'mark-sel lv' + (v == null ? '' : v);
              if (v == null) val.delete(k); else val.set(k, v);
              marksQueue.set(k, { participantId: p.id, workshopId: M.workshopId, skillId: s.id, date: M.date, level: v });
              const el = document.getElementById('save-state'); if (el) { el.textContent = 'Zapisuję…'; el.classList.add('dirty'); }
              saveMarksSoon();
            });
            return h('td', { class: 'mx-cell' }, sel);
          });
          const all = h('select', { class: 'mark-sel all', title: 'Ustaw wszystkim uczestnikom' }, h('option', { value: '' }, 'wszystkim…'), state.settings.scale.map((x) => h('option', { value: String(x.value) }, `${x.value} – ${x.label.toLowerCase()}`)));
          all.addEventListener('change', () => { if (all.value === '') return; cells.forEach((td) => { const se = td.querySelector('select'); se.value = all.value; se.dispatchEvent(new Event('change')); }); all.value = ''; });
          rows.push(h('tr', null, h('td', { class: 'sticky-col skill-name' }, s.name), ...cells, h('td', null, all)));
        }
      }
      const planNote = M.mode === 'plan' ? (useFilter ? h('div', { class: 'muted small', style: { margin: '0 0 8px 2px' } }, `Umiejętności z zajęć zaplanowanych na ${dayLabel(M.date)}: ${planActs.join(', ')}.`)
        : h('div', { class: 'muted small', style: { margin: '0 0 8px 2px' } }, `Brak planu pracowni na ${dayLabel(M.date)} – pokazuję wszystkie umiejętności z profilu.`)) : null;
      body.replaceChildren(planNote || '', h('div', { class: 'card mx-wrap marks-wrap' }, h('table', { class: 'tbl mx marks' },
        h('thead', null, h('tr', null, h('th', { class: 'sticky-col' }, 'Umiejętność'), people.map((p) => h('th', { class: 'mx-person', title: fullName(p) }, shortName(p))), h('th', null, ''))),
        h('tbody', null, rows))));
    } catch (e) { errToast(e); }
  })();
  return view;
}

// ───────────────────────── OCENY (lista) ─────────────────────────
const assessPeriod = (a) => (a.type === 'month' ? cap(monthLabel(a.from)) : a.type === 'iprmod' ? `z dnia ${fmtDate(a.date)}` : `${fmtDate(a.from)} – ${fmtDate(a.to)}`);
const assessWho = (a) => (a.type === 'tpl' || a.type === 'own' ? wsShort(wsById(a.role)) || '—' : a.type === 'iprmod' || a.type === 'complex' || a.scope === 'all' ? 'rada programowa' : wsShort(wsById(a.role)) || '—');

function viewAssessments() {
  const rows = state.assessments.filter((a) => state.assessFilter === 'all' || a.type === state.assessFilter || (state.assessFilter === 'tpl' && a.type === 'own')).sort((a, b) => String(b.date || b.to).localeCompare(String(a.date || a.to)) || a.name.localeCompare(b.name, 'pl'));
  const ids = rows.map((a) => a.id);
  let body;
  if (!state.assessments.length) body = emptyState('doc', 'Przygotuj pierwszą ocenę', 'Ocena półroczna, roczna i kompleksowa powstaje z ocen z dziennika: Sheherezada liczy stopień opanowania umiejętności, porównuje go z poprzednim okresem i składa opis według wzorów ze Standardów funkcjonowania WTZ. Modyfikacja IPR proponuje decyzje o celach i nowe cele.', h('button', { class: 'btn primary lg', onclick: () => newAssessSheet() }, iconEl('plus', 15), 'Nowa ocena'));
  else if (!rows.length) body = h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, 'Brak dokumentów tego rodzaju.'));
  else body = h('div', { class: 'card', style: { overflow: 'hidden' } }, h('table', { class: 'tbl list' },
    h('thead', null, h('tr', null, Bulk.th('assess', ids), h('th', null, 'Uczestnik'), h('th', null, 'Dokument'), h('th', null, 'Autor / część'), h('th', null, 'Okres'), h('th', null, 'Data'), h('th', null, ''))),
    h('tbody', null, rows.map((a) => h('tr', { class: 'clickable', onclick: () => openAssess(a.id) },
      Bulk.td('assess', a.id, ids, `${assessKind(a)} – ${a.name}`),
      h('td', null, h('div', { class: 'who' }, h('span', { class: 'avatar' }, (a.name || '?').charAt(0)), h('b', null, a.name))),
      h('td', null, h('span', { class: 'chip ' + KIND_CHIP[a.type] }, assessKind(a))),
      h('td', { class: 'muted' }, assessWho(a)),
      h('td', null, assessPeriod(a)), h('td', { class: 'muted' }, fmtDate(a.date)),
      h('td', { style: { textAlign: 'right', whiteSpace: 'nowrap' } },
        h('button', { class: 'icon-btn', title: 'Usuń', onclick: (e) => { e.stopPropagation(); sheet({ title: 'Usunąć dokument?', body: h('p', null, `${assessKind(a)} – ${a.name} (${assessPeriod(a)}) zostanie usunięta. Oceny w dzienniku i karta uczestnika pozostają bez zmian.`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: async () => { await api.removeAssessment(a.id); state.assessments = await api.listAssessments(); render(); } }] }); }, html: icon('trash', 15) })))))));
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Oceny i IPR'), h('div', { class: 'spacer' }),
      segmented([{ value: 'all', label: 'Wszystkie' }, { value: 'half', label: 'Półroczne' }, { value: 'year', label: 'Roczne' }, { value: 'iprmod', label: 'Modyfikacje IPR' }, { value: 'complex', label: 'Kompleksowe' }, { value: 'tpl', label: 'Wzory' }, { value: 'month', label: 'Miesięczne' }], state.assessFilter, (v) => { state.assessFilter = v; render(); }),
      h('button', { class: 'btn primary', onclick: () => newAssessSheet() }, iconEl('plus', 14), 'Nowa ocena')),
    h('div', { class: 'page' }, body, Bulk.bar('assess', ids, (x) => removeData({ assessments: x }, { note: 'Oceny w dzienniku i karty uczestników zostają bez zmian.' }))));
}

function periodPreview(type, date) {
  const d = parseIso(date) || new Date();
  const y = d.getFullYear(), m = d.getMonth();
  if (type === 'month') return `${MONTHS[m]} ${y}`;
  if (type === 'half') return m < 6 ? `${fmtDate(isoDate(new Date(y, 0, 1)))} – ${fmtDate(isoDate(new Date(y, 5, 30)))} (I półrocze)` : `${fmtDate(isoDate(new Date(y, 6, 1)))} – ${fmtDate(isoDate(new Date(y, 11, 31)))} (II półrocze)`;
  if (type === 'year') return `${fmtDate(isoDate(new Date(y, 0, 1)))} – ${fmtDate(isoDate(new Date(y, 11, 31)))}`;
  if (type === 'iprmod') return `propozycje z ocen z 12 miesięcy przed ${fmtDate(date)}`;
  return `${fmtDate(isoDate(new Date(y - 3, m + 1, 1)))} – ${fmtDate(isoDate(new Date(y, m + 1, 0)))} (3 lata)`;
}

const periodEnd = (m) => isoDate(new Date(+m.slice(0, 4), +m.slice(5, 7), 0));

const ASSESS_HELP = {
  half: 'Ocena indywidualnych efektów rehabilitacji – nie rzadziej niż raz na pół roku, przy udziale uczestnika. Układ według wzoru ze Standardów funkcjonowania WTZ: efekty celów, opis, zaangażowanie, czynniki, współpraca.',
  year: 'Okresowa ocena realizacji IPR – co najmniej raz w roku. Ten sam układ co ocena półroczna, z porównaniem początku i końca roku.',
  iprmod: 'Sheherezada zaproponuje decyzje dla obecnych celów (kontynuacja, modyfikacja, zakończenie) i nowe cele w najsłabszych obszarach każdego profilu – w trzech działach IPR. Wszystko poprawisz przed zapisem.',
  complex: 'Ocena rady programowej po 3 latach (pierwsza po 3–6 miesiącach terapii): samodzielność, umiejętności interpersonalne, gotowość do zatrudnienia (a–d), wniosek i stanowisko rady.',
  month: 'Robocza ocena postępów z ocen z dziennika za jeden miesiąc.'
};

function newAssessSheet(opts = {}) {
  const mine = opts.type && kitOwnFor(opts.type); if (mine && !opts.builtin) return ownDocSheet(mine, opts); // dokument terapeuty ma pierwszeństwo
  if (!state.participants.length) return sheet({ title: 'Brak uczestników', body: h('p', null, 'Najpierw dodaj uczestników (zakładka Uczestnicy) i wystaw im oceny w dzienniku.'), actions: [{ label: 'Anuluj' }, { label: 'Przejdź do uczestników', kind: 'primary', onClick: () => go('participants') }] });
  const role = roleWs();
  // ocena miesięczna: miesiąc roboczy, jeśli już trwa albo minął (planowany następny miesiąc nie ma jeszcze ocen)
  const evalDate = (type) => { const m = workMonth(); return type === 'month' && m < todayIso().slice(0, 7) ? periodEnd(m) : todayIso(); };
  const d = { type: opts.type || 'half', who: opts.participantId || '', date: opts.date || evalDate(opts.type), dateTouched: !!opts.date, scope: 'role' };
  // ocena miesięczna dotyczy grupy tego miesiąca, pozostałe – grupy miesiąca roboczego
  const groupNow = () => (role ? (d.type === 'month' ? groupOf(role.id, d.date) : groupOf(role.id)) : []);
  if (!d.who) d.who = role && groupNow().length > 1 && d.type === 'month' ? 'grp' : (groupNow()[0] || state.participants[0]).id;
  const whoBox = h('div');
  const per = h('div', { class: 'muted small' });
  const help = h('div', { class: 'note-box' });
  const scopeBox = h('div');
  const drawPer = () => {
    per.textContent = (d.type === 'iprmod' ? 'Podstawa: ' : 'Okres oceny: ') + periodPreview(d.type, d.date) + (d.type === 'iprmod' ? '' : ' – możesz go zmienić po utworzeniu.');
    help.replaceChildren(iconEl('info', 16), h('div', null, ASSESS_HELP[d.type]));
    scopeBox.replaceChildren(...(['half', 'year', 'month'].includes(d.type) && role ? [field('Zakres oceny', segmented([{ value: 'role', label: `Moja część – ${wsShort(role)}` }, { value: 'all', label: 'Całościowa – rada programowa' }], d.scope, (v) => { d.scope = v; }))] : []));
  };
  const wsName = (p) => (allDocs() && wsById(p.workshopId) ? ' – ' + wsShort(wsById(p.workshopId)) : '');
  const drawWho = () => {
    const group = groupNow(); if (d.who === 'grp' && !group.length) d.who = state.participants[0].id;
    whoBox.replaceChildren(select([
      ...(group.length ? [{ value: 'grp', label: `Wszyscy z mojej grupy (${group.length})` }] : []),
      ...group.map((p) => ({ value: p.id, label: `${p.lastName} ${p.firstName}${wsName(p)}` })),
      ...state.participants.filter((p) => !group.includes(p)).map((p) => ({ value: p.id, label: `${p.lastName} ${p.firstName}${wsName(p)}${group.length ? ' (spoza grupy)' : ''}` }))
    ], d.who, (v) => { d.who = v; }, { style: 'width:100%' }));
  };
  const dateInput = h('input', { class: 'input full', type: 'date', value: d.date, onchange: (e) => { if (!e.target.value) { e.target.value = d.date; return; } d.date = e.target.value; d.dateTouched = true; drawPer(); drawWho(); } });
  drawPer(); drawWho();
  sheet({
    title: 'Nowa ocena', wide: true,
    subtitle: role ? `Rola: ${role.name}. Ocena powstaje z ocen z dziennika z wybranego okresu.` : 'Wybierz swoją rolę, żeby oceny dotyczyły Twojej części pracy z uczestnikiem.',
    body: h('div', null,
      field('Rodzaj', segmented([{ value: 'half', label: 'Półroczna' }, { value: 'year', label: 'Roczna' }, { value: 'iprmod', label: 'Modyfikacja IPR' }, { value: 'complex', label: 'Kompleksowa' }, { value: 'month', label: 'Miesięczna' }], d.type, (v) => { d.type = v; if (!d.dateTouched) { d.date = evalDate(v); dateInput.value = d.date; } drawPer(); drawWho(); })),
      h('div', { class: 'form-grid two' }, field('Uczestnik', whoBox), field('Data (dzień w ocenianym okresie)', dateInput)),
      scopeBox, per, help),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz', kind: 'primary', onClick: async () => {
      try {
        const req = (pid) => api.createAssessment({ type: d.type, participantId: pid, date: d.date, role: roleId(), scope: d.scope });
        if (d.who === 'grp') {
          const ppl = groupNow();
          for (const p of ppl) await req(p.id);
          state.assessments = await api.listAssessments(); state.view = 'assessments'; render();
          toast(`Utworzono ${ppl.length} ${plural(ppl.length, 'dokument', 'dokumenty', 'dokumentów')}`, 'success');
        } else { const a = await req(d.who); state.assessments = await api.listAssessments(); await showAssess(a); if (opts.agent) agentStart(); }
      } catch (e) { errToast(e); return false; }
    } }]
  });
}

async function openAssess(id) { try { showAssess(await api.getAssessment(id)); } catch (e) { errToast(e); } }
async function showAssess(a) {
  state.assess = a; state.view = a.type === 'iprmod' ? 'iprmod' : a.type === 'tpl' ? 'tpl' : a.type === 'own' ? 'ownDoc' : 'assess';
  if (a.type === 'own') { try { state.ownTpl = await api.ownGet(a.templateId); } catch (_) { state.ownTpl = null; } }
  try { state.stats = await api.assessmentStats(a.id); } catch (_) { state.stats = null; }
  render(); document.getElementById('content').scrollTop = 0;
}

const saveAssessSoon = debounce(async () => {
  if (!state.assess) return;
  await api.saveAssessment(state.assess);
  const el = document.getElementById('save-state');
  if (el) { el.textContent = 'Zapisano'; el.classList.remove('dirty'); }
}, 500);
function touchAssess() { const el = document.getElementById('save-state'); if (el) { el.textContent = 'Zapisuję…'; el.classList.add('dirty'); } saveAssessSoon(); }

async function recompute(resetAll) {
  const a = state.assess;
  if (resetAll) {
    for (const k of Object.keys(a.sections || {})) a.sections[k].auto = true;
    a.summaryAuto = true; a.recommendationsAuto = true;
    for (const o of [a.stance, a.engagement, a.cooperation, a.supporting, a.hindering, a.employment, ...Object.values(a.readiness || {})]) if (o) o.auto = true;
  }
  try { await saveAssessSoon.flush(); state.assess = await api.saveAssessment(a, true); state.stats = await api.assessmentStats(a.id); rerenderKeep(); } catch (e) { errToast(e); }
}

// ───────────────────────── OCENA (edytor) ─────────────────────────
function viewAssess() {
  const a = state.assess;
  const person = state.participants.find((p) => p.id === a.participantId) || { firstName: '?', lastName: '' };
  const S = state.stats || { areas: {}, skills: {}, overall: null, rated: 0, marks: 0 };
  const pct = (v) => (v == null ? '—' : Math.round((v / 4) * 100) + '%');
  const ws = state.workshops;

  const info = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('person', 16), `${ASSESS_KIND[a.type]} ocena – ${fullName(person)}`),
    h('div', { class: 'form-grid' },
      field('Okres od', h('input', { class: 'input full', type: 'date', value: a.from, onchange: (e) => { a.from = e.target.value; recompute(false); } })),
      field('Okres do', h('input', { class: 'input full', type: 'date', value: a.to, onchange: (e) => { a.to = e.target.value; recompute(false); } })),
      field('Data sporządzenia', h('input', { class: 'input full', type: 'date', value: a.date || '', onchange: (e) => { a.date = e.target.value; touchAssess(); } })),
      a.type === 'complex' ? field('Data posiedzenia rady programowej', h('input', { class: 'input full', type: 'date', value: a.councilDate || '', onchange: (e) => { a.councilDate = e.target.value; touchAssess(); } })) : null),
    ['half', 'year'].includes(a.type) ? h('div', { style: { margin: '2px 0 8px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' } },
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!a.withParticipant, onchange: (e) => { a.withParticipant = e.target.checked; touchAssess(); } }), 'Ocena dokonana przy udziale uczestnika (miejsce na uwagi i podpis uczestnika)'),
      h('span', { class: 'chip ' + (a.scope === 'all' ? 'orange' : 'teal') }, a.scope === 'all' ? 'ocena całościowa – rada programowa' : 'część: ' + (wsShort(wsById(a.role)) || 'moja'))) : null,
    field('Uwzględnione profile', h('div', { class: 'checks' }, ws.map((w) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: a.workshopIds.includes(w.id), onchange: (e) => { a.workshopIds = e.target.checked ? [...a.workshopIds, w.id] : a.workshopIds.filter((x) => x !== w.id); recompute(false); } }), w.name)))),
    field('Notatki własne (nie trafiają do dokumentu; AI może je uwzględnić – bez danych osobowych)', autoGrow(h('textarea', { class: 'input', rows: 1, value: a.notes || '', oninput: (e) => { a.notes = e.target.value; touchAssess(); } }))));

  const statsCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('table', 16), 'Stopień opanowania umiejętności', h('div', { class: 'spacer' }),
      h('button', { class: 'btn sm', title: 'Wystaw jednym razem bieżące poziomy umiejętności (zapis w dzienniku ocen z datą końca okresu)', onclick: () => quickRateSheet(a) }, iconEl('check', 12), 'Oceń teraz'),
      h('button', { class: 'btn sm', title: 'Przelicz opisy oznaczone jako automatyczne (Twoje poprawki zostają)', onclick: () => recompute(false) }, iconEl('refresh', 12), 'Przelicz z ocen')),
    S.rated ? h('div', null,
      h('div', { class: 'stat-line' }, h('div', { class: 'big-pct' }, pct(S.overall)), h('div', { class: 'muted' }, `${S.rated} ${plural(S.rated, 'oceniona umiejętność', 'ocenione umiejętności', 'ocenionych umiejętności')} · ${S.marks} ${plural(S.marks, 'ocena cząstkowa', 'oceny cząstkowe', 'ocen cząstkowych')} w okresie`)),
      h('div', { class: 'area-bars' }, a.workshopIds.map(wsById).filter(Boolean).flatMap((w) => w.areas.filter((ar) => S.areas[ar.id] && S.areas[ar.id].avg != null).map((ar) => h('div', { class: 'area-bar' },
        h('span', { class: 'ab-name' }, ar.name), h('div', { class: 'progress' }, h('div', { style: { width: pct(S.areas[ar.id].avg) } })), h('span', { class: 'ab-val' }, pct(S.areas[ar.id].avg)))))))
      : h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'W tym okresie uczestnik nie ma jeszcze ocen w dzienniku. Wystaw je w Dzienniku ocen (albo jednorazowo – „Oceń teraz”), a potem kliknij „Przelicz z ocen”.'), h('button', { class: 'btn sm', onclick: () => quickRateSheet(a) }, iconEl('check', 12), 'Oceń teraz')));

  const sectionCards = a.workshopIds.map(wsById).filter(Boolean).map((w) => h('div', { class: 'card ed-card cat' },
    h('div', { class: 'cat-head' }, iconEl(w.general ? 'people' : isSpec(w) ? 'person' : 'home', 16), h('h3', null, w.general ? 'Funkcjonowanie w obszarach ogólnych' : w.name)),
    h('div', { class: 'cat-body' }, w.areas.map((ar) => {
      const sec = a.sections[ar.id] || (a.sections[ar.id] = { text: '', auto: true });
      const st = S.areas[ar.id];
      return h('div', { class: 'sub' + (sec.text ? ' filled' : '') },
        h('div', { class: 'sub-head' }, h('div', { class: 'sub-name' }, ar.name, h('div', { class: 'muted small' }, `dział ${ar.ipr || (w.general ? 'I' : 'III')} IPR · `, st && st.avg != null ? `${pct(st.avg)} · ${st.rated}/${st.total} umiejętności ocenionych` : 'brak ocen w okresie')),
          h('div', { class: 'picks' }, h('span', { class: 'chip ' + (sec.auto ? 'blue' : 'orange') }, sec.auto ? 'automatyczny' : 'poprawiony'), !sec.auto ? h('button', { class: 'btn plain sm', onclick: () => { sec.auto = true; recompute(false); } }, 'Przywróć z ocen') : null)),
        autoGrow(h('textarea', { class: 'input', rows: 2, value: sec.text || '', oninput: (e) => { sec.text = e.target.value; sec.auto = false; touchAssess(); } })));
    }))));

  const areaName = (id) => { for (const w of ws) { const ar = w.areas.find((x) => x.id === id); if (ar) return ar.name; } return ''; };
  const goals = (person.iprGoals || []).filter((g) => g.text && (a.type === 'complex' || a.scope === 'all' || !g.profileId || a.workshopIds.includes(g.profileId)));
  const iprCard = a.type !== 'month' ? h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('flag', 16), 'Realizacja celów IPR'),
    goals.length ? goals.map((g) => {
      const x = a.ipr[g.id] || (a.ipr[g.id] = { status: '', comment: '' });
      return h('div', { class: 'ipr-row' }, h('div', { class: 'ipr-goal' }, g.text, (g.part || g.areaId) ? h('div', { class: 'muted small' }, [g.part ? `dział ${g.part}` : '', areaName(g.areaId)].filter(Boolean).join(' · ')) : null),
        select([{ value: '', label: '— stopień realizacji —' }, ...state.info.iprStatus], x.status || '', (v) => { x.status = v; touchAssess(); }),
        h('input', { class: 'input', placeholder: 'uwagi', value: x.comment || '', oninput: (e) => { x.comment = e.target.value; touchAssess(); } }));
    }) : h('div', { class: 'muted' }, 'Uczestnik nie ma wpisanych celów IPR z tego zakresu. Dodasz je w karcie uczestnika albo w modyfikacji IPR – bez celów tabela efektów pokaże obszary.')) : null;

  // pole tekstowe z flagą „automatyczny / poprawiony”
  const autoText = (obj, key, label, ph, rows = 2) => {
    const o = obj[key] || (obj[key] = { text: '', auto: true });
    return field(h('span', null, label, ' ', h('span', { class: 'chip ' + (o.auto !== false ? 'blue' : 'orange') }, o.auto !== false ? 'automatyczny' : 'poprawiony')),
      autoGrow(h('textarea', { class: 'input', rows, placeholder: ph || '', value: o.text || '', oninput: (e) => { o.text = e.target.value; o.auto = false; touchAssess(); } })));
  };
  const levelPick = (key, list, label) => {
    const o = a[key] || (a[key] = { level: '', text: '', auto: true });
    return field(label, segmented([{ value: '', label: '—' }, ...list.map((x) => ({ value: x.id, label: x.label }))], o.level || '', (v) => { o.level = v; o.auto = true; recompute(false); }));
  };
  const engCard = ['half', 'year'].includes(a.type) ? h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('person', 16), 'Zaangażowanie, czynniki i współpraca'),
    levelPick('engagement', state.info.engagement, 'Zaangażowanie uczestnika w realizację programu'),
    autoText(a, 'engagement', 'Opis zaangażowania'),
    h('div', { class: 'form-grid two' }, autoText(a, 'supporting', 'Czynniki wspierające'), autoText(a, 'hindering', 'Czynniki utrudniające')),
    levelPick('cooperation', state.info.cooperation, 'Współpraca z osobami wspierającymi (rodzina, opiekunowie)'),
    autoText(a, 'cooperation', 'Opis współpracy')) : null;

  const readyCard = a.type === 'complex' ? h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('flag', 16), '3. Gotowość do zatrudnienia'),
    h('p', { class: 'muted small', style: { margin: '0 0 8px' } }, 'Podpunkty a–d według wzoru oceny kompleksowej. Obszary przypisujesz do podpunktów w profilach (Profile i zajęcia).'),
    Object.entries(state.info.zat).map(([k, label]) => autoText(a.readiness || (a.readiness = {}), k, `${k}) ${label}`, '', 1)),
    autoText(a, 'employment', 'Podsumowanie pod kątem zatrudnienia')) : null;

  const area = (key, autoKey, label, ph) => field(label, autoGrow(h('textarea', { class: 'input', rows: 3, placeholder: ph || '', value: a[key] || '', oninput: (e) => { a[key] = e.target.value; a[autoKey] = false; touchAssess(); } })));
  const sumCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('checkCircle', 16), 'Podsumowanie i zalecenia', h('div', { class: 'spacer' }),
      aiOn() ? h('button', { class: 'btn sm ai', title: aiReady() ? `${aiName()} zaproponuje podsumowanie i zalecenia na podstawie opisów` : 'Wymaga połączenia z AI', onclick: (e) => aiConclusions(e.currentTarget) }, iconEl('sparkles', 13), 'Zaproponuj z AI') : null,
      h('button', { class: 'btn sm', onclick: () => { a.summaryAuto = true; a.recommendationsAuto = true; recompute(false); } }, iconEl('refresh', 12), 'Z ocen')),
    area('summary', 'summaryAuto', ['half', 'year'].includes(a.type) ? 'Ocena realizacji indywidualnego programu rehabilitacji' : 'Podsumowanie'),
    area('recommendations', 'recommendationsAuto', a.type === 'month' ? 'Zalecenia do dalszej pracy' : a.type === 'complex' ? 'Wniosek' : 'Wnioski i zalecenia', 'Każde zalecenie w osobnej linii; „–” na początku = punkt listy.'));

  const stOpt = state.settings.stances.find((x) => x.id === (a.stance || {}).option);
  const stCard = a.type === 'complex' ? h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('shield', 16), 'Stanowisko rady programowej'),
    h('p', { class: 'muted small', style: { margin: '0 0 8px' } }, 'Po kompleksowej ocenie rada programowa zajmuje stanowisko w kwestii osiągniętych postępów w rehabilitacji (art. 10a ust. 5 ustawy o rehabilitacji zawodowej i społecznej).'),
    segmented(state.settings.stances.map((x) => ({ value: x.id, label: x.label })), (a.stance || {}).option, (v) => { const o = state.settings.stances.find((x) => x.id === v); a.stance = { option: v, sub: o && o.subs && o.subs.length ? o.subs[0].id : '', text: '', auto: true }; recompute(false); }),
    stOpt && (stOpt.subs || []).length ? h('div', { style: { marginTop: '8px' } }, segmented(stOpt.subs.map((x) => ({ value: x.id, label: x.label })), a.stance.sub || '', (v) => { a.stance = { ...a.stance, sub: v, auto: true }; recompute(false); })) : null,
    h('div', { style: { height: '8px' } }),
    autoGrow(h('textarea', { class: 'input', rows: 3, value: (a.stance || {}).text || '', oninput: (e) => { a.stance = { ...(a.stance || {}), text: e.target.value, auto: false }; touchAssess(); } }))) : null;

  return h('div', null,
    h('div', { class: 'toolbar' },
      h('button', { class: 'icon-btn', title: 'Wróć do listy ocen', onclick: () => go('assessments'), html: icon('chevronL', 18) }),
      h('h1', null, fullName(person)), h('span', { class: 'chip ' + KIND_CHIP[a.type] }, ASSESS_KIND[a.type]),
      h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'), h('div', { class: 'spacer' }),
      aiOn() ? h('button', { class: 'btn ai', title: aiReady() ? `${aiName()} zredaguje opisy obszarów w płynny tekst (bez zmiany poziomów)` : 'Wymaga połączenia z AI', onclick: (e) => aiPolish(e.currentTarget) }, iconEl('wand', 14), 'Wygładź z AI') : null,
      h('button', { class: 'btn', onclick: previewAssess }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn', onclick: (e) => exportAssess(e.currentTarget, 'docx') }, iconEl('doc', 14), 'DOCX'),
      h('button', { class: 'btn primary', onclick: (e) => exportAssess(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF')),
    h('div', { class: 'page editor' }, info, statsCard, sectionCards, iprCard, engCard, readyCard, sumCard, stCard));
}

async function aiPolish(btn) {
  if (!needAi()) return;
  const a = state.assess;
  await busy(btn, async () => {
    try {
      await saveAssessSoon.flush();
      const r = await api.aiPolishAssessment(a.id);
      const names = new Map(state.workshops.flatMap((w) => w.areas).map((ar) => [ar.id, ar.name]));
      sheet({
        title: 'Propozycja AI – redakcja opisów', wide: true,
        subtitle: `${r.provider ? r.provider + ' · ' : ''}Sprawdź, czy poziomy opanowania umiejętności się nie zmieniły.`,
        body: h('div', null, Object.entries(r.items).map(([id, t]) => h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, names.get(id) || id), h('div', { class: 'diff-old' }, (a.sections[id] || {}).text || ''), h('div', { class: 'diff-new' }, t)))),
        actions: [{ label: 'Odrzuć' }, { label: 'Przyjmij', kind: 'primary', onClick: async () => { for (const [id, t] of Object.entries(r.items)) a.sections[id] = { text: t, auto: false }; state.assess = await api.saveAssessment(a); rerenderKeep(); } }]
      });
    } catch (e) { errToast(e); }
  }, 'AI pisze…');
}

async function aiConclusions(btn) {
  if (!needAi()) return;
  const a = state.assess;
  await busy(btn, async () => {
    try {
      await saveAssessSoon.flush();
      const r = await api.aiConclusions(a.id);
      sheet({
        title: 'Propozycja podsumowania i zaleceń', wide: true,
        subtitle: `${r.provider ? r.provider + ' · ' : ''}Przyjęcie zastąpi obecną treść pól.`,
        body: h('div', null, h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, 'Podsumowanie'), h('div', { class: 'diff-new' }, r.summary)),
          h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, 'Zalecenia'), h('div', { class: 'diff-new pre' }, r.recommendations)),
          r.stance ? h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, 'Uzasadnienie stanowiska rady programowej'), h('div', { class: 'diff-new' }, r.stance)) : null),
        actions: [{ label: 'Odrzuć' }, { label: 'Zastąp', kind: 'primary', onClick: async () => {
          if (r.summary) { a.summary = r.summary; a.summaryAuto = false; }
          if (r.recommendations) { a.recommendations = r.recommendations; a.recommendationsAuto = false; }
          if (r.stance && a.stance) { a.stance.text = [a.stance.text, r.stance].filter(Boolean).join(' '); a.stance.auto = false; }
          state.assess = await api.saveAssessment(a); rerenderKeep();
        } }]
      });
    } catch (e) { errToast(e); }
  }, 'AI pisze…');
}

async function previewAssess() {
  try { await saveAssessSoon.flush(); const r = await api.previewAssessment(state.assess.id); showPreview(r, state.assess.type === 'iprmod' ? 'Podgląd modyfikacji IPR' : ['tpl', 'own'].includes(state.assess.type) ? 'Podgląd dokumentu' : 'Podgląd oceny', (f) => exportAssess(null, f)); } catch (e) { errToast(e); }
}
async function exportAssess(btn, format) {
  const work = async () => { try { await saveAssessSoon.flush(); exportedToast(await api.exportAssessment(state.assess.id, format), format); } catch (e) { errToast(e); } };
  if (btn) await busy(btn, work, 'Zapisuję…'); else await work();
}

// Jednorazowe ocenienie bieżących poziomów (gdy nie prowadzisz dziennika na bieżąco) – zapis w dzienniku ocen.
async function quickRateSheet(a) {
  const person = state.participants.find((p) => p.id === a.participantId);
  const date = a.to < todayIso() ? a.to : todayIso();
  const profiles = a.workshopIds.map(wsById).filter(Boolean);
  let marks = [];
  try { marks = await api.getMarks({ participantId: a.participantId, to: date }); } catch (_) { /* brak */ }
  const last = new Map();
  for (const m of marks.sort((x, y) => x.date.localeCompare(y.date))) last.set(m.skillId, m.level);
  const val = new Map();
  const scale = state.settings.scale;
  const body = h('div', { class: 'quick-rate' }, profiles.map((w) => h('div', { class: 'qr-prof' },
    h('h3', { class: 'group-title' }, w.general ? 'Umiejętności ogólne' : w.name),
    w.areas.map((ar) => h('div', { class: 'qr-area' }, h('div', { class: 'muted small', style: { margin: '6px 0 2px' } }, ar.name),
      ar.skills.map((sk) => h('div', { class: 'qr-row' }, h('span', { class: 'qr-name' }, sk.name),
        segmented([{ value: '', label: '·' }, ...scale.map((x) => ({ value: String(x.value), label: String(x.value), title: x.label }))], last.has(sk.id) ? String(last.get(sk.id)) : '', (v) => { val.set(sk.id, v); }))))))));
  sheet({
    title: `Oceń teraz – ${fullName(person)}`, wide: true,
    subtitle: `Zaznacz obecny poziom umiejętności (${scale.map((x) => `${x.value} – ${x.label.toLowerCase()}`).join(', ')}). Oceny zapiszą się w dzienniku z datą ${fmtDate(date)} i od razu trafią do opisu.`,
    body,
    actions: [{ label: 'Anuluj' }, { label: 'Zapisz oceny', kind: 'primary', onClick: async () => {
      const entries = [...val.entries()].filter(([, v]) => v !== '').map(([skillId, v]) => ({ participantId: a.participantId, workshopId: (profiles.find((w) => w.areas.some((ar) => ar.skills.some((x) => x.id === skillId))) || {}).id || '', skillId, date, level: Number(v) }));
      if (!entries.length) return;
      try { await api.setMarks(entries); await recompute(false); toast(`Zapisano ${entries.length} ${plural(entries.length, 'ocenę', 'oceny', 'ocen')}`, 'success'); } catch (e) { errToast(e); return false; }
    } }]
  });
}

// ───────────────────────── MODYFIKACJA IPR (edytor) ─────────────────────────
function viewIprMod() {
  const m = state.assess;
  const person = state.participants.find((p) => p.id === m.participantId) || { firstName: '?', lastName: '' };
  const I = state.info;
  const areas = state.workshops.filter((w) => m.workshopIds.includes(w.id)).flatMap((w) => w.areas.map((ar) => ({ value: ar.id, label: `${wsShort(w)} · ${ar.name}`, part: ar.ipr || (w.general ? 'I' : 'III'), w })));
  const inp = (g, key, ph) => h('input', { class: 'input full', value: g[key] || '', placeholder: ph || '', oninput: (e) => { g[key] = e.target.value; touchAssess(); } });
  const checks = (list, key) => h('div', { class: 'checks' }, list.map((x) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: (m[key] || []).includes(x.id), onchange: (e) => { m[key] = e.target.checked ? [...(m[key] || []), x.id] : (m[key] || []).filter((y) => y !== x.id); touchAssess(); } }), x.label)));
  const info = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('flag', 16), `Modyfikacja IPR – ${fullName(person)}`),
    h('div', { class: 'form-grid' },
      field('Data modyfikacji', h('input', { class: 'input full', type: 'date', value: m.date || '', onchange: (e) => { m.date = e.target.value; touchAssess(); } })),
      field('Rok realizacji programu', h('input', { class: 'input full', value: m.iprYear || '', oninput: (e) => { m.iprYear = e.target.value; touchAssess(); } })),
      field('Zgoda na współpracę z osobą wspierającą', segmented([{ value: '', label: '—' }, { value: 'tak', label: 'TAK' }, { value: 'nie', label: 'NIE' }], m.supportConsent || '', (v) => { m.supportConsent = v; touchAssess(); }))),
    field('Forma rehabilitacji', checks(I.forms, 'forms')),
    field('Przyczyny modyfikacji', checks(state.settings.iprReasons || [], 'reasons')),
    h('div', { class: 'form-grid two' }, field('Inna przyczyna', inp(m, 'reasonOther', 'opcjonalnie')), field('Podstawa (np. ocena okresowa z dnia…)', inp(m, 'basis'))),
    field('Uwagi', autoGrow(h('textarea', { class: 'input', rows: 1, value: m.notes || '', oninput: (e) => { m.notes = e.target.value; touchAssess(); } }))),
    m.appliedAt ? h('div', { class: 'note-box ok' }, iconEl('checkCircle', 16), h('div', null, `Cele przeniesiono do karty uczestnika ${fmtDate(m.appliedAt.slice(0, 10))}.`)) : null);
  const goalRow = (g) => {
    const dec = I.decisions.find((x) => x.value === g.decision);
    return h('div', { class: 'sub iprm-goal dec-' + g.decision },
      h('div', { class: 'iprm-top' },
        select(I.decisions, g.decision, (v) => { g.decision = v; touchAssess(); rerenderKeep(); }, { class: 'input' }),
        select([{ value: '', label: '— obszar —' }, ...areas], g.areaId || '', (v) => { const ar = areas.find((x) => x.value === v); g.areaId = v; if (ar) { g.part = ar.part; g.profileId = ar.w.id; } touchAssess(); rerenderKeep(); }, { class: 'input' }),
        h('div', { class: 'spacer' }), agentBtn('assessments', state.assess.id),
        h('button', { class: 'icon-btn', title: 'Usuń cel z dokumentu', onclick: () => { m.goals.splice(m.goals.indexOf(g), 1); touchAssess(); rerenderKeep(); }, html: icon('trash', 14) })),
      autoGrow(h('textarea', { class: 'input', rows: 1, placeholder: 'Cel zindywidualizowany', value: g.text || '', oninput: (e) => { g.text = e.target.value; touchAssess(); } })),
      g.decision === 'zakonczenie' || g.decision === 'modyfikacja' ? field(g.decision === 'zakonczenie' ? 'Uzasadnienie zakończenia' : 'Na czym polega zmiana', inp(g, 'reason')) : null,
      g.decision !== 'zakonczenie' ? h('div', { class: 'iprm-grid' },
        field('Diagnoza (poziom)', select([{ value: '', label: '—' }, ...state.settings.scale.map((x) => ({ value: String(x.value), label: `${x.value} – ${x.label.toLowerCase()}` }))], g.diag === '' || g.diag == null ? '' : String(g.diag), (v) => { g.diag = v === '' ? '' : Number(v); touchAssess(); }, { class: 'input full' })),
        field('Prognoza', select(I.prognoses.map((x) => ({ value: x, label: x })), g.prognosis || I.prognoses[1], (v) => { g.prognosis = v; touchAssess(); }, { class: 'input full' })),
        field('Czas realizacji', inp(g, 'time')),
        field('Odpowiedzialny', inp(g, 'responsible')),
        field('Metody i techniki wiodące', inp(g, 'methods')),
        field('Efekty do osiągnięcia', inp(g, 'effect'))) : null,
      dec ? null : null);
  };
  const parts = Object.entries(I.dzialy).map(([k, label]) => {
    const list = m.goals.filter((g) => (g.part || 'III') === k);
    return h('div', { class: 'card ed-card cat' },
      h('div', { class: 'cat-head' }, h('span', { class: 'part-badge' }, k), h('h3', null, label), h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, `${list.filter((g) => g.decision !== 'zakonczenie').length} aktywnych`)),
      h('div', { class: 'cat-body' }, list.map(goalRow),
        h('button', { class: 'btn plain sm', onclick: () => { m.goals.push({ id: 'm-' + newId(), sourceId: null, part: k, profileId: '', areaId: '', skillIds: [], text: '', diag: '', prognosis: I.prognoses[1], methods: '', effect: '', time: '', responsible: '', decision: 'nowy', reason: '' }); touchAssess(); rerenderKeep(); } }, iconEl('plus', 12), 'Dodaj cel')));
  });
  const apply = () => sheet({
    title: 'Przenieść cele do karty uczestnika?',
    body: h('p', null, `Aktywne cele (kontynuowane, zmodyfikowane i nowe) zastąpią obecne cele IPR w karcie: ${fullName(person)}. Cele zakończone trafią do historii programu. Kolejne oceny będą rozliczać nowe cele.`),
    actions: [{ label: 'Anuluj' }, { label: 'Przenieś', kind: 'primary', onClick: async () => { try { await saveAssessSoon.flush(); await api.iprApply(m.id); state.participants = await api.listParticipants(); state.assess = await api.getAssessment(m.id); rerenderKeep(); toast('Cele zapisane w karcie uczestnika', 'success'); } catch (e) { errToast(e); return false; } } }]
  });
  return h('div', null,
    h('div', { class: 'toolbar' },
      h('button', { class: 'icon-btn', title: 'Wróć do listy', onclick: () => go('assessments'), html: icon('chevronL', 18) }),
      h('h1', null, fullName(person)), h('span', { class: 'chip pink' }, 'Modyfikacja IPR'),
      h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'), h('div', { class: 'spacer' }),
      h('button', { class: 'btn', title: 'Dodaj propozycje celów w najsłabszych obszarach, które nie mają jeszcze celu', onclick: (e) => busy(e.currentTarget, async () => { try { await saveAssessSoon.flush(); const r = await api.iprPropose(m.id); state.assess = r.iprmod; rerenderKeep(); toast(r.added ? `Dodano ${r.added} ${plural(r.added, 'propozycję', 'propozycje', 'propozycji')}` : 'Każdy oceniony obszar ma już cel', r.added ? 'success' : 'info'); } catch (er) { errToast(er); } }, 'Liczę…') }, iconEl('sparkles', 14), 'Zaproponuj cele'),
      h('button', { class: 'btn', onclick: apply }, iconEl('person', 14), 'Do karty uczestnika'),
      h('button', { class: 'btn', onclick: previewAssess }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn', onclick: (e) => exportAssess(e.currentTarget, 'docx') }, iconEl('doc', 14), 'DOCX'),
      h('button', { class: 'btn primary', onclick: (e) => exportAssess(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF')),
    h('div', { class: 'page editor' }, info,
      h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, 'Propozycje powstały z ocen z dziennika z ostatnich 12 miesięcy: cel z umiejętnościami opanowanymi samodzielnie – zakończenie; obniżenie poziomu – modyfikacja; najsłabszy obszar każdego profilu bez celu – nowy cel. Modyfikacja wymaga udziału i akceptacji uczestnika.')),
      parts));
}

// ───────────────────────── TERMINY OCEN ─────────────────────────
function viewDeadlines() {
  const body = h('div', null, h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, spinner(16), ' Liczę terminy…')));
  const mine = state.deadlinesMine !== false && roleWs();
  const draw = () => {
    const rows = (state.deadlines || []).filter((r) => !mine || groupOf(roleId()).some((p) => p.id === r.participantId));
    if (!rows.length) { body.replaceChildren(emptyState('clock', 'Brak uczestników do oceny', 'Dodaj uczestników z datą przyjęcia do warsztatu – Sheherezada policzy terminy ocen półrocznych, rocznych i kompleksowych.')); return; }
    const cell = (r, x) => {
      const cls = { overdue: 'red', soon: 'orange', ok: 'green', unknown: '' }[x.status];
      const txt = x.status === 'unknown' ? 'brak daty przyjęcia' : x.days < 0 ? `zaległa ${-x.days} ${plural(-x.days, 'dzień', 'dni', 'dni')}` : x.days === 0 ? 'dziś' : `za ${x.days} ${plural(x.days, 'dzień', 'dni', 'dni')}`;
      return h('td', null, h('div', null, x.due ? h('b', null, fmtDate(x.due)) : '—', ' ', h('span', { class: 'chip ' + cls }, txt)),
        h('div', { class: 'muted small' }, x.last ? `ostatnia: ${fmtDate(x.last)}` : x.type === 'complex' && x.first ? 'pierwsza: 3–6 mies. od przyjęcia' : 'brak wcześniejszej'),
        x.status === 'overdue' || x.status === 'soon' ? h('button', { class: 'btn plain sm', onclick: () => newAssessSheet({ type: x.type, participantId: r.participantId }) }, iconEl('plus', 11), 'Utwórz') : null);
    };
    body.replaceChildren(h('div', { class: 'card', style: { overflow: 'hidden' } }, h('table', { class: 'tbl list deadlines' },
      h('thead', null, h('tr', null, h('th', null, 'Uczestnik'), allDocs() ? h('th', null, 'Pracownia') : null, h('th', null, 'Przyjęcie'), h('th', null, 'Ocena półroczna'), h('th', null, 'Ocena roczna'), h('th', null, 'Ocena kompleksowa'))),
      h('tbody', null, rows.map((r) => h('tr', null,
        h('td', null, h('div', { class: 'who' }, h('span', { class: 'avatar' }, r.name.charAt(0)), h('b', null, r.name))),
        allDocs() ? h('td', { class: 'muted' }, wsShort(wsById(r.workshopId)) || '—') : null,
        h('td', { class: 'muted' }, fmtDate(r.admission)),
        ...r.items.map((x) => cell(r, x))))))));
  };
  api.deadlines().then((d) => { state.deadlines = d; draw(); renderSidebar(); }).catch(errToast);
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Terminy ocen'), h('div', { class: 'spacer' }),
      roleWs() ? segmented([{ value: 'mine', label: `Moja grupa – ${wsShort(roleWs())}` }, { value: 'all', label: 'Wszyscy uczestnicy' }], mine ? 'mine' : 'all', (v) => { state.deadlinesMine = v === 'mine'; render(); }) : null),
    h('div', { class: 'page' },
      h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, h('b', null, 'Terminy według przepisów o WTZ: '), 'ocena indywidualnych efektów rehabilitacji – nie rzadziej niż raz na pół roku (przy udziale uczestnika); okresowa ocena realizacji IPR – co najmniej raz w roku; kompleksowa ocena – pierwsza po 3–6 miesiącach od rozpoczęcia terapii, kolejne nie rzadziej niż co 3 lata. Ocena roczna liczy się też jako półroczna.')),
      body));
}

// ───────────────────────── CENTRUM AI ─────────────────────────
function viewAiCenter() {
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Centrum AI')),
    h('div', { class: 'page' },
      h('div', { class: 'note-box' }, iconEl('shield', 16), h('div', null, h('b', null, 'AI jest opcjonalne. '), 'Plany, oceny i modyfikacje IPR powstają z profili i ocen z dziennika także bez AI. Model wybierasz tylko tutaj – wszystkie funkcje „z AI” korzystają z tego wyboru. Do AI trafia tekst bez imion, nazwisk, PESEL, dat urodzenia i adresów; pilnuje tego strażnik prywatności.')),
      settingsAi()));
}

// ───────────────────────── WZORY WARSZTATU ─────────────────────────
const tplForRole = (d) => (d.scope !== 'all' || allDocs()) && (!d.roles || !roleId() || d.roles.includes(roleId()));

function viewTemplates() {
  const defs = state.info.templates || [];
  const mine = defs.filter(tplForRole), other = allDocs() ? defs.filter((d) => !tplForRole(d)) : [];
  const docs = state.assessments.filter((a) => a.type === 'tpl' || a.type === 'own').sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const card = (d) => h('div', { class: 'tpl-card card' },
    h('div', { class: 'tpl-ic', html: icon(d.icon, 22) }),
    h('div', { class: 'tpl-txt' }, h('b', null, d.title), h('div', { class: 'muted small' }, d.desc),
      h('div', { class: 'tpl-meta' }, h('span', { class: 'chip' }, d.scope === 'all' ? 'dla warsztatu' : d.scope === 'group' ? 'dla grupy' : 'dla uczestnika'), d.roles ? h('span', { class: 'chip gold', title: d.roles.map((r) => wsShort(wsById(r)) || r).join(', ') }, d.roles.includes(roleId()) ? (d.roles.length > 1 ? `pracownie · ${wsShort(roleWs())}` : wsShort(roleWs())) : d.roles.length > 1 ? 'pracownie' : wsShort(wsById(d.roles[0]))) : h('span', { class: 'chip green' }, 'każda rola'))),
    h('button', { class: 'btn primary sm', onclick: () => newTemplateSheet({ templateId: d.id }) }, iconEl('plus', 12), 'Utwórz'));
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Wzory warsztatu')),
    h('div', { class: 'page' },
      ownSection(),
      h('h3', { class: 'group-title', style: { marginTop: '18px' } }, 'Wzory z podpowiedziami'),
      h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, h('b', null, 'Wzory na podstawie dokumentacji warsztatu. '), 'Treść podpowiada się z dziennika ocen i karty uczestnika; wszystko poprawisz przed zapisem do Worda lub PDF. Dane warsztatu w nagłówku pochodzą z Ustawień.')),
      h('div', { class: 'tpl-grid' }, mine.map(card)),
      other.length ? [h('h3', { class: 'group-title', style: { marginTop: '18px' } }, 'Wzory innych ról'), h('div', { class: 'tpl-grid' }, other.map(card))] : null,
      docs.length ? [h('h3', { class: 'group-title', style: { marginTop: '18px' } }, 'Ostatnie dokumenty ze wzorów'),
        h('div', { class: 'card', style: { overflow: 'hidden' } }, h('table', { class: 'tbl list' },
          h('thead', null, h('tr', null, h('th', null, 'Dla'), h('th', null, 'Wzór'), h('th', null, 'Data'))),
          h('tbody', null, docs.slice(0, 30).map((a) => h('tr', { class: 'clickable', onclick: () => openAssess(a.id) }, h('td', null, h('b', null, a.name)), h('td', null, h('span', { class: 'chip gold' }, assessKind(a))), h('td', { class: 'muted' }, fmtDate(a.date)))))))] : null));
}

function newTemplateSheet({ templateId, builtin, agent }) {
  const mine = kitOwnFor('tpl:' + templateId); if (mine && !builtin) return ownDocSheet(mine, { agent });
  const d = tplDef(templateId);
  if (!d) return;
  const own = !d.roles || (roleId() && d.roles.includes(roleId()));
  const v0 = { role: own ? roleId() : d.roles[0] };
  const roleOf = () => wsById(v0.role) || roleWs();
  const role = roleOf();
  const group = role ? groupOf(role.id) : [];
  if (d.scope === 'participant' && !state.participants.length) return sheet({ title: 'Brak uczestników', body: h('p', null, 'Najpierw dodaj uczestników.'), actions: [{ label: 'OK' }] });
  // data jak w zestawie: plany miesięczne na miesiąc roboczy, roczne od października na następny rok
  const kitItem = state.kit && state.kit.catalog.find((c) => c.id === 'tpl:' + d.id);
  const v = { who: (group[0] || state.participants[0] || {}).id, date: (kitItem && kitItem.date) || todayIso() };
  const opts = [...group, ...state.participants.filter((p) => !group.includes(p))].map((p) => ({ value: p.id, label: `${p.lastName} ${p.firstName}${allDocs() && wsById(p.workshopId) ? ' – ' + wsShort(wsById(p.workshopId)) : ''}` }));
  sheet({
    title: d.title, subtitle: d.desc, wide: true,
    body: h('div', null,
      h('div', { class: 'form-grid two' },
        own ? null : field(d.roles.length > 1 ? 'Pracownia' : 'Rola', select(d.roles.map((r) => ({ value: r, label: wsById(r) ? wsById(r).name : r })), v0.role, (x) => { v0.role = x; const g = groupOf(x); const el = document.getElementById('tpl-group'); if (el) el.textContent = `${wsShort(wsById(x))} – ${g.length} ${plural(g.length, 'uczestnik', 'uczestników', 'uczestników')}`; }, { style: 'width:100%' })),
        d.scope === 'participant' ? field('Uczestnik', select(opts, v.who, (x) => { v.who = x; }, { style: 'width:100%' }))
          : d.scope === 'all' ? field('Zakres', h('div', { class: 'muted', style: { paddingTop: '7px' } }, 'wszystkie pracownie warsztatu'))
            : field('Grupa', h('div', { class: 'muted', id: 'tpl-group', style: { paddingTop: '7px' } }, role ? `${wsShort(role)} – ${group.length} ${plural(group.length, 'uczestnik', 'uczestników', 'uczestników')}` : 'wszyscy aktywni uczestnicy')),
        field(d.period === 'calendar' ? 'Rok (dowolny dzień roku)' : d.period === 'month' ? 'Miesiąc (dowolny dzień miesiąca)' : 'Data dokumentu', h('input', { class: 'input full', type: 'date', value: v.date, onchange: (e) => { v.date = e.target.value; } }))),
      h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, d.period === 'complex' ? 'Okres: 3 lata przed datą dokumentu (nie wcześniej niż przyjęcie do warsztatu).' : d.period === 'calendar' ? 'Okres: rok kalendarzowy.' : d.period === 'month' ? 'Okres: miesiąc kalendarzowy. Tematy dobiorą się do pory roku i potrzeb grupy z banku zajęć pracowni.' : 'Okres: 12 miesięcy przed datą dokumentu – z tych ocen Sheherezada podpowie treść.'))),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz', kind: 'primary', onClick: async () => {
      try { const t = await api.createAssessment({ type: 'tpl', templateId: d.id, participantId: d.scope === 'participant' ? v.who : null, date: v.date, role: v0.role || roleId() }); state.assessments = await api.listAssessments(); await showAssess(t); if (agent) agentStart(); } catch (e) { errToast(e); return false; }
    } }]
  });
}

function viewTemplate() {
  const t = state.assess;
  const d = tplDef(t.templateId) || { title: 'Wzór', sections: [] };
  const person = state.participants.find((p) => p.id === t.participantId);
  const D = t.data;
  const autoChip = (o) => h('span', { class: 'chip ' + (o.auto !== false ? 'blue' : 'orange') }, o.auto !== false ? 'automatyczny' : 'poprawiony');
  const textBox = (o, rows, ph) => autoGrow(h('textarea', { class: 'input', rows: rows || 2, placeholder: ph || '', value: o.text || '', oninput: (e) => { o.text = e.target.value; o.auto = false; touchAssess(); } }));
  const fill = (el, ...xs) => el.append(...xs.flat(Infinity).filter((x) => x != null && x !== false));
  const sectionEl = (sec) => {
    const card = h('div', { class: 'card card-pad ed-card' });
    const head = (extra) => h('div', { class: 'card-title' }, h('span', null, sec.heading), h('div', { class: 'spacer' }), extra || null);
    if (sec.type === 'text') {
      const o = D[sec.id] || (D[sec.id] = { text: '', auto: true });
      fill(card, head(autoChip(o)), sec.hint ? h('p', { class: 'muted small', style: { margin: '0 0 6px' } }, sec.hint) : null, textBox(o, sec.rows || 3));
    } else if (sec.type === 'line') {
      const o = D[sec.id] || (D[sec.id] = { text: '' });
      fill(card, head(), sec.hint ? h('p', { class: 'muted small', style: { margin: '0 0 6px' } }, sec.hint) : null, h('input', { class: 'input full', value: o.text || '', oninput: (e) => { o.text = e.target.value; touchAssess(); } }));
    } else if (sec.type === 'pair') {
      const o = D[sec.id] || (D[sec.id] = { a: [], b: [] });
      const tog = (key, id) => (e) => { o[key] = e.target.checked ? [...new Set([...o[key], id])] : o[key].filter((x) => x !== id); touchAssess(); const c = card.querySelector(`[data-cnt="${key}"]`); if (c) c.textContent = o[key].length; };
      fill(card, head(h('span', { class: 'muted small' }, 'postęp: ', h('b', { 'data-cnt': 'a' }, o.a.length), ' · dalsza praca: ', h('b', { 'data-cnt': 'b' }, o.b.length))),
        h('p', { class: 'muted small', style: { margin: '0 0 6px' } }, sec.hint),
        sec.groups.map((g, gi) => h('div', { class: 'pair-group' },
          h('div', { class: 'pair-head' }, h('b', null, `${gi + 1}. ${g.label}`), h('div', { class: 'spacer' }),
            h('button', { class: 'btn plain sm', onclick: () => { o.a = [...new Set([...o.a, ...g.items.map((i) => i.id)])]; touchAssess(); rerenderKeep(); } }, 'wszystkie: postęp'),
            h('button', { class: 'btn plain sm', onclick: () => { o.b = [...new Set([...o.b, ...g.items.map((i) => i.id)])]; touchAssess(); rerenderKeep(); } }, 'wszystkie: dalsza praca'),
            h('button', { class: 'btn plain sm', onclick: () => { const ids = g.items.map((i) => i.id); o.a = o.a.filter((x) => !ids.includes(x)); o.b = o.b.filter((x) => !ids.includes(x)); touchAssess(); rerenderKeep(); } }, 'wyczyść')),
          g.items.map((it) => h('div', { class: 'pair-row' },
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.a.includes(it.id), onchange: tog('a', it.id) }), h('span', null, it.a.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (m0, m, k) => (person && person.gender === 'k' ? k : m)))),
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.b.includes(it.id), onchange: tog('b', it.id) }), h('span', { class: 'muted' }, it.b)))))));
    } else if (sec.type === 'npo') {
      const o = D[sec.id] || (D[sec.id] = {});
      fill(card, head(), h('p', { class: 'muted small', style: { margin: '0 0 6px' } }, sec.hint),
        sec.groups.map((g) => h('div', { class: 'pair-group' }, h('div', { class: 'pair-head' }, h('b', null, g.label)),
          g.items.map((it) => h('div', { class: 'npo-row' }, h('span', { class: 'npo-txt' }, it.text),
            segmented([{ value: '', label: '–' }, { value: 'N', label: 'N' }, { value: 'P', label: 'P' }, { value: 'O', label: 'O' }], o[it.id] || '', (x) => { o[it.id] = x; touchAssess(); }))))));
    } else if (sec.type === 'decision') {
      const o = D[sec.id] || (D[sec.id] = { option: '3', sub: 'a' });
      const p = (s) => s.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (m0, m, k) => (person && person.gender === 'k' ? k : m));
      fill(card, head(), sec.options.map((op) => h('div', null,
        h('label', { class: 'check dec-opt' }, h('input', { type: 'radio', name: 'dec', checked: o.option === op.id, onchange: () => { o.option = op.id; if (!op.subs) o.sub = ''; else if (!o.sub) o.sub = op.subs[0].id; touchAssess(); rerenderKeep(); } }), h('span', null, `${op.id}. ${p(op.text)}`)),
        (op.subs || []).map((sb) => h('label', { class: 'check dec-sub' }, h('input', { type: 'radio', name: 'decsub', disabled: o.option !== op.id, checked: o.option === op.id && o.sub === sb.id, onchange: () => { o.sub = sb.id; touchAssess(); } }), h('span', null, `${sb.id}) ${sb.text}`))))));
    } else if (sec.type === 'criteria') {
      const o = D[sec.id] || (D[sec.id] = { items: {}, summary: {}, score: {} });
      fill(card, head(), sec.groups.map((g, gi) => {
        const sc = o.score[g.id] || (o.score[g.id] = { value: '', auto: true });
        const sm = o.summary[g.id] || (o.summary[g.id] = { text: '', auto: true });
        return h('div', { class: 'pair-group' },
          h('div', { class: 'pair-head' }, h('b', null, `${gi + 1}. ${g.label}`), h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, 'ocena: '),
            h('input', { class: 'input score', value: sc.value || '', oninput: (e) => { sc.value = e.target.value; sc.auto = false; touchAssess(); } }), h('span', { class: 'muted small' }, '/ 10')),
          g.items.map((it, i) => { const x = o.items[it.id] || (o.items[it.id] = { text: '', auto: true }); return h('div', { class: 'crit-row' }, h('span', { class: 'crit-name' }, `${i + 1}. ${it.text}`), textBox(x, 1, 'opis')); }),
          h('div', { class: 'crit-row sum' }, h('span', { class: 'crit-name' }, h('b', null, 'Podsumowanie'), ' ', autoChip(sm)), textBox(sm, 2)));
      }));
    } else if (sec.type === 'table') {
      const o = D[sec.id] || (D[sec.id] = { rows: [] });
      fill(card, head(h('button', { class: 'btn plain sm', onclick: () => { o.rows.push(sec.cols.map(() => '')); touchAssess(); rerenderKeep(); } }, iconEl('plus', 12), 'Dodaj wiersz')),
        h('table', { class: 'tbl edit-tbl' }, h('thead', null, h('tr', null, sec.cols.map((c) => h('th', null, c)), h('th', null, ''))),
          h('tbody', null, o.rows.map((r, ri) => h('tr', null, r.map((c, ci) => h('td', null, autoGrow(h('textarea', { class: 'input', rows: 1, value: c || '', oninput: (e) => { r[ci] = e.target.value; touchAssess(); } })))),
            h('td', null, h('button', { class: 'icon-btn', title: 'Usuń wiersz', onclick: () => { o.rows.splice(ri, 1); touchAssess(); rerenderKeep(); }, html: icon('x', 13) })))))));
    }
    return card;
  };
  const reload = async (all) => { try { await saveAssessSoon.flush(); state.assess = await api.saveAssessment(t, all ? 'all' : true); rerenderKeep(); toast(all ? 'Odświeżono z dziennika ocen (także zaznaczenia)' : 'Odświeżono teksty automatyczne', 'success', 2000); } catch (e) { errToast(e); } };
  return h('div', null,
    h('div', { class: 'toolbar' },
      h('button', { class: 'icon-btn', title: 'Wróć do wzorów', onclick: () => go('templates'), html: icon('chevronL', 18) }),
      h('h1', null, person ? fullName(person) : d.scope === 'all' ? 'Wszystkie pracownie' : `Grupa – ${wsShort(wsById(t.role)) || 'warsztat'}`), h('span', { class: 'chip gold' }, d.title),
      h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'), h('div', { class: 'spacer' }),
      agentBtn('assessments', t.id),
      h('button', { class: 'btn', title: 'Odśwież treść z dziennika ocen (zaznaczenia i teksty automatyczne; poprawione teksty zostają)', onclick: () => reload(true) }, iconEl('refresh', 14), 'Z ocen'),
      h('button', { class: 'btn', onclick: previewAssess }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn', onclick: (e) => exportAssess(e.currentTarget, 'docx') }, iconEl('doc', 14), 'DOCX'),
      h('button', { class: 'btn primary', onclick: (e) => exportAssess(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF')),
    h('div', { class: 'page editor' },
      h('div', { class: 'card card-pad ed-card' },
        h('div', { class: 'card-title' }, iconEl('doc', 16), d.title),
        h('div', { class: 'form-grid' },
          field('Data dokumentu', h('input', { class: 'input full', type: 'date', value: t.date || '', onchange: (e) => { t.date = e.target.value; touchAssess(); } })),
          field('Okres od', h('input', { class: 'input full', type: 'date', value: t.from, onchange: (e) => { t.from = e.target.value; reload(false); } })),
          field('Okres do', h('input', { class: 'input full', type: 'date', value: t.to, onchange: (e) => { t.to = e.target.value; reload(false); } }))),
        h('p', { class: 'muted small', style: { margin: '4px 0 0' } }, d.desc)),
      d.sections.map(sectionEl)));
}

// ───────────────────────── UCZESTNICY ─────────────────────────
function viewParticipants() {
  const ws = realWorkshops();
  const many = allDocs(); // widok kierownika: wszystkie pracownie; w roli – tylko własna
  if (!many) state.peopleFilter = '';
  const list = state.participants.filter((p) => !state.peopleFilter || p.workshopId === state.peopleFilter);
  const ids = list.map((p) => p.id); const month = hasMonthGroups() ? new Set(groupInfo().list.map((p) => p.id)) : null;
  const importSheet = () => {
    let wid = state.peopleFilter || myWsId();
    const ta = h('textarea', { class: 'input', rows: 7, placeholder: 'Wklej tabelę z nagłówkami (np. z Excela): Nazwisko, Imię, Data urodzenia, PESEL…' });
    const done = async (r) => { if (!r) return; state.participants = await api.listParticipants(); toast(`Dodano: ${r.added}, zaktualizowano: ${r.updated}`, 'success', 5000); render(); };
    sheet({
      title: 'Import uczestników', wide: true,
      subtitle: 'Wczytaj listę z pliku Excel (.xlsx), CSV lub XML albo wklej tabelę skopiowaną z innego programu. Kolumny są rozpoznawane po nagłówkach.',
      body: h('div', null,
        !many ? null : field('Przypisz nowych uczestników do pracowni', select([{ value: '', label: '— bez przypisania —' }, ...ws.map((w) => ({ value: w.id, label: w.name }))], wid, (v) => { wid = v; }, { style: 'width:100%' })),
        h('div', { style: { margin: '10px 0' } }, h('button', { class: 'btn primary', onclick: (e) => busy(e.currentTarget, async () => { try { await done(await api.importParticipantsFile(wid)); } catch (er) { errToast(er); } }, 'Wczytuję…') }, iconEl('upload', 14), 'Wczytaj plik…')),
        field('…albo wklej tabelę', ta)),
      actions: [{ label: 'Zamknij' }, { label: 'Importuj wklejone', kind: 'primary', onClick: async () => { try { await done(await api.importParticipantsText(ta.value, wid)); } catch (e) { errToast(e); return false; } } }]
    });
  };
  let body;
  if (!state.participants.length) body = emptyState('people', 'Dodaj uczestników warsztatu', 'Na podstawie ocen cząstkowych uczestnika plany uwzględniają pracę indywidualną, a oceny okresowe opisują postępy.', h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'center' } }, h('button', { class: 'btn lg', onclick: () => editParticipant(null) }, iconEl('plus', 15), 'Dodaj uczestnika'), h('button', { class: 'btn primary lg', onclick: openIntake }, iconEl('upload', 15), 'Wrzuć ich dokumenty'), h('button', { class: 'btn lg', onclick: importSheet }, iconEl('table', 15), 'Importuj listę')));
  else body = h('div', { class: 'card', style: { overflow: 'hidden' } }, h('table', { class: 'tbl list' },
    h('thead', null, h('tr', null, Bulk.th('people', ids), h('th', null, `Uczestnik (${list.length})`), many ? h('th', null, 'Pracownia') : month ? h('th', null, monthName(workMonth())) : null, h('th', null, 'Orzeczenie'), h('th', null, 'Data przyjęcia'), h('th', null, 'Cele IPR'), h('th', null, ''))),
    h('tbody', null, list.map((p) => h('tr', { class: 'clickable' + (p.active === false ? ' off' : ''), onclick: () => editParticipant(p) },
      Bulk.td('people', p.id, ids, `${p.lastName} ${p.firstName}`),
      h('td', null, h('div', { class: 'who' }, h('span', { class: 'avatar' }, (p.lastName || '?').charAt(0)), h('b', null, `${p.lastName} ${p.firstName}`), p.active === false ? h('span', { class: 'chip' }, 'nieaktywny') : null)),
      many ? h('td', null, wsById(p.workshopId) ? wsById(p.workshopId).name : h('span', { class: 'muted' }, '— nieprzypisany —')) : month ? h('td', null, month.has(p.id) ? h('span', { class: 'chip green' }, 'w grupie') : h('span', { class: 'muted' }, '—')) : null,
      h('td', { class: 'muted small' }, describeDis(p.disability) || '—'),
      h('td', { class: 'muted' }, fmtDate(p.admission)),
      h('td', null, (p.iprGoals || []).length || '—'),
      h('td', { style: { textAlign: 'right' } }, h('button', { class: 'icon-btn', title: 'Usuń', onclick: (e) => { e.stopPropagation(); sheet({ title: 'Usunąć uczestnika?', body: h('p', null, `${fullName(p)} zostanie usunięty z aplikacji razem z ocenami cząstkowymi i ocenami okresowymi. Zamiast tego możesz oznaczyć uczestnika jako nieaktywnego.`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: async () => { await api.removeParticipant(p.id); await reloadData(); render(); } }] }); }, html: icon('trash', 15) })))))));
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Uczestnicy'), h('div', { class: 'spacer' }),
      month && state.participants.length ? h('button', { class: 'btn', onclick: () => go('month') }, iconEl('calendar', 14), 'Grupa miesiąca') : null,
      many && state.participants.length ? select([{ value: '', label: 'Wszystkie pracownie' }, ...ws.map((w) => ({ value: w.id, label: w.name }))], state.peopleFilter, (v) => { state.peopleFilter = v; render(); }) : null,
      h('button', { class: 'btn', onclick: openIntake }, iconEl('upload', 14), 'Z dokumentów'),
      h('button', { class: 'btn', onclick: importSheet }, iconEl('table', 14), 'Importuj listę'),
      h('button', { class: 'btn primary', onclick: () => editParticipant(null) }, iconEl('plus', 14), 'Dodaj uczestnika')),
    h('div', { class: 'page' }, body, Bulk.bar('people', ids, (x) => removeData({ participants: x }, { note: 'Osobę, która tylko przestała chodzić na zajęcia, możesz zamiast tego oznaczyć w karcie jako nieaktywną.' })),
      h('p', { class: 'group-footer', style: { maxWidth: '900px' } }, 'Dane uczestników są przechowywane wyłącznie na tym komputerze. Do AI nie trafiają imiona, nazwiska, PESEL, daty urodzenia ani adresy – pilnuje tego strażnik prywatności.')));
}

function editParticipant(p) {
  const isNew = !p;
  const d = JSON.parse(JSON.stringify(p || { id: newId(), firstName: '', lastName: '', gender: 'm', birthDate: '', pesel: '', refStyle: 'imie', workshopId: state.peopleFilter || myWsId(), admission: '', iprGoals: [], notes: '', active: true }));
  d.iprGoals = d.iprGoals || [];
  const inp = (key, attrs = {}) => h('input', { class: 'input full', value: d[key] || '', ...attrs, oninput: (e) => { d[key] = e.target.value; } });
  const goals = h('div', { class: 'goals' });
  const usedAreas = new Set(d.iprGoals.map((g) => g.profileId)); // cele innych profili już wpisane w karcie zostają opisane
  const goalAreas = state.workshops.filter((w) => myProfiles().includes(w) || usedAreas.has(w.id)).flatMap((w) => w.areas.map((ar) => ({ value: ar.id, label: `${wsShort(w)} · ${ar.name}`, part: ar.ipr || (w.general ? 'I' : 'III'), wid: w.id })));
  const drawGoals = () => goals.replaceChildren(...d.iprGoals.map((g, i) => h('div', { class: 'goal-row' },
    autoGrow(h('textarea', { class: 'input', rows: 1, value: g.text, placeholder: 'np. Samodzielne przygotowanie kanapki z zachowaniem zasad higieny', oninput: (e) => { g.text = e.target.value; } })),
    select([{ value: '', label: '— obszar —' }, ...goalAreas], g.areaId || '', (v) => { const ar = goalAreas.find((x) => x.value === v); g.areaId = v; g.part = ar ? ar.part : ''; g.profileId = ar ? ar.wid : ''; }, { class: 'input goal-area' }),
    h('button', { class: 'icon-btn', title: 'Usuń cel', onclick: () => { d.iprGoals.splice(i, 1); drawGoals(); }, html: icon('x', 13) }))),
  h('button', { class: 'btn plain sm', onclick: () => { d.iprGoals.push({ id: 'c-' + newId(), text: '' }); drawGoals(); goals.querySelectorAll('textarea')[d.iprGoals.length - 1].focus(); } }, iconEl('plus', 12), 'Dodaj cel IPR'));
  drawGoals();
  const progress = h('div', null);
  if (!isNew) loadProgress(d, progress);
  let sh;
  sh = sheet({
    title: isNew ? 'Nowy uczestnik' : fullName(d), wide: true,
    body: h('div', null,
      h('div', { class: 'form-grid' },
        field('Imię', inp('firstName')), field('Nazwisko', inp('lastName')),
        field('Płeć (formy gramatyczne)', segmented([{ value: 'm', label: 'Mężczyzna' }, { value: 'k', label: 'Kobieta' }], d.gender, (v) => { d.gender = v; })),
        field('Data urodzenia', inp('birthDate', { type: 'date' })), field('PESEL (opcjonalnie)', inp('pesel', { maxlength: 11 })),
        field('Data przyjęcia do WTZ', inp('admission', { type: 'date' })),
        field('Pracownia', select([{ value: '', label: '— nieprzypisany —' }, ...cardWorkshops(d.workshopId).map((w) => ({ value: w.id, label: w.name }))], d.workshopId || '', (v) => { d.workshopId = v; }, { style: 'width:100%' })),
        !allDocs() && !isSpec(roleWs()) ? null : field(allDocs() ? 'Wsparcie specjalistów' : 'Moje wsparcie', h('div', { class: 'checks' }, state.workshops.filter((w) => isSpec(w) && (allDocs() || w.id === roleId())).map((w) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: (d.support || []).includes(w.id), onchange: (e) => { d.support = e.target.checked ? [...(d.support || []), w.id] : (d.support || []).filter((x) => x !== w.id); } }), wsShort(w))))),
        field('W opisach nazywaj osobę', select(state.info.refStyles, d.refStyle || 'imie', (v) => { d.refStyle = v; }, { style: 'width:100%' })),
        field('Status', h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: d.active !== false, onchange: (e) => { d.active = e.target.checked; } }), 'aktywny uczestnik'))),
      h('h3', { class: 'group-title', style: { marginTop: '14px' } }, 'Orzeczenie i dostosowania'),
      participantDisabilitySection(d),
      field(`Cele indywidualnego programu rehabilitacji (IPR)${d.iprModifiedAt ? ` – ostatnia modyfikacja ${fmtDate(d.iprModifiedAt)}` : ''}${(d.iprHistory || []).length ? ` · ${d.iprHistory.length} ${plural(d.iprHistory.length, 'cel zakończony', 'cele zakończone', 'celów zakończonych')}` : ''}`, goals),
      !isNew ? field('Dokumenty (orzeczenia, poprzednie oceny, IPR) – skany zostają na tym komputerze', participantDocsSection(d, () => sh.close())) : null,
      field('Notatki', autoGrow(h('textarea', { class: 'input', rows: 2, value: d.notes || '', oninput: (e) => { d.notes = e.target.value; } }))),
      progress),
    actions: [{ label: 'Anuluj' }, { label: 'Zapisz', kind: 'primary', onClick: async () => {
      if (!d.firstName.trim() || !d.lastName.trim()) { toast('Podaj imię i nazwisko', 'error'); return false; }
      d.firstName = d.firstName.trim(); d.lastName = d.lastName.trim(); d.iprGoals = d.iprGoals.filter((g) => String(g.text || '').trim());
      try {
        const cur = state.participants.find((x) => x.id === d.id);
        if (cur) d.documents = cur.documents; // dokumenty zmieniane są osobno (dodawanie, analiza, usuwanie)
        await api.saveParticipant(d); state.participants = await api.listParticipants(); render(); toast('Zapisano', 'success', 1500);
      } catch (e) { errToast(e); return false; }
    } }]
  });
}

// Postępy uczestnika: średni poziom w obszarach w ostatnich 6 miesiącach.
async function loadProgress(p, el) {
  try {
    const marks = await api.getMarks({ participantId: p.id });
    if (!marks.length) { el.replaceChildren(h('div', { class: 'muted small' }, 'Brak ocen cząstkowych.')); return; }
    const now = new Date();
    const months = [...Array(6)].map((_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; });
    const sources = [wsById(p.workshopId), generalWs(), ...state.workshops.filter(isSpec)].filter(Boolean);
    const rows = sources.flatMap((w) => w.areas.map((ar) => {
      const ids = new Set(ar.skills.map((s) => s.id));
      const cells = months.map((m) => { const v = marks.filter((x) => ids.has(x.skillId) && x.date.startsWith(m)).map((x) => x.level); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
      return { name: ar.name, cells };
    })).filter((r) => r.cells.some((c) => c != null));
    el.replaceChildren(field('Postępy – średni poziom w obszarach (0–4)', h('table', { class: 'tbl progress-tbl' },
      h('thead', null, h('tr', null, h('th', null, 'Obszar'), months.map((m) => h('th', null, MONTHS[+m.slice(5) - 1].slice(0, 3) + ' ' + m.slice(2, 4))))),
      h('tbody', null, rows.map((r) => h('tr', null, h('td', null, r.name), r.cells.map((c) => h('td', { class: 'pv' + (c == null ? '' : Math.round(c)) }, c == null ? '–' : (Math.round(c * 10) / 10).toString().replace('.', ',')))))))));
  } catch (e) { el.replaceChildren(); }
}

// ───────────────────────── PRACOWNIE (profile) ─────────────────────────
const saveWorkshopsSoon = debounce(async () => { await api.setWorkshops(state.workshops); }, 500);

function viewWorkshops() {
  const list = myProfiles();
  if (!list.find((w) => w.id === state.wsId)) state.wsId = (roleWs() || workWorkshops()[0] || list[0] || {}).id || null;
  const w = list.find((x) => x.id === state.wsId);
  const changed = () => saveWorkshopsSoon();
  const redraw = () => rerenderKeep();

  const grp = (label, items) => (items.length ? [h('div', { class: 'lib-grp muted small' }, label), ...items.map((x) => h('div', { class: 'lib-cat' + (x.id === state.wsId ? ' active' : ''), onclick: () => { state.wsId = x.id; redraw(); } },
    h('span', { class: 'lib-cat-name' }, x.name || 'Bez nazwy', x.id === roleId() ? h('span', { class: 'chip purple', style: { marginLeft: '6px' } }, 'moja rola') : null), h('span', { class: 'muted small' }, x.activities.length)))] : []);
  const side = h('div', { class: 'lib-side card' },
    ...grp('Specjaliści', list.filter(isSpec)),
    ...grp('Pracownie', list.filter((x) => !x.general && !isSpec(x))),
    ...grp('Wspólne', list.filter((x) => x.general)),
    !allDocs() ? null : h('button', { class: 'btn plain sm', style: { margin: '6px' }, onclick: () => newWorkshopSheet() }, iconEl('plus', 12), 'Dodaj pracownię'),
    allDocs() && (state.info.templates || []).some((t) => !list.some((x) => x.id === t.id)) ? h('button', { class: 'btn plain sm', style: { margin: '0 6px 6px' }, onclick: () => templateSheet() }, iconEl('books', 12), 'Z szablonu…') : null);

  let main;
  if (!w) main = h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, 'Dodaj pierwszą pracownię.'));
  else {
    const allSk = skillsOf(w);
    const areaCard = (ar, ai) => h('div', { class: 'card lib-sub' },
      h('div', { class: 'lib-sub-head' },
        h('input', { class: 'input name', value: ar.name, placeholder: 'Nazwa obszaru, np. Przygotowywanie posiłków', oninput: (e) => { ar.name = e.target.value; changed(); } }),
        h('div', { class: 'spacer' }),
        select([{ value: 'I', label: 'Dział I IPR – życie codzienne' }, { value: 'II', label: 'Dział II – interpersonalne' }, { value: 'III', label: 'Dział III – zatrudnienie' }], ar.ipr || (w.general ? 'I' : 'III'), (v) => { ar.ipr = v; changed(); }, { class: 'input sm', title: 'Dział indywidualnego programu rehabilitacji (ocena kompleksowa, modyfikacja IPR)' }),
        select([{ value: '', label: 'gotowość: —' }, ...Object.entries(state.info.zat).map(([k, l]) => ({ value: k, label: `gotowość: ${k}) ${l.toLowerCase()}` }))], ar.zat || '', (v) => { ar.zat = v || undefined; changed(); }, { class: 'input sm', title: 'Podpunkt „gotowość do zatrudnienia” w ocenie kompleksowej' }),
        h('button', { class: 'icon-btn', title: 'Usuń obszar', onclick: () => sheet({ title: 'Usunąć obszar?', body: h('p', null, `Obszar „${ar.name}” i jego umiejętności zostaną usunięte z profilu. Oceny cząstkowe tych umiejętności przestaną być widoczne w ocenach.`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: () => { w.areas.splice(ai, 1); changed(); redraw(); } }] }), html: icon('trash', 14) })),
      ar.skills.map((s, si) => h('div', { class: 'lib-var skill-var' },
        h('input', { class: 'input', value: s.name, placeholder: 'Umiejętność, np. Krojenie i posługiwanie się nożem', oninput: (e) => { s.name = e.target.value; changed(); } }),
        h('button', { class: 'icon-btn', title: 'Usuń umiejętność', onclick: () => { ar.skills.splice(si, 1); w.activities.forEach((a) => { a.skills = a.skills.filter((x) => x !== s.id); }); changed(); redraw(); }, html: icon('x', 13) }))),
      h('button', { class: 'btn plain sm', onclick: () => { ar.skills.push({ id: `${w.id}.u-${newId()}`, name: '' }); changed(); redraw(); } }, iconEl('plus', 12), 'Dodaj umiejętność'));

    const actCard = (a, ai) => h('div', { class: 'card lib-sub act-card' },
      h('div', { class: 'lib-sub-head' },
        h('input', { class: 'input name', value: a.name, placeholder: 'Nazwa zajęć', oninput: (e) => { a.name = e.target.value; changed(); } }),
        !a.skills.length ? h('span', { class: 'chip orange', title: 'Zajęcia bez umiejętności nie trafiają do planów' }, 'wybierz umiejętności') : null,
        h('div', { class: 'spacer' }),
        h('button', { class: 'icon-btn', title: 'Usuń zajęcia', onclick: () => { w.activities.splice(ai, 1); changed(); redraw(); }, html: icon('trash', 14) })),
      h('div', { class: 'act-skills' }, w.areas.map((ar) => h('div', { class: 'act-area' }, h('span', { class: 'muted small' }, ar.name + ':'),
        ar.skills.map((s) => h('button', { class: 'pick' + (a.skills.includes(s.id) ? ' on' : ''), type: 'button', onclick: (e) => { a.skills = a.skills.includes(s.id) ? a.skills.filter((x) => x !== s.id) : [...a.skills, s.id]; e.currentTarget.classList.toggle('on'); changed(); } }, s.name || '(bez nazwy)'))))),
      h('div', { class: 'form-grid act-fields' },
        field('Cel', h('input', { class: 'input full', value: a.goal || '', oninput: (e) => { a.goal = e.target.value; changed(); } })),
        field('Metody i formy', h('input', { class: 'input full', value: a.methods || '', oninput: (e) => { a.methods = e.target.value; changed(); } })),
        field('Materiały', h('input', { class: 'input full', value: a.materials || '', oninput: (e) => { a.materials = e.target.value; changed(); } }))),
      h('div', { class: 'act-months' }, h('span', { class: 'muted small' }, 'Miesiące (puste = cały rok):'),
        MONTHS.map((mn, i) => h('button', { class: 'pick sm' + ((a.months || []).includes(i + 1) ? ' on' : ''), type: 'button', title: mn, onclick: (e) => { const set = new Set(a.months || []); if (set.has(i + 1)) set.delete(i + 1); else set.add(i + 1); a.months = [...set].sort((x, y) => x - y); if (!a.months.length) delete a.months; e.currentTarget.classList.toggle('on'); changed(); } }, mn.slice(0, 3)))));

    main = h('div', { class: 'lib-main' },
      h('div', { class: 'lib-cat-head' },
        h('input', { class: 'input cat-name', value: w.name, oninput: (e) => { w.name = e.target.value; changed(); const el = side.querySelector('.lib-cat.active .lib-cat-name'); if (el) el.textContent = w.name || 'Bez nazwy'; } }),
        aiOn() && !w.general ? h('button', { class: 'btn sm ai', title: 'AI zaproponuje obszary, umiejętności i bank zajęć dla tej pracowni', onclick: () => aiProfileSheet(w) }, iconEl('sparkles', 13), 'Uzupełnij z AI') : null,
        h('button', { class: 'icon-btn', title: 'Eksportuj profil do pliku', onclick: async () => { try { await saveWorkshopsSoon.flush(); const r = await api.exportWorkshops([w.id]); if (r) toast('Zapisano profil', 'success'); } catch (e) { errToast(e); } }, html: icon('arrowDown', 15) }),
        (state.info.roles || []).some((r) => r.id === w.id) || w.general ? h('button', { class: 'btn sm', title: 'Przywróć ten profil z zestawu startowego Sheherezady', onclick: () => sheet({ title: 'Przywrócić profil z zestawu startowego?', body: h('p', null, `Obszary, umiejętności i zajęcia profilu „${w.name}” zostaną zastąpione zestawem startowym. Prowadzący zostaje.`), actions: [{ label: 'Anuluj' }, { label: 'Przywróć', kind: 'danger', onClick: async () => { try { await saveWorkshopsSoon.flush(); state.workshops = await api.resetWorkshop(w.id); render(); } catch (e) { errToast(e); } } }] }) }, iconEl('refresh', 12), 'Przywróć') : null,
        !w.general && allDocs() ? h('button', { class: 'icon-btn', title: 'Usuń profil', onclick: () => sheet({ title: 'Usunąć pracownię?', body: h('p', null, `Profil „${w.name}” zostanie usunięty. Istniejące plany tej pracowni nie będą mogły być edytowane, a oceny cząstkowe jej umiejętności przestaną być widoczne.`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: () => { state.workshops = state.workshops.filter((x) => x.id !== w.id); changed(); redraw(); } }] }), html: icon('trash', 15) }) : null),
      h('div', { class: 'card card-pad ed-card' },
        h('div', { class: 'form-grid two' },
          field('Prowadzący (instruktor / terapeuta)', h('input', { class: 'input full', value: w.instructor || '', placeholder: 'puste = autor z Ustawień', oninput: (e) => { w.instructor = e.target.value; changed(); } })),
          field('Liczba', h('div', { class: 'muted', style: { paddingTop: '7px' } }, `${w.areas.length} ${plural(w.areas.length, 'obszar', 'obszary', 'obszarów')} · ${allSk.length} ${plural(allSk.length, 'umiejętność', 'umiejętności', 'umiejętności')} · ${w.activities.length} ${plural(w.activities.length, 'zajęcie', 'zajęcia', 'zajęć')}`))),
        field('Profil pracowni (opis)', autoGrow(h('textarea', { class: 'input', rows: 2, value: w.description || '', oninput: (e) => { w.description = e.target.value; changed(); } }))),
        field('Cele pracowni (każdy w osobnej linii)', autoGrow(h('textarea', { class: 'input', rows: 3, value: (w.goals || []).join('\n'), oninput: (e) => { w.goals = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); changed(); } })))),
      isSpec(w) ? scheduleEditor(w.schedule || (w.schedule = []), changed, redraw, 'Rozkład dnia specjalisty', 'Bloki „Zajęcia grupowe” wypełnia bank zajęć tego profilu, a „Stały punkt dnia” (np. zajęcia indywidualne według harmonogramu, konsultacje) pozostaje bez zmian.') : null,
      h('h3', { class: 'group-title', style: { marginTop: '18px' } }, 'Obszary i umiejętności (oceniane w dzienniku ocen)'),
      w.areas.map(areaCard),
      h('button', { class: 'btn', onclick: () => { w.areas.push({ id: `${w.id}.o-${newId()}`, name: '', skills: [{ id: `${w.id}.u-${newId()}`, name: '' }] }); changed(); redraw(); } }, iconEl('plus', 14), 'Dodaj obszar'),
      h('h3', { class: 'group-title', style: { marginTop: '22px' } }, `Bank zajęć (${w.activities.length}) – tylko z tych zajęć powstają plany`),
      w.activities.map(actCard),
      h('button', { class: 'btn', onclick: () => { w.activities.push({ id: `${w.id}.z-${newId()}`, name: '', skills: [], goal: '', methods: '', materials: '' }); changed(); redraw(); } }, iconEl('plus', 14), 'Dodaj zajęcia'));
  }

  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Profile i bank zajęć'), h('div', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: async () => { try { await saveWorkshopsSoon.flush(); const r = await api.importWorkshops(); if (r) { state.workshops = r.workshops; toast(`Wczytano: ${r.added} nowe, ${r.replaced} zastąpione`, 'success'); render(); } } catch (e) { errToast(e); } } }, iconEl('upload', 14), 'Wczytaj profile'),
      !allDocs() ? null : h('button', { class: 'btn', onclick: async () => { try { await saveWorkshopsSoon.flush(); const r = await api.exportWorkshops(null); if (r) toast('Zapisano profile', 'success'); } catch (e) { errToast(e); } } }, iconEl('arrowDown', 14), 'Zapisz wszystkie'),
      !allDocs() ? null : h('button', { class: 'btn', onclick: () => sheet({ title: 'Przywrócić zestaw startowy?', body: h('p', null, 'Wszystkie profile pracowni zostaną zastąpione zestawem startowym. Plany, uczestnicy i oceny zostają, ale zajęcia i umiejętności spoza zestawu przestaną być widoczne.'), actions: [{ label: 'Anuluj' }, { label: 'Przywróć', kind: 'danger', onClick: async () => { await saveWorkshopsSoon.flush(); state.workshops = await api.resetWorkshops(); render(); } }] }) }, iconEl('refresh', 14), 'Zestaw startowy')),
    h('div', { class: 'page' },
      h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, h('b', null, 'Profil pracowni decyduje o planach i ocenach. '), 'Plany pracy składają się wyłącznie z zajęć z banku pracowni, a oceny cząstkowe dotyczą umiejętności z jej obszarów. Profil „Umiejętności ogólne” jest wspólny dla wszystkich uczestników. Zestaw startowy możesz dowolnie zmieniać, a profile zapisać do pliku i przenieść na inny komputer.')),
      h('div', { class: 'lib' }, side, main)));
}

function templateSheet() {
  const avail = (state.info.templates || []).filter((t) => !state.workshops.some((x) => x.id === t.id));
  const s = sheet({
    title: 'Dodaj pracownię z szablonu',
    subtitle: 'Gotowe profile z wcześniejszych wersji – z obszarami, umiejętnościami i bankiem zajęć do dowolnej zmiany.',
    body: h('div', { class: 'tpl-list' }, avail.map((t) => h('button', { class: 'btn', style: { margin: '4px' }, onclick: async () => { try { state.workshops = await api.addTemplate(t.id); state.wsId = t.id; s.close(); render(); toast(`Dodano: ${t.name}`, 'success'); } catch (er) { errToast(er); } } }, iconEl('plus', 13), t.name))),
    actions: [{ label: 'Zamknij' }]
  });
}

// Edytor rozkładu dnia (wspólny rozkład warsztatu albo rozkład specjalisty w profilu).
function scheduleEditor(list, save, redraw, title, footer, kinds) {
  const K = kinds || [{ value: 'prep', label: 'Wprowadzenie i przygotowanie' }, { value: 'activity', label: 'Zajęcia grupowe' }, { value: 'finish', label: 'Omówienie i porządkowanie' }, { value: 'fixed', label: 'Stały punkt dnia' }];
  return h('section', { class: 'group' }, h('div', { class: 'group-row' }, h('h3', { class: 'group-title' }, title)),
    h('div', { class: 'group-body', style: { padding: '8px 14px' } },
      list.map((sl, i) => h('div', { class: 'slot-row' },
        h('input', { class: 'input w-time', type: 'time', value: sl.start, onchange: (e) => { sl.start = e.target.value; save(); } }),
        h('input', { class: 'input w-time', type: 'time', value: sl.end, onchange: (e) => { sl.end = e.target.value; save(); } }),
        select(K, sl.kind, (v) => { sl.kind = v; save(); }),
        h('input', { class: 'input', style: { flex: 1 }, value: sl.label, onchange: (e) => { sl.label = e.target.value; save(); } }),
        h('button', { class: 'icon-btn', title: 'Usuń blok', onclick: () => { list.splice(i, 1); save(); redraw(); }, html: icon('x', 13) }))),
      h('button', { class: 'btn plain sm', onclick: () => { const last = list[list.length - 1]; list.push({ start: last ? last.end : '08:00', end: last ? last.end : '09:00', kind: K[0].value, label: K[0].label }); save(); redraw(); } }, iconEl('plus', 12), 'Dodaj blok')),
    footer ? h('p', { class: 'group-footer' }, footer) : null);
}

function newWorkshopSheet() {
  let name = '', description = '';
  sheet({
    title: 'Nowa pracownia',
    body: h('div', null,
      field('Nazwa pracowni', h('input', { class: 'input full', placeholder: 'np. Pracownia przygotowania do pracy', oninput: (e) => { name = e.target.value; } })),
      field('Profil (opis) – opcjonalnie', autoGrow(h('textarea', { class: 'input', rows: 2, oninput: (e) => { description = e.target.value; } }))),
      aiOn() ? h('p', { class: 'muted small' }, 'Po utworzeniu możesz kliknąć „Uzupełnij z AI”, aby otrzymać propozycję obszarów, umiejętności i banku zajęć.') : null),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz', kind: 'primary', onClick: async () => {
      if (!name.trim()) { toast('Podaj nazwę pracowni', 'error'); return false; }
      const id = 'p-' + newId();
      state.workshops.push({ id, name: name.trim(), kind: 'workshop', description: description.trim(), instructor: '', goals: [], areas: [{ id: `${id}.o-${newId()}`, name: '', skills: [{ id: `${id}.u-${newId()}`, name: '' }] }], activities: [] });
      state.wsId = id; await api.setWorkshops(state.workshops); render();
    } }]
  });
}

function aiProfileSheet(w) {
  if (!needAi()) return;
  let s;
  const run = async (btn) => busy(btn, async () => {
    try {
      await saveWorkshopsSoon.flush();
      const r = await api.aiProfile({ name: w.name, description: w.description });
      s.close();
      sheet({
        title: `Propozycja profilu – ${w.name}`, wide: true,
        subtitle: `${r.provider ? r.provider + ' · ' : ''}${r.areas.length} ${plural(r.areas.length, 'obszar', 'obszary', 'obszarów')}, ${r.areas.reduce((n, a) => n + a.skills.length, 0)} umiejętności, ${r.activities.length} zajęć. Sprawdź i dopasuj do swojej pracowni.`,
        body: h('div', null, r.description ? h('p', null, r.description) : null,
          r.areas.map((a) => h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, a.name), h('div', { class: 'diff-new' }, a.skills.join(' · ')))),
          h('div', { class: 'diff' }, h('div', { class: 'diff-name' }, 'Zajęcia'), h('div', { class: 'diff-new pre' }, r.activities.map((a) => '– ' + a.name).join('\n')))),
        actions: [{ label: 'Odrzuć' },
          { label: 'Dodaj do profilu', onClick: () => applyProfile(w, r, false) },
          { label: 'Zastąp profil', kind: 'primary', onClick: () => applyProfile(w, r, true) }]
      });
    } catch (e) { errToast(e); }
  }, 'AI pisze…');
  s = sheet({ title: 'Uzupełnij profil z AI', body: h('p', null, `AI zaproponuje obszary umiejętności i bank zajęć dla „${w.name}” na podstawie nazwy i opisu pracowni. Do AI nie trafiają żadne dane uczestników.`),
    actions: [{ label: 'Anuluj' }, { label: 'Zaproponuj', kind: 'primary', onClick: (e) => { run(document.querySelector('.sheet-actions .btn.primary')); return false; } }] });
}

async function applyProfile(w, r, replace) {
  if (replace) { w.areas = []; w.activities = []; }
  if (r.description && (replace || !w.description)) w.description = r.description;
  if (r.goals.length && (replace || !(w.goals || []).length)) w.goals = r.goals;
  w.areas = w.areas.filter((a) => a.name || a.skills.some((s) => s.name));
  const byName = new Map(skillsOf(w).map((s) => [s.name.toLowerCase(), s.id]));
  for (const a of r.areas) {
    let ar = w.areas.find((x) => x.name.toLowerCase() === a.name.toLowerCase());
    if (!ar) { ar = { id: `${w.id}.o-${newId()}`, name: a.name, skills: [] }; w.areas.push(ar); }
    for (const sn of a.skills) if (!byName.has(sn.toLowerCase())) { const id = `${w.id}.u-${newId()}`; ar.skills.push({ id, name: sn }); byName.set(sn.toLowerCase(), id); }
  }
  for (const a of r.activities) if (!w.activities.some((x) => x.name.toLowerCase() === a.name.toLowerCase())) w.activities.push({ id: `${w.id}.z-${newId()}`, name: a.name, skills: a.skills.map((s) => byName.get(s.toLowerCase())).filter(Boolean), goal: a.goal, methods: a.methods, materials: a.materials });
  await api.setWorkshops(state.workshops);
  render();
}

// ───────────────────────── USTAWIENIA ─────────────────────────
function viewSettings() {
  const tabs = [
    { value: 'general', label: 'Ogólne', icon: 'person' },
    { value: 'docs', label: 'Dokumenty', icon: 'doc' },
    { value: 'scale', label: 'Skala i opisy', icon: 'list' },
    { value: 'schedule', label: 'Rozkład dnia i planowanie', icon: 'clock' }
  ];
  if (state.settingsTab === 'ai') state.settingsTab = 'general';
  const body = { general: settingsGeneral, docs: settingsDocs, scale: settingsScale, schedule: settingsSchedule }[state.settingsTab]();
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Ustawienia')),
    h('div', { class: 'page' }, h('div', { class: 'settings-tabs' }, segmented(tabs, state.settingsTab, (v) => { state.settingsTab = v; render(); })), body));
}

function textInput(value, onSave, attrs = {}) {
  return h('input', { class: 'input', style: { width: attrs.width || '300px' }, value: value || '', placeholder: attrs.placeholder || '', type: attrs.type || 'text', onchange: (e) => onSave(e.target.value) });
}
function textArea(value, onSave, attrs = {}) {
  return autoGrow(h('textarea', { class: 'input', rows: attrs.rows || 2, placeholder: attrs.placeholder || '', value: value || '', onchange: (e) => onSave(e.target.value) }));
}

function settingsGeneral() {
  const s = state.settings;
  return h('div', null,
    group('Autor dokumentów', [
      row('Imię i nazwisko', textInput(s.profile.name, (v) => saveSettings({ profile: { name: v } }), { placeholder: 'np. mgr Anna Nowak' }), { icon: 'person', color: 'var(--accent)' }),
      row('Stanowisko', textInput(s.profile.title, (v) => saveSettings({ profile: { title: v } }), { placeholder: 'np. terapeuta zajęciowy' }), { icon: 'flag', color: 'var(--purple)' }),
      row('Miejscowość', textInput(s.profile.city, (v) => saveSettings({ profile: { city: v } }), { placeholder: 'np. Kraków' }), { icon: 'globe', color: 'var(--teal)' }),
      row('Warsztat (nagłówek dokumentów)', textArea(s.profile.institution, (v) => saveSettings({ profile: { institution: v } }), { rows: 3, placeholder: 'Warsztat Terapii Zajęciowej …\nulica i numer\nkod pocztowy, miejscowość' }), { icon: 'home', color: 'var(--indigo)', stack: true })
    ], 'Te dane trafiają do nagłówka i podpisu planów oraz ocen. Prowadzącego pracownię ustawisz w jej profilu.'),
    group('Sheherezada', [
      row('Moja rola', h('div', { class: 'role-set' }, h('b', null, roleDef() ? Shell.roleLabel(roleDef()) : 'nie wybrano'), h('button', { class: 'btn', id: 'role-change', onclick: () => sheet({ title: 'Zmienić rolę?', body: h('p', null, 'Aplikacja przełączy się na inną rolę i pokaże tylko jej kafelki, plany i oceny. Dokumenty obecnej roli zostają na komputerze – zobaczysz je po powrocie do niej.'), actions: [{ label: 'Anuluj' }, { label: 'Wybierz inną rolę', kind: 'primary', onClick: () => { Shell.pickRole(); } }] }) }, 'Zmień rolę…')), { icon: 'person', color: 'var(--purple)', hint: 'Rolę wybierasz raz. Od niej zależy, które kafelki, dokumenty i zajęcia widzisz.' }),
      Object.values((state.settings.shell.source || {})[roleId()] || {}).some(Boolean) ? row('Zapamiętany wybór: mój wzór czy od podstaw', h('button', { class: 'btn', id: 'source-reset', onclick: async () => { await saveSettings({ shell: { source: { [roleId()]: Object.fromEntries(Object.keys(state.settings.shell.source[roleId()]).map((k) => [k, ''])) } } }, true); rerenderKeep(); toast('Sheherezada znowu zapyta przy każdym dokumencie', 'success', 2500); } }, 'Pytaj znowu'), { icon: 'scroll', color: 'var(--teal)' }) : null,
      row('Okładka przy starcie', toggle(state.settings.shell.cover !== false, (v) => saveSettings({ shell: { cover: v } }, true)), { icon: 'sparkles', color: 'var(--orange)' }),
      row('Podpowiedzi na ekranie kafelków', toggle(state.settings.shell.hints !== false, (v) => saveSettings({ shell: { hints: v } }, true)), { icon: 'info', color: 'var(--teal)' }),
      row('Widok kierownika – dokumenty wszystkich ról', toggle(!!state.settings.shell.allDocs, async (v) => { await saveSettings({ shell: { allDocs: v } }, true); await reloadData(); rerenderKeep(); }), { icon: 'eye', color: 'var(--indigo)', hint: 'Wyłączony: psycholog, logopeda i każda pracownia widzą tylko swoje plany, oceny i wzory. Włącz na komputerze kierownika lub przy pracy rady programowej.' })
    ]),
    group('Wygląd obszaru roboczego', [
      row('Tryb', segmented([{ value: 'system', label: 'Systemowy' }, { value: 'light', label: 'Jasny' }, { value: 'dark', label: 'Ciemny' }], ['light', 'dark'].includes(s.ui.theme) ? s.ui.theme : 'system', async (v) => { await saveSettings({ ui: { theme: v } }, true); applyTheme(); rerenderKeep(); }), { icon: 'moon', color: 'var(--indigo)' }),
      row('Kolor przewodni', h('div', { class: 'accent-picks' }, ACCENTS.map((a) => { const b = h('button', { class: 'accent-pick' + ((s.ui.accent || 'fiolet') === a.value ? ' on' : ''), type: 'button', title: a.label, onclick: async () => { await saveSettings({ ui: { accent: a.value } }, true); applyTheme(); rerenderKeep(); } }, h('i'), a.label); b.style.setProperty('--c', a.color); return b; })), { icon: 'paint', color: 'var(--pink)', stack: true })
    ], 'Okładka i ekran kafelków zawsze mają karminowo-złote barwy Sheherezady; tryb i kolor dotyczą obszaru roboczego – jak w Djinie.'),
    group('Dane', [
      row('Zaszyfrowany plik z danymi', h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn', onclick: vaultExportSheet }, iconEl('lock', 13), 'Zapisz do pliku…'),
        h('button', { class: 'btn', onclick: vaultImportSheet }, iconEl('unlock', 13), 'Wczytaj z pliku…')), { icon: 'lock', color: 'var(--green)', hint: 'Wszystkie dane (uczestnicy, oceny, plany, wzory, profile, skany) w jednym pliku zaszyfrowanym hasłem – do przeniesienia na inny komputer.' }),
      row('Usuwanie danych', h('button', { class: 'btn', onclick: () => go('cleanup') }, iconEl('trash', 13), 'Wybierz, co usunąć…'), { icon: 'trash', color: 'var(--red)', hint: 'Kilka zaznaczonych pozycji, cała grupa albo wszystkie wprowadzone dane.' }),
      row('Folder danych aplikacji', h('span', { class: 'path', style: { maxWidth: '380px' } }, state.info.dataDir), { icon: 'folder', color: 'var(--orange)', hint: state.info.portable ? 'Wersja przenośna – dane leżą obok pliku .exe.' : 'Wszystkie dane są przechowywane wyłącznie na tym komputerze. Kopia tego folderu = kopia wszystkich danych.' }),
      row('Wersja', h('span', { class: 'muted' }, state.info.version), { icon: 'info', color: 'var(--text-3)' })
    ]));
}

// ───────────────────────── zaszyfrowany plik z danymi ─────────────────────────
function pwField(placeholder, oninput) {
  const input = h('input', { class: 'input full', type: 'password', placeholder, autocomplete: 'new-password', spellcheck: false, oninput });
  const eye = h('button', { class: 'icon-btn', type: 'button', title: 'Pokaż / ukryj', onclick: () => { input.type = input.type === 'password' ? 'text' : 'password'; }, html: icon('eye', 15) });
  return { input, el: h('div', { class: 'pw-field' }, input, eye) };
}

function vaultExportSheet() {
  const st = { pw: '', pw2: '', ok: false, saved: false };
  const meter = h('div', { class: 'pw-meter' }, h('i'));
  const msg = h('div', { class: 'muted small' }, 'Co najmniej 14 znaków. Najlepiej: zdanie z kilku słów, cyfr i znaków albo hasło wygenerowane.');
  const gen = h('div', { class: 'pw-gen', style: { display: 'none' } });
  const a = pwField('Hasło', async (e) => { st.pw = e.target.value; gen.style.display = 'none'; await check(); });
  const b = pwField('Powtórz hasło', (e) => { st.pw2 = e.target.value; check(); });
  const confirm = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.saved = e.target.checked; } }), h('span', null, 'Zapisałem(-am) hasło w bezpiecznym miejscu. Rozumiem, że bez niego pliku nie da się odczytać – nikt nie odzyska danych.'));
  async function check() {
    const r = st.pw ? await api.vault.strength(st.pw) : { bits: 0, ok: false, reason: '' };
    st.ok = r.ok;
    const pct = Math.min(100, Math.round((r.bits / 120) * 100));
    meter.firstChild.style.width = pct + '%';
    meter.className = 'pw-meter ' + (r.ok ? (r.bits >= 90 ? 'strong' : 'good') : 'weak');
    msg.textContent = st.pw ? `${r.reason}${r.bits ? ` (ok. ${r.bits} bitów)` : ''}` : 'Co najmniej 14 znaków.';
  }
  const genBtn = h('button', { class: 'btn sm', type: 'button', onclick: async () => {
    const pw = await api.vault.generate();
    st.pw = st.pw2 = pw; a.input.value = b.input.value = pw; a.input.type = b.input.type = 'text';
    gen.replaceChildren(h('div', { class: 'muted small' }, 'Wygenerowane hasło (120 bitów) – przepisz je albo zapisz w menedżerze haseł:'), h('code', { class: 'pw-code' }, pw));
    gen.style.display = '';
    await check();
  } }, iconEl('sparkles', 12), 'Wygeneruj silne hasło');
  sheet({
    title: 'Zapisz dane do pliku', subtitle: 'Na tym komputerze praca zapisuje się sama. Ten plik jest kopią – do przechowania albo przeniesienia na inny komputer.', wide: true,
    body: h('div', null,
      h('div', { class: 'note-box' }, iconEl('lock', 16), h('div', null, h('b', null, 'Co trafi do pliku: '), 'uczestnicy, oceny cząstkowe, plany, oceny, modyfikacje IPR, dokumenty ze wzorów, profile pracowni, ustawienia dokumentów i skany. Bez kont i kluczy AI. ',
        h('b', null, 'Szyfrowanie: '), 'klucz z hasła przez Argon2id (128 MiB pamięci), dane – AES-256-GCM z kontrolą integralności. Hasło nie jest nigdzie zapisywane.')),
      h('div', { class: 'form-grid two' }, field('Hasło', a.el), field('Powtórz hasło', b.el)),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', margin: '4px 0 6px' } }, meter, genBtn),
      msg, gen, h('div', { style: { marginTop: '12px' } }, confirm)),
    actions: [{ label: 'Anuluj' }, { label: 'Zaszyfruj i zapisz', kind: 'primary', onClick: async () => {
      if (!st.ok) { toast('Hasło jest za słabe.', 'error'); return false; }
      if (st.pw !== st.pw2) { toast('Hasła się różnią.', 'error'); return false; }
      if (!st.saved) { toast('Potwierdź, że hasło jest zapisane w bezpiecznym miejscu.', 'error'); return false; }
      try {
        await flushAll();
        const r = await api.vault.export(st.pw);
        st.pw = st.pw2 = ''; a.input.value = b.input.value = '';
        if (!r) return false;
        sheet({ title: 'Zapisano zaszyfrowany plik', body: h('div', null, h('p', null, h('b', null, r.name), ` (${Math.max(1, Math.round(r.size / 1024))} KB)`),
          h('p', { class: 'muted' }, `Uczestnicy: ${r.participants} · plany: ${r.plans} · oceny i dokumenty: ${r.assessments} · oceny cząstkowe: ${r.marks} · skany: ${r.scans}`),
          h('p', { class: 'muted small', style: { marginTop: '8px' } }, 'Przenieś plik na drugi komputer (pendrive, poczta) i wczytaj go przyciskiem „Odczytaj” u góry okna. Wtedy wybierzesz, które dane i których uczestników przenieść. Hasło przekaż inną drogą niż plik.')), actions: [{ label: 'OK', kind: 'primary' }] });
      } catch (e) { errToast(e); return false; }
    } }]
  });
  setTimeout(() => a.input.focus(), 50);
}

function settingsDocs() {
  const T = state.settings.template;
  const save = (patch, quiet) => saveSettings({ template: patch }, quiet);
  const title = (key, name) => row(name, textInput(T.titles[key], (v) => save({ titles: { [key]: v.trim() || T.titles[key] } }), { width: '420px' }));
  return h('div', null,
    group('Tytuły dokumentów', [title('month', 'Plan miesięczny'), title('year', 'Plan roczny'), title('week', 'Plan tygodniowy'), title('day', 'Plan dzienny'), title('half_a', 'Ocena półroczna'), title('year_a', 'Ocena roczna'), title('iprmod', 'Modyfikacja IPR'), title('complex_a', 'Ocena kompleksowa'), title('month_a', 'Ocena miesięczna')]),
    group('Nagłówek i podpisy', [
      row('Nagłówek', textArea(T.header, (v) => save({ header: v }), { rows: 2, placeholder: 'Puste = dane warsztatu z zakładki Ogólne' }), { stack: true }),
      row('Skład rady programowej (podpisy pod oceną kompleksową, każda osoba w osobnej linii)', textArea(T.council, (v) => save({ council: v }), { rows: 4 }), { stack: true }),
      row('Dopisek na końcu ocen', textArea(T.footnote, (v) => save({ footnote: v }), { rows: 2, placeholder: 'opcjonalnie' }), { stack: true })
    ]),
    group('Treść', [
      row('Tabela umiejętności w ocenach', toggle(T.skillTable !== false, (v) => save({ skillTable: v }, true)), { hint: 'Zestawienie ocen cząstkowych: liczba ocen, średnia, poziom i zmiana.' }),
      row('Plan miesięczny', select([{ value: 'full', label: 'szczegółowy – tabela każdego dnia' }, { value: 'compact', label: 'zestawienie dni w jednej tabeli' }, { value: 'off', label: 'tylko tygodnie' }], T.monthDetail === false ? 'off' : (T.monthDetail === true ? 'full' : T.monthDetail || 'full'), (v) => save({ monthDetail: v === 'off' ? false : v }, true))),
      row('Plany w orientacji poziomej', toggle(T.landscapePlans !== false, (v) => save({ landscapePlans: v }, true)))
    ]),
    group('Wygląd dokumentu', [
      row('Jednolity wygląd dokumentów Sheherezady', toggle(T.skeleton !== false, (v) => save({ skeleton: v }, true)), { hint: 'Wspólny nagłówek z nazwą pracowni i terapeuty, stopka z numerem strony, ta sama czcionka i tabele. Dokumenty wrzucone przez Ciebie zachowują swój wygląd.' }),
      row('Kolor pracowni w nagłówku i tabelach', toggle(T.skeletonColor !== false, (v) => save({ skeletonColor: v }, true)), { hint: 'Wyłączony: szary, dobry do druku czarno-białego.' }),
      row('Czcionka', select(['Times New Roman', 'Cambria', 'Calibri', 'Arial'].map((f) => ({ value: f, label: f })), T.font, (v) => save({ font: v }))),
      row('Rozmiar tekstu', select([10, 11, 12, 13].map((n) => ({ value: String(n), label: n + ' pt' })), String(T.fontSize), (v) => save({ fontSize: Number(v) }))),
      row('Interlinia', select([{ value: '1', label: 'Pojedyncza' }, { value: '1.15', label: '1,15' }, { value: '1.5', label: '1,5' }], String(T.lineSpacing), (v) => save({ lineSpacing: Number(v) }))),
      row('Marginesy', select([{ value: '1.5', label: '1,5 cm' }, { value: '2', label: '2 cm' }, { value: '2.5', label: '2,5 cm' }], String(T.marginCm), (v) => save({ marginCm: Number(v) }))),
      row('Tekst wyjustowany', toggle(T.justify, (v) => save({ justify: v }, true)))
    ]));
}

function settingsScale() {
  const s = state.settings;
  const saveScale = () => saveSettings({ scale: s.scale }, true);
  const reset = (key, label) => h('button', { class: 'btn sm', onclick: () => sheet({ title: `Przywrócić domyślne: ${label}?`, body: h('p', null, 'Twoje zmiany w tej części zostaną zastąpione ustawieniami domyślnymi.'), actions: [{ label: 'Anuluj' }, { label: 'Przywróć', kind: 'danger', onClick: async () => { state.settings = await api.resetSettingsPart(key); render(); } }] }) }, iconEl('refresh', 12), 'Domyślne');
  return h('div', null,
    h('section', { class: 'group' }, h('div', { class: 'group-row' }, h('h3', { class: 'group-title' }, 'Skala ocen cząstkowych (0–4)'), h('div', { class: 'spacer' }), reset('scale', 'skala')),
      h('div', { class: 'group-body', style: { padding: '6px 14px' } }, s.scale.map((lv) => h('div', { class: 'scale-row' },
        h('span', { class: 'scale-val lv' + lv.value }, lv.value),
        h('div', { class: 'scale-fields' },
          h('div', { class: 'form-grid two' },
            field('Nazwa poziomu', h('input', { class: 'input full', value: lv.label, onchange: (e) => { lv.label = e.target.value; saveScale(); } })),
            field('Opis poziomu', h('input', { class: 'input full', value: lv.desc, onchange: (e) => { lv.desc = e.target.value; saveScale(); } }))),
          field('Zdanie w ocenie opisowej ({osoba}, [forma m|forma ż], {lista} = umiejętności)', autoGrow(h('textarea', { class: 'input', rows: 1, value: lv.text, onchange: (e) => { lv.text = e.target.value; saveScale(); } }))))))),
      h('p', { class: 'group-footer' }, 'Średnia ocen cząstkowych z okresu, zaokrąglona do pełnego poziomu, decyduje o tym, którym zdaniem opisana jest umiejętność. Wynik procentowy = średnia / 4.')),
    h('section', { class: 'group' }, h('div', { class: 'group-row' }, h('h3', { class: 'group-title' }, 'Zdania o zmianach'), h('div', { class: 'spacer' }), reset('phrases', 'zdania o zmianach')),
      h('div', { class: 'group-body', style: { padding: '6px 14px' } },
        [['progress', 'Postęp ({porównanie} = „poprzednim miesiącem” / „początkiem okresu oceny”)'], ['regress', 'Obniżenie poziomu'], ['stable', 'Bez zmian'], ['none', 'Brak ocen w obszarze']].map(([k, label]) =>
          field(label, autoGrow(h('textarea', { class: 'input', rows: 1, value: s.phrases[k], onchange: (e) => saveSettings({ phrases: { [k]: e.target.value } }, true) })))))),
    h('section', { class: 'group' }, h('div', { class: 'group-row' }, h('h3', { class: 'group-title' }, 'Stanowiska rady programowej (ocena kompleksowa)'), h('div', { class: 'spacer' }), reset('stances', 'stanowiska')),
      h('div', { class: 'group-body', style: { padding: '6px 14px' } }, s.stances.map((st) => h('div', { class: 'form-grid stance-grid' },
        field('Nazwa', h('input', { class: 'input full', value: st.label, onchange: (e) => { st.label = e.target.value; saveSettings({ stances: s.stances }, true); } })),
        field('Treść', autoGrow(h('textarea', { class: 'input', rows: 1, value: st.text, onchange: (e) => { st.text = e.target.value; saveSettings({ stances: s.stances }, true); } }))),
        ...(st.subs || []).map((sb) => field('Uzasadnienie: ' + sb.label, autoGrow(h('textarea', { class: 'input', rows: 1, value: sb.text, onchange: (e) => { sb.text = e.target.value; saveSettings({ stances: s.stances }, true); } }))))))),
      h('p', { class: 'group-footer' }, 'Zgodnie z art. 10a ust. 5 ustawy o rehabilitacji zawodowej i społecznej rada programowa po kompleksowej ocenie zajmuje stanowisko w kwestii osiągniętych postępów. Treści dopasuj do praktyki swojego warsztatu.')));
}

function settingsSchedule() {
  const s = state.settings;
  const saveSch = () => saveSettings({ schedule: s.schedule }, true);
  const kinds = [{ value: 'prep', label: 'Wprowadzenie i przygotowanie (do zadania dnia)' }, { value: 'activity', label: 'Praca właściwa w pracowni' }, { value: 'general', label: 'Zajęcia ogólne' }, { value: 'finish', label: 'Omówienie, wykończenie i porządek (do zadania dnia)' }, { value: 'fixed', label: 'Stały punkt dnia / przerwa' }];
  const reset = (key, label) => h('button', { class: 'btn sm', onclick: () => sheet({ title: `Przywrócić domyślne: ${label}?`, body: h('p', null, 'Twoje zmiany w tej części zostaną zastąpione ustawieniami domyślnymi.'), actions: [{ label: 'Anuluj' }, { label: 'Przywróć', kind: 'danger', onClick: async () => { state.settings = await api.resetSettingsPart(key); render(); } }] }) }, iconEl('refresh', 12), 'Domyślne');
  return h('div', null,
    h('section', { class: 'group' }, h('div', { class: 'group-row' }, h('h3', { class: 'group-title' }, 'Rozkład dnia w warsztacie (pracownie)'), h('div', { class: 'spacer' }), reset('schedule', 'rozkład dnia')),
      h('div', { class: 'group-body', style: { padding: '8px 14px' } },
        s.schedule.map((sl, i) => h('div', { class: 'slot-row' },
          h('input', { class: 'input w-time', type: 'time', value: sl.start, onchange: (e) => { sl.start = e.target.value; saveSch(); } }),
          h('input', { class: 'input w-time', type: 'time', value: sl.end, onchange: (e) => { sl.end = e.target.value; saveSch(); } }),
          select(kinds, sl.kind, (v) => { sl.kind = v; saveSch(); }),
          h('input', { class: 'input', style: { flex: 1 }, value: sl.label, onchange: (e) => { sl.label = e.target.value; saveSch(); } }),
          h('button', { class: 'icon-btn', title: 'Usuń blok', onclick: () => { s.schedule.splice(i, 1); saveSch().then(render); }, html: icon('x', 13) }))),
        h('button', { class: 'btn plain sm', onclick: () => { const last = s.schedule[s.schedule.length - 1]; s.schedule.push({ start: last ? last.end : '08:00', end: last ? last.end : '09:00', kind: 'activity', label: 'Zajęcia w pracowni' }); saveSch().then(render); } }, iconEl('plus', 12), 'Dodaj blok')),
      h('p', { class: 'group-footer' }, 'Domyślnie: od 8:30 przedstawienie planu dnia, działania edukacyjne i przygotowanie do zajęć praktycznych; przerwy 10:30–10:45 i 13:30–13:45 (bywają dłuższe o 5–10 minut); od 10:45 praca właściwa; od 13:45 omówienie i wykończenie zadania oraz porządek w pracowni. „Praca właściwa” wypełnia bank zajęć pracowni, „Zajęcia ogólne” – profil Umiejętności ogólne, bloki wprowadzenia i zakończenia opisują zadanie dnia, a „Stały punkt dnia” to tekst bez zmian (np. przerwa). Psycholog i logopeda mają własny rozkład dnia – w ich profilu (Profile i zajęcia).')),
    group('Planowanie', [
      row('Pomijaj dni ustawowo wolne od pracy', toggle(s.planning.skipHolidays !== false, (v) => saveSettings({ planning: { skipHolidays: v } }, true)), { icon: 'calendar', color: 'var(--red)' }),
      row('Zajęć w miesiącu planu rocznego', select([3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: String(n) })), String(s.planning.yearActivities || 5), (v) => saveSettings({ planning: { yearActivities: Number(v) } }, true)), { icon: 'calendar', color: 'var(--orange)' }),
      row('Praca indywidualna w planach', toggle(s.planning.individual !== false, (v) => saveSettings({ planning: { individual: v } }, true)), { icon: 'person', color: 'var(--accent)', hint: 'Dla każdego uczestnika wskazuje umiejętność z danych zajęć, w której ma najniższy poziom.' })
    ]),
    h('section', { class: 'group' }, h('div', { class: 'group-row' }, h('h3', { class: 'group-title' }, 'Tematy przewodnie miesięcy (kolejne tygodnie)'), h('div', { class: 'spacer' }), reset('themes', 'tematy')),
      h('div', { class: 'group-body themes-grid' }, MONTHS.map((m, i) => field(cap(m), autoGrow(h('textarea', { class: 'input', rows: 2, value: (s.themes[i] || []).join('\n'), onchange: (e) => { s.themes[i] = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); saveSettings({ themes: s.themes }, true); } }))))),
      h('p', { class: 'group-footer' }, 'Każdy temat w osobnej linii – pierwszy dotyczy pierwszego tygodnia miesiąca, drugi drugiego itd. Temat możesz zawsze zmienić w planie.')));
}

// start po wczytaniu wszystkich skryptów (powłoka shell.js ładuje się po app.js)
window.addEventListener('DOMContentLoaded', () => init().catch((e) => {
  console.error(e);
  document.body.className = 'mode-work';
  document.getElementById('content').textContent = 'Błąd uruchamiania: ' + e.message;
}));

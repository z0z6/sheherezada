'use strict';
/* global api, state, h, icon, toast, sheet, go, reloadData, flushAll, render, renderSidebar, errToast, Scene,
   kitItems, groupOf, newPlanSheet, newAssessSheet, newTemplateSheet, openIntake, openOwnNew, roleId, roleDef, wsById, saveSettings, plural */
// Powłoka Sheherezady (na wzór Djina): okładka → ekran kafelków z wyborem roli → obszar roboczy
// (z paskiem „Kafelki” u góry). Każdy kafelek otwiera od razu właściwe miejsce i okno tworzenia dokumentu.

const Shell = (() => {
  const S = { mode: 'home', current: null, maximized: false, overdue: null };

  // ─────────── zadania (kafelki) ───────────
  const GROUPS = [
    {
      id: 'plans', title: 'Plany pracy grupy', icon: 'calendar', acc: ['#1d5fa8', '#4b8fd8', 'rgba(29, 95, 168, .07)', 'rgba(29, 95, 168, .26)'],
      sub: 'Wybierasz okres i grupę – Sheherezada układa plan wyłącznie z zajęć Twojego profilu, z myślą o potrzebach uczestników.',
      tiles: [
        { id: 'plan-month', title: 'Plan miesięczny', icon: 'calendar', desc: 'Szczegółowy – dzień po dniu: godziny, zajęcia, cele, metody i praca indywidualna', role: true, run: () => go('plans').then(() => newPlanSheet({ type: 'month' })) },
        { id: 'plan-year', title: 'Plan roczny', icon: 'route', desc: 'Ogólny – miesiąc po miesiącu: tematyka, wydarzenia, zajęcia sezonowe i cele', role: true, run: () => go('plans').then(() => newPlanSheet({ type: 'year' })) },
        { id: 'plans', title: 'Moje plany', icon: 'list', desc: 'Lista planów – poprawki, podgląd, Word i PDF', run: () => go('plans') }
      ]
    },
    {
      id: 'periodic', title: 'Oceny okresowe', icon: 'half', acc: ['#0e7a5a', '#2bb083', 'rgba(14, 122, 90, .07)', 'rgba(14, 122, 90, .26)'],
      sub: 'Dla każdego uczestnika – z ocen w dzienniku. Układ według wzorów ze Standardów funkcjonowania WTZ.',
      tiles: [
        { id: 'half', title: 'Ocena półroczna', icon: 'half', desc: 'Indywidualne efekty rehabilitacji – przy udziale uczestnika', role: true, run: () => go('assessments').then(() => newAssessSheet({ type: 'half' })) },
        { id: 'year', title: 'Ocena roczna', icon: 'sun', desc: 'Okresowa ocena realizacji indywidualnego programu rehabilitacji', role: true, run: () => go('assessments').then(() => newAssessSheet({ type: 'year' })) },
        { id: 'iprmod', title: 'Modyfikacja IPR', icon: 'compass', desc: 'Decyzje o celach i nowe cele w trzech działach programu', role: true, run: () => go('assessments').then(() => newAssessSheet({ type: 'iprmod' })) }
      ]
    },
    {
      id: 'complex', title: 'Ocena kompleksowa', icon: 'seal', acc: ['#b0761a', '#e2a93c', 'rgba(176, 118, 26, .08)', 'rgba(176, 118, 26, .28)'],
      sub: 'Po 3 latach uczestnictwa (pierwsza po 3–6 miesiącach) – z udziałem psychologa, logopedy i pracowni.',
      tiles: [
        { id: 'complex', title: 'Ocena kompleksowa', icon: 'seal', desc: 'Samodzielność, relacje, gotowość do zatrudnienia i stanowisko rady programowej', run: () => go('assessments').then(() => newAssessSheet({ type: 'complex' })) },
        { id: 'deadlines', title: 'Terminy ocen', icon: 'hourglass', desc: 'Kto czeka na ocenę półroczną, roczną albo kompleksową', badge: true, run: () => go('deadlines') },
        { id: 'assessments', title: 'Wszystkie oceny', icon: 'books', desc: 'Oceny i modyfikacje IPR – poprawki, Word i PDF', run: () => go('assessments') }
      ]
    },
    {
      id: 'tpl', title: 'Wzory warsztatu', icon: 'scroll', acc: ['#a3172f', '#d9435b', 'rgba(163, 23, 47, .07)', 'rgba(163, 23, 47, .26)'],
      sub: 'Dokumenty według wzorów stosowanych w warsztacie – treść podpowiada się z ocen i karty uczestnika.',
      tiles: () => {
        const r = roleDef();
        const ids = roleId() === 'psycholog' ? ['psych-ocena', 'psych-ipr', 'psych-program']
          : r && r.kind === 'workshop' ? ['plan-pracowni', 'plan-roczny-pracowni', 'kwestionariusz'] : ['diagnoza', 'kwestionariusz'];
        const defs = state.info.templates || [];
        return [
          ...ids.map((id) => defs.find((d) => d.id === id)).filter(Boolean).map((d) => ({ id: 'tpl-' + d.id, title: d.title, icon: d.icon, desc: d.desc, run: () => go('templates').then(() => newTemplateSheet({ templateId: d.id })) })),
          { id: 'own', title: 'Moje dokumenty', icon: 'scan', desc: 'Wybór szablonów i własne druki (Word, skan, zdjęcie)', run: () => go('kit') },
          { id: 'templates', title: 'Biblioteka wzorów', icon: 'books', desc: roleId() === 'psycholog' ? 'Także diagnoza, kwestionariusz, sprawozdanie i roczne plany pracowni' : 'Także diagnoza, sprawozdanie, zbiór rocznych planów i wzory psychologa', run: () => go('templates') }
        ];
      }
    }
  ];

  const MORE = [
    { id: 'participants', acc: '#a3172f', icon: 'people', label: 'Uczestnicy', hint: 'karty, orzeczenia, cele IPR', run: () => go('participants') },
    { id: 'marks', acc: '#0e7a5a', icon: 'check', label: 'Dziennik ocen', hint: 'oceny umiejętności 0–4', run: () => go('marks') },
    { id: 'intake', acc: '#1d5fa8', icon: 'upload', label: 'Dodaj z dokumentów', hint: 'Word, PDF, skany → karty', run: () => openIntake() },
    { id: 'profile', acc: '#b0761a', icon: 'books', label: 'Profil i bank zajęć', hint: () => (roleDef() ? roleDef().label : 'obszary, zajęcia'), run: () => { state.wsId = roleId() || state.wsId; go('workshops'); } },
    { id: 'ai', acc: '#c2410c', icon: 'sparkles', label: 'Centrum AI', hint: () => aiShort(), run: () => go('ai') },
    { id: 'settings', acc: '#6a5050', icon: 'gear', label: 'Ustawienia', hint: 'warsztat, dokumenty, rada', run: () => go('settings') }
  ];

  // ─────────── narzędzia ───────────
  const css = (el, vars) => { for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v); return el; };
  const ic = (name, size, sw) => h('span', { class: 'ic-wrap', html: icon(name, size).replace('stroke-width="1.7"', `stroke-width="${sw || 1.7}"`) });
  function aiShort() {
    const ai = state.settings.ai;
    if (ai.provider === 'none') return 'bez AI';
    const n = { local: 'model lokalny', api: 'klucz API', codex: 'ChatGPT', gemini: 'Gemini', 'claude-code': 'Claude' }[ai.provider] || 'AI';
    return n;
  }
  const roles = () => state.info.roles || [];
  const roleLabel = (r) => (r.kind === 'specialist' ? r.label : `Pracownia ${r.label.charAt(0).toLowerCase()}${r.label.slice(1)}`);

  // ─────────── okładka ───────────
  function showCover() {
    const c = document.getElementById('cover');
    const photo = state.info.coverPhoto;
    c.classList.toggle('photo', !!photo);
    c.replaceChildren(
      h('div', { class: 'cover-art' + (photo ? ' photo' : ''), html: photo ? '' : Scene.cover() }),
      h('div', { class: 'cover-shade' }),
      h('div', { class: 'cover-win' },
        h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => api.windowControl('minimize'), html: icon('min', 14) }),
        h('button', { class: 'wbtn', title: 'Maksymalizuj', onclick: () => api.windowControl('maximize'), html: icon('max', 12) }),
        h('button', { class: 'wbtn close', title: 'Zamknij', onclick: () => api.windowControl('close'), html: icon('close', 14) })),
      h('div', { class: 'cover-txt' },
        h('h1', { class: 'cover-title' }, 'Sheherezada'),
        h('div', { class: 'cover-sub' }, 'baśniowa pomocniczka od dokumentów WTZ'),
        h('p', { class: 'cover-quote' }, '„Tysiąc i jedna noc? Wystarczy chwila – plany pracy, oceny i modyfikacje IPR opowiem za Ciebie.”'),
        h('button', { class: 'cover-go', onclick: hideCover }, '✦ Zaczynamy opowieść ✦'),
        h('div', { class: 'cover-roles' }, roles().map((r) => h('span', { class: 'cover-role', title: roleLabel(r) }, ic(r.icon, 15), r.kind === 'specialist' ? r.label : r.label.split(' ')[0]))),
        h('div', { class: 'cover-note' }, ic('shield', 13), 'Dane uczestników zostają na tym komputerze.')),
      h('label', { class: 'cover-skip' }, h('input', { type: 'checkbox', onchange: (e) => saveSettings({ shell: { cover: !e.target.checked } }, true) }), 'Nie pokazuj okładki przy starcie'));
    c.hidden = false;
    document.body.classList.add('cover-on');
    const key = (e) => { if (e.key === 'Enter' || e.key === ' ') { document.removeEventListener('keydown', key); hideCover(); } };
    document.addEventListener('keydown', key);
  }

  function hideCover() {
    const c = document.getElementById('cover');
    c.classList.add('leaving');
    setTimeout(() => { c.hidden = true; c.classList.remove('leaving'); document.body.classList.remove('cover-on'); if (!roleId()) pickRole(); }, 380);
  }

  // ─────────── pasek górny ───────────
  function renderTopbar() {
    const tb = document.getElementById('topbar');
    if (!tb || !state.settings) return;
    const work = S.mode === 'work';
    const r = roleDef();
    const ai = state.settings.ai;
    const aiCls = ai.provider === 'none' ? 'off' : 'on';
    const crumbs = work
      ? [h('span', { class: 'crumb dim' }, VIEW_GROUP[state.view] || 'Sheherezada'), ic('chevronR', 12), h('span', { class: 'crumb' }, VIEW_TITLES[state.view] || (S.current ? S.current.title : ''))]
      : [h('span', { class: 'crumb dim' }, 'Wybierz zadanie')];
    tb.replaceChildren(...[
      h('div', { class: 'tb-brand', title: 'Kafelki', onclick: goHome }, h('span', { class: 'tb-emblem', html: Scene.emblem(28) }), h('span', { class: 'tb-name' }, 'Sheherezada')),
      work ? h('button', { class: 'tb-home', onclick: goHome, title: 'Wróć do kafelków' }, ic('grid', 15), 'Kafelki') : null,
      h('div', { class: 'tb-crumbs' }, crumbs),
      h('div', { class: 'tb-spacer' }),
      h('button', { class: 'tb-role' + (r ? '' : ' empty'), title: 'Zmień rolę', onclick: () => pickRole() }, r ? css(h('span', { class: 'tb-role-ic', html: icon(r.icon, 14) }), { '--rc': r.color }) : ic('person', 14), r ? (r.kind === 'specialist' ? r.label : 'Pracownia: ' + r.label) : 'Wybierz rolę'),
      h('button', { class: 'tb-ai ' + aiCls, title: 'Centrum AI', onclick: () => openTask({ group: 'Aplikacja', title: 'Centrum AI', run: () => go('ai') }) }, h('span', { class: 'dot' }), ai.provider === 'none' ? 'Bez AI' : `AI: ${aiShort()}`),
      h('div', { class: 'tb-win' },
        h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => api.windowControl('minimize'), html: icon('min', 14) }),
        h('button', { class: 'wbtn', title: S.maximized ? 'Przywróć' : 'Maksymalizuj', onclick: async () => { S.maximized = await api.windowControl('maximize'); renderTopbar(); }, html: icon('max', 12) }),
        h('button', { class: 'wbtn close', title: 'Zamknij', onclick: async () => { try { await flushAll(); } catch (_) { /* zapis */ } api.windowControl('close'); }, html: icon('close', 14) }))
    ].filter(Boolean));
  }

  // ─────────── ekran kafelków ───────────
  function tileEl(t, g, i) {
    const badge = t.badge && S.overdue ? h('span', { class: 'tile-badge', title: 'Zaległe oceny' }, String(S.overdue)) : null;
    return css(h('button', { class: 'tile', onclick: () => openTask({ group: g.title, title: t.title, needsRole: t.role, run: t.run }) },
      h('span', { class: 'tile-ic', html: icon(t.icon, 22) }),
      h('span', { class: 'tile-txt' }, h('b', null, t.title, badge), h('small', null, t.desc)),
      h('span', { class: 'tile-go', html: icon('chevronR', 16) })), { '--d': (i * 60 + 140) + 'ms' });
  }

  function groupEl(g, gi) {
    const [acc, acc2, tint, shadow] = g.acc;
    return css(h('section', { class: 'group-col' },
      h('div', { class: 'group-ic', html: icon(g.icon, 26) }),
      h('h2', null, g.title),
      h('p', { class: 'group-sub' }, g.sub),
      h('div', { class: 'tiles' }, (typeof g.tiles === 'function' ? g.tiles() : g.tiles).map((t, i) => tileEl(t, g, gi * 3 + i)))), { '--acc': acc, '--acc2': acc2, '--tint': tint, '--shadow': shadow, '--d': (gi * 100) + 'ms' });
  }

  // trzy kroki: dokumenty → dane → komplet
  function stepCards() {
    const n = roleId() ? kitItems().length : 0; const own = roleId() ? kitItems().filter((c) => c.own).length : 0; const grp = roleId() ? groupOf(roleId()).length : state.participants.length;
    const ready = n && grp;
    const card = (no, id, title, text, status, ok, run, main) => h('button', { class: 'step-card' + (main ? ' main' : '') + (ok ? ' ok' : ''), 'data-step': id, onclick: () => openTask({ group: 'Zestaw', title, needsRole: true, run }) },
      h('span', { class: 'step-no' }, ok && !main ? ic('check', 18, 2.4) : no), h('span', { class: 'step-txt' }, h('b', null, title), h('small', null, text), h('span', { class: 'step-st' }, status)), h('span', { class: 'tile-go', html: icon('chevronR', 18) }));
    return h('section', { class: 'step-cards' },
      card('1', 'kit', 'Moje dokumenty', 'Zaznacz, co Cię obowiązuje. Przyjmij szablon, zmień go albo wgraj swój.', !n ? 'zestaw jest pusty' : state.kit.chosen ? `${n} ${plural(n, 'dokument', 'dokumenty', 'dokumentów')}${own ? `, w tym ${own} ${plural(own, 'własny', 'własne', 'własnych')}` : ''}` : `propozycja: ${n} – sprawdź`, n && state.kit.chosen, () => go('kit')),
      card('2', 'dane', 'Dane uczestników', 'Wrzuć orzeczenia, IPR i oceny – karty wypełnią się same.', grp ? `${grp} ${plural(grp, 'uczestnik', 'uczestników', 'uczestników')} w grupie` : 'brak uczestników', !!grp, () => (grp ? go('participants') : openIntake())),
      card('3', 'komplet', 'Przygotuj komplet', 'Jedno kliknięcie: wszystkie dokumenty dla całej grupy.', ready ? 'można zaczynać' : 'najpierw kroki 1 i 2', false, () => go('prepare'), true));
  }

  function roleChips() {
    const cur = roleId();
    return h('div', { class: 'role-chips' }, roles().map((r) => css(h('button', { class: 'role-chip' + (r.id === cur ? ' on' : ''), title: roleLabel(r), onclick: () => setRole(r.id) },
      h('span', { class: 'rc-ic', html: icon(r.icon, 16) }), h('span', { class: 'rc-txt' }, r.kind === 'specialist' ? r.label : r.label)), { '--rc': r.color })));
  }

  function renderHome() {
    const el = document.getElementById('home');
    const r = roleDef();
    const hints = state.settings.shell.hints !== false;
    const hint = !state.participants.length
      ? 'Pierwszy raz? Wybierz rolę i przejdź trzy kroki po kolei.'
      : !r ? 'Wybierz swoją rolę powyżej – plany, oceny i dziennik otworzą się od razu dla Twojego profilu.'
        : 'Oceny powstają z dziennika ocen. Nie prowadzisz go na bieżąco? W ocenie kliknij „Oceń teraz” i zaznacz obecne poziomy umiejętności.';
    el.replaceChildren(h('div', { class: 'home-wrap' },
      h('section', { class: 'sh-hero' },
        state.info.coverPhoto ? h('div', { class: 'sh-hero-art photo', title: 'Sheherezada' }) : h('div', { class: 'sh-hero-art', html: Scene.cover({ viewBox: '150 90 700 560', align: 'xMidYMid slice', id: 'hero' }) }),
        h('div', { class: 'sh-hero-txt' },
          h('h1', null, 'Czyja dziś ', h('em', null, 'opowieść'), '?'),
          h('p', null, r ? `Twoja rola: ${roleLabel(r)}. Trzy kroki i komplet gotowy.` : 'Wybierz swoją rolę – Sheherezada dopasuje profil, bank zajęć i grupę uczestników.'),
          roleChips(),
          )),
      stepCards(),
      h('details', { class: 'all-tasks', open: S.allTasks, ontoggle: (e) => { S.allTasks = e.target.open; } }, h('summary', null, ic('grid', 15), 'Wszystkie zadania – pojedyncze plany, oceny i wzory'), h('div', { class: 'groups' }, GROUPS.map(groupEl))),
      h('div', { class: 'more' }, MORE.map((m) => css(h('button', { class: 'more-tile', onclick: () => openTask({ group: 'Dane i narzędzia', title: m.label, run: m.run }) },
        h('span', { class: 'more-ic', html: icon(m.icon, 18) }),
        h('span', { class: 'more-txt' }, h('b', null, m.label), h('small', null, typeof m.hint === 'function' ? m.hint() : m.hint))), { '--acc': m.acc }))),
      hints ? h('div', { class: 'hint' }, ic('info', 15), h('span', null, hint)) : null));
  }

  async function refreshOverdue() {
    try {
      const rows = await api.deadlines();
      state.deadlines = rows;
      S.overdue = overdueCount() || null;
      if (S.mode === 'home') renderHome();
    } catch (_) { /* bez licznika */ }
  }

  // ─────────── nawigacja ───────────
  function showHome() {
    S.mode = 'home'; S.current = null;
    document.body.classList.remove('mode-work'); document.body.classList.add('mode-home');
    renderTopbar(); renderHome();
    document.getElementById('home').scrollTop = 0;
  }

  async function goHome() {
    try { await flushAll(); await reloadData(); } catch (e) { errToast(e); }
    showHome();
    refreshOverdue();
  }

  function openTask(task) {
    if (task.needsRole && !roleId()) return pickRole(() => openTask(task));
    S.current = task; S.mode = 'work';
    document.body.classList.remove('mode-home'); document.body.classList.add('mode-work');
    renderTopbar();
    Promise.resolve(task.run()).then(() => renderTopbar()).catch(errToast);
  }

  // ─────────── rola ───────────
  const DEFAULT_TITLES = ['', 'terapeuta zajęciowy', 'psycholog', 'logopeda', 'instruktor terapii zajęciowej'];
  async function setRole(id) {
    const r = roles().find((x) => x.id === id);
    const patch = { role: id || '' };
    if (r && DEFAULT_TITLES.includes(state.settings.profile.title || '')) patch.profile = { title: r.title };
    try { await flushAll(); } catch (e) { errToast(e); }
    await saveSettings(patch, true);
    try { await reloadData(); } catch (e) { errToast(e); }
    state.prep = null;
    if (['ownDoc', 'ownEdit', 'ownNew'].includes(state.view)) state.view = 'templates';
    if (state.view === 'plan' || state.view === 'assess' || state.view === 'iprmod' || state.view === 'tpl') state.view = { plan: 'plans', tpl: 'templates' }[state.view] || 'assessments';
    state.marks.workshopId = id || state.marks.workshopId;
    state.planFilter = ''; state.wsId = id || state.wsId;
    if (r) toast(`Rola: ${roleLabel(r)}`, 'success', 1800);
    renderTopbar(); renderSidebar();
    if (S.mode === 'home') renderHome(); else render();
    refreshOverdue();
  }

  function pickRole(after) {
    const cur = roleId();
    const s = sheet({
      title: 'Kim jesteś w warsztacie?',
      subtitle: 'Rola ustawia Twój profil: bank zajęć do planów, obszary ocen i grupę uczestników. Zmienisz ją w każdej chwili.',
      wide: true,
      body: h('div', { class: 'role-grid' }, roles().map((r) => css(h('button', { class: 'role-card' + (r.id === cur ? ' on' : ''), onclick: async () => { s.close(); await setRole(r.id); if (after) after(); } },
        h('span', { class: 'role-card-ic', html: icon(r.icon, 26) }),
        h('b', null, roleLabel(r)),
        h('small', null, r.desc || '')), { '--rc': r.color }))),
      actions: [{ label: cur ? 'Zamknij' : 'Później' }]
    });
  }

  function init() {
    api.on('window:state', (st) => { S.maximized = st.maximized; renderTopbar(); });
    document.getElementById('topbar').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) api.windowControl('maximize'); });
    showHome();
    refreshOverdue();
    if (state.settings.shell.cover !== false) showCover();
    else if (!roleId()) pickRole();
  }

  return { init, renderTopbar, renderHome, pickRole, setRole, goHome, openTask, showCover, showHome, GROUPS };
})();
window.Shell = Shell;

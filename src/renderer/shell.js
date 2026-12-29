'use strict';
/* global api, state, h, icon, toast, go, reloadData, flushAll, render, renderSidebar, errToast, Scene, allDocs, groupOf, groupInfo, workMonth, inMonth, monthNav, hasMonthGroups,
   askSource, vaultExportSheet, newPlanSheet, newAssessSheet, newTemplateSheet, ownDocSheet, tplForRole, openIntake, newIntake, vaultImportSheet, roleId, roleDef, saveSettings, plural, loadKit, overdueCount, VIEW_GROUP, VIEW_TITLES */
// Powłoka Sheherezady: okładka → wybór roli (raz) → uczestnicy → grupa miesiąca (tylko pracownie) → kafelki → obszar roboczy.
// Po wyborze roli aplikacja pokazuje tylko jej zadania; rolę zmienia się w Ustawieniach. Kafelki można ukrywać.

const Shell = (() => {
  // role – ekran wyboru roli; edit – ukrywanie kafelków; setup – pierwsze kroki po wyborze roli: 'people' | 'month' | null
  const S = { mode: 'home', current: null, maximized: false, overdue: null, role: false, edit: false, setup: null, after: null };

  // ─────────── kafelki ───────────
  // Kolory grup: biały napis ma na nich kontrast co najmniej 4,5:1.
  const ACC = { people: ['#a3172f', '#b92540'], plans: ['#1d5fa8', '#2a70bd'], assess: ['#0b6b4f', '#107d5d'], ipr: ['#8a560c', '#9b6412'], docs: ['#6a3a86', '#7c4a99'], tools: ['#5f4a4a', '#705959'] };
  // dokument z kafelka: najpierw pytanie „mam swój wzór czy od podstaw” (agent.js), potem okno tworzenia
  const ask = (slot, title, view, open) => ({ ask: () => askSource({ slot, title, scratch: (opts) => openTask({ title, run: () => go(view).then(() => open(opts)) }) }) });
  const tpl = (id, title, ic) => { const d = (state.info.templates || []).find((t) => t.id === id); return d && tplForRole(d) ? { id: 'tpl-' + id, title: title || d.title, icon: ic || d.icon, desc: d.desc, ...ask('tpl:' + id, title || d.title, 'templates', (o) => newTemplateSheet({ templateId: id, ...o })) } : null; };
  const plan = (type, title, ic, desc) => ({ id: 'plan-' + type, title, icon: ic, desc, ...ask('plan-' + type, title, 'plans', (o) => newPlanSheet({ type, ...o })) });
  const assess = (type, title, ic, desc) => ({ id: type, title, icon: ic, desc, ...ask(type, title, 'assessments', (o) => newAssessSheet({ type, ...o })) });
  const view = (id, title, ic, desc, extra) => ({ id, title, icon: ic, desc, run: () => go(id), ...extra }); // id kafelka musi być niepowtarzalne (test)

  // grupy według rodzaju pracy; każda rola dostaje tylko swoje wzory (tplForRole)
  function groups() {
    const own = (state.own || []).filter((t) => !t.replaces);
    return [
      { id: 'people', title: 'Uczestnicy', tiles: [
        { id: 'intake', title: 'Dodaj uczestników', icon: 'upload', desc: 'Z dokumentów, skanów i zdjęć albo ręcznie', run: () => openIntake() },
        hasMonthGroups() ? view('month', 'Grupa miesiąca', 'checkCircle', 'Kto ma u Ciebie zajęcia w danym miesiącu', { id: 'group' }) : null,
        view('participants', 'Karty uczestników', 'people', 'Dane, orzeczenia i cele IPR')] },
      { id: 'plans', title: 'Plany pracy', tiles: [
        plan('week', 'Plan tygodniowy', 'list', 'Zajęcia dzień po dniu na jeden tydzień'),
        plan('month', 'Plan miesięczny', 'calendar', 'Szczegółowy: godziny, zajęcia, cele i praca indywidualna'),
        plan('year', 'Plan roczny', 'route', 'Miesiąc po miesiącu: tematyka, wydarzenia i cele'),
        tpl('plan-pracowni', '', 'table'), tpl('plan-roczny-pracowni', '', 'home'), tpl('psych-program', 'Roczny program terapii', 'brain'),
        view('plans', 'Moje plany', 'folder', 'Zapisane plany – poprawki, Word i PDF')] },
      { id: 'assess', title: 'Oceny', tiles: [
        view('marks', 'Dziennik ocen', 'check', 'Oceny umiejętności 0–4, z których powstają pozostałe'),
        assess('month', 'Ocena miesięczna', 'moon', 'Postępy z jednego miesiąca'),
        assess('half', 'Ocena półroczna', 'half', 'Indywidualne efekty rehabilitacji'),
        assess('year', 'Ocena roczna', 'sun', 'Okresowa ocena realizacji IPR'),
        assess('complex', 'Ocena kompleksowa', 'seal', 'Co 3 lata, z udziałem rady programowej'),
        tpl('psych-ocena'), tpl('kwestionariusz', 'Kwestionariusz oceny', 'doc'),
        view('deadlines', 'Terminy ocen', 'hourglass', 'Kto czeka na ocenę', { badge: true }),
        view('assessments', 'Moje oceny', 'folder', 'Zapisane oceny – poprawki, Word i PDF')] },
      { id: 'ipr', title: 'IPR i diagnoza', tiles: [
        assess('iprmod', 'Modyfikacja IPR', 'compass', 'Decyzje o celach i nowe cele'),
        tpl('psych-ipr', 'IPR psychologa'), tpl('diagnoza')] },
      { id: 'docs', title: 'Komplet i wzory', tiles: [
        view('prepare', 'Przygotuj komplet', 'wand', 'Wszystkie zaznaczone dokumenty dla całej grupy naraz'),
        view('kit', 'Moje dokumenty', 'scroll', 'Które dokumenty robisz i z jakich szablonów'),
        tpl('sprawozdanie', 'Sprawozdanie roczne', 'quill'),
        view('templates', 'Biblioteka wzorów', 'books', 'Wszystkie wzory i własne szablony'),
        ...own.map((t) => ({ id: 'own-' + t.id, title: t.name, icon: 'doc', desc: 'Dokument z Twojego szablonu', run: () => go('templates').then(() => ownDocSheet(t)) }))] },
      { id: 'tools', title: 'Aplikacja', tiles: [
        { id: 'profile', title: 'Mój bank zajęć', icon: 'palette', desc: 'Obszary, umiejętności i zajęcia, z których powstają plany', run: () => { state.wsId = roleId() || state.wsId; return go('workshops'); } },
        view('cleanup', 'Usuwanie danych', 'trash', 'Kilka pozycji, cała grupa albo wszystko'),
        view('ai', 'Centrum AI', 'sparkles', 'Opcjonalna pomoc w redakcji'),
        view('settings', 'Ustawienia', 'gear', 'Warsztat, dokumenty, rola')] }
    ].map((g) => ({ ...g, tiles: g.tiles.filter(Boolean) }));
  }
  const hiddenTiles = () => new Set(((state.settings.shell.tiles || {})[roleId()]) || []);
  async function saveHidden(set) { await saveSettings({ shell: { tiles: { [roleId()]: [...set] } } }, true); renderHome(); }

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
        roleId() ? null : h('div', { class: 'cover-roles' }, roles().map((r) => h('span', { class: 'cover-role', title: roleLabel(r) }, ic(r.icon, 15), r.kind === 'specialist' ? r.label : r.label.split(' ')[0]))),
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
    setTimeout(() => { c.hidden = true; c.classList.remove('leaving'); document.body.classList.remove('cover-on'); }, 380);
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
      : [h('span', { class: 'crumb dim' }, choosing() ? 'Wybór roli' : 'Wybierz zadanie')];
    tb.replaceChildren(...[
      h('div', { class: 'tb-brand', title: 'Kafelki', onclick: () => { if (!S.setup) goHome(); } }, h('span', { class: 'tb-emblem', html: Scene.emblem(28) }), h('span', { class: 'tb-name' }, 'Sheherezada')),
      work && !S.setup ? h('button', { class: 'tb-home', onclick: goHome, title: 'Wróć do kafelków' }, ic('grid', 15), 'Kafelki') : null,
      h('div', { class: 'tb-crumbs' }, crumbs),
      h('div', { class: 'tb-spacer' }),
      choosing() ? null : h('div', { class: 'tb-data' },
        h('button', { id: 'tb-save', title: 'Zapisz wszystkie wprowadzone dane do jednego zaszyfrowanego pliku', onclick: () => vaultExportSheet() }, ic('save', 15), 'Zapisz'),
        h('button', { id: 'tb-load', title: 'Odczytaj dane z pliku – wybierzesz, co i kogo wczytać', onclick: () => vaultImportSheet() }, ic('folder', 15), 'Odczytaj')),
      r && work && S.setup ? h('div', { class: 'tb-role', title: 'Rolę zmienisz w Ustawieniach' }, css(h('span', { class: 'tb-role-ic', html: icon(r.icon, 14) }), { '--rc': r.color }), roleLabel(r)) : null,
      choosing() ? null : h('button', { class: 'tb-ai ' + aiCls, title: 'Centrum AI', onclick: () => openTask({ group: 'Aplikacja', title: 'Centrum AI', run: () => go('ai') }) }, h('span', { class: 'dot' }), ai.provider === 'none' ? 'Bez AI' : `AI: ${aiShort()}`),
      h('div', { class: 'tb-win' },
        h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => api.windowControl('minimize'), html: icon('min', 14) }),
        h('button', { class: 'wbtn', title: S.maximized ? 'Przywróć' : 'Maksymalizuj', onclick: async () => { S.maximized = await api.windowControl('maximize'); renderTopbar(); }, html: icon('max', 12) }),
        h('button', { class: 'wbtn close', title: 'Zamknij', onclick: async () => { try { await flushAll(); } catch (_) { /* zapis */ } api.windowControl('close'); }, html: icon('close', 14) }))
    ].filter(Boolean));
  }

  // ─────────── wybór roli ───────────
  const choosing = () => S.role || !roleId(); // S.role = zmiana roli na życzenie; bez roli ekran wyboru jest zawsze
  function renderRole(el) {
    const cur = roleId();
    el.replaceChildren(h('div', { class: 'home-wrap role-wrap' },
      h('div', { class: 'role-head' }, h('h1', null, 'Kim jesteś w warsztacie?'), h('p', null, 'Wybierz swoją rolę. Zobaczysz tylko swoje zadania i dokumenty.')),
      h('div', { class: 'role-tiles' }, roles().map((r) => css(h('button', { class: 'role-tile' + (r.id === cur ? ' on' : ''), 'data-role': r.id, title: r.desc || '', onclick: () => chooseRole(r.id) },
        h('span', { class: 'role-tile-ic', html: icon(r.icon, 38) }), h('span', null, r.kind === 'specialist' ? null : h('small', null, 'Pracownia'), h('b', null, r.label))), { '--rc': r.color }))),
      h('div', { class: 'role-foot' }, cur ? h('button', { class: 'btn lg', onclick: () => { S.role = false; S.after = null; showHome(); } }, 'Zostaw obecną rolę') : h('button', { class: 'btn plain', onclick: () => vaultImportSheet() }, ic('unlock', 14), 'Mam plik z danymi z innego komputera'))));
  }

  // Wybór roli: aplikacja się go trzyma. Dalej są pierwsze kroki: uczestnicy i (w pracowni) grupa miesiąca.
  async function chooseRole(id) {
    const same = id === roleId(); const after = S.after; S.after = null;
    if (!same) { await setRole(id); state.intake = newIntake(); }
    S.role = false;
    if (after) return after();
    if (same) return showHome();
    S.setup = 'people';
    openTask({ group: 'Dane', title: 'Dodaj uczestników', run: () => openIntake() });
  }

  // ─────────── pierwsze kroki ───────────
  function setupBar() {
    if (!S.setup || S.mode !== 'work') { document.body.classList.remove('setup'); return null; }
    document.body.classList.add('setup');
    const n = state.participants.length; const steps = [['role', 'Rola'], ['people', 'Uczestnicy'], ...(hasMonthGroups() ? [['month', 'Grupa miesiąca']] : [])]; const at = steps.findIndex(([k]) => k === S.setup);
    const next = S.setup === 'month' ? null : h('button', { class: 'btn lg' + (n ? ' primary' : ''), id: 'setup-next', onclick: setupNext }, !n ? 'Dodam później' : hasMonthGroups() ? `Dalej: kto ma zajęcia ${inMonth(workMonth())}` : 'Przejdź do zadań', ic('chevronR', 14));
    return h('div', { class: 'setup-bar' },
      h('button', { class: 'btn', onclick: () => { if (S.setup === 'month') { S.setup = 'people'; openIntake(); } else { S.setup = null; pickRole(); } } }, ic('chevronL', 13), S.setup === 'month' ? 'Uczestnicy' : 'Zmień rolę'),
      h('ol', { class: 'setup-steps' }, steps.map(([, label], i) => h('li', { class: i < at ? 'done' : i === at ? 'now' : '', 'aria-current': i === at ? 'step' : null }, h('i', null, i < at ? ic('check', 12, 2.6) : String(i + 1)), label))),
      h('div', { class: 'tb-spacer' }), S.setup === 'people' && n ? h('span', { class: 'muted' }, `W kartotece: ${n} ${plural(n, 'osoba', 'osoby', 'osób')}`) : null, next);
  }
  async function setupNext() {
    if (S.setup === 'people' && hasMonthGroups() && state.participants.length) { S.setup = 'month'; return go('month'); }
    return setupDone();
  }
  // koniec pierwszych kroków; przycisk „Gotowe” na ekranie grupy miesiąca wraca do kafelków także później
  function setupDone() { S.setup = null; document.body.classList.remove('setup'); return goHome(); }

  // ─────────── ekran kafelków ───────────
  function tileEl(t, g, hidden) {
    const off = hidden.has(t.id); const badge = t.badge && S.overdue && !S.edit ? h('span', { class: 'tile-badge', title: 'Zaległe oceny' }, String(S.overdue)) : null;
    const click = () => { if (!S.edit) return t.ask ? t.ask() : openTask({ group: g.title, title: t.title, run: t.run }); if (off) hidden.delete(t.id); else hidden.add(t.id); return saveHidden(hidden).then(() => { const el = document.querySelector(`[data-tile="${CSS.escape(t.id)}"]`); if (el) el.focus({ preventScroll: true }); }); };
    return h('button', { class: 'tile' + (off ? ' off' : ''), 'data-tile': t.id, title: t.desc, 'aria-pressed': S.edit ? String(!off) : null, onclick: click },
      h('span', { class: 'tile-ic', html: icon(t.icon, 26) }), h('b', null, t.title), badge, S.edit ? h('span', { class: 'tile-eye' }, ic(off ? 'plus' : 'check', 13, 2.6)) : null);
  }
  function groupEl(g, hidden) {
    const tiles = S.edit ? g.tiles : g.tiles.filter((t) => !hidden.has(t.id));
    if (!tiles.length) return null;
    return css(h('section', { class: 'tile-group', 'data-group': g.id }, h('h2', null, g.title), h('div', { class: 'tiles' }, tiles.map((t) => tileEl(t, g, hidden)))), { '--acc': ACC[g.id][0], '--acc2': ACC[g.id][1] });
  }

  // kto jest w grupie: pracownia – wybrany miesiąc, psycholog i logopeda – wszyscy ich uczestnicy
  function groupCard() {
    const people = (n) => `${n} ${plural(n, 'osoba', 'osoby', 'osób')}`;
    if (!state.participants.length) return h('div', { class: 'home-group' }, h('p', null, 'Nie masz jeszcze uczestników.'), h('button', { class: 'btn primary lg', id: 'home-people', onclick: () => openTask({ run: () => openIntake() }) }, ic('upload', 15), 'Dodaj uczestników'));
    if (!hasMonthGroups()) return h('div', { class: 'home-group' }, h('p', null, h('b', null, people(groupOf(roleId()).length)), ' pod Twoją opieką'), h('button', { class: 'btn', onclick: () => openTask({ run: () => go('participants') }) }, 'Karty uczestników'));
    const G = groupInfo(); const ok = G.source === 'chosen';
    return h('div', { class: 'home-group' }, monthNav(renderHome), h('p', null, h('b', null, people(G.list.length)), ok ? ' pod Twoją opieką' : ' – propozycja'),
      h('button', { class: 'btn' + (ok ? '' : ' primary'), id: 'home-month', onclick: () => openTask({ run: () => go('month') }) }, ok ? 'Zmień grupę' : 'Wybierz osoby'));
  }

  function renderHome() {
    const el = document.getElementById('home'); const r = roleDef();
    if (choosing()) { renderRole(el); return; }
    const hidden = hiddenTiles(); const G = groups(); const ids = G.flatMap((g) => g.tiles.map((t) => t.id)); const nHidden = ids.filter((id) => hidden.has(id)).length;
    el.replaceChildren(h('div', { class: 'home-wrap' },
      h('section', { class: 'sh-hero' },
        state.info.coverPhoto ? h('div', { class: 'sh-hero-art photo' }) : h('div', { class: 'sh-hero-art', html: Scene.cover({ viewBox: '150 90 700 560', align: 'xMidYMid slice', id: 'hero' }) }),
        h('div', { class: 'sh-hero-txt' }, h('h1', null, 'Co dziś przygotować?'), h('p', null, roleLabel(r))),
        groupCard()),
      h('div', { class: 'tiles-bar' + (S.edit ? ' edit' : '') },
        S.edit ? [h('span', null, 'Kliknij kafelek, żeby go ukryć albo pokazać.'), h('div', { class: 'tb-spacer' }), nHidden ? h('button', { class: 'btn', id: 'tiles-all', onclick: () => saveHidden(new Set()) }, 'Pokaż wszystkie') : null, h('button', { class: 'btn primary', id: 'tiles-done', onclick: () => { S.edit = false; renderHome(); } }, 'Gotowe')]
          : [h('div', { class: 'tb-spacer' }), h('button', { class: 'btn plain', id: 'tiles-edit', onclick: () => { S.edit = true; renderHome(); } }, ic('grid', 14), nHidden ? `Dostosuj kafelki (ukryte: ${nHidden})` : 'Dostosuj kafelki')]),
      nHidden === ids.length && !S.edit ? h('p', { class: 'hint' }, 'Wszystkie kafelki są ukryte. Kliknij „Dostosuj kafelki”, żeby je przywrócić.') : null,
      h('div', { class: 'groups' }, G.map((g) => groupEl(g, hidden))),
      state.settings.shell.hints !== false && !S.edit ? h('div', { class: 'hint' }, ic('info', 15), h('span', null, 'Oceny powstają z dziennika ocen. Nie prowadzisz go na bieżąco? W ocenie kliknij „Oceń teraz” i zaznacz obecne poziomy umiejętności.')) : null));
  }

  async function refreshOverdue() {
    try {
      const rows = await api.deadlines();
      state.deadlines = rows;
      S.overdue = overdueCount() || null;
      if (S.mode === 'home' && !S.edit) renderHome();
    } catch (_) { /* bez licznika */ }
  }

  // ─────────── nawigacja ───────────
  function showHome() {
    S.mode = 'home'; S.current = null; S.edit = false;
    document.body.classList.remove('mode-work', 'setup'); document.body.classList.add('mode-home');
    renderTopbar(); renderHome();
    document.getElementById('home').scrollTop = 0;
  }

  async function goHome() {
    try { await flushAll(); await reloadData(); } catch (e) { errToast(e); }
    showHome();
    refreshOverdue();
  }

  function openTask(task) {
    if (!roleId()) return pickRole(() => openTask(task));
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
    S.role = false; Object.assign(state, { prep: null, plan: null, assess: null, peopleFilter: '' });
    if (['ownDoc', 'ownEdit', 'ownNew'].includes(state.view)) state.view = 'templates';
    if (state.view === 'plan' || state.view === 'assess' || state.view === 'iprmod' || state.view === 'tpl') state.view = { plan: 'plans', tpl: 'templates' }[state.view] || 'assessments';
    state.marks.workshopId = id || state.marks.workshopId;
    state.planFilter = ''; state.wsId = id || state.wsId;
    renderTopbar(); renderSidebar();
    if (S.mode === 'home') renderHome(); else render();
    refreshOverdue();
  }

  // ekran wyboru roli (przy pierwszym uruchomieniu i z Ustawień); after – dokąd wrócić po wyborze
  function pickRole(after) { S.role = true; S.setup = null; S.after = typeof after === 'function' ? after : null; showHome(); }

  function init() {
    api.on('window:state', (st) => { S.maximized = st.maximized; renderTopbar(); });
    document.getElementById('topbar').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) api.windowControl('maximize'); });
    showHome();
    refreshOverdue();
    if (state.settings.shell.cover !== false) showCover();
  }

  return { init, renderTopbar, renderHome, pickRole, chooseRole, setRole, setupBar, setupDone, inSetup: () => !!S.setup, roleLabel, goHome, openTask, showCover, showHome, groups };
})();
window.Shell = Shell;

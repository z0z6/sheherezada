'use strict';
// Test całej aplikacji w Electronie: okładka → kafelki → plan miesięczny i roczny, ocena półroczna,
// modyfikacja IPR (z przeniesieniem do karty), ocena kompleksowa, terminy ocen, wzory warsztatu, eksport DOCX i PDF,
// uczestnicy z dokumentów (Word, zdjęcie – OCR), własne szablony, widoczność dokumentów według ról, motywy, zaszyfrowany plik z danymi.
//   xvfb-run -a -s "-screen 0 1400x900x24" npm run test:e2e
// SHZ_ELECTRON=<ścieżka> – inny Electron (np. 22 dla Windows 7); SHZ_E2E_SHOTS=1 – zostaw zrzuty ekranu.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const { seed } = require('./seed');

const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shz-e2e-'));
const data = path.join(tmp, 'dane'), shots = path.join(tmp, 'zrzuty'), out = path.join(tmp, 'eksport');
seed(data, 'psycholog', true);

// atrapa Ollamy w osobnym procesie (spawnSync niżej blokuje ten)
const portFile = path.join(tmp, 'port'), aiLog = path.join(tmp, 'zapytania-ai.txt');
const ollama = spawn(process.execPath, [path.join(__dirname, 'fake-ollama.js'), portFile, aiLog], { stdio: 'ignore' });
process.on('exit', () => ollama.kill());
for (let i = 0; i < 100 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8')); i++) spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 60)']);
const OLLAMA = fs.readFileSync(portFile, 'utf8');

const H = `window.E = window.E || {
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  async until(f, t = 10000) { const s = Date.now(); while (!f()) { if (Date.now() - s > t) throw new Error('czekam za długo: ' + f); await E.wait(60); } },
  btn: (t) => [...document.querySelectorAll('.sheet-overlay.show button')].reverse().find((b) => b.textContent.trim().startsWith(t)),
  async click(t) { await E.until(() => E.btn(t)); E.btn(t).click(); },
  tile(id) { document.querySelector('[data-tile="' + id + '"]').click(); },
  async doc(id, how = 'scratch') { E.tile(id); await E.until(() => E.sel('.sheet-overlay.show #source-' + how)); E.sel('.sheet-overlay.show #source-' + how).click(); await E.until(() => !E.sel('.sheet-overlay.show #source-' + how)); },
  sel: (s) => document.querySelector(s),
  log: [], ok(name) { E.log.push(name); }
};`;
const step = (name, body) => `${name}=${encodeURIComponent(`(async () => { ${H} try { ${body} } catch (e) { E.log.push('BŁĄD ${name}: ' + e.message); } })()`)}`;
const steps = [
  step('okladka', `await E.until(() => document.querySelector('.cover-go')); E.ok('okładka');`),
  step('kafelki', `document.querySelector('.cover-go').click(); await E.wait(500); await E.until(() => document.querySelectorAll('.tile').length === 27); if (E.sel('.sh-hero-txt').textContent.includes('Psycholog') && !E.sel('.role-tile') && !E.sel('[data-tile="group"]') && new Set([...document.querySelectorAll('.tile')].map((x) => x.dataset.tile)).size === 27 && !E.sel('[data-tile="tpl-plan-pracowni"]')) E.ok('kafelki i rola');`),
  step('plan-miesieczny', `await E.doc('plan-month'); await E.click('Utwórz plan'); await E.until(() => state.view === 'plan' && state.plan && state.plan.type === 'month');
    if (state.plan.days.every((d) => d.blocks.map((b) => b.kind).join() === 'prep,activity,fixed,fixed,activity,fixed,fixed' && d.blocks.some((b) => b.start === '10:30' && b.end === '10:45') && d.blocks.some((b) => b.start === '13:30' && b.end === '13:45'))) E.ok('plan psychologa');
    await exportPlan(null, 'docx'); await exportPlan(null, 'pdf'); E.ok('eksport planu miesięcznego');`),
  step('plan-roczny', `await Shell.goHome(); await E.doc('plan-year'); await E.click('Utwórz plan'); await E.until(() => state.view === 'plan' && state.plan.type === 'year');
    if (state.plan.months.length === 12 && !state.planProblems.length) E.ok('plan roczny');
    await exportPlan(null, 'docx'); E.ok('eksport planu rocznego');`),
  step('ocena-polroczna', `await Shell.goHome(); await E.doc('half'); await E.click('Utwórz'); await E.until(() => state.view === 'assess' && state.assess.type === 'half');
    if (state.assess.workshopIds.join() === 'psycholog' && state.stats && state.stats.rated) E.ok('ocena półroczna psychologa');
    await exportAssess(null, 'docx'); E.ok('eksport oceny półrocznej');`),
  step('modyfikacja-ipr', `await Shell.goHome(); await E.doc('iprmod'); await E.click('Utwórz'); await E.until(() => state.view === 'iprmod');
    const pid = state.assess.participantId; const n = state.assess.goals.filter((g) => g.decision !== 'zakonczenie').length;
    await api.iprApply(state.assess.id); const p = (await api.listParticipants()).find((x) => x.id === pid);
    if (n && p.iprGoals.length === n && p.iprModifiedAt) E.ok('modyfikacja IPR w karcie');
    await exportAssess(null, 'docx'); E.ok('eksport modyfikacji IPR');`),
  step('ocena-kompleksowa', `await Shell.goHome(); await E.doc('complex'); await E.click('Utwórz'); await E.until(() => state.view === 'assess' && state.assess.type === 'complex');
    if (state.assess.workshopIds.includes('psycholog') && state.assess.workshopIds.includes('logopeda') && state.assess.readiness) E.ok('ocena kompleksowa');
    await exportAssess(null, 'pdf'); E.ok('eksport oceny kompleksowej');`),
  step('terminy', `await Shell.goHome(); E.tile('deadlines'); await E.until(() => document.querySelectorAll('.tbl.deadlines tbody tr').length > 0); E.ok('terminy ocen');`),
  step('ocena-psychologiczna', `await Shell.goHome(); await E.doc('tpl-psych-ocena'); await E.click('Utwórz'); await E.until(() => state.view === 'tpl' && state.assess.templateId === 'psych-ocena');
    if (state.assess.data.bank.a.length && document.querySelectorAll('.pair-row').length > 40) E.ok('ocena psychologiczna ze wzoru');
    await exportAssess(null, 'docx'); E.ok('eksport oceny psychologicznej');`),
  step('ipr-psycholog', `await Shell.goHome(); await E.doc('tpl-psych-ipr'); await E.click('Utwórz'); await E.until(() => state.view === 'tpl' && state.assess.templateId === 'psych-ipr');
    if (Object.values(state.assess.data.npo).some((v) => v === 'O' || v === 'P' || v === 'N')) E.ok('IPR psychologa N/P/O');`),
  step('kwestionariusz', `await Shell.goHome(); E.tile('templates'); await E.until(() => state.view === 'templates'); newTemplateSheet({ templateId: 'kwestionariusz' }); await E.click('Utwórz'); await E.until(() => state.view === 'tpl' && state.assess.templateId === 'kwestionariusz');
    if (Object.values(state.assess.data.kryteria.score).some((x) => x.value)) E.ok('kwestionariusz oceny kompleksowej');
    await exportAssess(null, 'pdf'); E.ok('eksport kwestionariusza');`),
  step('sprawozdanie', `await go('templates'); newTemplateSheet({ templateId: 'sprawozdanie' }); await E.click('Utwórz'); await E.until(() => state.view === 'tpl' && state.assess.templateId === 'sprawozdanie');
    if (!state.assess.participantId && state.assess.data.wstep.text.includes('opieką psychologiczną')) E.ok('sprawozdanie grupy');
    await exportAssess(null, 'docx'); E.ok('eksport sprawozdania');`),
  step('widocznosc-rol', `const psyDoc = state.assessments.find((a) => a.role === 'psycholog');
    if (getComputedStyle(document.body).getPropertyValue('--accent').trim() === '#7048e8' && document.documentElement.dataset.accent === 'fiolet') E.ok('motyw Djina w obszarze roboczym');
    await Shell.goHome(); if (getComputedStyle(document.body).getPropertyValue('--accent').trim() === '#a3172f') E.ok('karmin na kafelkach');
    await Shell.setRole('multimedialna');
    const notMine = state.assessments.filter((a) => a.role && a.role !== 'multimedialna').length + state.plans.filter((p) => p.workshopId !== 'multimedialna').length;
    let blocked = false; try { await api.getAssessment(psyDoc.id); } catch (e) { blocked = /innej roli/.test(e.message); }
    await go('templates'); const lib = document.querySelector('.content').textContent;
    if (psyDoc && !notMine && blocked && !lib.includes('Ocena psychologiczna') && lib.includes('Plan pracy pracowni')) E.ok('pracownia nie widzi dokumentów psychologa');`),
  step('plan-pracowni', `await Shell.goHome(); await E.doc('tpl-plan-pracowni'); await E.click('Utwórz'); await E.until(() => state.view === 'tpl' && state.assess.templateId === 'plan-pracowni');
    if (state.assess.role === 'multimedialna' && state.assess.data.tematy.rows.length > 3 && state.assess.data.metody.rows.length) E.ok('plan pracy pracowni');
    await exportAssess(null, 'docx'); E.ok('eksport planu pracowni');`),
  step('widok-kierownika', `await saveSettings({ shell: { allDocs: true } }, true); await reloadData();
    if (state.assessments.some((a) => a.role === 'psycholog') && state.assessments.some((a) => a.role === 'multimedialna')) E.ok('widok kierownika');
    await go('templates'); newTemplateSheet({ templateId: 'plany-roczne' }); await E.click('Utwórz'); await E.until(() => state.view === 'tpl' && state.assess.templateId === 'plany-roczne');
    await exportAssess(null, 'docx'); E.ok('zbiór rocznych planów pracowni');
    await saveSettings({ shell: { allDocs: false } }, true); await Shell.setRole('psycholog');
    if (!state.assessments.some((a) => a.role === 'multimedialna')) E.ok('psycholog nie widzi dokumentów pracowni');`),
  step('wprowadzanie', `const F = (n) => { const b = atob(window.__testFiles[n]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new File([a], n, { type: /jpg$/.test(n) ? 'image/jpeg' : '' }); }; E.F = F;
    await openIntake(); await intakeAdd(['ocena-1.doc', 'ocena-2.docx', 'ocena-zdjecie.jpg', 'orzeczenie-wtz.txt', 'karta-word.docx'].map(F)); await E.until(() => state.intake && !state.intake.running && state.intake.rows, 90000);
    const R = state.intake.rows; const jan = R.find((r) => r.v.lastName === 'Kowalski'); const bas = R.find((r) => r.v.lastName === 'Wiśniewska');
    const foto = state.intake.files.find((f) => f.name === 'ocena-zdjecie.jpg');
    if (foto.people.length === 1 && foto.people[0].fields.birthDate.value === '1985-03-12' && foto.people[0].fields.degree.value === 'umiarkowany' && foto.people[0].fields.kind.value.codes.join() === '01-U' && foto.scans.length === 1) E.ok('OCR zdjęcia arkusza');
    if (R.length === 3 && jan.files.length === 3 && bas.v.birthDate === '1991-11-05' && bas.v.degree === 'znaczny' && bas.v.codes.join() === '01-U,06-E') E.ok('odczyt danych z wielu plików');
    document.getElementById('intake-save').click(); await E.until(() => state.view === 'participants');
    const p = state.participants.find((x) => x.lastName === 'Wiśniewska'); if (p && p.disability.degree === 'znaczny' && p.documents.length === 1 && !/Barbar|Wiśniews/.test(p.documents[0].anonText) && p.adaptations.length) E.ok('karty uczestników z dokumentów');`),
  step('wlasny-szablon', `await openOwnNew(); state.ownNew.main = E.F('ocena-1.docx'); state.ownNew.others = [E.F('ocena-2.docx')]; render(); document.getElementById('own-run').click(); await E.until(() => state.view === 'ownEdit', 30000);
    const has = (s) => state.ownEdit.fields.some((f) => f.source === s); if (has('person.fullName') && has('person.birthDate') && has('marks.areas') && document.querySelectorAll('.own-paper .fchip').length > 10) E.ok('szablon z dokumentu Word');
    document.getElementById('own-save').click(); await E.until(() => state.view === 'kit'); await go('templates'); const tpl = state.own[0];
    document.querySelector('[data-own] .btn.primary').click(); await E.until(() => document.querySelector('[data-pid]')); document.querySelector('[data-pid="' + state.participants.find((x) => x.lastName === 'Wiśniewska').id + '"]').click(); await E.click('Utwórz'); await E.until(() => state.view === 'ownDoc');
    const val = (s) => state.assess.data[tpl.fields.find((f) => f.source === s).id].text; if (val('person.fullName') === 'Barbara Wiśniewska' && val('person.birthDate') === '05.11.1991 r.' && val('person.codes') === '01-U, 06-E') E.ok('dokument wypełniony z karty');
    await exportAssess(null, 'docx'); await exportAssess(null, 'pdf'); E.ok('eksport z własnego szablonu');
    await editOwn(tpl.id); await E.until(() => state.view === 'ownEdit'); ownRepeat(state.ownEdit, ownTables(state.ownEdit)[1], true); render(); document.getElementById('own-save').click(); await E.until(() => state.view === 'kit');
    await editOwn(tpl.id); await E.until(() => state.view === 'ownEdit'); const q = ownParas(state.ownEdit).find((x) => x.text.startsWith('Podpis uczestnika')); q.segs[0].t = 'Podpis: ……'; q.segs[0].edited = true; render(); document.getElementById('own-save').click(); await E.until(() => state.view === 'kit');
    const again = state.own.find((x) => x.id === tpl.id); const mine = state.assessments.find((x) => x.type === 'own'); const html = (await api.previewAssessment(mine.id)).html;
    if (state.own.length === 1 && again.tables.length === 1 && again.fields.some((f) => f.type === 'table') && html.includes('Podpis: ……') && !html.includes('{{')) E.ok('poprawianie zapisanego szablonu');`),
  step('szablon-ze-zdjecia', `await openOwnNew(); state.ownNew.main = E.F('ocena-zdjecie.jpg'); render(); document.getElementById('own-run').click(); await E.until(() => state.view === 'ownEdit', 60000);
    const E1 = state.ownEdit; if (ownTables(E1).length === 2 && E1.fields.some((f) => f.source === 'person.fullName') && E1.fields.filter((f) => f.type === 'check').length === 2) E.ok('szablon ze zdjęcia');
    E1.name = 'Ocena ze zdjęcia'; document.getElementById('own-save').click(); await E.until(() => state.view === 'kit' && state.own.length === 2); E.ok('zapis szablonu ze zdjęcia');`),
  step('zestaw', `await Shell.goHome(); if (E.sel('[data-tile^="own-"]')) E.ok('własny szablon jako kafelek');
    E.tile('kit'); await E.until(() => state.view === 'kit'); const before = state.kit.items.length; document.querySelector('[data-kit="tpl:diagnoza"] input').click(); await E.until(() => state.kit.items.length === before + 1); if (state.kit.chosen) E.ok('wybór dokumentów');
    await kitCustomSheet(state.kit.catalog.find((c) => c.id === 'tpl:psych-ocena')); await E.until(() => document.getElementById('kc-title')); const ti = document.getElementById('kc-title'); ti.value = 'OCENA PSYCHOLOGA'; ti.dispatchEvent(new Event('input')); await E.click('Zapisz'); await E.until(() => state.kit.custom['tpl:psych-ocena']); await E.wait(400);
    if ((await api.kit.samplePreview('tpl:psych-ocena', state.kit.custom['tpl:psych-ocena'])).html.includes('OCENA PSYCHOLOGA')) E.ok('zmieniony szablon');`),
  step('wlasny-zamiast-szablonu', `await openOwnNew(state.kit.catalog.find((c) => c.id === 'half')); state.ownNew.main = E.F('ocena-1.doc'); render(); document.getElementById('own-run').click(); await E.until(() => state.view === 'ownEdit', 30000); document.getElementById('own-save').click(); await E.until(() => state.view === 'kit');
    const c = state.kit.catalog.find((x) => x.id === 'half'); if (c.own && c.on && kitOwnFor('half').name === 'Ocena półroczna') E.ok('własny dokument zamiast szablonu');`),
  step('komplet', `await E.wait(300); document.getElementById('kit-next').click(); await E.until(() => state.view === 'prepare'); state.prep.people = new Set(state.participants.filter((p) => ['Nowak', 'Zieliński'].includes(p.lastName)).map((p) => p.id)); render(); document.getElementById('prep-run').click(); await E.until(() => state.prep.result && !state.prep.busy, 60000);
    const R = state.prep.result; if (!state.prep.errors.length && R.filter((d) => d.item === 'half').length === 2 && R.filter((d) => d.item === 'half').every((d) => d.own)) E.ok('komplet dla grupy');
    const n = state.assessments.length; await prepRun(); if (state.assessments.length === n && state.prep.result.every((d) => !d.isNew)) E.ok('drugie przygotowanie nie tworzy kopii');
    const r = await api.kit.export({ docs: state.prep.result, format: 'docx' }); const r2 = await api.kit.export({ docs: state.prep.result.slice(0, 2), format: 'pdf' }); if (r.saved === R.length && !r.errors.length && r2.saved === 2) E.ok('zapis kompletu do folderu');
    prepOpen(state.prep.result.find((d) => d.own)); await E.until(() => state.view === 'ownDoc'); document.getElementById('prep-back').click(); await E.until(() => state.view === 'prepare'); E.ok('powrót do kompletu');`),
  step('szyfrowanie', `const before = (await api.listParticipants()).length;
    const pw = await api.vault.generate();
    let weak = false; try { await api.vault.export('słabe hasło'); } catch (e) { weak = true; }
    window.__pw = pw; const r = await api.vault.export(pw);
    if (weak && r && r.participants === before && r.assessments > 5) E.ok('zapis zaszyfrowanego pliku');
    const f = await api.vault.pick();
    let wrong = false; try { await api.vault.open(f.token, pw.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))); } catch (e) { wrong = /hasło/.test(e.message); }
    const sum = await api.vault.open(f.token, pw);
    const res = await api.vault.apply(f.token, 'replace'); await reloadData();
    if (wrong && sum.participants === before && res.participants === before && (await api.listParticipants()).length === before) E.ok('odczyt zaszyfrowanego pliku');
    if (sum.templates === 3 && state.own.length === 3 && (await api.previewAssessment(state.assessments.find((x) => x.type === 'own' && x.name === 'Barbara Wiśniewska').id)).html.includes('Barbara Wiśniewska')) E.ok('szablony w zaszyfrowanym pliku');
    await go('settings'); vaultExportSheet(); await E.wait(200); await E.until(() => E.btn('Zaszyfruj')); [...document.querySelectorAll('.sheet-overlay button')].find((b) => b.textContent.includes('Wygeneruj')).click(); await E.until(() => document.querySelector('.pw-code'));
    if (/^[A-Z2-9-]{29}$/.test(document.querySelector('.pw-code').textContent)) E.ok('okno szyfrowania'); E.btn('Anuluj').click(); await E.until(() => !E.sel('.sheet-overlay'));`),
  step('pytanie-o-wzor', `await saveSettings({ ai: { provider: 'local', local: { url: 'http://127.0.0.1:${OLLAMA}', model: 'test-model' } } }, true); await refreshLocal(); await Shell.setRole('multimedialna'); await Shell.goHome();
    E.tile('month'); await E.until(() => E.sel('.sheet-overlay.show #source-upload')); if (E.sel('.sheet-overlay.show').textContent.includes('Masz gotowy wzór') && E.sel('#agent-on').checked) E.ok('pytanie o wzór'); E.sel('#source-upload').click(); await E.until(() => state.view === 'ownNew' && state.ownNew.slot);
    state.ownNew.main = E.F('ocena-1.docx'); render(); document.getElementById('own-run').click(); await E.until(() => state.view === 'ownEdit' && state.ownEdit.fields.some((f) => f.hint), 40000);
    if (state.ownEdit.replaces === 'month' && state.ownEdit.sampleOf && state.ownEdit.sampleOf.name === 'Jan Kowalski') E.ok('agent odwzorowuje dokument'); const who = state.ownEdit.sampleOf.id;
    document.getElementById('own-save').click(); await E.until(() => E.sel('.sheet-overlay.show [data-pid]'), 20000); E.sel('.sheet-overlay.show [data-pid="' + who + '"]').click(); await E.click('Utwórz'); await E.until(() => state.view === 'ownDoc' && state.assess.participantId === who); if (Object.values(state.assess.data).some((v) => v.carried)) E.ok('treść z wrzuconego dokumentu');
    await E.click('Przyjmij zaznaczone'); await E.until(() => Object.values(state.assess.data).some((v) => v.ai && v.text.startsWith('Treść agenta'))); E.ok('agent wypełnia własny wzór');`),
  step('od-podstaw-z-agentem', `await Shell.goHome(); await E.doc('month', 'own'); await E.until(() => E.sel('.sheet-overlay.show [data-pid]')); E.sel('.sheet-overlay.show .icon-btn').click(); await E.wait(300);
    E.tile('half'); await E.until(() => E.sel('.sheet-overlay.show #source-keep')); E.sel('.sheet-overlay.show #source-keep').click(); E.sel('.sheet-overlay.show #source-scratch').click(); await E.until(() => E.btn('Utwórz') && E.sel('.sheet-overlay.show select')); const pick = E.sel('.sheet-overlay.show select'); pick.value = state.participants.find((p) => p.lastName === 'Krawczyk').id; pick.dispatchEvent(new Event('change')); await E.click('Utwórz'); await E.click('Przyjmij zaznaczone'); await E.until(() => state.assess && state.assess.summary === 'Podsumowanie agenta.'); if (Object.values(state.assess.sections).some((x) => x.text.startsWith('Opis agenta.'))) E.ok('agent pisze ocenę od podstaw');
    await E.wait(400); await Shell.goHome(); E.tile('half'); await E.until(() => E.sel('.sheet-overlay.show')); if (!E.sel('.sheet-overlay.show #source-scratch')) E.ok('zapamiętany wybór'); E.sel('.sheet-overlay.show .icon-btn').click(); await E.wait(300);
    await Shell.goHome(); await E.doc('plan-week'); await E.click('Utwórz plan'); await E.click('Przyjmij'); await E.until(() => state.plan && state.plan.days.some((d) => d.blocks.some((b) => b.title === 'Zajęcia agenta'))); await E.wait(400);
    await Shell.goHome(); await E.doc('plan-year'); await E.click('Utwórz plan'); await E.click('Przyjmij zaznaczone'); await E.until(() => state.plan && state.plan.type === 'year' && state.plan.goals.startsWith('Treść agenta')); E.ok('agent układa plany'); await E.wait(400);
    await Shell.goHome(); await E.doc('tpl-diagnoza'); await E.click('Utwórz'); await E.click('Przyjmij zaznaczone'); await E.until(() => state.view === 'tpl' && Object.values(state.assess.data).some((x) => x && x.text && x.text.startsWith('Treść agenta'))); E.ok('agent wypełnia wzór warsztatu'); await E.wait(400);
    await saveSettings({ ai: { provider: 'none' } }, true);`),
  step('wybiorcze-wczytanie', `if (!E.sel('#tb-save') || !E.sel('#tb-load')) throw new Error('brak przycisków zapisu'); await Shell.goHome(); if (E.sel('#tb-save') && E.sel('#tb-load')) E.ok('przyciski zapisz i odczytaj');
    const nPlans = state.plans.length; const nDocs = state.assessments.length; await api.cleanup.remove({ participants: [state.participants.find((p) => p.lastName === 'Mazur').id, state.participants.find((p) => p.lastName === 'Nowak').id] }); await reloadData(); const left = state.assessments.length;
    E.sel('#tb-load').click(); await E.until(() => E.sel('.sheet-overlay.show input[type=password]')); const i = E.sel('.sheet-overlay.show input[type=password]'); i.value = window.__pw; i.dispatchEvent(new Event('input')); await E.click('Dalej'); await E.until(() => E.sel('.pick-sheet'), 20000);
    if (E.sel('.pick-sheet').textContent.includes('innej roli') && !E.sel('[data-cat=plans] input').checked && !E.sel('[data-cat=profiles]') && E.sel('[data-cat=complex] input').checked) E.ok('wybór danych z innej pracowni');
    E.sel('#pick-all').click(); const n = state.participants.length; const mazur = [...document.querySelectorAll('.pick-person')].find((x) => x.textContent.includes('Nowak Anna')); mazur.querySelector('input').click(); await E.click('Wczytaj'); await E.until(() => state.participants.length === n + 1, 20000);
    if (state.participants.some((p) => p.lastName === 'Nowak') && !state.participants.some((p) => p.lastName === 'Mazur') && state.plans.length === nPlans && (await api.getMarks({ participantId: state.participants.find((p) => p.lastName === 'Nowak').id })).length && state.assessments.filter((a) => a.shared).every((a) => a.name === 'Anna Nowak')) E.ok('wczytany tylko wskazany uczestnik'); await E.wait(300);`),
  step('rola-z-pliku', `await saveSettings({ role: '', shell: { allDocs: false } }, true); Shell.showHome(); const ask = !!E.sel('.role-tile') && !E.sel('.tile') && !E.sel('.tb-ai'); const pick = await api.vault.pick(); await api.vault.open(pick.token, window.__pw); await api.vault.apply(pick.token, 'replace'); await loadSettings(); await reloadData(); Shell.showHome(); if (ask && roleId() && E.sel('.tile') && !E.sel('.role-tile')) E.ok('rola z wczytanego pliku');`),
  step('wybor-roli', `await go('settings'); E.sel('#role-change').click(); await E.click('Wybierz inną rolę'); await E.until(() => document.querySelectorAll('.role-tile').length === 6 && document.body.classList.contains('mode-home')); if (!E.sel('.tile') && !E.sel('.tb-home')) E.ok('ekran wyboru roli');
    E.sel('[data-role="gospodarstwo"]').click(); await E.until(() => state.view === 'intake' && E.sel('.setup-bar')); if (roleId() === 'gospodarstwo' && getComputedStyle(E.sel('.sidebar')).display === 'none' && E.sel('.dropzone')) E.ok('po roli – dodawanie uczestników');
    E.sel('#setup-next').click(); await E.until(() => state.view === 'month' && E.sel('.month-card')); E.sel('#month-none').click(); await E.until(() => !E.sel('.month-card.on'));
    const who = state.participants.find((p) => p.lastName === 'Mazur').id; for (const id of [who, state.participants.find((p) => p.lastName === 'Nowak').id]) { E.sel('[data-person="' + id + '"] input').click(); await E.until(() => E.sel('[data-person="' + id + '"]').classList.contains('on')); }
    E.sel('#month-ok').click(); await E.until(() => document.body.classList.contains('mode-home') && E.sel('.tile')); if (E.sel('.home-group').textContent.includes('2 osoby pod Twoją opieką') && state.groups.gospodarstwo[workMonth()].length === 2) E.ok('grupa miesiąca');
    if (!E.sel('[data-tile="tpl-psych-ocena"]') && E.sel('[data-tile="tpl-plan-pracowni"]') && !E.sel('.role-tile')) E.ok('tylko kafelki swojej roli');
    await go('participants'); const t = E.sel('.content').textContent; if (!/Multimedialna|Ogrodniczo|Artystyczn/.test(t) && !E.sel('.toolbar select')) E.ok('bez innych pracowni');`),
  step('grupa-w-dokumentach', `const G = state.groups.gospodarstwo[workMonth()]; await Shell.goHome(); await E.doc('plan-month'); await E.click('Utwórz plan'); await E.until(() => state.view === 'plan' && state.plan.type === 'month');
    if (state.plan.from.startsWith(workMonth()) && state.plan.participantIds.length === 2 && G.every((id) => state.plan.participantIds.includes(id))) E.ok('plan dla grupy miesiąca');
    await saveGroup([G[0]]); render(); E.sel('#plan-group').click(); await E.until(() => state.plan.participantIds.length === 1); E.ok('zmiana grupy w planie');
    await Shell.goHome(); await E.doc('month'); await E.until(() => E.btn('Utwórz')); const o = [...document.querySelectorAll('.sheet-overlay select option')]; if (o.filter((x) => !x.textContent.includes('spoza grupy') && x.value !== 'grp').length === 1) E.ok('ocena miesięczna dla grupy'); await E.click('Utwórz'); await E.until(() => state.view === 'assess' && state.assess.type === 'month');`),
  step('ukrywanie-kafelkow', `await Shell.goHome(); E.sel('#tiles-edit').click(); E.tile('plan-week'); await E.until(() => E.sel('[data-tile="plan-week"].off')); E.tile('ai'); await E.until(() => E.sel('[data-tile="ai"].off')); E.sel('#tiles-done').click();
    const s = (await api.getSettings()).settings.shell.tiles.gospodarstwo; if (!E.sel('[data-tile="plan-week"]') && E.sel('[data-tile="plan-month"]') && s.length === 2) E.ok('ukrywanie kafelków');
    E.sel('#tiles-edit').click(); E.sel('#tiles-all').click(); await E.until(() => !E.sel('.tile.off')); E.sel('#tiles-done').click(); if (E.sel('[data-tile="plan-week"]')) E.ok('przywracanie kafelków');`),
  step('wzor-uklad-edytor', `E.closeAll = async () => { for (const x of document.querySelectorAll('.sheet-overlay .sheet-head .icon-btn')) x.click(); await E.wait(400); }; await E.closeAll(); E.tile('templates'); await E.until(() => state.view === 'templates'); await openOwnNew(); state.ownNew.main = E.F('karta-uklad.docx'); state.ownNew.agent = false; render(); document.getElementById('own-run').click(); await E.until(() => state.view === 'ownEdit', 60000);
    if (state.ownEdit.look === 'druk' && state.ownEdit.exact && !E.sel('#own-rebuilt') && [...document.querySelectorAll('.ot td')].some((x) => x.style.background)) E.ok('wzór w oryginalnym wyglądzie');`),
  step('wzor-uklad-dokument', `state.ownEdit.name = 'Karta w układzie'; document.getElementById('own-save').click(); await E.until(() => state.view === 'kit'); const t = state.own.find((x) => x.name === 'Karta w układzie'); const p = state.participants.find((x) => x.workshopId === roleId()) || state.participants[0];
    await showAssess(await api.createAssessment({ type: 'own', templateId: t.id, participantId: p.id, date: todayIso(), from: todayIso().slice(0, 4) + '-01-01', to: todayIso(), role: roleId() })); await E.until(() => state.view === 'ownDoc'); await exportAssess(null, 'docx'); await exportAssess(null, 'pdf'); await previewAssess(); await E.until(() => E.sel('.preview-sheet .paper'));
    const html = E.sel('.preview-sheet .paper').innerHTML; if (/31, 92, 153|#1F5C99/i.test(html) && html.includes('Załącznik nr 4') && html.includes(fullName(p)) && !html.includes('{{')) E.ok('dokument wygląda jak wzór');`),
  step('wzor-tekstowy', `await E.closeAll(); await openOwnNew(); state.ownNew.main = E.F('karta-uklad.txt'); state.ownNew.agent = false; render(); document.getElementById('own-run').click(); await E.until(() => state.view === 'ownEdit', 60000); state.ownEdit.name = 'Karta tekstowa'; document.getElementById('own-save').click(); await E.until(() => state.view === 'kit');
    const t = state.own.find((x) => x.name === 'Karta tekstowa'); const p = state.participants[0]; await showAssess(await api.createAssessment({ type: 'own', templateId: t.id, participantId: p.id, date: todayIso(), from: todayIso().slice(0, 4) + '-01-01', to: todayIso(), role: roleId() })); await E.until(() => E.sel('#own-txt')); E.sel('#own-txt').click(); await E.wait(800); await previewAssess(); await E.until(() => E.sel('.preview-sheet .paper')); if (E.sel('.preview-sheet .paper').textContent.includes('| Imię i nazwisko            | ' + fullName(p))) E.ok('wzór z pliku tekstowego');`),
  step('wzor-tekstowy-wypelnianie', `await E.closeAll(); if (E.sel('.own-inputs') && !E.sel('.sheet-overlay.show')) E.ok('wypełnianie druku');`),
  step('usuwanie-grupowe', `for (const type of ['day', 'week', 'day']) await api.createPlan({ type, workshopId: 'gospodarstwo', date: '2026-11-04', participantIds: [] }); await go('plans'); const n = state.plans.length; const boxes = () => [...document.querySelectorAll('[data-bulk]')];
    boxes()[0].click(); boxes()[1].click(); if (state.view === 'plans' && E.sel('.bulk-bar').textContent.includes('Zaznaczono 2')) E.ok('zaznaczanie na liście'); const ids = [...Bulk.of('plans')]; E.sel('[data-bulk-del="plans"]').click(); await E.click('Usuń na zawsze'); await E.until(() => state.plans.length === n - 2); if (!state.plans.some((p) => ids.includes(p.id)) && !E.sel('.bulk-bar')) E.ok('usuwanie zaznaczonych planów');
    await go('participants'); const p = state.participants.length; const pick = boxes().slice(0, 2).map((b) => b.dataset.bulk); boxes()[0].click(); boxes()[1].click(); E.sel('[data-bulk-del="people"]').click(); await E.click('Usuń na zawsze'); await E.until(() => state.participants.length === p - 2); if (!(await api.getMarks({ participantId: pick[0] })).length) E.ok('usuwanie zaznaczonych uczestników');`),
  step('usuwanie-wszystkiego', `await Shell.setRole('psycholog'); await saveSettings({ shell: { allDocs: true } }, true); await E.wait(300); await Shell.goHome(); E.tile('cleanup'); await E.until(() => E.sel('#clean-all')); E.sel('#clean-all').click(); const c = state.cleanup; if (c.files.length && c.documents.length && c.marks.length && c.templates.length) E.ok('spis wszystkich danych');
    E.sel('#clean-run').click(); await E.click('Usuń na zawsze'); await E.wait(300); const kept = state.participants.length > 0; const w = document.getElementById('del-word'); w.value = 'usuń'; w.dispatchEvent(new Event('input')); await E.click('Usuń na zawsze'); await E.until(() => E.sel('.content').textContent.includes('Nie ma tu żadnych'));
    const left = await api.cleanup.list(); if (kept && Object.values(left).every((x) => !x.length) && !state.participants.length && state.workshops.length > 6) E.ok('usuwanie wszystkiego');`),
  step('centrum-ai', `await go('ai'); if (document.querySelector('.content').textContent.includes('Centrum AI')) E.ok('centrum AI'); console.log('E2E:' + JSON.stringify(E.log));`)
];

const electron = process.env.SHZ_ELECTRON || require('electron');
const d0 = new Date(); const today = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
const vaultFile = path.join(out, `Sheherezada-dane-${today}.shz`);
const r = spawnSync(electron, [root, '--no-sandbox', '--disable-gpu'], {
  env: { ...process.env, SHZ_DATA_DIR: data, SHZ_SHOTS: shots, SHZ_EXPORT_DIR: out, SHZ_VAULT_FILE: vaultFile, SHZ_TEST_DIR: path.join(__dirname, 'fixtures'), SHZ_STEPS: steps.join(','), SHZ_WAIT: '400' },
  encoding: 'utf8', timeout: 420000
});
const outText = `${r.stdout}\n${r.stderr}`;
const m = /E2E:(\[.*\])/.exec(outText);
const log = m ? JSON.parse(m[1]) : [];
const expected = ['okładka', 'kafelki i rola', 'plan psychologa', 'eksport planu miesięcznego', 'plan roczny', 'eksport planu rocznego', 'ocena półroczna psychologa', 'eksport oceny półrocznej', 'modyfikacja IPR w karcie', 'eksport modyfikacji IPR', 'ocena kompleksowa', 'eksport oceny kompleksowej', 'terminy ocen', 'ocena psychologiczna ze wzoru', 'eksport oceny psychologicznej', 'IPR psychologa N/P/O', 'kwestionariusz oceny kompleksowej', 'eksport kwestionariusza', 'sprawozdanie grupy', 'eksport sprawozdania', 'motyw Djina w obszarze roboczym', 'karmin na kafelkach', 'pracownia nie widzi dokumentów psychologa', 'plan pracy pracowni', 'eksport planu pracowni', 'widok kierownika', 'zbiór rocznych planów pracowni', 'psycholog nie widzi dokumentów pracowni', 'zapis zaszyfrowanego pliku', 'odczyt zaszyfrowanego pliku', 'okno szyfrowania', 'centrum AI', 'OCR zdjęcia arkusza', 'odczyt danych z wielu plików', 'karty uczestników z dokumentów', 'szablon z dokumentu Word', 'dokument wypełniony z karty', 'eksport z własnego szablonu', 'poprawianie zapisanego szablonu', 'szablon ze zdjęcia', 'zapis szablonu ze zdjęcia', 'szablony w zaszyfrowanym pliku',
  'własny szablon jako kafelek', 'wybór dokumentów', 'zmieniony szablon', 'własny dokument zamiast szablonu', 'komplet dla grupy', 'drugie przygotowanie nie tworzy kopii', 'zapis kompletu do folderu', 'powrót do kompletu',
  'ekran wyboru roli', 'po roli – dodawanie uczestników', 'grupa miesiąca', 'tylko kafelki swojej roli', 'bez innych pracowni', 'plan dla grupy miesiąca', 'zmiana grupy w planie', 'ocena miesięczna dla grupy', 'ukrywanie kafelków', 'przywracanie kafelków',
  'zaznaczanie na liście', 'usuwanie zaznaczonych planów', 'usuwanie zaznaczonych uczestników', 'spis wszystkich danych', 'usuwanie wszystkiego', 'rola z wczytanego pliku',
  'wzór w oryginalnym wyglądzie', 'dokument wygląda jak wzór', 'wzór z pliku tekstowego', 'wypełnianie druku',
  'pytanie o wzór', 'agent odwzorowuje dokument', 'treść z wrzuconego dokumentu', 'agent wypełnia własny wzór', 'agent pisze ocenę od podstaw', 'zapamiętany wybór', 'agent układa plany', 'agent wypełnia wzór warsztatu', 'przyciski zapisz i odczytaj', 'wybór danych z innej pracowni', 'wczytany tylko wskazany uczestnik'];

(async () => {
  let fail = 0;
  for (const e of expected) { const ok = log.includes(e); if (!ok) fail++; console.log(ok ? '✓' : '✗', e); }
  for (const l of log.filter((x) => x.startsWith('BŁĄD'))) { console.log('✗', l); fail++; }
  const files = fs.existsSync(out) ? fs.readdirSync(out) : [];
  const want = [/^Plan miesięczny – Psycholog/, /^Plan roczny – Psycholog/, /^Ocena półroczna – /, /^Modyfikacja IPR – /, /^Ocena kompleksowa – .*\.pdf$/, /^Ocena psychologiczna – .*\.docx$/, /^Karta w układzie – .*\.docx$/, /^Karta w układzie – .*\.pdf$/, /^Karta tekstowa – .*\.txt$/, /^Kwestionariusz oceny kompleksowej – .*\.pdf$/, /^Sprawozdanie roczne z pracy – grupa.*\.docx$/, /^Plan pracy pracowni – Multimedialna – .*\.docx$/, /^Roczne plany pracowni – zbiór – \d{4}\.docx$/, /^Półroczna ocena funkcjonowania uczestnika – Barbara Wiśniewska.*\.pdf$/];
  for (const w of want) { const f = files.find((x) => w.test(x)); if (!f) fail++; console.log(f ? '✓' : '✗', 'plik', f || w); }
  const asked = fs.existsSync(aiLog) ? fs.readFileSync(aiLog, 'utf8') : '';
  const named = ['Kowalsk', 'Krawczyk', 'Wiśniewsk', '1985-03-12', '12.03.1985'].filter((x) => asked.includes(x));
  if (!asked || named.length) fail++;
  console.log(!asked || named.length ? '✗' : '✓', 'zapytania do AI bez danych osobowych', named.join(', '));
  const rest = []; const walk = (d) => { for (const f of fs.readdirSync(d)) { const x = path.join(d, f); if (fs.statSync(x).isDirectory()) walk(x); else rest.push(x); } }; walk(data);
  const traces = rest.filter((f) => /Nowak|Kowalski|Wiśniewsk|Zieliński/.test(fs.readFileSync(f, 'utf8')) || /\.(jpg|docx)$/.test(f));
  if (traces.length) fail++;
  console.log(traces.length ? '✗' : '✓', 'folder danych bez śladów po usunięciu wszystkiego', traces.join(' '));
  if (fs.existsSync(vaultFile)) {
    const buf = fs.readFileSync(vaultFile);
    const ok = buf.subarray(0, 8).toString() === 'SHZVAULT' && !buf.includes(Buffer.from('Nowak')) && !buf.includes(Buffer.from('participants'));
    if (!ok) fail++;
    console.log(ok ? '✓' : '✗', 'plik .shz bez jawnych danych');
  } else { fail++; console.log('✗ brak pliku .shz'); }
  const docx = files.find((x) => /^Modyfikacja IPR.*\.docx$/.test(x));
  if (docx) {
    const xml = await (await JSZip.loadAsync(fs.readFileSync(path.join(out, docx)))).file('word/document.xml').async('string');
    const ok = xml.includes('MODYFIKACJA INDYWIDUALNEGO PROGRAMU REHABILITACJI') && xml.includes('Cel zindywidualizowany');
    if (!ok) fail++;
    console.log(ok ? '✓' : '✗', 'treść DOCX modyfikacji IPR');
  }
  const psy = files.find((x) => /^Ocena psychologiczna.*\.docx$/.test(x));
  if (psy) {
    const xml = await (await JSZip.loadAsync(fs.readFileSync(path.join(out, psy)))).file('word/document.xml').async('string');
    const ok = xml.includes('OCENA PSYCHOLOGICZNA') && xml.includes('Wnioski do dalszej pracy');
    if (!ok) fail++;
    console.log(ok ? '✓' : '✗', 'treść DOCX oceny psychologicznej');
  }
  const zb = files.find((x) => /^Roczne plany pracowni/.test(x));
  if (zb) {
    const xml = await (await JSZip.loadAsync(fs.readFileSync(path.join(out, zb)))).file('word/document.xml').async('string');
    const ok = xml.includes('ROCZNE PLANY PRACOWNI') && (xml.match(/Załącznik nr/g) || []).length === 4 && xml.includes('w:type="page"');
    if (!ok) fail++;
    console.log(ok ? '✓' : '✗', 'treść DOCX zbioru rocznych planów');
  }
  const wl = files.find((x) => /^Półroczna ocena funkcjonowania uczestnika.*\.docx$/.test(x));
  if (wl) {
    const xml = await (await JSZip.loadAsync(fs.readFileSync(path.join(out, wl)))).file('word/document.xml').async('string');
    const ok = xml.includes('Barbara Wiśniewska') && xml.includes('Współpraca w grupie') && !/Kowalsk|\{\{/.test(xml);
    if (!ok) fail++;
    console.log(ok ? '✓' : '✗', 'treść DOCX z własnego szablonu');
  } else { fail++; console.log('✗ brak DOCX z własnego szablonu'); }
  if (fail) { console.log(outText.split('\n').filter((l) => /renderer|Error|BŁĄD/.test(l)).slice(0, 30).join('\n')); }
  console.log(fail ? `\n${fail} błędów (zrzuty: ${shots})` : '\nTest e2e zakończony powodzeniem.');
  if (!process.env.SHZ_E2E_SHOTS && !fail) fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})();

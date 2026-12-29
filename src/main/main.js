'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, safeStorage, protocol, session, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const { Store } = require('./store');
const { Accounts } = require('./accounts');
const { createProvider, providerChain, ACCOUNT_IDS, MODES, DEFS, findClaude } = require('./ai/providers');
const cliTools = require('./ai/cli-tools');
const ollama = require('./ai/ollama');
const { polishAssessment, proposeConclusions, proposePlan, proposeProfile, analyzeDocument, findLeaks } = require('./ai/tasks');
const DOC = require('./documents');
const X = require('./text');
const PL = require('./planner');
const AS = require('./assessment');
const { parsePeopleFile, textToPeople } = require('./import');
const { renderDocx, renderHtml, renderBody, FONT_FALLBACK } = require('./render');
const IPR = require('./ipr');
const TPL = require('./templates');
const VAULT = require('./vault');
const TRANSFER = require('./transfer');
const { computeDeadlines } = require('./deadlines');
const { ROLES } = require('./workshops-default');
const { EXTRA } = require('./workshops-extra');
const registerOwn = require('./ipc-own');
const OWN = require('./own');
const registerKit = require('./ipc-kit');
const KIT = require('./kit');
const SKEL = require('./skeleton');
const AF = require('./agent-fields');
const { fillFields } = require('./ai/agent');
const compat = require('./compat');
const Groups = require('../renderer/groups');
const registerCleanup = require('./cleanup');

const APP_NAME = 'Sheherezada';
app.setName(APP_NAME);
app.commandLine.appendSwitch('lang', 'pl');
if (process.platform === 'win32') app.setAppUserModelId('pl.z0z6.sheherezada');

// Zmienne środowiskowe trybu deweloperskiego: SHZ_* (dawniej WTZ_*)
const env = (k) => process.env['SHZ_' + k] || process.env['WTZ_' + k] || '';

// Wersja portable (Windows): dane obok pliku .exe
const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
const dataDir = env('DATA_DIR') || (portableDir ? path.join(portableDir, `${APP_NAME} - dane`) : path.join(app.getPath('userData'), 'dane'));

// Przeniesienie danych z WTZ Helpera (poprzednia nazwa aplikacji): folder danych z ocenami, skanami i kluczem.
function migrateLegacyData() {
  if (env('DATA_DIR')) return;
  const target = path.join(dataDir, 'sheherezada-dane.json');
  if (fs.existsSync(target) || fs.existsSync(path.join(dataDir, 'wtzhelper-dane.json'))) return;
  const old = portableDir ? path.join(portableDir, 'WTZ Helper - dane') : path.join(app.getPath('appData'), 'WTZ Helper', 'dane');
  if (!fs.existsSync(path.join(old, 'wtzhelper-dane.json'))) return;
  try { fs.mkdirSync(dataDir, { recursive: true }); fs.cpSync(old, dataDir, { recursive: true, errorOnExist: false }); } catch (e) { console.error('Migracja danych WTZ Helpera:', e.message); }
}

if (!app.requestSingleInstanceLock()) app.quit();

// Interfejs ładowany z własnego protokołu app:// (WASM i workery lokalnego OCR działają jak na stronie www).
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
const RENDERER = path.join(__dirname, '..', 'renderer');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.gz': 'application/gzip' };
const scansDir = () => path.join(dataDir, 'skany');

function registerAppProtocol() {
  compat.handleProtocol(protocol, 'app', async (req) => {
    const u = new URL(req.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(RENDERER, rel));
    if (!file.startsWith(RENDERER)) return new Response('forbidden', { status: 403 });
    try {
      const buf = await fs.promises.readFile(file);
      return new Response(buf, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' } });
    } catch (_) { return new Response('not found', { status: 404 }); }
  });
}

// Okno aplikacji nie ma dostępu do internetu – tylko lokalne pliki. Skany dokumentów nie mogą wyjść z komputera;
// połączenia z AI wykonuje wyłącznie proces główny, po kontroli strażnika prywatności.
function lockDownNetwork() {
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => cb({ cancel: !/^(app|data|blob|devtools|file):/i.test(details.url) }));
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'clipboard-sanitized-write'));
}

let win = null;
let store, accounts;
let own = null; // własne szablony (ipc-own.js)
let pullAbort = null;

const secretsFile = () => path.join(dataDir, 'klucz.bin');
const uid = () => crypto.randomUUID();

function getApiKey() {
  try {
    const raw = fs.readFileSync(secretsFile());
    if (raw.slice(0, 4).toString() === 'b64:') return Buffer.from(raw.slice(4).toString(), 'base64').toString('utf8');
    return safeStorage.decryptString(raw);
  } catch (_) { return null; }
}

function setApiKey(key) {
  if (!key) { try { fs.unlinkSync(secretsFile()); } catch (_) { /* brak */ } return; }
  if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(secretsFile(), safeStorage.encryptString(key));
  else fs.writeFileSync(secretsFile(), 'b64:' + Buffer.from(key, 'utf8').toString('base64'));
}

function getProvider(id) { return createProvider(id || store.settings.ai.provider, store.settings, getApiKey); }

function setConnected(id, value) {
  const ai = store.settings.ai;
  const conn = ai.connected || {};
  const patch = { ai: { connected: { [id]: value } } };
  const currentOk = ai.provider === 'local' || (ai.provider === 'api' ? !!getApiKey() : ai.provider !== 'none' && !!conn[ai.provider]);
  if (value && ai.provider !== id && (ai.provider === 'none' || !currentOk)) patch.ai.provider = id;
  if (!value && ai.provider === id) patch.ai.provider = ACCOUNT_IDS.find((x) => x !== id && conn[x]) || 'none';
  store.updateSettings(patch);
}

function setDetectedPlan(id, plan) {
  const cur = (store.settings.ai.detected || {})[id] || {};
  if (cur.tier === plan.tier && cur.plan === plan.plan) return;
  store.updateSettings({ ai: { detected: { [id]: { tier: plan.tier, plan: plan.plan, at: new Date().toISOString() } } } });
}

// Łańcuch dostawców dla jednego zadania. Przed każdą wysyłką poza komputer strażnik prywatności
// sprawdza, czy w treści nie zostały dane osobowe któregokolwiek z uczestników.
function aiChain(persons) {
  const people = (Array.isArray(persons) ? persons : [persons]).filter(Boolean);
  const used = { label: null };
  return {
    used,
    async run(req) {
      let lastErr = null;
      for (const id of providerChain(store.settings.ai)) {
        const p = getProvider(id);
        if (!p.isLocal) {
          const text = `${req.system}\n${req.prompt}`;
          const leaks = [...new Set(people.flatMap((person) => findLeaks(text, person)))];
          if (leaks.length) throw new Error(`Strażnik prywatności zablokował wysyłkę: w tekście zostały dane osobowe (${leaks.join(', ')}). Usuń je z opisów lub notatek i spróbuj ponownie.`);
        }
        try {
          const r = await p.run(req);
          used.label = p.label;
          return r;
        } catch (e) {
          lastErr = e;
          if (e.code !== 'AI_LIMIT') throw e;
        }
      }
      throw lastErr || new Error('Nie wybrano sposobu pracy z AI.');
    }
  };
}

function localBase() { return (store.settings.ai.local && store.settings.ai.local.url) || ollama.DEFAULT_URL; }
function emit(channel, payload) { if (win && !win.isDestroyed()) win.webContents.send(channel, payload); }
function iconPath() { return path.join(__dirname, '..', 'assets', 'icon.png'); }

function createWindow() {
  const isMac = process.platform === 'darwin';
  win = new BrowserWindow({
    width: 1320, height: 880, minWidth: 1060, minHeight: 680, show: false,
    frame: isMac, titleBarStyle: isMac ? 'hiddenInset' : undefined,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#f5f5f7',
    icon: iconPath(),
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  win.setMenuBarVisibility(false);
  try { win.webContents.session.setSpellCheckerLanguages(['pl']); } catch (_) { /* brak słownika */ }
  win.loadURL('app://local/index.html');
  win.once('ready-to-show', () => win.show());
  if (env('SHOTS')) {
    win.webContents.on('console-message', (...a) => { const e = a[0]; console.log('[renderer]', e && e.message ? e.message : a.slice(1).join(' ')); });
    win.webContents.once('did-finish-load', () => devScreenshots(env('SHOTS')));
  }
  win.on('maximize', () => emit('window:state', { maximized: true }));
  win.on('unmaximize', () => emit('window:state', { maximized: false }));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// Tryb deweloperski: zrzuty ekranu (SHZ_SHOTS=katalog, SHZ_STEPS="nazwa=<JS>,…")
async function devScreenshots(dir) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  fs.mkdirSync(dir, { recursive: true });
  const steps = (env('STEPS') || 'start').split(',');
  await wait(1500);
  // pliki do testów wczytywania (nazwa → base64)
  if (env('TEST_DIR')) await win.webContents.executeJavaScript(`window.__testFiles=${JSON.stringify(Object.fromEntries(fs.readdirSync(env('TEST_DIR')).filter((f) => fs.statSync(path.join(env('TEST_DIR'), f)).isFile()).map((f) => [f, fs.readFileSync(path.join(env('TEST_DIR'), f)).toString('base64')])))}`);
  if (env('TEST_FILE')) await win.webContents.executeJavaScript(`window.__testB64=${JSON.stringify(fs.readFileSync(env('TEST_FILE')).toString('base64'))}`);
  for (const step of steps) {
    const i = step.indexOf('=');
    const name = i < 0 ? step : step.slice(0, i);
    const js = i < 0 ? '' : step.slice(i + 1);
    if (js) await win.webContents.executeJavaScript(decodeURIComponent(js)).catch((e) => console.error(e));
    await wait(Number(env('WAIT')) || 900);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, name + '.png'), img.toPNG());
  }
  app.quit();
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ─────────────────────────── dane pomocnicze ───────────────────────────

function must(kind, id) {
  const x = store.get(kind, id);
  if (!x) throw new Error({ plans: 'Nie znaleziono planu.', assessments: 'Nie znaleziono oceny.', participants: 'Nie znaleziono uczestnika.' }[kind]);
  return x;
}
const workshopOf = (id) => { const w = store.workshop(id); if (!w) throw new Error('Nie znaleziono pracowni – mogła zostać usunięta z profili.'); return w; };
// Widoczność dokumentów: po wybraniu roli psycholog, logopeda i każda pracownia widzą tylko swoje plany,
// oceny i wzory. Dokumenty bez roli (sprzed podziału na role) widzą wszyscy; widok kierownika (shell.allDocs) – wszystko.
function visibleTo(role) {
  const s = store.settings;
  if (!s.role || (s.shell && s.shell.allDocs)) return true;
  return !role || role === s.role;
}
// shared – dokument innej roli wczytany świadomie z pliku (transfer.js)
const sees = (doc, key) => !!doc.shared || visibleTo(doc[key]);
function mustSee(doc, key) {
  if (!sees(doc, key)) throw new Error('Ten dokument należy do innej roli. Zmień rolę albo włącz widok kierownika w Ustawieniach.');
  return doc;
}

// Grupa profilu – psycholog i logopeda: uczestnicy objęci ich wsparciem (gdy nikogo nie zaznaczono: wszyscy aktywni).
// Pracownia: osoby wybrane na miesiące z okresu from–to (bez okresu – na miesiąc roboczy), patrz renderer/groups.js.
const workMonth = () => Groups.workMonth(store.settings.shell, X.today());
function groupOf(workshopId, from, to) { return store.groupFor(workshopId, from || workMonth(), to || from).list; }

function planCtx(plan) {
  const workshop = workshopOf(plan.workshopId);
  const general = workshop.kind === 'specialist' ? null : store.general();
  const participants = plan.participantIds.map((id) => store.get('participants', id)).filter(Boolean);
  return { workshop, general: general && general.id !== workshop.id ? general : null, participants, settings: store.settings };
}

function assessCtx(a) {
  if (a.type === 'tpl' && !a.participantId) {
    const group = (a.groupIds || []).map((id) => store.get('participants', id)).filter(Boolean);
    return { workshops: store.workshops, marks: store.data.marks, settings: store.settings, person: { firstName: '', lastName: '', gender: 'm' }, group, saved: store.list('assessments').filter((x) => x.type === 'tpl') };
  }
  const person = must('participants', a.participantId);
  return { workshops: store.workshops, marks: store.data.marks, settings: store.settings, person, group: [] };
}

function planListItem(pl) {
  const w = store.workshop(pl.workshopId);
  return { id: pl.id, type: pl.type, from: pl.from, to: pl.to, theme: pl.theme, workshop: w ? w.name : '(usunięta pracownia)', workshopId: pl.workshopId, days: pl.days.length, updatedAt: pl.updatedAt, shared: !!pl.shared };
}

function assessListItem(a) {
  const p = store.get('participants', a.participantId);
  const w = store.workshop(a.role);
  const all = a.type === 'tpl' && TPL.def(a.templateId) && TPL.def(a.templateId).scope === 'all';
  const name = all ? 'Warsztat – wszystkie pracownie' : ['tpl', 'own'].includes(a.type) && !a.participantId ? `Grupa – ${w ? w.short || w.name : 'warsztat'}` : p ? X.fullName(p) : '(usunięty uczestnik)';
  return { id: a.id, type: a.type, ownName: a.type === 'own' ? ((own.template(a) || {}).name || '(usunięty szablon)') : undefined, templateId: a.templateId || '', from: a.from, to: a.to, date: a.date, participantId: a.participantId, role: a.role || '', scope: a.scope || '', name, updatedAt: a.updatedAt, shared: !!a.shared };
}

// Wspólne wykończenie modelu: zmiany terapeuty w szablonie (zestaw dokumentów) i jednolity szkielet wizualny.
const docRole = (doc) => doc.workshopId || doc.role || store.settings.role || '';
function finish(model, doc, custom) {
  const id = KIT.itemIdOf(doc); const role = docRole(doc);
  const c = custom !== undefined ? custom : KIT.kitOf(store.settings, role).custom[id];
  const item = KIT.catalog(role).find((x) => x.id === id);
  const council = doc.type === 'complex' || doc.scope === 'all' || doc.templateId === 'plany-roczne';
  return SKEL.applyModel(KIT.applyCustom(model, c, store.settings.template.justify ? 'both' : 'left'), SKEL.skeletonFor(store.settings, store.workshops, role, { council, title: (c && c.title) || (item && item.title) || '' }));
}
// Model i tytuł dokumentu oceny albo modyfikacji IPR.
function assessDoc(a, custom, person) {
  const c = person ? { workshops: store.workshops, marks: store.data.marks, settings: store.settings, person, group: [] } : assessCtx(a);
  const r = assessBase(a, c);
  return { ...r, model: finish(r.model, a, custom) };
}
function assessBase(a, c) {
  if (a.type === 'iprmod') return { model: IPR.buildIprModModel(a, c), title: IPR.iprModTitle(a, c.person) };
  if (a.type === 'tpl') return { model: TPL.buildTemplateModel(a, c), title: TPL.templateTitle(a, c.person, c.workshops) };
  return { model: AS.buildAssessmentModel(a, c), title: AS.assessmentTitle(a, c.person) };
}

async function htmlToPdf(html, footer, header) {
  const tmp = path.join(app.getPath('temp'), `sheherezada-${crypto.randomUUID()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    return await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, ...(footer || header ? { displayHeaderFooter: true, headerTemplate: header || '<span></span>', footerTemplate: footer || '<span></span>' } : {}) });
  } finally {
    w.destroy();
    try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
  }
}

async function exportFile(base, format, make) {
  const ext = ['pdf', 'txt'].includes(format) ? format : 'docx';
  const [title, type] = { pdf: ['Zapisz jako PDF', 'Dokument PDF'], txt: ['Zapisz jako plik tekstowy', 'Plik tekstowy'], docx: ['Zapisz jako dokument Word', 'Dokument Word'] }[ext];
  let target;
  if (env('EXPORT_DIR')) {
    fs.mkdirSync(env('EXPORT_DIR'), { recursive: true });
    target = path.join(env('EXPORT_DIR'), `${base}.${ext}`);
  } else {
    const last = store.data.lastExportDir;
    const dir = last && fs.existsSync(last) ? last : app.getPath('documents');
    const save = await dialog.showSaveDialog(win, {
      title,
      defaultPath: path.join(dir, `${base}.${ext}`),
      filters: [{ name: type, extensions: [ext] }]
    });
    if (save.canceled || !save.filePath) return null;
    target = save.filePath;
    store.data.lastExportDir = path.dirname(target);
    store.save();
  }
  const buffer = await make();
  try { fs.writeFileSync(target, buffer); } catch (e) {
    if (e.code === 'EBUSY' || e.code === 'EPERM') throw new Error('Nie można zapisać pliku – zamknij go w innym programie i spróbuj ponownie.');
    throw e;
  }
  return { path: target };
}

const modelBuffer = (model, format, title) => (format === 'pdf' ? htmlToPdf(renderHtml(model, { title }), model.format.skeleton && SKEL.footerHtml(model.format.skeleton)) : renderDocx(model, { title, author: store.settings.profile.name }));
const exportModel = (model, base, format, title) => exportFile(base, format, () => modelBuffer(model, format, title));

const preview = (model) => ({ html: renderBody(model), format: model.format, fontCss: FONT_FALLBACK[model.format.font] || 'serif' });

function planModel(plan, custom) {
  const c = planCtx(plan);
  PL.syncLinked(plan);
  return finish(PL.buildPlanModel(plan, { ...c, participants: store.list('participants'), scale: store.settings.scale }), plan, custom);
}

// ─────────────────────────── IPC ───────────────────────────

// ───────────── zaszyfrowany plik z danymi (przeniesienie na inny komputer) ─────────────
// Plik .shz: Argon2id + AES-256-GCM (vault.js). Zawiera wszystkie dane i skany dokumentów, bez ustawień AI i kluczy.
// Odszyfrowane dane zostają w procesie głównym (do okna trafia tylko podsumowanie) i znikają po wczytaniu lub anulowaniu.
const vaultPending = new Map();

function readScans() {
  const out = {};
  const root = scansDir();
  if (!fs.existsSync(root)) return out;
  for (const pid of fs.readdirSync(root)) {
    const dir = path.join(root, pid);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) {
      const file = path.join(dir, f);
      if (fs.statSync(file).isFile()) out[`${pid}/${f}`] = fs.readFileSync(file).toString('base64');
    }
  }
  return out;
}
function writeScans(scans) {
  let n = 0;
  for (const [rel, b64] of Object.entries(scans || {})) {
    const [pid, f] = rel.split('/');
    if (!pid || !f || path.basename(pid) !== pid || path.basename(f) !== f || pid.startsWith('.') || f.startsWith('.')) continue;
    const dir = path.join(scansDir(), pid);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, f), Buffer.from(String(b64), 'base64'));
    n++;
  }
  return n;
}
function vaultSummary(p) {
  const d = p.data || {};
  const len = (k) => (Array.isArray(d[k]) ? d[k].length : 0);
  return { created: p.created || '', app: p.app || '', participants: len('participants'), plans: len('plans'), assessments: len('assessments'), marks: len('marks'), workshops: len('workshops'), templates: len('templates'), scans: Object.keys(p.scans || {}).length, role: (d.settings && d.settings.role) || '' };
}

function registerVaultIpc() {
  handle('vault:strength', (pw) => VAULT.passwordStrength(pw));
  handle('vault:generate', () => VAULT.generatePassword());
  handle('vault:export', async (password) => {
    const st = VAULT.passwordStrength(password);
    if (!st.ok) throw new Error(st.reason);
    const name = `Sheherezada-dane-${X.today()}.shz`;
    let target;
    if (env('EXPORT_DIR')) { fs.mkdirSync(env('EXPORT_DIR'), { recursive: true }); target = path.join(env('EXPORT_DIR'), name); } else {
      const save = await dialog.showSaveDialog(win, { title: 'Zapisz zaszyfrowany plik z danymi', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'Zaszyfrowane dane Sheherezady', extensions: ['shz'] }] });
      if (save.canceled || !save.filePath) return null;
      target = save.filePath;
    }
    const payload = { app: app.getVersion(), dataVersion: require('./store').DATA_VERSION, created: new Date().toISOString(), data: store.snapshot(), scans: readScans(), templates: own.readFiles() };
    const buf = await VAULT.seal(payload, password);
    const tmp = target + '.tmp';
    fs.writeFileSync(tmp, buf, { mode: 0o600 });
    fs.renameSync(tmp, target);
    return { path: target, name: path.basename(target), size: buf.length, ...vaultSummary(payload) };
  });
  handle('vault:pick', async () => {
    let file = env('VAULT_FILE');
    if (!file) {
      const r = await dialog.showOpenDialog(win, { title: 'Wczytaj zaszyfrowany plik z danymi', filters: [{ name: 'Zaszyfrowane dane Sheherezady', extensions: ['shz'] }], properties: ['openFile'] });
      if (r.canceled || !r.filePaths.length) return null;
      file = r.filePaths[0];
    }
    const size = fs.statSync(file).size;
    if (size > 2 * 1024 * 1024 * 1024) throw new Error('Plik jest za duży.');
    const buf = fs.readFileSync(file);
    VAULT.inspect(buf);
    const token = crypto.randomBytes(16).toString('hex');
    vaultPending.set(token, { buf, payload: null });
    return { token, name: path.basename(file), size };
  });
  handle('vault:open', async (token, password) => {
    const v = vaultPending.get(token);
    if (!v) throw new Error('Wybierz plik ponownie.');
    v.payload = await VAULT.unseal(v.buf, password);
    if ((v.payload.dataVersion || 1) > require('./store').DATA_VERSION) throw new Error('Dane pochodzą z nowszej wersji Sheherezady – zaktualizuj aplikację.');
    return { ...vaultSummary(v.payload), ...TRANSFER.contents(v.payload, store) };
  });
  // mode: 'select' – wybrane dane i osoby (sel), 'replace' – odtworzenie całego pliku, 'merge' – dołączenie całości
  handle('vault:apply', (token, mode, sel) => {
    const v = vaultPending.get(token);
    if (!v || !v.payload) throw new Error('Najpierw odszyfruj plik.');
    if (!['select', 'replace', 'merge'].includes(mode)) throw new Error('Wybierz sposób wczytania.');
    // kopia obecnych danych na wypadek pomyłki (w folderze danych, obok pliku danych)
    const backup = path.join(dataDir, `sheherezada-dane.przed-wczytaniem-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(backup, JSON.stringify(store.data), { mode: 0o600 });
    if (mode === 'select') {
      const r = TRANSFER.apply(v.payload, store, sel || {});
      writeScans(r.scans); own.writeFiles(r.files); vaultPending.delete(token);
      return { ...r.counts, backup: path.basename(backup) };
    }
    const counts = store.importData(v.payload.data, mode);
    counts.scans = writeScans(v.payload.scans);
    own.writeFiles(v.payload.templates);
    vaultPending.delete(token);
    return { ...counts, backup: path.basename(backup) };
  });
  handle('vault:cancel', (token) => { vaultPending.delete(token); return true; });
}

// Do pseudonimizacji: wszyscy uczestnicy, terapeuci i prowadzący.
const others = () => [...store.list('participants'), { name: store.settings.profile.name }, ...store.workshops.map((w) => ({ name: w.instructor }))];

// Zapis dokumentu w karcie uczestnika (nowego albo istniejącego) + uzupełnienie danych. Bez overwrite – tylko puste pola.
function attachDocument({ participantId, personal, disability, doc, scans, overwrite }) {
  let p = participantId ? must('participants', participantId) : null;
  if (!p) {
    if (!personal || !personal.firstName || !personal.lastName) throw new Error('Uzupełnij imię i nazwisko uczestnika.');
    p = { id: uid(), firstName: '', lastName: '', gender: 'm', birthDate: '', pesel: '', address: '', refStyle: 'imie', workshopId: personal.workshopId || '', admission: '', iprGoals: [], notes: '', active: true };
  }
  for (const k of ['firstName', 'lastName', 'gender', 'birthDate', 'pesel', 'address']) {
    const v = personal && String(personal[k] || '').trim();
    if (v && (overwrite || !p[k] || !participantId)) p[k] = v;
  }
  if (personal && personal.workshopId && (overwrite || !p.workshopId)) p.workshopId = personal.workshopId;
  if (disability) {
    const cur = p.disability || DOC.emptyDisability();
    const d = { ...cur };
    for (const k of ['degree', 'number', 'issued', 'validUntil', 'therapy', 'notes']) if (disability[k] && (overwrite || !cur[k])) d[k] = disability[k];
    if ((disability.codes || []).length && (overwrite || !(cur.codes || []).length)) d.codes = disability.codes;
    p.disability = d;
    if (!(p.adaptations || []).length) p.adaptations = DOC.localAdaptations(d);
  }
  const docId = uid();
  const files = [];
  if (Array.isArray(scans) && scans.length) {
    const dir = path.join(scansDir(), path.basename(p.id));
    fs.mkdirSync(dir, { recursive: true });
    scans.forEach((b64, i) => { const f = `${docId}-${i + 1}.jpg`; fs.writeFileSync(path.join(dir, f), Buffer.from(String(b64), 'base64')); files.push(f); });
  }
  p.documents = p.documents || [];
  if (doc) p.documents.unshift({ id: docId, type: doc.type, name: doc.name || DOC.DOC_TYPES[doc.type], date: doc.date || '', addedAt: new Date().toISOString(), text: doc.text || '', anonText: doc.anonText != null ? doc.anonText : DOC.pseudonymize(doc.text || '', p, others()).text, scans: files, analysis: null });
  store.put('participants', p);
  return { participant: p, docId };
}

// ───────────── tworzenie i odświeżanie dokumentów (pojedynczo i w komplecie) ─────────────
// save = false – tylko przykład do podglądu szablonu, nic się nie zapisuje
function createPlan({ type, workshopId, date, theme, participantIds }, save = true) {
  const workshop = workshopOf(workshopId);
  const general = workshop.kind === 'specialist' ? null : store.general();
  const participants = Array.isArray(participantIds) ? participantIds.map((id) => store.get('participants', id)).filter(Boolean) : groupOf(workshopId, date, type === 'year' ? KIT.periodOf({ type: 'plan', plan: 'year' }, date).to : date);
  const plan = PL.generatePlan({ id: uid(), type, start: date, workshop, general: general && general.id !== workshop.id ? general : null, participants, marks: store.data.marks, settings: store.settings, seed: Math.floor(Math.random() * 1e9), theme });
  return save ? store.put('plans', plan) : plan;
}
function createAssessment({ type, participantId, participant: sample, date, role, scope, templateId, from, to }, save = true) {
  const put = (x) => (save ? store.put('assessments', x) : Object.assign(x, { _sample: sample }));
  if (type === 'own') return put(own.create({ templateId, participantId, date, from, to, role }));
  if (type === 'tpl') {
    const d = TPL.def(templateId);
    if (!d) throw new Error('Nieznany wzór dokumentu.');
    let r = role || store.settings.role;
    if (d.roles && !d.roles.includes(r)) r = d.roles[0];
    const participant = d.scope === 'participant' ? sample || must('participants', participantId) : null;
    const per = TPL.periodFor(d.period, date || X.today());
    const group = d.scope === 'group' ? groupOf(r, per.from, per.to) : [];
    return put(TPL.newTemplateDoc(uid(), { templateId, participant, date: date || X.today(), role: r, group, workshops: store.workshops, marks: store.data.marks, settings: store.settings }));
  }
  const participant = sample || must('participants', participantId);
  if (type === 'iprmod') {
    const m = IPR.newIprMod(uid(), { participant, date: date || X.today(), workshops: store.workshops, marks: store.data.marks, settings: store.settings });
    const last = store.list('assessments').filter((x) => x.participantId === participant.id && ['half', 'year', 'complex'].includes(x.type)).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0];
    if (last) m.basis = `${{ half: 'półroczna ocena indywidualnych efektów rehabilitacji', year: 'okresowa ocena realizacji IPR', complex: 'kompleksowa ocena realizacji IPR' }[last.type]} z dnia ${X.fmtDate(last.date)}`;
    return put(m);
  }
  const a = AS.newAssessment(uid(), { type, participant, date: date || X.today(), workshops: store.workshops, role: role || store.settings.role, scope });
  AS.refreshAuto(a, sample ? { workshops: store.workshops, marks: store.data.marks, settings: store.settings, person: sample, group: [] } : assessCtx(a));
  return put(a);
}
function refreshDoc(a, all) {
  if (a.type === 'own') own.refresh(a);
  else if (a.type === 'tpl') TPL.refreshTemplate(a, assessCtx(a), !!all);
  else if (a.type !== 'iprmod') AS.refreshAuto(a, assessCtx(a));
  return store.put('assessments', a);
}
function registerKitIpc() {
  registerKit({
    handle, store, groupOf, workMonth, createPlan, createAssessment, refreshDoc, emit, previewModel: preview,
    modelOf: (doc, { custom }) => (doc.months || doc.weeks ? { model: planModel(doc, custom) } : assessDoc(doc, custom, doc.participantId ? doc._sample : null)),
    renderDoc: async (kind, doc, format) => {
      if (kind === 'plans') { const title = PL.planTitle(doc, store.workshop(doc.workshopId)); return { name: title, buffer: await modelBuffer(planModel(doc), format, title) }; }
      if (doc.type === 'own') return own.render(doc, format);
      const { model, title } = assessDoc(doc); return { name: title, buffer: await modelBuffer(model, format, title) };
    },
    pickFolder: async () => {
      if (env('EXPORT_DIR')) return env('EXPORT_DIR');
      const last = store.data.lastExportDir;
      const r = await dialog.showOpenDialog(win, { title: 'Gdzie zapisać komplet dokumentów?', buttonLabel: 'Zapisz tutaj', defaultPath: last && fs.existsSync(last) ? last : app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null;
      store.data.lastExportDir = r.filePaths[0]; store.save();
      return r.filePaths[0];
    }
  });
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
  });
}

function registerIpc() {
  own = registerOwn({ handle, store, uid, dataDir, visibleTo, groupOf, exportFile, htmlToPdf, attachDocument, aiChain, others });
  registerKitIpc();
  registerCleanup({ handle, store, visibleTo, dataDir, scansDir, planItem: planListItem, assessItem: assessListItem, nameOf: X.fullName });

  handle('app:info', () => ({ ownSources: OWN.SOURCES.map(({ id, group, label }) => ({ id, group, label })), name: APP_NAME, version: app.getVersion(), platform: process.platform, legacy: compat.legacy, dataDir, portable: !!portableDir,
    roles: ROLES, templates: EXTRA.map((w) => ({ id: w.id, name: w.name })), engagement: AS.ENGAGEMENT, cooperation: AS.COOPERATION, dzialy: AS.DZIALY, zat: AS.ZAT,
    decisions: IPR.DECISIONS, prognoses: IPR.PROGNOSES, forms: IPR.FORMS,
    templates: TPL.TEMPLATES.map((d) => ({ ...d, sections: TPL.schema(d.id) })),
    coverPhoto: fs.existsSync(path.join(RENDERER, 'assets', 'okladka.jpg')), refStyles: Object.entries(X.REF_STYLES).map(([value, v]) => ({ value, label: v.label })), iprStatus: AS.IPR_STATUS, today: X.today(), codes: DOC.CODES, docTypes: DOC.DOC_TYPES, adapt: DOC.ADAPT, degreeAdapt: DOC.DEGREE_ADAPT }));

  handle('window:control', (action) => {
    if (!win) return false;
    if (action === 'close') { win.close(); return false; }
    if (action === 'minimize') { win.minimize(); return win.isMaximized(); }
    if (action === 'maximize') { const target = !win.isMaximized(); if (target) win.maximize(); else win.unmaximize(); return target; }
    return win.isMaximized();
  });

  handle('settings:get', () => ({ settings: store.settings, hasApiKey: !!getApiKey(), claudePath: findClaude(store.settings.ai.claudePath) }));
  handle('settings:set', (patch) => {
    const s = store.updateSettings(patch);
    if (patch && patch.ui) applyNativeTheme();
    return s;
  });
  handle('settings:resetPart', (key) => {
    const D = require('./store');
    const map = { scale: D.SCALE, phrases: D.PHRASES, stances: D.STANCES, schedule: D.SCHEDULE, themes: D.THEMES };
    if (!map[key]) throw new Error('Nieznana część ustawień.');
    store.data.settings[key] = JSON.parse(JSON.stringify(map[key]));
    store.save();
    return store.settings;
  });
  handle('apikey:set', (key) => { setApiKey((key || '').trim()); return !!getApiKey(); });

  // ── AI: sposób pracy ──
  handle('ai:mode', (mode) => {
    if (!MODES.includes(mode)) throw new Error('Nieznany sposób pracy z AI.');
    return store.updateSettings({ ai: { provider: mode } });
  });
  handle('ai:test', async (id) => {
    const target = id || store.settings.ai.provider;
    const r = await getProvider(target).test();
    if (ACCOUNT_IDS.includes(target) && !(store.settings.ai.connected || {})[target]) setConnected(target, true);
    return r;
  });

  // ── konta AI ──
  const accId = (id) => { if (!ACCOUNT_IDS.includes(id)) throw new Error('Nieznane konto AI.'); return id; };
  handle('account:status', (id) => accounts.status(accId(id)));
  handle('account:install', (id) => accounts.install(accId(id)));
  handle('account:login', (id, mode) => accounts.startLogin(accId(id), mode));
  handle('account:code', (id, code) => accounts.submitCode(accId(id), code));
  handle('account:cancel', (id) => { accounts.cancelLogin(accId(id)); return true; });
  handle('account:logout', (id) => accounts.logout(accId(id)));
  handle('account:plan', (id, value) => {
    accId(id);
    if (!['auto', 'free', 'paid'].includes(value)) throw new Error('Nieznany plan.');
    store.updateSettings({ ai: { plans: { [id]: value } } });
    return accounts.status(id);
  });
  handle('account:browse', async (id) => {
    accId(id);
    const r = await dialog.showOpenDialog(win, { title: `Wskaż program ${DEFS[id].program}`, properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    store.updateSettings({ ai: { paths: { [id]: r.filePaths[0] } } });
    return accounts.status(id);
  });

  // ── lokalny model (Ollama) ──
  handle('local:status', () => ollama.status(localBase(), (store.settings.ai.paths || {}).local));
  handle('local:start', async () => { await ollama.start(localBase(), (store.settings.ai.paths || {}).local); return ollama.status(localBase()); });
  handle('local:install', async () => {
    const r = await ollama.install((text) => emit('local:log', text));
    if (!r.terminal) cliTools.refreshPath();
    return { ...r, status: await ollama.status(localBase()) };
  });
  handle('local:pull', async (model) => {
    const name = String(model || '').trim();
    if (!name) throw new Error('Podaj nazwę modelu.');
    if (ollama.isCloudModel(name)) throw new Error('To model chmurowy Ollama – aplikacja korzysta tylko z modeli działających na tym komputerze.');
    if (pullAbort) throw new Error('Trwa już pobieranie modelu.');
    pullAbort = new AbortController();
    try { await ollama.pull(localBase(), name, (p) => emit('local:pull', { model: name, ...p }), pullAbort.signal); } finally { pullAbort = null; }
    const st = await ollama.status(localBase());
    const ai = store.settings.ai;
    if (!ai.local.model || !st.models.some((m) => m.name === ai.local.model)) store.updateSettings({ ai: { local: { model: name } } });
    return st;
  });
  handle('local:cancelPull', () => { if (pullAbort) pullAbort.abort(); return true; });
  handle('local:browse', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Wskaż program Ollama', properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    store.updateSettings({ ai: { paths: { local: r.filePaths[0] } } });
    return ollama.status(localBase(), r.filePaths[0]);
  });

  // ── pracownie (profile) ──
  handle('workshops:get', () => store.workshops);
  handle('workshops:set', (list) => {
    if (!Array.isArray(list)) throw new Error('Nieprawidłowe dane pracowni.');
    return store.setWorkshops(list);
  });
  handle('workshops:reset', () => store.resetWorkshops());
  handle('workshops:resetOne', (id) => store.resetWorkshop(id));
  handle('workshops:addTemplate', (id) => {
    const t = EXTRA.find((w) => w.id === id);
    if (!t) throw new Error('Nie znaleziono szablonu.');
    const list = store.workshops;
    if (list.some((w) => w.id === t.id)) throw new Error(`Profil „${t.name}” już jest na liście.`);
    list.push({ ...JSON.parse(JSON.stringify(t)), kind: 'workshop' });
    return store.setWorkshops(list);
  });
  handle('workshops:export', async (ids) => {
    const list = store.workshops.filter((w) => !ids || ids.includes(w.id));
    const name = list.length === 1 ? `Profil - ${X.safeFile(list[0].name)}.json` : 'Profile Sheherezady.json';
    const save = await dialog.showSaveDialog(win, { title: 'Zapisz profile pracowni', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'Profile pracowni', extensions: ['json'] }] });
    if (save.canceled || !save.filePath) return null;
    fs.writeFileSync(save.filePath, JSON.stringify({ sheherezada: 'profile', wtzhelper: 'pracownie', version: 1, workshops: list }, null, 2), 'utf8');
    return { path: save.filePath };
  });
  handle('workshops:import', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Wczytaj profile pracowni', filters: [{ name: 'Profile pracowni', extensions: ['json'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    let j;
    try { j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch (_) { throw new Error('Plik nie jest poprawnym plikiem profili pracowni (JSON).'); }
    const incoming = Array.isArray(j) ? j : j.workshops;
    if (!Array.isArray(incoming) || !incoming.every((w) => w && w.name && Array.isArray(w.areas) && Array.isArray(w.activities))) throw new Error('W pliku nie ma profili pracowni.');
    const list = store.workshops;
    let added = 0, replaced = 0;
    for (const w of incoming) {
      const i = list.findIndex((x) => x.id === w.id);
      if (i >= 0) { list[i] = w; replaced++; } else { list.push(w); added++; }
    }
    store.setWorkshops(list);
    return { added, replaced, workshops: list };
  });

  // ── uczestnicy ──
  handle('participants:list', () => store.list('participants'));
  handle('participants:save', (p) => {
    if (!p || !p.id) throw new Error('Nieprawidłowe dane uczestnika.');
    return store.put('participants', p);
  });
  handle('participants:remove', (id) => {
    store.remove('participants', id);
    try { fs.rmSync(path.join(scansDir(), path.basename(id)), { recursive: true, force: true }); } catch (_) { /* brak */ }
    return true;
  });
  // grupa miesiąca: kto jest pod opieką pracowni w danym miesiącu
  handle('groups:get', () => store.data.groups || {});
  handle('groups:set', (workshopId, month, ids) => { if (!visibleTo(workshopId)) throw new Error('Możesz wybrać grupę tylko dla swojej pracowni.'); return store.setMonthGroup(workshopId, month, ids); });
  handle('participants:importFile', async (workshopId) => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Wybierz plik z listą uczestników',
      filters: [{ name: 'Dane osób', extensions: ['xlsx', 'csv', 'txt', 'tsv', 'xml', 'xls', 'html', 'htm'] }, { name: 'Wszystkie pliki', extensions: ['*'] }],
      properties: ['openFile']
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const people = await parsePeopleFile(fs.readFileSync(r.filePaths[0]));
    return { ...store.mergeParticipants(people, { workshopId }), file: path.basename(r.filePaths[0]) };
  });
  handle('participants:importText', (text, workshopId) => {
    if (!String(text || '').trim()) throw new Error('Wklej najpierw skopiowaną tabelę.');
    const people = textToPeople(String(text));
    if (!people.length) throw new Error('We wklejonym tekście nie znalazłem żadnej osoby z imieniem i nazwiskiem.');
    return store.mergeParticipants(people, { workshopId });
  });

  // ── oceny cząstkowe ──
  handle('marks:get', (q) => store.marksFor(q || {}));
  handle('marks:set', (entries) => {
    if (!Array.isArray(entries)) throw new Error('Nieprawidłowe oceny.');
    return store.setMarks(entries, uid);
  });

  // ── plany pracy ──
  handle('plans:list', () => store.list('plans').filter((p) => sees(p, 'workshopId')).map(planListItem));
  handle('plans:get', (id) => mustSee(must('plans', id), 'workshopId'));
  handle('plans:group', (workshopId) => groupOf(workshopId).map((p) => p.id));
  handle('plans:create', (o) => createPlan(o));
  // refresh = zmieniono zajęcia w blokach: odśwież pracę indywidualną (najsłabsza umiejętność każdego uczestnika)
  handle('plans:save', (plan, refresh) => {
    if (!plan || !plan.id) throw new Error('Nieprawidłowe dane planu.');
    if (refresh) {
      const ctx = PL.makeCtx({ ...planCtx(plan), marks: store.data.marks, until: plan.to });
      for (const d of plan.days) for (const b of d.blocks) if (b.kind === 'activity') b.individual = PL.individualFor(ctx, b.skills || [], b.title);
    }
    PL.syncLinked(plan);
    return store.put('plans', plan);
  });
  // date = tylko ten dzień; bez daty = cały plan (zachowuje tematy i uwagi)
  handle('plans:regenerate', (id, date) => {
    const plan = must('plans', id);
    const c = planCtx(plan);
    const ctx = PL.makeCtx({ ...c, marks: store.data.marks, until: plan.to });
    const seed = Math.floor(Math.random() * 1e9);
    if (plan.type === 'year') return store.put('plans', PL.regenerateYear(plan, ctx, seed, date || null));
    if (date) PL.regenerateDay(plan, date, ctx, seed);
    else { PL.fillDays(plan, plan.days.map((d) => d.date), ctx, seed); plan.goals = PL.autoGoals(plan, ctx); }
    return store.put('plans', plan);
  });
  handle('plans:duplicate', (id) => {
    const copy = JSON.parse(JSON.stringify(must('plans', id)));
    copy.id = uid(); copy.createdAt = null;
    return store.put('plans', copy);
  });
  handle('plans:remove', (id) => { store.remove('plans', id); return true; });
  handle('plans:validate', (id) => { const plan = must('plans', id); const c = planCtx(plan); return PL.validatePlan(plan, c.workshop, c.general); });
  handle('plans:preview', (id) => preview(planModel(must('plans', id))));
  handle('plans:export', (id, format) => {
    const plan = must('plans', id);
    const title = PL.planTitle(plan, store.workshop(plan.workshopId));
    return exportModel(planModel(plan), X.safeFile(title), format, title);
  });

  // ── oceny okresowe i kompleksowe ──
  handle('assessments:list', () => store.list('assessments').filter((a) => sees(a, 'role')).map(assessListItem));
  handle('assessments:get', (id) => mustSee(must('assessments', id), 'role'));
  handle('assessments:create', (o) => createAssessment(o));
  handle('assessments:save', (a, refresh) => {
    if (!a || !a.id) throw new Error('Nieprawidłowe dane oceny.');
    return refresh ? refreshDoc(a, refresh === 'all') : store.put('assessments', a);
  });
  handle('assessments:stats', (id) => { const a = must('assessments', id); if (a.type === 'tpl' || a.type === 'own') return null; return a.type === 'iprmod' ? IPR.statsFor(a, assessCtx(a)) : AS.computeStats(a, assessCtx(a)); });
  // modyfikacja IPR: nowe propozycje celów i przeniesienie do karty uczestnika
  handle('iprmod:propose', (id) => {
    const m = must('assessments', id);
    const c = assessCtx(m);
    const fresh = IPR.proposeGoals(m, c, IPR.statsFor(m, c));
    m.goals.push(...fresh);
    store.put('assessments', m);
    return { iprmod: m, added: fresh.length };
  });
  handle('iprmod:apply', (id) => {
    const m = must('assessments', id);
    const p = IPR.applyIprMod(m, must('participants', m.participantId));
    m.appliedAt = new Date().toISOString();
    store.put('assessments', m);
    return store.put('participants', p);
  });
  handle('deadlines:get', () => computeDeadlines(store.list('participants'), store.list('assessments'), X.today()));
  handle('assessments:duplicate', (id) => {
    const copy = JSON.parse(JSON.stringify(must('assessments', id)));
    copy.id = uid(); copy.createdAt = null;
    return store.put('assessments', copy);
  });
  handle('assessments:remove', (id) => { store.remove('assessments', id); return true; });
  handle('assessments:preview', (id) => { const a = must('assessments', id); return a.type === 'own' ? own.preview(a) : preview(assessDoc(a).model); });
  handle('assessments:export', (id, format) => {
    if (must('assessments', id).type === 'own') return own.export(must('assessments', id), format);
    const { model, title } = assessDoc(must('assessments', id));
    return exportModel(model, X.safeFile(title), format, title);
  });

  // ── AI ──
  handle('ai:polishAssessment', async (id) => {
    const a = must('assessments', id);
    const c = assessCtx(a);
    const items = AS.workshopsOf(a, store.workshops).flatMap((w) => w.areas).filter((ar) => a.sections[ar.id] && String(a.sections[ar.id].text || '').trim()).map((ar) => ({ id: ar.id, name: ar.name, text: a.sections[ar.id].text }));
    const chain = aiChain(c.person);
    const out = await polishAssessment(chain, { items, person: c.person, refName: X.refName(c.person), type: a.type, notes: a.notes });
    return { items: out, provider: chain.used.label };
  });
  handle('ai:conclusions', async (id) => {
    const a = must('assessments', id);
    const c = assessCtx(a);
    const sections = AS.workshopsOf(a, store.workshops).flatMap((w) => w.areas.map((ar) => ({ name: `${w.general ? 'Obszary ogólne' : w.name} – ${ar.name}`, text: (a.sections[ar.id] || {}).text || '' }))).filter((s) => String(s.text).trim());
    const ipr = (c.person.iprGoals || []).filter((g) => g.text).map((g) => ({ text: g.text, status: ((AS.IPR_STATUS.find((x) => x.value === (a.ipr[g.id] || {}).status)) || {}).label }));
    const stance = a.type === 'complex' && a.stance ? ((store.settings.stances.find((s) => s.id === a.stance.option) || {}).label || '') : '';
    const chain = aiChain(c.person);
    const r = await proposeConclusions(chain, { sections, person: c.person, refName: X.refName(c.person), type: a.type, ipr, stance, notes: a.notes, disability: DOC.describeDisability(c.person.disability) });
    return { ...r, provider: chain.used.label };
  });
  // Agent wypełnia pola dokumentu (własny wzór, wzór warsztatu, modyfikacja IPR, plan roczny) – z faktów z programu.
  // Zwraca propozycję; do dokumentu trafia dopiero to, co użytkownik przyjmie (ai:fillAccept).
  const fillDoc = (kind, id) => { const doc = mustSee(must(kind, id), kind === 'plans' ? 'workshopId' : 'role'); return { doc, role: doc.workshopId || doc.role || store.settings.role }; };
  handle('ai:fill', async (kind, id) => {
    const { doc, role } = fillDoc(kind, id); const template = doc.type === 'own' ? own.template(doc) : null;
    if (doc.type === 'own' && !template) throw new Error('Wzór tego dokumentu został usunięty.');
    const person = doc.participantId ? must('participants', doc.participantId) : null;
    const group = (doc.participantIds || doc.groupIds || []).map((x) => store.get('participants', x)).filter(Boolean);
    const previous = doc.type === 'own' ? store.list('assessments').filter((x) => x.type === 'own' && x.id !== doc.id && x.templateId === doc.templateId && (x.participantId || null) === (doc.participantId || null)).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0] : null;
    const title = kind === 'plans' ? 'Roczny plan pracy' : doc.type === 'own' ? template.name : doc.type === 'tpl' ? TPL.def(doc.templateId).title : 'Modyfikacja indywidualnego programu rehabilitacji';
    const chain = aiChain(store.list('participants'));
    const items = await fillFields(chain, { title, scope: person ? 'participant' : 'group', own: doc.type === 'own', fields: AF.collect(doc, { template, previous }), facts: AF.facts(doc, { person, group, settings: store.settings, workshops: store.workshops, marks: store.data.marks, role }), person, refName: person ? X.refName(person) : '' });
    return { items, provider: chain.used.label };
  });
  handle('ai:fillAccept', (kind, id, items) => { const { doc } = fillDoc(kind, id); if (!AF.accept(doc, items)) throw new Error('Nie zaznaczono żadnej treści.'); return store.put(kind, doc); });
  handle('ai:plan', async (id) => {
    const plan = must('plans', id);
    const c = planCtx(plan);
    const ctx = PL.makeCtx({ ...c, marks: store.data.marks, until: plan.to });
    const needs = PL.allSkills(c.workshop).map((s) => s).sort((x, y) => (ctx.need.get(y.id) || 3) - (ctx.need.get(x.id) || 3)).slice(0, 5).map((s) => s.name);
    const chain = aiChain(store.list('participants'));
    const group = c.participants.map((p, i) => { const d = DOC.describeDisability(p.disability); return d ? `uczestnik ${i + 1}: ${d}` : ''; }).filter(Boolean);
    const out = await proposePlan(chain, { workshop: c.workshop, general: c.general, plan, needs, group });
    return { blocks: out, provider: chain.used.label };
  });
  handle('ai:profile', async ({ name, description }) => {
    const chain = aiChain(store.list('participants'));
    const r = await proposeProfile(chain, { name, description });
    return { ...r, provider: chain.used.label };
  });

  // ── dokumenty uczestników (OCR w oknie, odczyt i pseudonimizacja tutaj) ──
  const skillsFor = (p) => [store.workshop(p && p.workshopId), store.general()].filter(Boolean).flatMap((w) => PL.allSkills(w));
  handle('clipboard:image', () => {
    const img = clipboard.readImage();
    if (!img || img.isEmpty()) throw new Error('W schowku nie ma obrazu. Zrób zrzut ekranu (np. Win+Shift+S lub PrtSc) i spróbuj ponownie.');
    return img.toPNG().toString('base64');
  });
  handle('docs:parse', (type, text, participantId) => {
    if (!DOC.DOC_TYPES[type]) throw new Error('Nieznany rodzaj dokumentu.');
    const p = participantId ? must('participants', participantId) : null;
    const workshop = p ? store.workshop(p.workshopId) : null;
    const skills = p ? skillsFor(p) : PL.allSkills(store.general());
    return { ...DOC.parseDocument(type, String(text || ''), { skills }), workshopId: workshop ? workshop.id : '' };
  });
  // person = dane z formularza (także dla nowego uczestnika); wynik = tekst dla AI + stan strażnika
  handle('docs:anonymize', (text, person, participantId) => {
    const r = DOC.pseudonymize(text, person, others(participantId));
    return { ...r, leaks: DOC.findLeaks(r.text, person, others(participantId)) };
  });
  handle('docs:guard', (text, person, participantId) => DOC.findLeaks(text, person, others(participantId)));
  handle('docs:save', attachDocument);
  handle('docs:analyze', async (participantId, docId, anonText) => {
    const p = must('participants', participantId);
    const d = (p.documents || []).find((x) => x.id === docId);
    if (!d) throw new Error('Nie znaleziono dokumentu.');
    if (typeof anonText === 'string') d.anonText = anonText;
    const leaks = DOC.findLeaks(d.anonText, p, others(p.id));
    if (leaks.length) throw new Error(`Strażnik prywatności zablokował wysyłkę: w tekście dla AI zostały dane osobowe (${leaks.join(', ')}). Popraw tekst w podglądzie i spróbuj ponownie.`);
    const w = store.workshop(p.workshopId);
    const chain = aiChain([p, ...store.list('participants').filter((x) => x.id !== p.id)]);
    const r = await analyzeDocument(chain, { type: d.type, text: d.anonText, skills: skillsFor(p), scale: store.settings.scale, workshop: w ? w.name : '', disability: DOC.describeDisability(p.disability) });
    d.analysis = { ...r, provider: chain.used.label, at: new Date().toISOString() };
    store.put('participants', p);
    return d.analysis;
  });
  // przyjęcie wyników analizy: dostosowania, cele IPR, oceny wyjściowe, orzeczenie
  handle('docs:apply', (participantId, { adaptations = [], goals = [], marks = [], date, disability }) => {
    const p = must('participants', participantId);
    p.adaptations = [...(p.adaptations || [])];
    for (const a of adaptations) if (a && !p.adaptations.includes(a)) p.adaptations.push(a);
    p.iprGoals = [...(p.iprGoals || [])];
    for (const g of goals) if (g && !p.iprGoals.some((x) => x.text === g)) p.iprGoals.push({ id: 'c-' + uid().slice(0, 8), text: g });
    if (disability) {
      const cur = p.disability || DOC.emptyDisability();
      p.disability = { ...cur, degree: cur.degree || disability.degree || '', codes: (cur.codes || []).length ? cur.codes : (disability.codes || []) };
    }
    store.put('participants', p);
    let n = 0;
    if (marks.length) {
      if (!date) throw new Error('Podaj datę ocen wyjściowych.');
      n = store.setMarks(marks.map((m) => ({ participantId: p.id, workshopId: p.workshopId || '', skillId: m.skillId, date, level: m.level })), uid);
    }
    return { participant: p, marks: n };
  });
  handle('docs:remove', (participantId, docId) => {
    const p = must('participants', participantId);
    const d = (p.documents || []).find((x) => x.id === docId);
    for (const f of (d && d.scans) || []) { try { fs.unlinkSync(path.join(scansDir(), path.basename(p.id), path.basename(f))); } catch (_) { /* brak */ } }
    p.documents = (p.documents || []).filter((x) => x.id !== docId);
    return store.put('participants', p);
  });
  handle('docs:openScan', (participantId, file) => shell.openPath(path.join(scansDir(), path.basename(participantId), path.basename(file))));

  handle('shell:showFile', (p) => shell.showItemInFolder(p));
  handle('shell:openFile', (p) => shell.openPath(p));
  handle('shell:openExternal', (url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
}

app.on('second-instance', () => showWindow());

// Tryb jasny / ciemny obszaru roboczego (jak w Djinie); okładka i kafelki mają własny, zawsze jasny wygląd.
function applyNativeTheme() {
  const t = ((store && store.settings.ui) || {}).theme;
  nativeTheme.themeSource = t === 'light' || t === 'dark' ? t : 'system';
}

app.whenReady().then(() => {
  registerAppProtocol();
  lockDownNetwork();
  migrateLegacyData();
  store = new Store(dataDir);
  applyNativeTheme();
  cliTools.refreshPath();
  accounts = new Accounts({
    getSettings: () => store.settings,
    emit,
    onConnected: (id) => setConnected(id, true),
    onDisconnected: (id) => setConnected(id, false),
    onPlan: setDetectedPlan
  });
  registerIpc();
  registerVaultIpc();
  createWindow();
  app.on('activate', showWindow);
});

app.on('before-quit', () => {
  if (accounts) accounts.cancelAll();
  if (pullAbort) pullAbort.abort();
  cliTools.killAll();
});
app.on('window-all-closed', () => app.quit());

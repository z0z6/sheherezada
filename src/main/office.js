'use strict';
// Zamiana starszych formatów (.doc, .odt, .rtf) na .docx i dokumentu Worda na PDF przez LibreOffice, jeśli jest na tym komputerze.
// Tylko edytor tekstu zna pełny układ takich plików (marginesy, czcionki, szerokości kolumn); własny odczyt w readers.js zna treść i tabele.
// Wszystko dzieje się lokalnie, w katalogu tymczasowym kasowanym po zamianie. Bez LibreOffice funkcje zwracają null.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');

let found;
function program() {
  if (process.env.SHZ_OFFICE === 'off') return '';
  if (found !== undefined) return found;
  const E = process.env; const win = process.platform === 'win32';
  const list = win ? [E.ProgramFiles, E['ProgramFiles(x86)'], E.ProgramW6432].filter(Boolean).map((d) => path.join(d, 'LibreOffice', 'program', 'soffice.exe'))
    : [...String(E.PATH || '').split(':').filter(Boolean).flatMap((d) => [path.join(d, 'soffice'), path.join(d, 'libreoffice')]), '/usr/bin/soffice', '/usr/lib/libreoffice/program/soffice', '/opt/libreoffice/program/soffice'];
  found = list.find((f) => { try { return fs.statSync(f).isFile(); } catch (_) { return false; } }) || '';
  return found;
}

const FILTER = { docx: 'docx:MS Word 2007 XML', pdf: 'pdf:writer_pdf_Export' };
// kolejka: dwie zamiany naraz na jednym profilu LibreOffice kończą się błędem
let queue = Promise.resolve();
function convert(buffer, from, to) {
  const job = queue.then(() => run(buffer, from, to)); queue = job.catch(() => null);
  return job;
}
async function run(buffer, from, to) {
  const exe = program(); if (!exe) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shz-'));
  try {
    const src = path.join(dir, `dokument.${from}`); const out = path.join(dir, 'wynik'); fs.writeFileSync(src, buffer, { mode: 0o600 });
    const args = [`-env:UserInstallation=${pathToFileURL(path.join(dir, 'profil')).href}`, '--headless', '--norestore', '--nolockcheck', '--convert-to', FILTER[to], '--outdir', out, src];
    await new Promise((ok) => execFile(exe, args, { timeout: 60000, windowsHide: true }, () => ok()));
    const file = path.join(out, `dokument.${to}`);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  } catch (_) { return null; } finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* skasuje system */ } }
}

module.exports = { convert, available: () => !!program() };

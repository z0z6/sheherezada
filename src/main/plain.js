'use strict';
// Druki w zwykłym pliku tekstowym (.txt): układ tworzą spacje, kreski i ramki, więc liczy się każda kolumna znaków.
//  1) structure() – wiersze pliku → akapity i tabele z ramek ( | │ + - ), w tej samej postaci co dokument Worda (own.js: detect),
//  2) template()  – wiersze ze znacznikami {{f1}}; {{=24}} zapamiętuje szerokość kolumny, żeby ramka się nie rozjechała,
//  3) fill()      – gotowe wiersze: dłuższy tekst zawija się w swojej kolumnie, tabela rośnie w dół razem z ramką.
// Szablon jest zapisany jak pozostałe (.docx, jeden akapit = jeden wiersz, pismo maszynowe), a template.plain pamięta szerokość strony i kodowanie.
const BAR = /[|│║┃]/;
const RULE = /^\s*[+|│║┃├┤┼┌┐└┘┬┴╔╗╚╝╠╣╦╩╬─━═\-= ]+\s*$/;
const isRule = (l) => RULE.test(l) && /[-=─━═]{3,}/.test(l) && (BAR.test(l) || /[+├┼┌└╔╚╠]/.test(l));
const WIDTH = /\{\{=(\d+)\}\}/g;
const hide = (s) => s.replace(WIDTH, '');
// kratki pisane z klawiatury: [ ] i [x] – w edytorze wyglądają i działają jak ☐ i ☒, a w pliku zostają takie jak były
const TYPED = /\[([ xX])\]/g;
const boxes = (s) => s.replace(TYPED, (_m, c) => (c === ' ' ? '☐' : '☒'));
const typed = (s) => s.replace(/☐/g, '[ ]').replace(/[☒☑]/g, '[x]');

// tabulatory → spacje do kolumny co 8 znaków, tak jak pokazuje je Notatnik
const untab = (l) => { if (!l.includes('\t')) return l; let o = ''; for (const c of l) o += c === '\t' ? ' '.repeat(8 - (o.length % 8)) : c; return o; };
function decode(buffer) {
  const { decodeText } = require('./import');
  const bom = buffer[0] === 0xef && buffer[1] === 0xbb ? 'utf8-bom' : buffer[0] === 0xff && buffer[1] === 0xfe ? 'utf16' : '';
  const text = decodeText(buffer); const enc = bom || (new TextDecoder('utf-8').decode(buffer).includes('\ufffd') ? 'cp1250' : 'utf8');
  const lines = text.replace(/^\ufeff/, '').split(/\r\n|\r|\n/).map((l) => untab(l.replace(/\s+$/, ''))); while (lines.length > 1 && !lines[lines.length - 1]) lines.pop();
  const long = Math.max(0, ...lines.map((l) => l.length));
  // plik z twardymi końcami wierszy ma stałą szerokość; w pliku z długimi wierszami zawija je dopiero edytor
  return { lines, meta: { enc, eol: /\r\n/.test(text) ? 'crlf' : 'lf', width: long <= 110 ? Math.max(long, 60) : 0, cols: Math.min(Math.max(long, 60), 132), ...(lines.some((l) => l.search(TYPED) >= 0) ? { box: true } : {}) } };
}
let cp = null;
function encode(lines, meta) {
  const text = lines.join(meta.eol === 'lf' ? '\n' : '\r\n') + (meta.eol === 'lf' ? '\n' : '\r\n');
  if (meta.enc === 'utf16') return Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
  if (meta.enc === 'cp1250') {
    if (!cp) { const d = new TextDecoder('windows-1250'); cp = new Map(Array.from({ length: 256 }, (_, i) => [d.decode(Uint8Array.of(i)), i])); }
    const b = [...text].map((c) => cp.get(c)); if (!b.includes(undefined)) return Buffer.from(b);
  }
  return Buffer.concat([meta.enc === 'utf8' ? Buffer.alloc(0) : Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text, 'utf8')]);
}

// ───────────── tabele z ramek ─────────────

// komórki wiersza: zakres znaków między kreskami
function cellsOf(line) {
  const at = []; for (let i = 0; i < line.length; i++) if (BAR.test(line[i])) at.push(i);
  if (!at.length) return null;
  const s = line.trim(); const cuts = [...at];
  if (!BAR.test(s[0])) cuts.unshift(-1);
  if (!BAR.test(s[s.length - 1])) cuts.push(line.length);
  return cuts.length < 3 && !(BAR.test(s[0]) && BAR.test(s[s.length - 1]) && s.length > 2) ? null : cuts.slice(0, -1).map((c, i) => ({ from: c + 1, to: cuts[i + 1] }));
}
// → [{ from, to, items: [{ rule: nr } | { row: [nr…] }] }]: wiersz tabeli może zajmować kilka wierszy pliku
function tablesOf(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const n = (l) => { const c = !isRule(l) && cellsOf(l); return c ? c.length : 0; };
    if (!isRule(lines[i]) && !n(lines[i])) continue;
    let k = i, cols = 0; const items = [];
    for (; k < lines.length; k++) { if (isRule(lines[k])) { items.push({ rule: k }); continue; } const c = n(lines[k]); if (!c || (cols && c !== cols)) break; cols = c; items.push({ line: k }); }
    const rows = items.filter((x) => x.line != null); if (rows.length < 2 && !(rows.length && items.length > 1)) { i = Math.max(i, k - 1); continue; }
    const groups = []; let g = null; for (const x of items) { if (x.rule != null) { g = null; groups.push(x); } else if (g) g.row.push(x.line); else { g = { row: [x.line] }; groups.push(g); } }
    const data = groups.filter((x) => x.row);
    // kreska pod każdym wierszem → grupa to jeden wiersz; kreska tylko pod nagłówkiem → każdy wiersz pliku osobno (bez pierwszej komórki = ciąg dalszy)
    const ruled = data.length > 2 || (data.length === 2 && data[1].row.length === 1) || (data.length >= 2 && data.every((x) => x.row.length === 1));
    const cell = (l, c) => { const z = cellsOf(lines[l])[c]; return hide(lines[l].slice(z.from, z.to)).trim(); };
    const split = groups.flatMap((x, gi) => {
      if (!x.row || (ruled && data.length > 1) || (data.length > 1 && x === data[0])) return [x];
      const o = []; for (const l of x.row) { const last = o[o.length - 1]; const some = Array.from({ length: cols }, (_, c) => cell(l, c)); if (last && !some[0] && some.some(Boolean) && gi >= 0) last.row.push(l); else o.push({ row: [l] }); } return o;
    });
    // nagłówek kolumn: oddzielony inną kreską niż reszta albo jedyną kreską w środku tabeli
    const under = split[split.indexOf(data[0]) + 1]; const head = data.length > 1 && under && under.rule != null && (!ruled || (/[=═━]/.test(lines[under.rule]) && !/[=═━]/.test(lines[(split.filter((x) => x.rule != null).pop() || under).rule])));
    out.push({ from: i, to: k - 1, cols, items: split, head: !!head }); i = k - 1;
  }
  return out;
}

// wiersze pliku → { parts, tables } w postaci zgodnej z docx.js: structure(); każdy akapit wie, skąd pochodzi (src)
function structure(lines) {
  const tables = tablesOf(lines); const blocks = []; const paras = []; let t = 0;
  const width = Math.max(0, ...lines.map((l) => hide(l).length)); const wrapped = width >= 50 && width <= 110;
  const para = (text, src, o = {}) => { const p = { k: 'p', i: paras.length, text, align: '', bold: false, heading: false, size: 10, list: false, src, ...o }; paras.push(p); return p; };
  for (let i = 0; i < lines.length; i++) {
    const tb = tables.find((x) => x.from === i);
    if (tb) {
      const rows = tb.items.filter((x) => x.row).map((x, ri) => ({ x, cells: Array.from({ length: tb.cols }, (_, c) => {
        const parts = x.row.map((l) => { const z = cellsOf(lines[l])[c]; const raw = lines[l].slice(z.from, z.to); const text = boxes(hide(raw)).trim(); return { l, z, raw, text }; });
        // komórka zajmująca kilka wierszy to jeden akapit – inaczej opis rozpadłby się na osobne pola
        const text = parts.map((q) => q.text).filter(Boolean).join(' ');
        return { span: 1, merged: false, fill: '', blocks: [para(text, { cell: true, parts }, { bold: tb.head && !ri })] };
      }) }));
      blocks.push({ k: 't', t: t++, rows: rows.map((r) => r.cells), src: tb, at: rows.map((r) => r.x) });
      i = tb.to; continue;
    }
    // opis złamany na kilka wierszy = jeden akapit
    const from = i; const join = (a, b) => wrapped && a && b && !tables.some((x) => x.from === i + 1) && hide(a).length >= width * 0.72 && /[^:.…_]$/.test(a) && !/^\s*([-–•*▪☐☒]|\d+[.)]|[a-zA-Z][).]|[IVX]+\.)\s/.test(b) && !/^[^:]{2,40}:/.test(b) && !/[.…_]{4,}|\s{3,}\S/.test(a.trim() + b.trim());
    while (i + 1 < lines.length && join(lines[i], lines[i + 1])) i++;
    const src = lines.slice(from, i + 1); const lead = /^\s*/.exec(src[0])[0]; const text = src.map((l, n) => boxes(n ? hide(l).trim() : hide(l).slice(lead.length))).join(' ');
    const room = width - lead.length - text.length; const center = lead.length > 3 && Math.abs(lead.length - room) <= Math.max(4, width * 0.12);
    const next = lines[i + 1] || ''; const under = !!text && /^\s*[-=─═_~]{3,}\s*$/.test(next); // podkreślony wiersz to nagłówek
    const keep = Object.fromEntries([...src.join('\n').matchAll(/\{\{(f\d+)\}\}\{\{=(\d+)\}\}/g)].map((m) => [m[1], m[2]]));
    blocks.push(para(text, { from, to: i, lead, keep }, { align: center ? 'center' : '', bold: under, heading: under }));
  }
  return { parts: [{ part: 'body', blocks }], paras, tables: blocks.filter((b) => b.k === 't') };
}

// ───────────── szablon ─────────────

const width = (s) => [...s].length;
// segmenty akapitu → tekst ze znacznikami; po polu, za którym w tym samym wierszu coś stoi w kolumnie, zapisuje się jego szerokość
function marked(p, segs, inCell) {
  let out = '', pos = 0; const raw = p.text;
  if (segs.reduce((n, s) => n + (s.n || 0), 0) !== raw.length) throw new Error('Układ dokumentu nie zgadza się ze szkicem szablonu – wczytaj dokument jeszcze raz.');
  segs.forEach((s, i) => {
    const old = raw.slice(pos, pos + (s.n || 0)); pos += s.n || 0;
    if (!s.f) { out += s.t; return; }
    out += `{{${s.f}}}`; const next = segs[i + 1]; const gap = next && next.t ? /^ */.exec(next.t)[0].length : 0;
    const dots = /[.…_]{3,}/.test(old); const known = /^\{\{f\d+\}\}$/.test(old);
    if (known) { if ((p.src.keep || {})[s.f]) out += `{{=${p.src.keep[s.f]}}}`; return; }
    if (!inCell && next && next.t && next.t.trim() && (gap >= 2 || dots)) out += `{{=${width(old)}}}`;
  });
  return out;
}
// edits: { [nr akapitu]: { segs, removed } }; tables: [{ t, field }] → wiersze szablonu
function template(lines, S, edits, fields, tables) {
  const ids = new Set(fields.map((f) => f.id)); const out = lines.map((l) => [l]); // wiersz pliku → wiersze szablonu
  const okSegs = (e) => e.segs.map((s) => (s.f && !ids.has(s.f) ? { t: '', n: s.n } : s));
  const rep = new Map((tables || []).map((r) => [r.t, fields.find((f) => f.id === r.field)]));
  const ascii = lines.some((l) => l.search(TYPED) >= 0); const back = (s) => (ascii ? typed(s) : s);
  const setCell = (q, text) => ({ ...q, now: back(text) });
  for (const b of S.tables) {
    const f = rep.get(b.t); let n = 0;
    b.at.forEach((x, ri) => {
      const cells = b.rows[ri].map((c, ci) => {
        const p = c.blocks[0]; const e = edits[p.i]; const { parts } = p.src; const cut = parts[0].raw; const already = /\{\{f\d+\.\d+\}\}/.test(cut);
        if (f && ri > 0 && !already) return setCell({ parts }, `{{${f.id}.${ci}}}`);
        if (already || !e) return { parts };
        const text = e.removed ? '' : marked(p, okSegs(e), true);
        return text === p.text ? { parts } : setCell({ parts }, text);
      });
      if (f && ri > 0) n++;
      if (!cells.some((c) => c.now != null)) return;
      x.row.forEach((l, k) => { let s = ''; let end = 0; for (const c of cells) { const q = c.parts[k]; const W = cellWidth(q.raw); s += lines[l].slice(end, q.z.from); s += c.now == null ? q.raw : ` ${k ? '' : c.now}{{=${W}}}`; end = q.z.to; } out[l] = [s + lines[l].slice(end)]; });
    });
    if (f && n) f.rows = f.rows || n;
  }
  for (const p of S.paras) {
    const e = edits[p.i]; if (!e || p.src.cell) continue;
    const { from, to, lead } = p.src; const text = e.removed ? null : marked(p, okSegs(e), false);
    if (text === p.text) continue;
    for (let l = from; l <= to; l++) out[l] = [];
    if (text != null) out[from] = [lead + back(text)];
  }
  return out.flat();
}
// szerokość komórki: z zapamiętanej w szablonie albo z pliku
const cellWidth = (raw) => { const m = /\{\{=(\d+)\}\}/.exec(raw); return m ? Number(m[1]) : raw.length; };

// ───────────── wypełnianie ─────────────

function wrap(text, w, hang = 0) {
  if (!w) return [text];
  const out = []; let cur = '';
  for (const word of text.split(' ')) {
    let rest = word; const room = () => w - (out.length ? hang : 0);
    if (cur && width(cur) + 1 + width(rest) > room()) { out.push(cur); cur = ''; } else if (cur || (rest === '' && !out.length)) { cur += ' ' + rest; continue; }
    while (width(rest) > room() && room() > 1) { out.push([...rest].slice(0, room()).join('')); rest = [...rest].slice(room()).join(''); }
    cur = rest;
  }
  out.push(cur); return out.map((l, i) => (i && hang ? ' '.repeat(hang) + l : l));
}

// val(f) – tekst pola, rows(f) – wiersze tabeli (own.js), protoAt – który wiersz wzoru powtórzyć
function fill(lines, tpl, { val, rows, protoAt }) {
  const F = new Map(tpl.fields.map((f) => [f.id, f])); const page = (tpl.plain || {}).width || 0; const out = [];
  const value = (f) => (f.type === 'check' && (tpl.plain || {}).box ? typed(val(f)) : val(f));
  const put = (s, sub) => s.replace(/\{\{(f\d+)(?:\.(\d+))?\}\}/g, (_m, id, col) => (F.has(id) ? (col == null ? value(F.get(id)) : sub ? sub(F.get(id), Number(col)) : '') : ''));
  // jeden wiersz tabeli: komórki zawijają się osobno, a ramka powtarza się w każdym wierszu pliku
  const rowLines = (nums, sub) => {
    if (!nums.some((l) => lines[l].includes('{{'))) return nums.map((l) => lines[l]);
    const zones = nums.map((l) => cellsOf(lines[l])); const first = lines[nums[0]];
    const cells = zones[0].map((z, c) => {
      const raws = nums.map((l, k) => lines[l].slice(zones[k][c].from, zones[k][c].to)); const W = cellWidth(raws[0]);
      if (!raws.some((r) => r.includes('{{'))) return { W, text: raws };
      const body = hide(raws[0]); const list = put(body.trim(), sub).split('\n'); const longest = Math.max(...list.map(width));
      const pad = longest < W ? ' ' : ''; // odstęp od ramki; bez niego, gdy wpis zajmuje całą kolumnę
      return { W, text: (longest <= W ? list : list.flatMap((l) => wrap(l, Math.max(1, W - 2)).map((x) => ` ${x}`))).map((l) => (longest <= W ? pad + l : l)) };
    });
    const height = Math.max(nums.length, ...cells.map((c) => c.text.length)); const res = [];
    for (let k = 0; k < height; k++) { let s = first.slice(0, zones[0][0].from); cells.forEach((c, i) => { const t = c.text[k] || ''; s += t + ' '.repeat(Math.max(0, c.W - width(t))); const z = zones[0][i]; s += first.slice(z.to, i + 1 < zones[0].length ? zones[0][i + 1].from : first.length); }); res.push(s.replace(/\s+$/, '')); }
    return res;
  };
  const tables = tablesOf(lines);
  for (let i = 0; i < lines.length; i++) {
    const tb = tables.find((x) => x.from === i);
    if (tb) {
      i = tb.to; const kind = tb.items.map((x) => { const m = x.row && /\{\{(f\d+)\.\d+\}\}/.exec(x.row.map((l) => lines[l]).join('')); return m && F.has(m[1]) ? m[1] : ''; });
      const a = kind.findIndex(Boolean);
      if (a < 0) { for (const x of tb.items) out.push(...(x.row ? rowLines(x.row) : [lines[x.rule]])); continue; }
      const f = F.get(kind[a]); const z = kind.lastIndexOf(kind[a]); const protos = tb.items.slice(a, z + 1).filter((x) => x.row); const sep = tb.items.slice(a, z).find((x) => x.rule != null);
      for (const x of tb.items.slice(0, a)) out.push(...(x.row ? rowLines(x.row) : [lines[x.rule]]));
      rows(f).forEach((r, ri) => { if (ri && sep) out.push(lines[sep.rule]); out.push(...rowLines(protos[protoAt(ri, protos.length)].row, (_f, c) => ((f.cols[c] || {}).auto ? `${ri + 1}.` : String(r[c] || '')))); });
      for (const x of tb.items.slice(z + 1)) out.push(...(x.row ? rowLines(x.row) : [lines[x.rule]]));
      continue;
    }
    const l = lines[i]; if (!l.includes('{{')) { out.push(l); continue; }
    const lead = /^\s*/.exec(l)[0];
    let s = l.replace(/\{\{(f\d+)\}\}\{\{=(\d+)\}\}/g, (_m, id, w) => { const v = F.has(id) ? value(F.get(id)) : ''; return v.includes('\n') ? v : v + ' '.repeat(Math.max(0, Number(w) - width(v))); });
    s = put(hide(s));
    const gap = (F.get((/\{\{(f\d+)\}\}/.exec(l) || [])[1]) || {}).gap;
    s.split('\n').forEach((x, n) => { if (n && gap) out.push(''); const line = n ? lead + x : x; const hang = /^\s*(?:[-–•*▪]\s+|\d{1,2}[.)]\s+|[a-z][)]\s+)?/.exec(line)[0].length; if (width(line.trimEnd()) <= page || !page || /(?:[☐☒]|\[[ x]\]).*(?:[☐☒]|\[[ x]\])/.test(line)) out.push(line.trimEnd()); else { const ind = ' '.repeat(/^\s*/.exec(line)[0].length); wrap(line.trim(), page - ind.length, hang - ind.length).forEach((y) => out.push(ind + y)); } });
  }
  return out;
}

// ───────────── dokument Worda z wierszy pliku ─────────────

// pismo maszynowe w takim rozmiarze, żeby najdłuższy wiersz zmieścił się na stronie
function pageOf(meta, lines) {
  const cols = Math.max(meta.cols || 80, ...lines.map((l) => width(hide(l).replace(/\{\{f\d+(\.\d+)?\}\}/g, '')))); const landscape = cols > 100;
  return { landscape, size: Math.max(6, Math.min(11, Math.floor(((landscape ? 25.7 : 17) * 28.35 * 2) / (Math.min(cols, landscape ? 160 : 100) * 0.6)) / 2)) };
}
const toDocx = (lines, meta) => { const { landscape, size } = pageOf(meta, lines); return require('./docx').build(lines.map((text) => ({ k: 'p', text, size, after: 0 })), { font: 'Courier New', size, landscape }); };

module.exports = { decode, encode, structure, template, fill, toDocx, wrap, cellsOf, tablesOf };

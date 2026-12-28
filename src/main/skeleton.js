'use strict';
// Szkielet wizualny – jeden wygląd wszystkich dokumentów warsztatu, bez zmiany ich treści:
//  • nagłówek na pierwszej stronie: warsztat po lewej, pracownia (albo specjalista) i terapeuta po prawej, linia w kolorze pracowni,
//  • stopka: nazwa dokumentu i numer strony,
//  • ta sama czcionka, rozmiary, marginesy, wygląd tytułu, nagłówków rozdziałów i tabel.
// applyModel() – dokumenty Sheherezady (render.js), applyPkg() – własne dokumenty terapeutów (.docx).
// Szkielet nakłada się przy podglądzie i zapisie, więc plik szablonu zostaje oryginalny, a wygląd można w każdej chwili wyłączyć.
const DOCX = require('./docx');
const XML = require('./xml');
const { ROLES } = require('./workshops-default');

const { child, children, attr, all, el } = XML;
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const squash = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, ' ').trim();
const lines = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const BLACK = '333333';

// jaśniejszy odcień koloru pracowni – tło nagłówków tabel (na czarno-białej drukarce: jasnoszary)
const tint = (hex, k = 0.86) => [0, 2, 4].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + 255 * k).toString(16).padStart(2, '0')).join('').toUpperCase();

// Dane szkieletu dla dokumentu danej roli; council = dokument rady programowej (wszystkie pracownie). null = wyłączony.
function skeletonFor(settings, workshops, role, { council = false, title = '' } = {}) {
  const T = settings.template || {}, P = settings.profile || {};
  if (T.skeleton === false) return null;
  const w = (workshops || []).find((x) => x.id === role && !x.general);
  const def = ROLES.find((r) => r.id === role);
  const color = T.skeletonColor === false ? BLACK : ((!council && def && def.color) || '#a3172f').replace('#', '').toUpperCase();
  const spec = w && w.kind === 'specialist';
  const who = (w && w.instructor) || P.name || '';
  return {
    inst: lines(T.header || P.institution).length ? lines(T.header || P.institution) : ['Warsztat Terapii Zajęciowej'],
    unit: council ? 'Rada programowa' : w ? (spec ? w.short || w.name : w.name) : '',
    person: council || !who ? '' : spec ? who : `Terapeuta: ${who}`,
    title, color, fill: T.skeletonColor === false ? 'E7E7E7' : tint(color), light: T.skeletonColor === false ? 'F3F3F3' : tint(color, 0.93),
    font: T.font || 'Times New Roman', size: Number(T.fontSize) || 12, line: Number(T.lineSpacing) || 1.15, margin: Number(T.marginCm) || 2, justify: !!T.justify
  };
}

// ───────────── nagłówek i stopka (wspólne) ─────────────

const run = (text, sk, { size = 9, bold = false, color = '' } = {}) => `<w:r><w:rPr><w:rFonts w:ascii="${XML.encode(sk.font)}" w:hAnsi="${XML.encode(sk.font)}" w:cs="${XML.encode(sk.font)}" w:eastAsia="${XML.encode(sk.font)}"/>${bold ? '<w:b/><w:bCs/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/></w:rPr>`;
const text = (s, sk, o) => `${run(s, sk, o)}<w:t xml:space="preserve">${XML.encode(s)}</w:t></w:r>`;
const para = (inner, jc = 'left', after = 0) => `<w:p><w:pPr><w:spacing w:before="0" w:after="${after}" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>${inner}</w:p>`;

function headerXml(sk, usable) {
  const a = Math.round(usable * 0.58), b = usable - a;
  const cell = (w, body) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>${body}</w:tc>`;
  const left = sk.inst.map((l, i) => para(text(l, sk, i ? {} : { bold: true, size: 11 }))).join('');
  const right = [sk.unit ? para(text(sk.unit, sk, { bold: true, size: 11, color: sk.color }), 'right') : '', sk.person ? para(text(sk.person, sk), 'right') : ''].join('') || para('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${usable}" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="12" w:space="0" w:color="${sk.color}"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${a}"/><w:gridCol w:w="${b}"/></w:tblGrid><w:tr>${cell(a, left)}${cell(b, right)}</w:tr></w:tbl>${para('', 'left', 120)}`;
}
const fld = (code, sk) => `${run('', sk, { size: 8 })}<w:fldChar w:fldCharType="begin"/></w:r>${run('', sk, { size: 8 })}<w:instrText xml:space="preserve"> ${code} </w:instrText></w:r>${run('', sk, { size: 8 })}<w:fldChar w:fldCharType="separate"/></w:r>${text('1', sk, { size: 8 })}${run('', sk, { size: 8 })}<w:fldChar w:fldCharType="end"/></w:r>`;
function footerXml(sk, usable, extra = []) {
  const top = `<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="${sk.color}"/></w:pBdr>`;
  return `${extra.map((l) => para(text(l, sk, { size: 8 }))).join('')}<w:p><w:pPr>${top}<w:tabs><w:tab w:val="right" w:pos="${usable}"/></w:tabs><w:spacing w:before="0" w:after="0"/></w:pPr>${text([sk.title, sk.unit].filter(Boolean).join(' · '), sk, { size: 8 })}${run('', sk, { size: 8 })}<w:tab/></w:r>${text('strona ', sk, { size: 8 })}${fld('PAGE', sk)}${text(' z ', sk, { size: 8 })}${fld('NUMPAGES', sk)}</w:p>`;
}
const partXml = (tag, inner) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:${tag} ${NS}>${inner}</w:${tag}>`;
const REFS = '<w:headerReference w:type="first" r:id="rIdShzH"/><w:footerReference w:type="first" r:id="rIdShzF"/><w:footerReference w:type="default" r:id="rIdShzF"/>';

// dopisanie części nagłówka i stopki do paczki .docx
async function addParts(zip, header, footer) {
  zip.file('word/headerShz.xml', header); zip.file('word/footerShz.xml', footer);
  const ct = await zip.file('[Content_Types].xml').async('string');
  const T = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  if (!ct.includes('headerShz.xml')) zip.file('[Content_Types].xml', ct.replace('</Types>', `<Override PartName="/word/headerShz.xml" ContentType="${T}header+xml"/><Override PartName="/word/footerShz.xml" ContentType="${T}footer+xml"/></Types>`));
  const rn = 'word/_rels/document.xml.rels'; const rels = zip.file(rn) ? await zip.file(rn).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  if (!rels.includes('rIdShzH')) zip.file(rn, rels.replace(/<Relationships([^>]*)\/>/, '<Relationships$1></Relationships>').replace('</Relationships>', `<Relationship Id="rIdShzH" Type="${REL}/header" Target="headerShz.xml"/><Relationship Id="rIdShzF" Type="${REL}/footer" Target="footerShz.xml"/></Relationships>`));
}

// stare nagłówki i stopki znikają z pliku razem z odwołaniami
async function dropParts(zip, names) {
  if (!names.length) return;
  const base = names.map((n) => n.split('/').pop().replace('.', '\\.')).join('|');
  for (const [f, rx] of [['word/_rels/document.xml.rels', new RegExp(`<Relationship\\b[^>]*Target="(?:/?word/)?(?:${base})"[^>]*/>`, 'g')], ['[Content_Types].xml', new RegExp(`<Override\\b[^>]*PartName="/word/(?:${base})"[^>]*/>`, 'g')]]) if (zip.file(f)) zip.file(f, (await zip.file(f).async('string')).replace(rx, ''));
  for (const n of names) { zip.remove(n); zip.remove(`word/_rels/${n.split('/').pop()}.rels`); }
}

const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function headerHtml(sk) {
  return `<table style="width:100%;border-collapse:collapse;margin:0 0 12pt;border-bottom:1.5pt solid #${sk.color}"><tr><td style="padding:0 0 4pt;vertical-align:bottom;width:58%">${sk.inst.map((l, i) => `<div style="font-size:${i ? 9 : 11}pt;line-height:1.2;${i ? '' : 'font-weight:bold'}">${escH(l)}</div>`).join('')}</td><td style="padding:0 0 4pt;vertical-align:bottom;text-align:right">${sk.unit ? `<div style="font-size:11pt;line-height:1.2;font-weight:bold;color:#${sk.color}">${escH(sk.unit)}</div>` : ''}${sk.person ? `<div style="font-size:9pt;line-height:1.2">${escH(sk.person)}</div>` : ''}</td></tr></table>`;
}
// stopka do drukowania PDF (numery stron wstawia przeglądarka)
const footerHtml = (sk) => `<div style="width:100%;margin:0 ${sk.margin}cm;padding-top:3pt;border-top:0.5pt solid #${sk.color};font-family:'${sk.font.replace(/[^\w \-]/g, '')}','Liberation Serif',serif;font-size:8pt;display:flex;justify-content:space-between"><span>${escH([sk.title, sk.unit].filter(Boolean).join(' · '))}</span><span>strona <span class="pageNumber"></span> z <span class="totalPages"></span></span></div>`;

// ───────────── dokumenty Sheherezady ─────────────

// nazwa warsztatu z treści przechodzi do wspólnego nagłówka; miejscowość i data zostają
function applyModel(model, sk) {
  if (!sk) return model;
  const inst = new Set(sk.inst.map(squash));
  const ti = model.blocks.findIndex((b) => b.kind === 'title');
  const t = (b) => (b.runs || []).map((r) => r.text).join('').trim();
  model.blocks = model.blocks.filter((b, i) => !(i < ti && b.kind === 'meta' && (inst.has(squash(t(b))) || /^_{10,}$/.test(t(b)))));
  model.format = { ...model.format, skeleton: sk };
  return model;
}

// ───────────── własne dokumenty (.docx) ─────────────

const RPR = ['w:rStyle', 'w:rFonts', 'w:b', 'w:bCs', 'w:i', 'w:iCs', 'w:caps', 'w:smallCaps', 'w:strike', 'w:dstrike', 'w:outline', 'w:shadow', 'w:emboss', 'w:imprint', 'w:noProof', 'w:snapToGrid', 'w:vanish', 'w:webHidden', 'w:color', 'w:spacing', 'w:w', 'w:kern', 'w:position', 'w:sz', 'w:szCs', 'w:highlight', 'w:u', 'w:effect', 'w:bdr', 'w:shd', 'w:fitText', 'w:vertAlign', 'w:rtl', 'w:cs', 'w:em', 'w:lang', 'w:eastAsianLayout', 'w:specVanish', 'w:oMath'];
const PPR = ['w:pStyle', 'w:keepNext', 'w:keepLines', 'w:pageBreakBefore', 'w:framePr', 'w:widowControl', 'w:numPr', 'w:suppressLineNumbers', 'w:pBdr', 'w:shd', 'w:tabs', 'w:suppressAutoHyphens', 'w:kinsoku', 'w:wordWrap', 'w:overflowPunct', 'w:topLinePunct', 'w:autoSpaceDE', 'w:autoSpaceDN', 'w:bidi', 'w:adjustRightInd', 'w:snapToGrid', 'w:spacing', 'w:ind', 'w:contextualSpacing', 'w:mirrorIndents', 'w:suppressOverlap', 'w:jc', 'w:textDirection', 'w:textAlignment', 'w:textboxTightWrap', 'w:outlineLvl', 'w:divId', 'w:cnfStyle', 'w:rPr', 'w:sectPr', 'w:pPrChange'];
const TCPR = ['w:cnfStyle', 'w:tcW', 'w:gridSpan', 'w:hMerge', 'w:vMerge', 'w:tcBorders', 'w:shd', 'w:noWrap', 'w:tcMar', 'w:textDirection', 'w:tcFitText', 'w:vAlign', 'w:hideMark'];
const leaf = (n, attrs = '') => ({ n, open: `<${n}${attrs ? ' ' + attrs : ''}/>`, kids: [], close: '', self: true });
// wstawienie właściwości w kolejności wymaganej przez schemat Worda
function put(pr, node, order) {
  pr.kids = pr.kids.filter((k) => k.n !== node.n);
  const r = order.indexOf(node.n); let i = pr.kids.findIndex((k) => k.n && order.indexOf(k.n) > r);
  if (i < 0) i = pr.kids.length;
  pr.kids.splice(i, 0, node);
}
const openUp = (n) => { if (n.self) { n.self = false; n.open = n.open.replace(/\s*\/>$/, '>'); n.close = `</${n.n}>`; } return n; };
const props = (node, name) => { let pr = child(node, name); if (!pr) { openUp(node); pr = el(name); node.kids.unshift(pr); } return openUp(pr); };
function setAttr(node, name, val) {
  const rx = new RegExp(`(\\s${name.replace(':', '\\:')}\\s*=\\s*)(?:"[^"]*"|'[^']*')`);
  node.open = rx.test(node.open) ? node.open.replace(rx, `$1"${val}"`) : node.open.replace(/\s*(\/?)>$/, ` ${name}="${val}"$1>`);
}
const SYMBOL = /^(wingdings|webdings|symbol|marlett|ms gothic|segoe ui symbol)/i;

function styleRun(r, sk, { size, bold }) {
  const pr = props(r, 'w:rPr');
  const cur = child(pr, 'w:rFonts');
  if (!(cur && SYMBOL.test(attr(cur, 'w:ascii') || attr(cur, 'w:hAnsi') || ''))) put(pr, leaf('w:rFonts', ['ascii', 'hAnsi', 'cs', 'eastAsia'].map((k) => `w:${k}="${XML.encode(sk.font)}"`).join(' ')), RPR);
  put(pr, leaf('w:sz', `w:val="${size * 2}"`), RPR); put(pr, leaf('w:szCs', `w:val="${size * 2}"`), RPR);
  put(pr, leaf('w:color', 'w:val="000000"'), RPR);
  pr.kids = pr.kids.filter((k) => !['w:highlight', 'w:shd'].includes(k.n));
  if (bold) { put(pr, leaf('w:b'), RPR); put(pr, leaf('w:bCs'), RPR); }
}
function runsOf(p, out = []) { for (const k of p.kids || []) { if (k.n === 'w:r') out.push(k); else if (k.kids && !['w:pPr', 'w:p', 'w:tbl', 'w:drawing', 'w:pict'].includes(k.n)) runsOf(k, out); } return out; }
const parentsOf = (root) => { const m = new Map(); const walk = (n) => { for (const k of n.kids || []) { m.set(k, n); walk(k); } }; walk(root); return m; };

async function applyPkg(pkg, sk) {
  if (!sk) return pkg;
  const doc = pkg.parts.find((p) => p.name === 'word/document.xml');
  const bodyEl = child(child(doc.tree, 'w:document'), 'w:body');
  const inst = squash(sk.inst.join(' '));
  const isInst = (t) => { const s = squash(t); return s.length > 5 && (inst.includes(s) || /^warsztat terapii zajeciowej/.test(s)); };

  // 1. rola każdego akapitu: tytuł, nagłówek rozdziału, tekst, drobny druk
  const struct = (await DOCX.structure({ ...pkg, parts: [doc] }))[0];
  const flat = []; const walk = (bs, cell) => bs.forEach((b) => { if (b.k === 'p') flat.push({ ...b, cell }); else b.rows.forEach((r) => r.forEach((c) => walk(c.blocks, true))); });
  walk(struct.blocks, false);
  const weight = {}; flat.forEach((p) => { if (!p.cell || !flat.some((x) => !x.cell && x.text.length > 40)) weight[p.size] = (weight[p.size] || 0) + p.text.trim().length; });
  const base = Number((Object.entries(weight).sort((a, b) => b[1] - a[1])[0] || [11])[0]);
  const top = flat.filter((p) => p.text.trim() && !p.cell).slice(0, 10);
  const upper = (t) => { const l = t.replace(/[^\p{L}]/gu, ''); return l.length > 3 && l === l.toUpperCase(); };
  const titleP = top.find((p) => !isInst(p.text) && p.text.trim().length < 160 && p.align === 'center' && (p.bold || upper(p.text) || p.size > base)) || top.find((p) => !isInst(p.text) && p.text.trim().length < 120 && (p.size >= base + 2 || (p.bold && upper(p.text))));
  const title = titleP && titleP.i;
  const seen = titleP ? flat.indexOf(titleP) : -1;
  const parents = parentsOf(doc.tree);
  for (const p of flat) {
    const node = pkg.paras[p.i]; const t = p.text.trim();
    // nazwa warsztatu nad tytułem jest już we wspólnym nagłówku
    if (!p.cell && seen > 0 && flat.indexOf(p) < seen && (isInst(t) || /^[_\s]{10,}$/.test(p.text)) && !all(node, 'w:drawing').length && !all(node, 'w:pict').length) { const par = parents.get(node); par.kids.splice(par.kids.indexOf(node), 1); continue; }
    const isTitle = p.i === title;
    const head = !isTitle && !p.cell && t && t.length < 140 && (p.heading || p.bold) && !/^[(…._]/.test(t);
    const size = isTitle ? sk.size + 2 : p.size <= base - 1.5 && !p.cell ? Math.max(9, sk.size - 2) : p.cell ? Math.max(9, sk.size - (p.size <= base - 2.5 ? 2 : 1)) : sk.size;
    runsOf(node).forEach((r) => styleRun(r, sk, { size, bold: isTitle || head }));
    const pr = props(node, 'w:pPr');
    // znak akapitu: rozmiar pustych wierszy i czcionka numerów list
    if (!t || p.list) { let mk = child(pr, 'w:rPr'); if (!mk) { mk = el('w:rPr'); put(pr, mk, PPR); } openUp(mk); put(mk, leaf('w:rFonts', `w:ascii="${XML.encode(sk.font)}" w:hAnsi="${XML.encode(sk.font)}"`), RPR); put(mk, leaf('w:sz', `w:val="${size * 2}"`), RPR); }
    if (!t) continue;
    if (isTitle) { put(pr, leaf('w:jc', 'w:val="center"'), PPR); put(pr, leaf('w:spacing', 'w:before="160" w:after="240" w:line="264" w:lineRule="auto"'), PPR); put(pr, leaf('w:keepNext'), PPR); } else if (head) { put(pr, leaf('w:spacing', 'w:before="200" w:after="80" w:line="264" w:lineRule="auto"'), PPR); put(pr, leaf('w:keepNext'), PPR); } else if (!p.cell) {
      const sp = child(pr, 'w:spacing'); const keep = (k) => (sp && attr(sp, k) != null ? ` ${k}="${attr(sp, k)}"` : '');
      put(pr, leaf('w:spacing', `${keep('w:before')}${keep('w:after') || ' w:after="80"'} w:line="${Math.round(sk.line * 240)}" w:lineRule="auto"`.trim()), PPR);
      if (sk.justify && !p.align && t.length > 110 && !/\t|\n/.test(p.text)) put(pr, leaf('w:jc', 'w:val="both"'), PPR);
    }
  }

  // 2. strona: marginesy; szerokie tabele zwężają się do szerokości tekstu
  const m = Math.round(sk.margin * 567);
  let usable = 0;
  for (const s of all(doc.tree, 'w:sectPr')) {
    const sz = child(s, 'w:pgSz'); const w = Number(attr(sz, 'w:w')) || 11906; usable = usable || w - 2 * m;
    let mar = child(s, 'w:pgMar'); if (!mar) { openUp(s); mar = leaf('w:pgMar', 'w:header="567" w:footer="567" w:gutter="0"'); s.kids.splice(sz ? s.kids.indexOf(sz) + 1 : 0, 0, mar); }
    ['top', 'right', 'bottom', 'left'].forEach((k) => setAttr(mar, 'w:' + k, m)); setAttr(mar, 'w:header', 567); setAttr(mar, 'w:footer', 567);
  }
  if (!usable) usable = 11906 - 2 * m;

  // 3. tabele: cienkie czarne linie tam, gdzie linie już są; tło nagłówka w odcieniu pracowni
  const lineUp = (b) => { if (b) b.kids = b.kids.map((k) => (!k.n || ['nil', 'none'].includes(attr(k, 'w:val')) ? k : leaf(k.n, 'w:val="single" w:sz="4" w:space="0" w:color="000000"'))); };
  for (const tbl of children(bodyEl, 'w:tbl').concat(all(bodyEl, 'w:tbl').filter((t) => !children(bodyEl, 'w:tbl').includes(t)))) {
    const pr = child(tbl, 'w:tblPr'); lineUp(child(pr, 'w:tblBorders'));
    const rows = DOCX.rowsOf(tbl);
    const grid = children(child(tbl, 'w:tblGrid'), 'w:gridCol'); const total = grid.reduce((s, g) => s + (Number(attr(g, 'w:w')) || 0), 0);
    const k = total > usable + 40 && children(bodyEl, 'w:tbl').includes(tbl) ? usable / total : 1;
    if (k < 1) {
      grid.forEach((g) => setAttr(g, 'w:w', Math.round(Number(attr(g, 'w:w')) * k)));
      const tw = child(pr, 'w:tblW'); if (tw && attr(tw, 'w:type') === 'dxa') setAttr(tw, 'w:w', usable);
      const ind = child(pr, 'w:tblInd'); if (ind) setAttr(ind, 'w:w', 0);
    }
    const txt = rows.map((tr) => DOCX.cellsOf(tr).map((tc) => all(tc, 'w:p').map(DOCX.paraText).join(' ').trim()));
    const bordered = !!child(pr, 'w:tblStyle') || (child(pr, 'w:tblBorders') && children(child(pr, 'w:tblBorders'), 'w:insideH').some((x) => attr(x, 'w:val') === 'single')) || rows.some((tr) => DOCX.cellsOf(tr).some((tc) => child(child(tc, 'w:tcPr'), 'w:tcBorders')));
    const boldRow = rows[0] && DOCX.cellsOf(rows[0]).every((tc) => all(tc, 'w:r').filter((r) => all(r, 'w:t').some((x) => XML.textOf(x).trim())).every((r) => child(child(r, 'w:rPr'), 'w:b')));
    const headRow = bordered && rows.length > 1 && txt[0].length > 1 && txt[0].every((x) => x && x.length < 80) && (boldRow || /^l\.?\s?p\.?$/i.test(txt[0][0]));
    if (headRow && !boldRow) DOCX.cellsOf(rows[0]).forEach((tc) => all(tc, 'w:r').forEach((r) => { const rp = props(r, 'w:rPr'); put(rp, leaf('w:b'), RPR); put(rp, leaf('w:bCs'), RPR); }));
    rows.forEach((tr, ri) => DOCX.cellsOf(tr).forEach((tc) => {
      const tp = props(tc, 'w:tcPr'); lineUp(child(tp, 'w:tcBorders'));
      if (k < 1) { const w = child(tp, 'w:tcW'); if (w && attr(w, 'w:type') === 'dxa') setAttr(w, 'w:w', Math.round(Number(attr(w, 'w:w')) * k)); }
      const sh = child(tp, 'w:shd'); const f = sh && attr(sh, 'w:fill'); const shaded = f && /^[0-9a-f]{6}$/i.test(f) && !/^f{6}$/i.test(f);
      if (ri === 0 && headRow) put(tp, leaf('w:shd', `w:val="clear" w:color="auto" w:fill="${sk.fill}"`), TCPR); else if (shaded) put(tp, leaf('w:shd', `w:val="clear" w:color="auto" w:fill="${sk.light}"`), TCPR);
    }));
  }

  // 4. wspólny nagłówek i stopka; treść starych (np. „Załącznik nr 3”), której nie ma we wspólnym nagłówku, zostaje w dokumencie
  const olds = pkg.parts.filter((p) => /header|footer/.test(p.name));
  const pic = (p) => all(p.tree, 'w:drawing').length || all(p.tree, 'w:pict').length;
  const logo = olds.find((p) => /header/.test(p.name) && pic(p));
  const rest = (kind) => [...new Set(olds.filter((p) => p !== logo && new RegExp(kind).test(p.name)).flatMap((p) => all(p.tree, 'w:p').map((x) => DOCX.paraText(x).replace(/\s+/g, ' ').trim())))].filter((t) => t && !isInst(t) && !/^(str(ona|\.)?\s*)?[\d\s/|–-]*(z\s*\d*)?$/i.test(t));
  const sect = all(doc.tree, 'w:sectPr');
  if (!sect.length) { const s = el('w:sectPr', '', [leaf('w:pgSz', 'w:w="11906" w:h="16838"'), leaf('w:pgMar', `w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="567" w:footer="567" w:gutter="0"`)]); bodyEl.kids.push(s); sect.push(s); }
  const d = child(doc.tree, 'w:document'); if (!/xmlns:r=/.test(d.open)) d.open = d.open.replace(/>$/, ` xmlns:r="${REL}">`);
  const refs = child(XML.parse(`<x>${logo ? REFS.replace(/^<w:headerReference[^>]*>/, '') : REFS}</x>`), 'x').kids;
  sect.forEach((s, i) => {
    openUp(s);
    s.kids = s.kids.filter((k) => k.n !== 'w:footerReference' && (logo || k.n !== 'w:headerReference') && (logo || k.n !== 'w:titlePg'));
    s.kids.unshift(...XML.clone(i ? refs.filter((r) => attr(r, 'w:type') === 'default') : refs));
    if (!i && !logo) { const after = ['w:textDirection', 'w:bidi', 'w:rtlGutter', 'w:docGrid', 'w:printerSettings']; const at = s.kids.findIndex((k) => after.includes(k.n)); s.kids.splice(at < 0 ? s.kids.length : at, 0, leaf('w:titlePg')); }
  });
  const hx = partXml('hdr', headerXml(sk, usable)), fx = partXml('ftr', footerXml(sk, usable, rest('footer').slice(0, 4)));
  if (!logo) { const extra = rest('header').slice(0, 4); if (extra.length) bodyEl.kids.unshift(...child(XML.parse(`<x>${extra.map((l) => para(text(l, sk), 'right')).join('')}</x>`), 'x').kids); }
  await dropParts(pkg.zip, olds.filter((p) => p !== logo).map((p) => p.name));
  await addParts(pkg.zip, hx, fx);
  pkg.parts = [...(logo ? [logo] : [{ name: 'word/headerShz.xml', tree: XML.parse(hx) }]), ...pkg.parts.filter((p) => !/header|footer/.test(p.name)), { name: 'word/footerShz.xml', tree: XML.parse(fx) }];
  pkg.skeleton = sk;
  DOCX.index(pkg);
  return pkg;
}

module.exports = { skeletonFor, applyModel, applyPkg, headerXml, footerXml, partXml, addParts, headerHtml, footerHtml, REFS, REL, tint };

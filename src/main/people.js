'use strict';
// Odczyt danych uczestników z dotychczasowych dokumentów: imię i nazwisko, data urodzenia, rodzaj (symbole
// i opis) oraz stopień niepełnosprawności. Wejście: wiersze komórek (readers.rowsOf) i tekst. Wszystko lokalnie,
// bez AI. Każda wartość ma pewność (0–1) i cytat z dokumentu, żeby w oknie było widać, skąd się wzięła.
const DOC = require('./documents');
const imp = require('./import');

// Popularne imiona (mianownik) – pomagają ustalić kolejność imienia i nazwiska oraz znaleźć osobę bez etykiety.
const F = 'Ada Adela Adelajda Adrianna Agata Agnieszka Alberta Albina Aldona Aleksandra Alfreda Alicja Alina Alona Amelia Amanda Anastazja Aneta Angela Angelika Aniela Anita Anna Antonina Apolonia Arleta Aurelia Barbara Beata Berenika Bernadeta Bernadetta Blanka Bogna Bogumiła Bogusława Bolesława Bożena Bronisława Brygida Cecylia Celina Czesława Dagmara Danuta Daria Diana Dominika Dorota Edyta Eleonora Eliza Elwira Elżbieta Emilia Eryka Ewa Ewelina Felicja Franciszka Gabriela Genowefa Gertruda Grażyna Greta Halina Hanna Helena Henryka Honorata Iga Ilona Inga Irena Irmina Iwona Iza Izabela Izabella Jadwiga Jagoda Janina Jolanta Joanna Jowita Józefa Judyta Julia Julianna Julita Justyna Kaja Kalina Kamila Karina Karolina Kasia Katarzyna Kazimiera Kinga Klara Klaudia Kornelia Krystyna Ksenia Laura Lena Leokadia Leonarda Lidia Liliana Liwia Lucyna Ludmiła Ludwika Luiza Łucja Magda Magdalena Maja Malwina Małgorzata Maria Marianna Mariola Marlena Marta Martyna Maryla Marzanna Marzena Matylda Melania Michalina Milena Mirosława Monika Nadia Natalia Natasza Nela Nikola Nina Nikoletta Oktawia Ola Olga Oliwia Otylia Patrycja Paula Paulina Pelagia Pola Regina Renata Roksana Roma Romana Rozalia Róża Rozanna Sabina Sandra Sara Stanisława Stefania Stefanka Stella Sylwia Tamara Tatiana Teodora Teresa Tola Urszula Wacława Walentyna Wanda Weronika Wiesława Wiktoria Wioleta Wioletta Władysława Zdzisława Zenobia Zofia Zuzanna Zyta Żaneta';
const M = 'Adam Adolf Adrian Alan Albert Albin Aleks Aleksander Aleksy Alfred Alojzy Andrzej Antoni Arkadiusz Armin Artur August Augustyn Bartłomiej Bartosz Benedykt Beniamin Bernard Błażej Bogdan Bogumił Bogusław Bolesław Borys Bronisław Bruno Cezary Cyprian Cyryl Czesław Damian Daniel Dariusz Dawid Denis Dominik Edmund Edward Emil Emilian Ernest Eryk Eugeniusz Fabian Feliks Ferdynand Filip Florian Franciszek Fryderyk Gabriel Gerard Gracjan Grzegorz Gustaw Henryk Hieronim Hubert Ignacy Igor Ireneusz Iwo Jacek Jakub Jan Janusz Jarosław Jerzy Jędrzej Joachim Józef Julian Juliusz Kacper Kajetan Kamil Karol Kasper Kazimierz Klaudiusz Klemens Konrad Konstanty Kordian Kornel Krystian Krzysztof Ksawery Lech Leon Leonard Leopold Lesław Leszek Lucjan Ludwik Łukasz Maciej Maksym Maksymilian Marcel Marceli Marcin Marek Marian Mariusz Mateusz Michał Mieczysław Mikołaj Milan Miłosz Miron Mirosław Nikodem Norbert Olaf Olgierd Oliwier Oskar Patryk Paweł Piotr Przemysław Radosław Rafał Remigiusz Robert Roman Romuald Rudolf Ryszard Sebastian Seweryn Sławomir Stanisław Stefan Sylwester Szczepan Szymon Tadeusz Teodor Tobiasz Tomasz Tymon Tymoteusz Wacław Waldemar Walenty Walerian Wawrzyniec Wiesław Wiktor Wincenty Witold Władysław Włodzimierz Wojciech Zbigniew Zdzisław Zenon Ziemowit Zygfryd Zygmunt';
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
const FIRST = new Map(); // bez znaków diakrytycznych (OCR gubi ogonki) → { name, g }
for (const [list, g] of [[F, 'k'], [M, 'm']]) for (const n of list.split(' ')) if (!FIRST.has(plain(n))) FIRST.set(plain(n), { name: n, g });
// formy odmienione (dopełniacz, celownik, narzędnik, miejscownik) → mianownik
const INFLECTED = new Map();
for (const { name, g } of [...FIRST.values()]) {
  const p = plain(name); const forms = [];
  if (g === 'k') { const s = p.replace(/a$/, ''); forms.push(s + 'y', s + 'i', s + 'e', s + 'ie', s + 'ii', s + 'ij', s + 'ji'); if (/k$/.test(s)) forms.push(s.slice(0, -1) + 'ce'); if (/r$/.test(s)) forms.push(s + 'ze'); if (/g$/.test(s)) forms.push(s.slice(0, -1) + 'dze'); if (/t$/.test(s)) forms.push(s.slice(0, -1) + 'cie'); if (/l$/.test(s)) forms.push(s + 'e'); if (/d$/.test(s)) forms.push(s + 'zie'); } else if (/(y|i)$/.test(p)) { forms.push(p + 'ego', p + 'emu', p + 'm', p.replace(/y$/, '') + 'ego', p.replace(/y$/, '') + 'emu'); } else {
    const s = /[^aeiouy]ek$/.test(p) ? p.slice(0, -2) + 'k' : /[^aeiouy]iec$/.test(p) ? p : /iech$/.test(p) ? p : /wel$/.test(p) ? p.slice(0, -2) + 'l' : p;
    forms.push(s + 'a', s + 'owi', s + 'em', s + 'iem', s + 'u', s + 'ie');
  }
  for (const f of forms) if (f !== p && !FIRST.has(f) && !INFLECTED.has(f)) INFLECTED.set(f, { name, g });
}
const firstName = (w) => FIRST.get(plain(w)) || null;
const inflectedName = (w) => INFLECTED.get(plain(w)) || null;

// nazwisko w dopełniaczu (Pana Jana Kowalskiego) → mianownik; exact=false oznacza „sprawdź”
function surnameNominative(w, g) {
  if (g === 'k') { if (/(sk|ck|dzk)iej$/i.test(w)) return { name: w.replace(/iej$/i, 'a'), exact: true }; if (/(ow|ew)ej$/i.test(w)) return { name: w.replace(/ej$/i, 'a'), exact: true }; return { name: w, exact: !/y$|i$|ej$/.test(w) }; }
  if (/(sk|ck|dzk)iego$/i.test(w)) return { name: w.replace(/ego$/i, ''), exact: true };
  if (/ego$/i.test(w)) return { name: w.replace(/ego$/i, 'y'), exact: false };
  if (/[^aeiouyąęó]ka$/i.test(w) && w.length > 5) return { name: w.replace(/ka$/i, 'ek'), exact: false };
  if (/a$/i.test(w) && w.length > 3) return { name: w.slice(0, -1), exact: false };
  return { name: w, exact: true };
}

const NOT_NAME = new Set('imie imiona nazwisko data dnia dzien urodzenia urodzony urodzona ur pesel adres zam zamieszkania zamieszkaly zamieszkala miejsce miejscowosc stopien niepelnosprawnosci rodzaj symbol nr numer pan pani uczestnik uczestniczka uczestnika uczestniczki wtz warsztat warsztatu terapii zajeciowej pracownia pracowni psycholog terapeuta kierownik instruktor rehabilitacji program indywidualny ocena okresowa polroczna roczna kompleksowa orzeczenie zespol powiatowy miejski wojewodzki sprawozdanie plan rada programowa opiekun rodzic matka ojciec lekarz przewodniczacy podpis telefon tel oraz jest nie tak lp uwagi ulica miasto gmina powiat osoba osoby niepelnosprawna plec wiek opinia karta arkusz ipr wniosek zaswiadczenie informacja diagnoza funkcjonalna psychologiczna multimedialna ogrodnicza artystyczna gospodarstwa domowego skan zdjecie kopia dokument styczen luty marzec kwiecien maj czerwiec lipiec sierpien wrzesien pazdziernik listopad grudzien polska polskiej urzad centrum pomocy rodzinie okres rok roku za'.split(' '));
const NAME_WORD = /^\p{Lu}[\p{L}]+(?:-\p{Lu}[\p{L}]+)?$/u;
const tidy = (w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
const cap = (s) => String(s).toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());

const PROPER_LABELS = /\b(data|miejsce|dnia|pesel|adres|zam|ur|urodz|stopie|symbol|rodzaj|telefon|tel|nr|numer|legitym|wiek|plec|pracowni)/;

// „Jan Adam Kowalski”, „KOWALSKI Jan” → { firstName, lastName, … }; order: 'fl' | 'lf' | '' (nie wiadomo)
function splitName(value, order) {
  const words = [];
  for (const raw of String(value || '').replace(/\(.*?\)/g, ' ').replace(/[„”"]/g, ' ').split(/[\s,;:]+/)) {
    const w = tidy(raw);
    if (!w) { if (words.length) break; continue; }
    if (NOT_NAME.has(plain(w)) || !NAME_WORD.test(w)) { if (words.length) break; if (/^(pan|pani|syn|corka)$/.test(plain(w))) continue; break; }
    words.push(w);
    if (words.length === 4) break;
    if (/[,;]$/.test(raw) && words.length >= 2) break;
  }
  if (words.length < 2) return null;
  const known = words.map((w) => firstName(w));
  let o = order || 'fl';
  // słownik imion rozstrzyga kolejność, gdy etykieta mówi co innego albo jej nie ma
  if (known[0] && !known[words.length - 1]) o = 'fl'; else if (!known[0] && known.slice(1).some(Boolean)) o = 'lf';
  const canon = (w) => { const k = firstName(w); return k && plain(k.name) === plain(w) && !/[ąćęłńóśźż]/i.test(w) ? k.name : cap(w); };
  let first, last;
  if (o === 'lf') { last = words[0]; first = words.slice(1, 3); } else { const n = words.length >= 3 && (known[1] || words.length === 3) ? 2 : 1; first = words.slice(0, n); last = words[n]; }
  if (!last || !first.length) return null;
  const fn = firstName(first[0]);
  return { firstName: first.map(canon).join(' '), lastName: cap(last), gender: fn ? fn.g : /a$/i.test(first[0]) ? 'k' : 'm', dict: !!fn };
}

// ───────────── imię i nazwisko ─────────────

const OTHER_PERSON = /(?<![a-z])(matk|ojc|ojciec|opiekun|rodzic|kurator|terapeut|psycholog|logoped|instruktor|kierowni|lekarz|przewodnicz|sporzadz|opracowa|wykona|prowadz|czlon|sekretarz|pracownik|osoby do kontaktu|osoba do kontaktu|podpis|mgr|dr|fizjoterap|rehabilitant|pielegniar|doradc)/;
const LABELS = [
  [/(imie|imiona)( \(imiona\))?\s*(i|oraz|,|\/)?\s*nazwisko/, 'fl', 10],
  [/nazwisko\s*(i|oraz|,|\/)?\s*(imie|imiona)/, 'lf', 10],
  [/^(dane )?uczestni(k|czka|ka|czki)( (wtz|warsztatu|zajec|terapii))*\s*[:\-–]/, '', 7],
  [/^(dotyczy|dla|dot\.)\s*[:\-–]?\s*(pana|pani|uczestni\p{L}+)?/u, '', 5],
  [/^(osoba|beneficjent|podopieczn\p{L}|pacjent\p{L}*|wychowan\p{L}+)\s*[:\-–]/u, '', 6]
];

// wartość etykiety: reszta komórki, następna komórka wiersza, następny wiersz
function valuesAfter(rows, ri, ci, from) {
  const row = rows[ri]; const out = [];
  const rest = row[ci].slice(from).replace(/^[\s:.\-–—_)*]+/, '').trim();
  if (rest) out.push(rest);
  for (let c = ci + 1; c < row.length && c <= ci + 2; c++) if (row[c]) { out.push(row[c]); break; }
  if (!rest && !(row.length > ci + 1)) { for (let r = ri + 1; r < Math.min(rows.length, ri + 3); r++) { const v = rows[r][Math.min(ci, rows[r].length - 1)]; if (v) { out.push(v); break; } } } else if (!rest && rows[ri + 1] && row.length > 1) { const v = rows[ri + 1][ci]; if (v) out.push(v); }
  return out;
}

function nameCandidates(rows, fileName) {
  const list = [];
  const add = (n, score, quote) => { if (n && n.lastName.length > 1) list.push({ ...n, score, quote: String(quote || '').slice(0, 160) }); };
  let sepFirst = '', sepLast = '', sepQuote = '';
  rows.forEach((row, ri) => row.forEach((cell, ci) => {
    const n = plain(cell);
    if (n.length > 2000) return;
    const prev = ri ? plain(rows[ri - 1].join(' ')) : '';
    for (const [rx, order, score] of LABELS) {
      const m = rx.exec(n);
      if (!m) continue;
      const ctx = n.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).replace(/uczestni\p{L}*/gu, '');
      if (OTHER_PERSON.test(ctx)) continue;
      const tail = cell.slice(m.index + m[0].length).replace(/^\s*(uczestni\p{L}*|osoby( niepełnosprawnej)?|wnioskodawcy|beneficjenta|podopieczne\p{L}+|wtz)?/iu, '');
      const used = cell.length - tail.length;
      for (const v of valuesAfter(rows, ri, ci, used)) { const s = splitName(v, order); if (s) { add(s, score + (s.dict ? 2 : 0), `${cell.slice(0, 60)} ${v === cell ? '' : v}`.trim()); break; } }
    }
    // inna osoba (terapeuta, lekarz, rodzic) – sprawdzane tuż przed nazwiskiem
    const mine = (i) => !OTHER_PERSON.test(n.slice(Math.max(0, i - 45), i + 1)) && !(i < 3 && OTHER_PERSON.test(prev.slice(-45)));
    {
      let m = /^nazwisko( uczestni\p{L}+| rodowe)?\s*[:\-–]?\s*/u.exec(n);
      if (m && !/rodowe/.test(m[0]) && !/imi/.test(n.slice(0, m[0].length + 8))) { const v = valuesAfter(rows, ri, ci, m[0].length)[0]; const w = tidy(String(v || '').split(/[\s,;]+/)[0]); if (w && NAME_WORD.test(w) && !NOT_NAME.has(plain(w))) { sepLast = sepLast || w; sepQuote += `${cell} ${v} `; } }
      m = /^imi(e|ona)( uczestni\p{L}+)?\s*[:\-–]?\s*/u.exec(n);
      if (m && !/nazwisk/.test(n) && !/ojca|matki|rodzic/.test(n)) { const v = valuesAfter(rows, ri, ci, m[0].length)[0]; const w = tidy(String(v || '').split(/[\s,;]+/)[0]); if (w && NAME_WORD.test(w) && !NOT_NAME.has(plain(w))) { sepFirst = sepFirst || w; sepQuote += `${cell} ${v} `; } }
      // „Jan Kowalski, ur. 12.03.1990” oraz „Pan Jan Kowalski …”
      for (const x of cell.matchAll(/((?:\p{Lu}[\p{L}-]+\s+){1,3}\p{Lu}[\p{L}-]+)\s*[,(–-]?\s*(?:ur\.|urodzon[yaą]|PESEL)/gu)) { const s = splitName(x[1].replace(/^(Pan\p{L}{0,2}|Uczestni\p{L}+)\s+/iu, ''), ''); if (s && !(!s.dict && inflectedName(s.firstName)) && mine(x.index)) add(s, 6 + (s.dict ? 2 : 0), cell); }
      for (const x of cell.matchAll(/(?:^|[\s(])(Pan|Pani)\s+((?:\p{Lu}[\p{L}-]+\s+){1,2}\p{Lu}[\p{L}-]+)/gu)) { const s = splitName(x[2], ''); if (s && mine(x.index)) add(s, 4 + (s.dict ? 2 : -2), cell); }
      // formy odmienione: „dla Pana Jana Kowalskiego”, „ocena Anny Nowakowskiej”
      for (const x of cell.matchAll(/(?<![\p{L}-])(\p{Lu}\p{L}+)(?=\s+(\p{Lu}\p{L}+(?:-\p{Lu}\p{L}+)?))/gu)) {
        const f = inflectedName(x[1]);
        if (!f || NOT_NAME.has(plain(x[2])) || firstName(x[2]) || !mine(x.index)) continue;
        const g = /\bpani\b/.test(n) ? 'k' : f.g; const ln = surnameNominative(x[2], g);
        const sure = ln.exact && (g === 'k' ? /(sk|ck|dzk)a$/.test(ln.name) || /(ow|ew)a$/.test(ln.name) : ln.name !== x[2]);
        add({ firstName: f.name, lastName: cap(ln.name), gender: g, dict: true, inflected: true }, /\b(pana|pani|panu|uczestni|dla|dotyczy)\b/.test(n) || ri < 8 ? (sure ? 5 : 3) : 2, cell);
      }
      // sam wiersz „Jan Kowalski” / „Kowalski Jan”
      if (cell.length < 60) { const s = splitName(cell.replace(/^(\d+[.)]\s*|Pan\s+|Pani\s+)/, ''), ''); const cnt = cell.split(/\s+/).length; if (s && s.dict && cnt <= 4 && mine(0)) add(s, ri < 12 ? 4 : 2, cell); }
      const t = /(?:[-–:]\s*)((?:\p{Lu}[\p{L}-]+\s+){1,2}\p{Lu}[\p{L}-]+)\s*$/u.exec(cell);
      if (t && ri < 10) { const s = splitName(t[1], ''); if (s && s.dict && mine(t.index)) add(s, 4, cell); }
    }
  }));
  if (sepFirst && sepLast) { const f = firstName(sepFirst); add({ firstName: cap(f && !/[ąćęłńóśźż]/i.test(sepFirst) ? f.name : sepFirst), lastName: cap(sepLast), gender: f ? f.g : /a$/i.test(sepFirst) ? 'k' : 'm', dict: !!f }, 11, sepQuote.trim()); }
  // nazwa pliku: „Ocena półroczna - Kowalski Jan 2024.docx”
  const words = String(fileName || '').replace(/\.[a-z0-9]{2,5}$/i, '').split(/[^\p{L}-]+/u).map(tidy).filter((w) => w.length > 2 && !NOT_NAME.has(plain(w)));
  for (let i = 0; i + 1 < words.length; i++) { const a = cap(words[i]), b = cap(words[i + 1]); if ((firstName(a) || firstName(b)) && NAME_WORD.test(a) && NAME_WORD.test(b)) add(splitName(`${a} ${b}`, ''), 4, `nazwa pliku: ${fileName}`); }
  return list;
}

const nameKey = (p) => plain(`${p.lastName} ${String(p.firstName).split(' ')[0]}`);

function bestName(rows, fileName, known) {
  const cands = nameCandidates(rows, fileName);
  const pool = new Map();
  for (const c of cands) { const k = nameKey(c); const cur = pool.get(k); if (!cur) pool.set(k, { ...c, total: c.score }); else { cur.total += Math.min(4, c.score / 2); if (c.score > cur.score || (cur.inflected && !c.inflected)) Object.assign(cur, { ...c, total: cur.total }); } }
  // osoba z kartoteki wymieniona w dokumencie
  const text = plain(rows.map((r) => r.join(' ')).join('\n'));
  for (const p of known || []) {
    const k = nameKey(p); const f = plain(String(p.firstName).split(' ')[0]), l = plain(p.lastName);
    if (pool.has(k)) pool.get(k).total += 3;
    else if (l.length > 2 && f.length > 2 && (text.includes(`${f} ${l}`) || text.includes(`${l} ${f}`))) pool.set(k, { firstName: p.firstName, lastName: p.lastName, gender: p.gender, dict: true, score: 6, total: 6, quote: `${p.firstName} ${p.lastName} (osoba z kartoteki)` });
  }
  const ranked = [...pool.values()].sort((a, b) => b.total - a.total);
  if (!ranked.length || ranked[0].total < 3) return null;
  const top = ranked[0];
  let conf = top.total >= 10 ? 0.95 : top.total >= 7 ? 0.85 : top.total >= 5 ? 0.65 : 0.45;
  if (top.inflected) conf = Math.min(conf, 0.55);
  if (!top.dict) conf = Math.min(conf, 0.75);
  if (ranked[1] && ranked[1].total > top.total - 1.5) conf = Math.min(conf, 0.5);
  return { ...top, conf, others: ranked.slice(1, 4).filter((x) => x.total >= 4).map((x) => `${x.firstName} ${x.lastName}`) };
}

// ───────────── data urodzenia ─────────────

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
function anyDate(s) {
  const t = String(s || '').replace(/([0-9])\s*,\s*(?=\d)/g, '$1.').replace(/(\d)[ ]*\.[ ]*(?=\d)/g, '$1.');
  const d = DOC.parseDate(t);
  if (d) return d;
  let m = /\b(\d{1,2})[\s.\-/]+([ivx]{1,4})[\s.\-/]+(\d{4})\b/i.exec(t);
  if (m && ROMAN[m[2].toLowerCase()]) return DOC.parseDate(`${m[1]}.${ROMAN[m[2].toLowerCase()]}.${m[3]}`);
  m = /\b(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2})\b/.exec(t);
  if (m) return DOC.parseDate(`${m[1]}.${m[2]}.${Number(m[3]) > (new Date().getFullYear() % 100) - 10 ? 19 : 20}${m[3]}`);
  return null;
}
const plausible = (iso) => { const y = Number(String(iso).slice(0, 4)); const now = new Date().getFullYear(); return y >= now - 105 && y <= now - 14; };

function birthDate(rows, text) {
  const out = [];
  const flat = String(text).replace(/(\d)\s(?=\d)/g, '$1');
  const pesel = (flat.match(/(?<!\d)\d{11}(?!\d)/g) || []).find(DOC.peselValid);
  rows.forEach((row, ri) => row.forEach((cell, ci) => {
    const n = plain(cell);
    let m = /dat[ay]( i miejsce| oraz miejsce)? ur(odz\p{L}*|\.)?/u.exec(n);
    if (m) for (const v of valuesAfter(rows, ri, ci, m.index + m[0].length)) { const d = anyDate(v.slice(0, 60)); if (d && plausible(d)) { out.push({ value: d, conf: 0.95, quote: `${cell} ${v === cell ? '' : v}`.slice(0, 140) }); break; } }
    for (const x of cell.matchAll(/(?:^|[\s,(])(?:ur\.?|urodz\.?|urodzon\p{L}*)\s*(?:się\s*)?(?:w\s+dniu|dnia|dn\.)?[:\s]*([^\n]{6,60})/giu)) { const d = anyDate(x[1].slice(0, 30)); if (d && plausible(d)) out.push({ value: d, conf: 0.9, quote: x[0].trim().slice(0, 140) }); }
  }));
  if (pesel) { const d = DOC.peselDecode(pesel); if (plausible(d.birthDate)) { const same = out.find((x) => x.value === d.birthDate); if (same) same.conf = 0.99; else if (out.length) out.push({ value: d.birthDate, conf: 0.97, quote: 'z numeru PESEL', clash: out[0].value }); else out.push({ value: d.birthDate, conf: 0.97, quote: 'z numeru PESEL' }); } }
  return { best: out.sort((a, b) => b.conf - a.conf)[0] || null, pesel: pesel || '' };
}

// ───────────── stopień i rodzaj niepełnosprawności ─────────────

const DEG = { znaczn: 'znaczny', umiarkowan: 'umiarkowany', lekk: 'lekki' };
const INTEL = /(intelektualn|umyslow|uposledz|oligofren)/;

function degreeOf(rows, text) {
  const out = [];
  const add = (stem, conf, quote, note) => out.push({ value: DEG[stem] || stem, conf, quote: String(quote).trim().slice(0, 160), note });
  rows.forEach((row, ri) => row.forEach((cell, ci) => {
    const n = plain(cell).replace(/\s+/g, ' ');
    const at = (i, len) => cell.slice(Math.max(0, i - 30), i + len + 40);
    // zaznaczona kratka: „☒ umiarkowany”, „znaczny [x]”
    if (/[☒☑✓✔]|\[\s*x\s*\]/i.test(cell) && /niepeln|stopie|znaczn.*umiarkow/.test(n)) {
      const m = /(?:[☒☑✓✔]|\[\s*x\s*\])\s*(znaczn|umiarkowan|lekk)/i.exec(plain(cell)) || (!/[☐□]\s*(znaczn|umiarkowan|lekk)/.test(plain(cell)) && /(znaczn|umiarkowan|lekk)\p{L}*\s*(?:[☒☑✓✔]|\[\s*x\s*\])/iu.exec(plain(cell)));
      if (m) { add(m[1], 0.9, cell); return; }
    }
    // lista do skreślenia („znaczny / umiarkowany / lekki”) – bez wyboru
    if (/(znaczn|umiarkowan|lekk)(y|i)[\s,/|*]+(znaczn|umiarkowan|lekk)(y|i)[\s,/|*]+(znaczn|umiarkowan|lekk)(y|i)/.test(n) && !/[☒☑]/.test(cell)) return;
    let m = /stopien\p{L}*( orzeczon\p{L}*)? (?:o )?niepelnosprawnosci/u.exec(n) || /^(orzeczon\p{L}* )?stopien\s*[:\-–]?/u.exec(n) || /(?<![a-z])stopien\s*:/.exec(n) || /orzeczeni\p{L}* o (stopniu )?niepelnosprawnosci/u.exec(n);
    if (m && !INTEL.test(n.slice(m.index, m.index + m[0].length))) for (const v of valuesAfter(rows, ri, ci, m.index + m[0].length)) { const pv = plain(v); const d = /^(?:w stopniu |stopien )?\W{0,3}(znaczn|umiarkowan|lekk)/.exec(pv) || (v.length < 60 && !INTEL.test(pv) && /(znaczn|umiarkowan|lekk)/.exec(pv)); if (d) { add(d[1], 0.95, `${cell === v ? '' : cell} ${v}`); break; } }
    for (const x of n.matchAll(/(znaczn|umiarkowan|lekk)\p{L}*\s+stopni\p{L}*(\s+\p{L}+)?/gu)) { const before = n.slice(Math.max(0, x.index - 60), x.index); if (/^\s*niepelnospr/.test(x[2] || '')) add(x[1], 0.92, at(x.index, x[0].length)); else if (!INTEL.test(before + (x[2] || ''))) add(x[1], 0.6, at(x.index, x[0].length)); }
    for (const x of n.matchAll(/niepelnospraw\p{L}*\s+(?:\p{L}+\s+)?w\s+stopniu\s+(znaczn|umiarkowan|lekk)/gu)) if (!INTEL.test(x[0])) add(x[1], 0.88, at(x.index, x[0].length));
    if (/^\W*(znaczn|umiarkowan|lekk)(y|i)\W*$/.test(n) && row.length > 1) add(/(znaczn|umiarkowan|lekk)/.exec(n)[1], 0.7, row.join(' | '));
    // dawne orzeczenia (ZUS, KIZ) – odpowiedniki według art. 5 i 62 ustawy o rehabilitacji
    for (const [rx, v, note] of OLD) { if (rx.test(n)) { add(v, 0.6, cell, note); break; } }
  }));
  const best = out.sort((a, b) => b.conf - a.conf)[0] || null;
  if (best) { const clash = out.find((x) => x.value !== best.value && x.conf >= 0.85); if (clash) { best.conf = Math.min(best.conf, 0.5); best.note = `w dokumencie jest też stopień ${clash.value}`; } }
  return best;
}
const OLD = [
  [/niezdoln\p{L}* do samodzielnej egzystencji/u, 'znaczny', 'odpowiednik orzeczenia ZUS o niezdolności do samodzielnej egzystencji'],
  [/calkowit\p{L}* niezdoln\p{L}* do pracy/u, 'umiarkowany', 'odpowiednik orzeczenia ZUS o całkowitej niezdolności do pracy'],
  [/czesciow\p{L}* niezdoln\p{L}* do pracy/u, 'lekki', 'odpowiednik orzeczenia ZUS o częściowej niezdolności do pracy'],
  [/(^|\W)(i|pierwsz\p{L}+) grup\p{L}+ inwalidzk/u, 'znaczny', 'odpowiednik I grupy inwalidzkiej'],
  [/(^|\W)(ii|drug\p{L}+) grup\p{L}+ inwalidzk/u, 'umiarkowany', 'odpowiednik II grupy inwalidzkiej'],
  [/(^|\W)(iii|trzeci\p{L}+) grup\p{L}+ inwalidzk/u, 'lekki', 'odpowiednik III grupy inwalidzkiej']
];

// rozpoznanie słowne → symbol przyczyny (propozycja do sprawdzenia, gdy w dokumencie nie ma symbolu)
const KINDS = [
  ['01-U', /(niepelnosprawn\p{L}* intelektualn|uposledz\p{L}* umyslow|zesp\p{L}* downa|oligofreni)/u],
  ['12-C', /(calosciow\p{L}* zaburze|autyzm|autysty|zesp\p{L}* aspergera|spektrum autyzmu)/u],
  ['02-P', /(schizofreni|chorob\p{L}* psychiczn|zaburzen\p{L}* psychiczn|dwubiegunow|psychoz|zaburzen\p{L}* schizoafektywn)/u],
  ['06-E', /(epilepsj|padaczk)/],
  ['03-L', /(niedoslu|gluchot|glucho|nieslysz|uszkodzen\p{L}* sluchu|chorob\p{L}* sluchu|zaburzen\p{L}* (glosu|mowy)|afazj)/u],
  ['04-O', /(niedowidz|niewidom|slabowidz|narzadu wzroku|slepot)/],
  ['05-R', /(narzadu ruchu|niepelnosprawn\p{L}* ruchow|amputacj|dystrofi)/u],
  ['10-N', /(chorob\p{L}* neurologiczn|porazen\p{L}* mozgow|mpdz|stwardnien\p{L}* rozsian|niedowlad|udar\p{L}* mozgu|parkinson)/u],
  ['07-S', /(chorob\p{L}* (ukladu )?(oddechow|krazeni)|niewydolnosc serca|astm\p{L}* oskrzel)/u],
  ['08-T', /chorob\p{L}* ukladu pokarmow/u],
  ['09-M', /chorob\p{L}* ukladu moczowo/u]
];

function codesOf(rows, text) {
  // OCR: O1-U, 0l-U, 01–U, 1O-N
  const up = String(text).toUpperCase().replace(/(?<![\p{L}\d])([O0])([1-9IL])(?=\s*[-–—.]\s*[ULPOREST MNIC](?![\p{L}]))/gu, (_m, _a, b) => '0' + (b === 'I' || b === 'L' ? '1' : b)).replace(/(?<![\p{L}\d])[IL1]([O0-2])(?=\s*[-–—.]\s*[ULPOREST MNIC](?![\p{L}]))/gu, (_m, b) => '1' + (b === 'O' ? '0' : b));
  const codes = [];
  for (const m of up.matchAll(/(?<![\d\p{L}./-])(0[1-9]|1[0-2])\s*[-–—.]?\s*([ULPORESTMNIC])(?![\p{L}\d])/gu)) { const c = `${m[1]}-${m[2]}`; if (DOC.CODES[c] && !codes.includes(c)) codes.push(c); }
  // opis rodzaju: wartość etykiety „Rodzaj niepełnosprawności / Rozpoznanie / Przyczyna” albo zdanie z rozpoznaniem
  let desc = '', quote = '';
  rows.forEach((row, ri) => row.forEach((cell, ci) => {
    if (desc) return;
    const n = plain(cell);
    const m = /(rodzaj( i stopien)?( niepelnosprawnosci| schorzenia)?|rozpoznanie( kliniczne| lekarskie| zasadnicze)?|przyczyn\p{L}* niepelnosprawnosci|schorzeni\p{L}*|diagnoza medyczna)\s*[:\-–]?/u.exec(n);
    if (!m || m.index > 25 || /symbol/.test(n.slice(0, m.index + m[0].length))) return;
    for (const v of valuesAfter(rows, ri, ci, m.index + m[0].length)) { const pv = plain(v); if (v.length > 3 && !/^(symbol|stopien|data|pesel|nr|numer|imie|nazwisko|pracownia)/.test(pv) && KINDS.some(([, rx]) => rx.test(pv))) { desc = v.replace(/\s+/g, ' ').slice(0, 220); quote = `${cell === v ? '' : cell} ${v}`.trim(); break; } }
  }));
  const guess = [];
  if (!codes.length) {
    const src = desc ? plain(desc) : plain(text);
    for (const [c, rx] of KINDS) { const m = rx.exec(src); if (m && !/(brak|bez|wyklucz\p{L}*|nie stwierdz\p{L}*)\s+(\p{L}+\s+)?$/u.test(src.slice(Math.max(0, m.index - 30), m.index))) { guess.push({ c, i: m.index, q: desc || snippet(text, m.index, m[0].length) }); } }
  }
  const sorted = guess.sort((a, b) => a.i - b.i).slice(0, 3);
  if (codes.length) return { codes: codes.slice(0, 3), conf: 0.95, desc, quote: quote || symbolQuote(rows) };
  if (sorted.length) return { codes: sorted.map((x) => x.c), conf: desc ? 0.65 : 0.5, desc: desc || '', quote: sorted[0].q, note: 'symbol ustalony z opisu – sprawdź z orzeczeniem' };
  return desc ? { codes: [], conf: 0.4, desc, quote } : null;
}
const snippet = (text, i, len) => String(text).slice(Math.max(0, i - 50), i + len + 50).replace(/\s+/g, ' ').trim();
const symbolQuote = (rows) => { const r = rows.find((x) => /(?:0\d|1[0-2])\s*[-–—]\s*[A-Z]\b/.test(x.join(' '))); return r ? r.join(' | ').slice(0, 140) : ''; };

// ───────────── rodzaj dokumentu ─────────────

function docType(text, fileName) {
  const head = plain(`${fileName} \n ${String(text).slice(0, 1500)}`);
  if (/orzeczenie o (stopniu )?niepelnosprawnosci|zespol\p{L}* (do spraw|ds\.?) orzekania|zalicz\p{L}+ do .{0,20}stopnia/u.test(head)) return 'orzeczenie';
  if (/indywidualn\p{L}+ program\p{L}* rehabilitacji|(^|\W)ipr(\W|$)/u.test(head) && !/ocen[ay]/.test(head.slice(0, 300))) return 'ipr';
  if (/(ocen[ay]|arkusz)/.test(head)) return 'ocena';
  return 'inny';
}

// „zam. ul. Długa 5/7, 33-100 Tarnów”, „zamieszkały w Tarnowie przy ul. …”
function homeAddress(text) {
  const m = /(?:zam\.|zamieszka[łl]\p{L}*)\s*:?\s*((?:w\s+\p{L}+\s+)?(?:przy\s+)?(?:(?:ul|al|os|pl)\.\s*)?\p{Lu}[^\n,;]{1,40}?\s\d+[a-zA-Z]?(?:\s*\/\s*\d+)?(?:\s*,?\s*\d{2}-\d{3}\s+\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?)?)/u.exec(String(text)) || /(?:zam\.|zamieszka[łl]\p{L}*)\s*:?\s*((?:ul|al|os|pl)\.\s*[^\n,;]{2,40}?\s\d+[a-zA-Z]?(?:\s*\/\s*\d+)?(?:\s*,?\s*\d{2}-\d{3}\s+\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?)?)/u.exec(String(text));
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
}

// ───────────── całość ─────────────

// Tabela z wieloma osobami (wykaz uczestników): nagłówek + wiersze.
function tablePeople(rows) {
  const out = [];
  const tables = new Map();
  for (const r of rows) if (r.table) { if (!tables.has(r.table)) tables.set(r.table, []); tables.get(r.table).push([...r]); }
  for (const t of tables.values()) {
    if (t.length < 2) continue;
    const head = t.findIndex((r) => { const f = new Set(r.map(imp.fieldFor).filter(Boolean)); return ['lastName', 'lastFirst', 'firstLast'].some((x) => f.has(x)) && f.size >= 2; });
    if (head < 0) continue;
    for (const r of t.slice(head + 1)) {
      const p = imp.toPerson(t[head].map((hd, i) => [hd, r[i]]));
      if (p && NAME_WORD.test(String(p.lastName).split(' ')[0]) && NAME_WORD.test(String(p.firstName).split(' ')[0]) && !NOT_NAME.has(plain(p.lastName))) out.push({ p, quote: r.filter(Boolean).join(' | ') });
    }
  }
  return out;
}

const FIELD = (value, conf, quote, note) => ({ value, conf, quote: quote || '', note: note || '' });

// → [{ firstName, lastName, gender, birthDate, pesel, address, degree, codes, desc, ... , conf: {…}, quotes, notes }]
function extractPeople({ rows, text, fileName = '', known = [], confidence = 1 }) {
  const type = docType(text, fileName);
  const many = tablePeople(rows);
  if (many.length >= 2 || (many.length === 1 && rows.length < 12 && !nameCandidates(rows, '').some((c) => c.score >= 10))) {
    return { type, people: many.map(({ p, quote }) => {
      const d = p.disability || {};
      return { gender: p.gender, pesel: p.pesel, address: p.address, disability: { ...DOC.emptyDisability(), ...d }, fields: { name: FIELD({ firstName: p.firstName, lastName: p.lastName }, 0.95 * confidence, quote), birthDate: FIELD(p.birthDate, p.birthDate ? 0.95 * confidence : 0, quote), degree: FIELD(d.degree || '', d.degree ? 0.95 * confidence : 0, quote), kind: FIELD({ codes: d.codes || [], desc: d.notes || '' }, (d.codes || []).length ? 0.95 * confidence : 0, quote) } };
    }) };
  }
  const name = bestName(rows, fileName, known);
  const bd = birthDate(rows, text);
  const deg = degreeOf(rows, text);
  const kind = codesOf(rows, text);
  const base = DOC.parsePersonal(text);
  const dis = DOC.parseDisability(text);
  if (!name && !bd.best && !deg && !kind) return { type, people: [] };
  return { type, people: [{
    gender: (bd.pesel && DOC.peselDecode(bd.pesel).gender) || (name && name.gender) || 'm', pesel: bd.pesel, address: homeAddress(text) || (/adres zam|adres( uczestni\p{L}+)?\s*:/u.test(plain(text)) || type === 'orzeczenie' ? base.address || '' : ''),
    disability: { ...DOC.emptyDisability(), number: type === 'orzeczenie' ? dis.number : '', issued: type === 'orzeczenie' ? dis.issued : '', validUntil: type === 'orzeczenie' ? dis.validUntil : '', therapy: type === 'orzeczenie' ? dis.therapy : '' },
    fields: {
      name: name ? { ...FIELD({ firstName: name.firstName, lastName: name.lastName }, name.conf * confidence, name.quote, name.inflected ? 'imię i nazwisko było odmienione – sprawdź formę' : ''), others: name.others } : FIELD({ firstName: '', lastName: '' }, 0),
      birthDate: bd.best ? FIELD(bd.best.value, bd.best.conf * confidence, bd.best.quote, bd.best.clash ? `w dokumencie wpisano inną datę niż wynika z PESEL` : '') : FIELD('', 0),
      degree: deg ? FIELD(deg.value, deg.conf * confidence, deg.quote, deg.note) : FIELD('', 0),
      kind: kind ? FIELD({ codes: kind.codes, desc: kind.desc }, kind.conf * confidence, kind.quote, kind.note) : FIELD({ codes: [], desc: '' }, 0)
    }
  }] };
}

// ───────────── łączenie wyników z wielu plików ─────────────

function near(a, b) { // najwyżej jedna różna litera (błąd OCR)
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 6) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let x = a.length - 1, y = b.length - 1; while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  return x - i <= 0 && y - i <= 0;
}

const showVal = (k, v) => (k === 'birthDate' ? String(v).split('-').reverse().join('.') : k === 'kind' ? (v.codes || []).join(', ') || v.desc : k === 'name' ? `${v.firstName} ${v.lastName}` : v);
const has = (k, f) => (k === 'name' ? !!(f.value.lastName || f.value.firstName) : k === 'kind' ? !!((f.value.codes || []).length || f.value.desc) : !!f.value);

// items: [{ file, type, person }] → wiersze do sprawdzenia; participants – kartoteka (dopasowanie istniejących osób)
function groupPeople(items, participants = []) {
  const rows = [];
  for (const { file, type, person: p0 } of items) {
    // stopień i symbol z orzeczenia są ważniejsze niż przepisane do ocen i opinii
    const p = type === 'orzeczenie' ? { ...p0, fields: { ...p0.fields, ...Object.fromEntries(['degree', 'kind'].map((k) => [k, { ...p0.fields[k], official: has(k, p0.fields[k]) && p0.fields[k].conf >= 0.7 }])) } } : p0;
    const key = has('name', p.fields.name) ? nameKey(p.fields.name.value) : '';
    const bd = p.fields.birthDate.value;
    let row = rows.find((r) => (p.pesel && r.pesel === p.pesel) || (key && r.key && (r.key === key || (near(r.key, key) && bd && r.fields.birthDate.value === bd))));
    if (!row) { row = { key, gender: p.gender, pesel: p.pesel || '', address: p.address || '', disability: { ...p.disability }, fields: JSON.parse(JSON.stringify(p.fields)), files: [file] }; rows.push(row); continue; }
    if (!row.files.includes(file)) row.files.push(file);
    if (!row.key) row.key = key;
    row.pesel = row.pesel || p.pesel || ''; row.address = row.address || p.address || '';
    for (const k of ['number', 'issued', 'validUntil', 'therapy']) if (!row.disability[k] && p.disability[k]) row.disability[k] = p.disability[k];
    for (const k of Object.keys(row.fields)) {
      const a = row.fields[k], b = p.fields[k];
      if (!has(k, b)) continue;
      if (!has(k, a)) { row.fields[k] = { ...b }; continue; }
      const same = JSON.stringify(plain(showVal(k, a.value))) === JSON.stringify(plain(showVal(k, b.value)));
      if (same) { a.official = a.official || b.official; if (!a.clash) a.conf = Math.min(0.99, Math.max(a.conf, b.conf) + 0.03); continue; }
      const win = !!a.official !== !!b.official ? (b.official ? b : a) : b.conf > a.conf ? b : a, lose = win === a ? b : a;
      const note = k === 'kind' || lose.conf < 0.5 ? win.note : `w innym dokumencie: ${showVal(k, lose.value)}`;
      const clash = k !== 'kind' && lose.conf >= 0.5;
      row.fields[k] = { ...win, note, clash, conf: clash ? Math.min(win.conf, 0.55) : win.conf };
      if (k === 'kind' && !row.fields[k].value.desc) row.fields[k].value.desc = lose.value.desc || '';
    }
  }
  return rows.map((r) => {
    const ex = participants.find((x) => (r.pesel && x.pesel === r.pesel)) || (r.key && participants.find((x) => nameKey(x) === r.key && (!x.birthDate || !r.fields.birthDate.value || x.birthDate === r.fields.birthDate.value))) || (r.key && participants.find((x) => nameKey(x) === r.key)) || null;
    return { ...r, key: undefined, existingId: ex ? ex.id : '' };
  });
}

module.exports = { extractPeople, groupPeople, splitName, bestName, birthDate, degreeOf, codesOf, docType, firstName, inflectedName, surnameNominative, nameKey, plain, anyDate, KINDS };

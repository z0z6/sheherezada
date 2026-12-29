'use strict';
// Agent dokumentów: 1) refineTemplate – rozpoznaje pola w druku warsztatu (na tekście bez danych osobowych),
// 2) fillFields – wypełnia pola dokumentu (z własnego wzoru albo budowanego od podstaw) wyłącznie z podanych faktów.
// Model niczego nie zapisuje: zwraca propozycję, a wynik jest sprawdzany (znane pola, źródła i fragmenty tekstu).
const { extractJson } = require('./providers');
const { SYSTEM, anonymizer } = require('./tasks');

const mark = (id) => `⟦${id}⟧`;
const words = (s) => String(s || '').toLocaleLowerCase('pl').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
// czy a powtarza n kolejnych słów z b (wskazówka nie może cytować treści o osobie z wrzuconego dokumentu)
function quotes(a, b, n = 5) { const w = words(a), t = ` ${words(b).join(' ')} `; for (let i = 0; i + n <= w.length; i++) if (t.includes(` ${w.slice(i, i + n).join(' ')} `)) return true; return false; }

// paras: [{ i, text }] – tekst z polami ⟦f1⟧; fields: [{ id, label, type, source, sample }] – wszystko po pseudonimizacji
async function refineTemplate(provider, { title, paras, fields, sources, scan }) {
  const prompt = `Dokument: druk używany w warsztacie terapii zajęciowej${title ? ` („${title}”)` : ''}. Powstaje z niego szablon do wypełniania dla kolejnych osób.
Dane osobowe zastąpiono znacznikami w podwójnych nawiasach klamrowych, np. {{IMIE}} – nie odtwarzaj ich. Miejsca już rozpoznane jako pola mają postać ⟦f1⟧.

Zadania:
1) "pola" – dla KAŻDEGO pola z listy: "nazwa" (krótka, po polsku, taka jak w druku), "zrodlo" (id źródła, z którego wartość wpisze się sama, albo "" gdy żadne nie pasuje), "rodzaj" ("text" – krótka wartość, "long" – opis), "wskazowka" – jedno zdanie, co i w jakiej formie wpisuje się w to pole (ogólnie, bez cytowania treści o konkretnej osobie).
2) "dodatkowe" – fragmenty stałego tekstu, które wyraźnie zmieniają się w zależności od osoby lub okresu, a nie są jeszcze polami: numer akapitu, dokładny fragment, nazwa, zrodlo, rodzaj. Nie zgłaszaj nagłówków, etykiet, podstaw prawnych ani miejsc na podpis.
${scan ? '3) "poprawki" – oczywiste błędy odczytu skanu w stałym tekście (przekręcone litery): numer akapitu, "bylo" (dokładny fragment) i "jest". Nie zmieniaj sensu ani stylu.\n' : ''}
Źródła danych (id: opis):
${sources.map((s) => `${s.id}: ${s.label}`).join('\n')}

Pola:
${JSON.stringify(fields.map((f) => ({ id: f.id, nazwa: f.label, rodzaj: f.type, zrodlo: f.source || '', przyklad: String(f.sample || '').slice(0, 500) })), null, 1)}

Dokument (numer akapitu i tekst):
${paras.map((p) => `[${p.i}] ${p.text}`).join('\n')}

Zwróć WYŁĄCZNIE obiekt JSON w bloku \`\`\`json o strukturze:
{ "pola": [ { "id": "f1", "nazwa": "…", "zrodlo": "", "rodzaj": "text", "wskazowka": "…" } ], "dodatkowe": [ { "akapit": 0, "tekst": "…", "nazwa": "…", "zrodlo": "", "rodzaj": "text" } ]${scan ? ', "poprawki": [ { "akapit": 0, "bylo": "…", "jest": "…" } ]' : ''} }`;
  const r = await provider.run({ system: SYSTEM, prompt });
  const j = extractJson(r.text);
  const byId = new Map(fields.map((f) => [f.id, f])); const src = new Set(sources.map((s) => s.id)); const para = new Map(paras.map((p) => [p.i, p.text]));
  const label = (x) => String(x || '').replace(/[{}⟦⟧]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const samples = fields.map((f) => f.sample).filter(Boolean).join(' \n ');
  const out = { fields: [], extra: [], fixes: [] };
  for (const x of Array.isArray(j.pola) ? j.pola : []) {
    const f = x && byId.get(x.id); if (!f || out.fields.some((y) => y.id === f.id)) continue;
    const hint = String(x.wskazowka || '').replace(/\s+/g, ' ').trim().slice(0, 240);
    out.fields.push({ id: f.id, label: label(x.nazwa) || f.label, source: src.has(x.zrodlo) ? x.zrodlo : '', type: x.rodzaj === 'long' ? 'long' : 'text', hint: /\{\{/.test(hint) || quotes(hint, samples) ? '' : hint });
  }
  const once = (i, t) => { const text = para.get(Number(i)); return !!text && !!t && text.split(t).length === 2 && !/[⟦⟧{}]/.test(t); };
  for (const x of Array.isArray(j.dodatkowe) ? j.dodatkowe : []) { const t = x && String(x.tekst || ''); if (x && t.trim().length >= 2 && once(x.akapit, t) && label(x.nazwa)) out.extra.push({ i: Number(x.akapit), text: t, label: label(x.nazwa), source: src.has(x.zrodlo) ? x.zrodlo : '', type: x.rodzaj === 'long' ? 'long' : 'text' }); }
  // poprawka odczytu może zmienić pojedyncze litery, nie treść
  const close = (a, b) => { if (Math.abs(a.length - b.length) > 3) return false; let d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let k = 1; k <= b.length; k++) n[k] = Math.min(d[k] + 1, n[k - 1] + 1, d[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)); d = n; } return d[b.length] <= Math.max(2, Math.floor(a.length * 0.25)); };
  if (scan) for (const x of Array.isArray(j.poprawki) ? j.poprawki : []) { const a = x && String(x.bylo || ''), b = x && String(x.jest || ''); if (x && a !== b && a.trim().length >= 3 && b.trim() && !/[⟦⟧{}\d]/.test(b) && !/\d/.test(a) && once(x.akapit, a) && close(a, b)) out.fixes.push({ i: Number(x.akapit), from: a, to: b }); }
  if (!out.fields.length && !out.extra.length) throw new Error('Agent nie rozpoznał pól w tym dokumencie.');
  return out;
}

// fields: [{ key, label, hint, type: 'text'|'long'|'table', cols, current, previous }]; facts: [{ name, text }]
async function fillFields(provider, { title, scope, fields, facts, person, refName, own }) {
  if (!fields.length) throw new Error('W tym dokumencie nie ma już pustych ani automatycznych pól do wypełnienia.');
  const an = anonymizer(person, refName); const H = (x) => an.hide(String(x || ''));
  const known = facts.filter((f) => String(f.text || '').trim());
  const list = fields.map((f, n) => ({ nr: n + 1, nazwa: H(f.label), ...(f.hint ? { wskazowka: H(f.hint) } : {}), ...(f.form ? { forma: f.form } : {}), rodzaj: { text: 'krótka wartość', long: 'opis', table: 'tabela' }[f.type], ...(f.cols ? { kolumny: f.cols } : {}), ...(f.current ? { obecna_tresc: H(f.current) } : {}), ...(f.previous ? { poprzedni_dokument: H(f.previous) } : {}) }));
  const prompt = `Wypełnij dokument warsztatu terapii zajęciowej: „${H(title)}” (${scope === 'group' ? 'dokument grupy' : 'dokument uczestnika'}).
${person && person.firstName ? `Rodzaj gramatyczny opisywanej osoby: ${person.gender === 'k' ? 'żeński (kobieta)' : 'męski (mężczyzna)'}.\n` : ''}${own ? 'To druk używany w tym warsztacie – trzymaj się nazw pól, ich przeznaczenia i formy z poprzedniego dokumentu.\n' : ''}
Fakty – jedyne źródło treści:
${known.length ? known.map((f) => `## ${f.name}\n${H(f.text)}`).join('\n\n') : '(brak)'}

Pola do wypełnienia:
${JSON.stringify(list, null, 1)}

Zasady:
- Opieraj się WYŁĄCZNIE na faktach, obecnej treści i poprzednim dokumencie. Poziom umiejętności bierz z faktów; gdy różnią się od poprzedniego dokumentu, ważniejsze są fakty.
- Gdy fakty nie dają podstaw do wypełnienia pola (np. telefon, kwota, nazwisko, data), zwróć pusty "tekst". Nie zgaduj.
- Obecną treść popraw stylistycznie i dopasuj do pola, nie zmieniając jej sensu.
- Opis: 2–6 zdań albo punkty w osobnych liniach, bez powtarzania tej samej treści w kilku polach. Krótka wartość: kilka słów.
- Gdy pole ma „forma”, trzymaj się jej: tekst ma zająć w druku podobne miejsce co we wzorze, z taką samą liczbą akapitów albo w punktach. Nie dodawaj nagłówków ani formatowania.

Zwróć WYŁĄCZNIE obiekt JSON w bloku \`\`\`json o strukturze (dla tabeli "wiersze" zamiast "tekst"):
{ "pola": [ { "nr": 1, "tekst": "…" }, { "nr": 2, "wiersze": [["…", "…"]] } ] }`;
  const r = await provider.run({ system: SYSTEM, prompt });
  const j = extractJson(r.text); const arr = Array.isArray(j) ? j : j.pola;
  if (!Array.isArray(arr)) throw new Error('Model zwrócił odpowiedź w nieoczekiwanym formacie.');
  const out = [];
  for (const x of arr) {
    const f = x && fields[Number(x.nr) - 1]; if (!f || out.some((y) => y.key === f.key)) continue;
    if (f.type === 'table') { const rows = (Array.isArray(x.wiersze) ? x.wiersze : []).filter(Array.isArray).map((row) => f.cols.map((_, i) => an.show(String(row[i] == null ? '' : row[i]).trim()))).filter((row) => row.some(Boolean)); if (rows.length) out.push({ key: f.key, label: f.label, rows }); continue; }
    const text = an.show(String(x.tekst || '').trim()); if (text && text !== String(f.current || '').trim()) out.push({ key: f.key, label: f.label, old: f.current || f.previous || '', text });
  }
  if (!out.length) throw new Error('Agent nie znalazł w danych nic, co można tu dopisać. Uzupełnij dziennik ocen albo kartę uczestnika.');
  return out;
}

module.exports = { refineTemplate, fillFields, quotes, mark };

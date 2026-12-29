'use strict';
// Atrapa Ollamy do testu e2e: odpowiada na zadania agenta przewidywalną treścią i zapisuje zapytania do pliku (kontrola prywatności).
//   node test/fake-ollama.js <plik z portem> <plik z zapytaniami>
const http = require('http');
const fs = require('fs');
const [portFile, logFile] = process.argv.slice(2);
const json = (x) => '```json\n' + JSON.stringify(x) + '\n```';
const block = (t, from) => { const i = t.indexOf(from); if (i < 0) return null; const a = t.indexOf('[', i); let d = 0; for (let k = a; k < t.length; k++) { if (t[k] === '[') d++; else if (t[k] === ']' && !--d) { try { return JSON.parse(t.slice(a, k + 1)); } catch (_) { return null; } } } return null; };
function answer(p) {
  if (p.includes('Powstaje z niego szablon')) return json({ pola: block(p, 'Pola:\n').map((f) => ({ id: f.id, nazwa: f.nazwa, zrodlo: f.zrodlo, rodzaj: f.rodzaj, wskazowka: 'Krótko i rzeczowo.' })), dodatkowe: [], poprawki: [] });
  if (p.includes('Wypełnij dokument')) return json({ pola: block(p, 'Pola do wypełnienia:\n').map((f) => (f.kolumny ? { nr: f.nr, wiersze: [f.kolumny.map(() => 'wpis agenta')] } : { nr: f.nr, tekst: `Treść agenta ${f.nr}.` })) });
  if (p.includes('Zaplanuj zajęcia')) { const bank = block(p, 'Bank zajęć pracowni'), gen = block(p, 'Bank zajęć ogólnych'); return json({ bloki: block(p, 'Bloki do wypełnienia').map((b) => ({ blok: b.blok, id: ((b.rodzaj === 'pracownia' ? bank : gen) || bank)[0].id, tytul: 'Zajęcia agenta', notatka: '' })) }); }
  if (p.includes('Zredaguj każdy opis')) return json({ items: block(p, 'poziomu jej opanowania').map((x) => ({ id: x.id, tekst: `Opis agenta. ${x.tekst}` })) });
  if (p.includes('"summary"')) return json({ summary: 'Podsumowanie agenta.', recommendations: ['Zalecenie agenta.'] });
  return json({ ok: true });
}
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
    if (req.url === '/api/version') return res.end(JSON.stringify({ version: '0.40.10' }));
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'test-model', size: 1e9, details: {} }] }));
    if (req.url === '/api/chat') { const p = JSON.parse(body).messages.map((m) => m.content).join('\n'); fs.appendFileSync(logFile, p + '\n=====\n'); let a; try { a = answer(p); } catch (e) { a = 'błąd atrapy: ' + e.stack; fs.appendFileSync(logFile, a); } return res.end(JSON.stringify({ message: { role: 'assistant', content: a } })); }
    res.statusCode = 404; res.end('{}');
  });
});
srv.listen(0, '127.0.0.1', () => fs.writeFileSync(portFile, String(srv.address().port)));
setTimeout(() => process.exit(0), 480000).unref();

'use strict';
// Zaszyfrowany plik z danymi Sheherezady (*.shz) – do przeniesienia danych na inny komputer.
//
// Kryptografia:
//  • klucz z hasła: Argon2id (RFC 9106; m = 128 MiB, t = 3, p = 4), losowa sól 32 B na każdy plik,
//  • szyfrowanie: AES-256-GCM (uwierzytelnione), losowy nonce 12 B, znacznik 16 B,
//  • nagłówek (parametry, sól, nonce) jest danymi uwierzytelnionymi (AAD) – każda zmiana pliku = błąd odczytu,
//  • zawartość przed szyfrowaniem jest kompresowana (gzip); w jawnej części pliku nie ma żadnych danych (ani dat, ani nazw).
// Hasło nie jest nigdzie zapisywane; klucz i odszyfrowane bufory są zerowane po użyciu.
//
// Układ pliku: "SHZVAULT" | wersja (1 B) | długość nagłówka (uint32 BE) | nagłówek JSON | szyfrogram | znacznik GCM (16 B)

const crypto = require('crypto');
const zlib = require('zlib');
const { argon2id } = require('hash-wasm');

const MAGIC = Buffer.from('SHZVAULT', 'ascii');
const VERSION = 1;
const KDF = { alg: 'argon2id', m: 131072, t: 3, p: 4 }; // m w KiB (128 MiB)
const TAG = 16;
const MAX_FILE = 2 * 1024 * 1024 * 1024 - 1;
const FORMAT = 'sheherezada-kopia';

// Alfabet hasła generowanego: 32 znaki bez mylących (0/O, 1/I) → 5 bitów na znak.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generatePassword(groups = 6) {
  // 6 grup × 4 znaki × 5 bitów = 120 bitów entropii
  const out = [];
  for (let g = 0; g < groups; g++) {
    let s = '';
    for (let i = 0; i < 4; i++) s += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
    out.push(s);
  }
  return out.join('-');
}

// Ostrożne oszacowanie siły hasła (bity): pula znaków × długość, z karą za powtórzenia i ciągi
// oraz połową „zniżki” za to, że ludzie układają hasła ze słów. Hasło wygenerowane = 120 bitów.
const COMMON = ['haslo', 'hasło', 'password', 'qwerty', 'sheherezada', 'warsztat', 'wtz', '123456', 'admin', 'terapia', 'zaq1', 'polska', 'ala ma kota', 'kocham'];
const GENERATED = /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){5}$/;
function passwordStrength(pw) {
  const s = String(pw || '').normalize('NFC');
  if (!s) return { bits: 0, ok: false, reason: 'Wpisz hasło.' };
  if (GENERATED.test(s)) return { bits: 120, ok: true, reason: 'Bardzo silne hasło (wygenerowane).' };
  if (s.length < 14) return { bits: 0, ok: false, reason: 'Hasło musi mieć co najmniej 14 znaków.' };
  let pool = 0;
  if (/[a-ząćęłńóśźż]/.test(s)) pool += 33;
  if (/[A-ZĄĆĘŁŃÓŚŹŻ]/.test(s)) pool += 33;
  if (/\d/.test(s)) pool += 10;
  if (/[^\p{L}\d]/u.test(s)) pool += 30;
  let eff = 0;
  const seen = new Map();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const prev = i ? s.charCodeAt(i - 1) : -9;
    const n = (seen.get(c) || 0) + 1; seen.set(c, n);
    let w = 1;
    if (Math.abs(s.charCodeAt(i) - prev) <= 1) w *= 0.4; // aaa, abc, 123
    if (n > 2) w *= 0.5;
    eff += w;
  }
  let bits = Math.round(eff * Math.log2(Math.max(pool, 10)) * 0.5);
  const low = s.toLowerCase();
  if (COMMON.some((c) => low.includes(c))) bits = Math.min(bits, 40);
  if (bits < 64) return { bits, ok: false, reason: 'Hasło jest za słabe – wydłuż je albo użyj „Wygeneruj silne hasło”.' };
  return { bits, ok: true, reason: bits >= 90 ? 'Bardzo silne hasło.' : bits >= 75 ? 'Silne hasło.' : 'Wystarczające hasło.' };
}

async function deriveKey(password, salt, kdf) {
  const pw = Buffer.from(String(password).normalize('NFC'), 'utf8');
  try {
    const key = await argon2id({ password: pw, salt, parallelism: kdf.p, iterations: kdf.t, memorySize: kdf.m, hashLength: 32, outputType: 'binary' });
    return Buffer.from(key.buffer, key.byteOffset, key.byteLength);
  } finally { pw.fill(0); }
}

function frame(header) {
  const h = Buffer.from(JSON.stringify(header), 'utf8');
  const len = Buffer.alloc(4); len.writeUInt32BE(h.length, 0);
  return Buffer.concat([MAGIC, Buffer.from([VERSION]), len, h]);
}

// payload: dowolny obiekt JSON → Buffer pliku .shz
async function seal(payload, password, opts = {}) {
  const st = passwordStrength(password);
  if (!st.ok && !opts.skipStrength) throw new Error(st.reason);
  const kdf = { ...KDF, ...(opts.kdf || {}) };
  const salt = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const head = frame({ kdf: kdf.alg, m: kdf.m, t: kdf.t, p: kdf.p, salt: salt.toString('base64'), cipher: 'aes-256-gcm', iv: iv.toString('base64') });
  const plain = zlib.gzipSync(Buffer.from(JSON.stringify({ format: FORMAT, ...payload }), 'utf8'), { level: 9 });
  const key = await deriveKey(password, salt, kdf);
  try {
    const c = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG });
    c.setAAD(head);
    const body = Buffer.concat([c.update(plain), c.final()]);
    return Buffer.concat([head, body, c.getAuthTag()]);
  } finally { key.fill(0); plain.fill(0); }
}

// Sprawdza jawną część pliku (bez hasła) – odrzuca pliki obce, uszkodzone i z niebezpiecznymi parametrami.
function inspect(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < MAGIC.length + 5 + TAG + 1 || buf.length > MAX_FILE) throw new Error('To nie jest plik kopii Sheherezady albo plik jest uszkodzony.');
  if (!buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('To nie jest plik kopii Sheherezady.');
  const ver = buf[MAGIC.length];
  if (ver !== VERSION) throw new Error('Ten plik pochodzi z nowszej wersji Sheherezady – zaktualizuj aplikację.');
  const hlen = buf.readUInt32BE(MAGIC.length + 1);
  const start = MAGIC.length + 5;
  if (hlen < 2 || hlen > 4096 || start + hlen + TAG > buf.length) throw new Error('Plik kopii jest uszkodzony.');
  let h;
  try { h = JSON.parse(buf.subarray(start, start + hlen).toString('utf8')); } catch (_) { throw new Error('Plik kopii jest uszkodzony.'); }
  const salt = Buffer.from(String(h.salt || ''), 'base64');
  const iv = Buffer.from(String(h.iv || ''), 'base64');
  const okNum = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (h.kdf !== 'argon2id' || h.cipher !== 'aes-256-gcm' || !okNum(h.m, 19456, 1048576) || !okNum(h.t, 1, 10) || !okNum(h.p, 1, 8) || salt.length < 16 || salt.length > 64 || iv.length !== 12) {
    throw new Error('Plik kopii ma nieobsługiwane lub niebezpieczne parametry szyfrowania.');
  }
  return { head: buf.subarray(0, start + hlen), body: buf.subarray(start + hlen, buf.length - TAG), tag: buf.subarray(buf.length - TAG), kdf: { m: h.m, t: h.t, p: h.p }, salt, iv };
}

async function unseal(buf, password) {
  const f = inspect(buf);
  const key = await deriveKey(password, f.salt, f.kdf);
  let plain;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, f.iv, { authTagLength: TAG });
    d.setAAD(f.head);
    d.setAuthTag(f.tag);
    plain = Buffer.concat([d.update(f.body), d.final()]);
  } catch (_) {
    throw new Error('Nieprawidłowe hasło albo plik został zmieniony lub uszkodzony.');
  } finally { key.fill(0); }
  let json;
  try { json = zlib.gunzipSync(plain, { maxOutputLength: require('buffer').constants.MAX_LENGTH }); } finally { plain.fill(0); }
  let obj;
  try { obj = JSON.parse(json.toString('utf8')); } finally { json.fill(0); }
  if (!obj || obj.format !== FORMAT) throw new Error('Plik nie zawiera danych Sheherezady.');
  return obj;
}

module.exports = { seal, unseal, inspect, passwordStrength, generatePassword, KDF, MAGIC, VERSION };

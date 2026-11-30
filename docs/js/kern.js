// Gemeinsamer Kern für Browser UND Build-Skript (Node nutzt dieselbe Datei).
// Enthält nur Normalisierung und Krypto – keine Inhalte, keine Lösungen.

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = globalThis.crypto.subtle;

/** Antworten tolerant vereinheitlichen. */
export function normalisiere(eingabe) {
  return String(eingabe ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/&/g, 'und')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

// Präfixe je Antwortart, damit Eingaben eindeutig sind.
export const antwortString = {
  text: (s) => 'text:' + normalisiere(s),
  wahl: (s) => 'wahl:' + normalisiere(s),
  paar: (s) => 'paar:' + normalisiere(s),
};

export function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(str) {
  const s = atob(str);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

export function zufall(n) {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export async function aesSchluessel(rohBytes) {
  return subtle.importKey('raw', rohBytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Aus normalisierter Antwort + Salz einen AES-Schlüssel ableiten (PBKDF2-SHA256). */
export async function schluesselAusAntwort(antwort, salz, iterationen) {
  const basis = await subtle.importKey('raw', enc.encode(antwort), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: iterationen },
    basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

export async function verschluesseln(schluessel, daten) {
  const iv = zufall(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, daten));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0); out.set(ct, 12);
  return out;
}

export async function entschluesseln(schluessel, blob) {
  const u = blob instanceof Uint8Array ? blob : new Uint8Array(blob);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, schluessel, u.subarray(12));
  return new Uint8Array(pt);
}

export const text2bytes = (s) => enc.encode(s);
export const bytes2text = (b) => dec.decode(b);

/**
 * Teil-Antwort prüfen: Liefert den 32-Byte-Teilschlüssel oder null.
 * teil = { salz, iter, huellen: [base64, ...] }
 */
export async function teilOeffnen(teil, antwort) {
  const k = await schluesselAusAntwort(antwort, unb64(teil.salz), teil.iter);
  for (const h of teil.huellen) {
    try { return await entschluesseln(k, unb64(h)); } catch { /* nächste Variante */ }
  }
  return null;
}

/** Inhaltsschlüssel = XOR aller Teilschlüssel. */
export function xorAlle(teile) {
  const out = new Uint8Array(32);
  for (const t of teile) for (let i = 0; i < 32; i++) out[i] ^= t[i];
  return out;
}

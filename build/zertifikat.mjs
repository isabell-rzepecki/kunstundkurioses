// Erzeugt ein selbst signiertes HTTPS-Zertifikat für die Handy-Vorschau im eigenen WLAN.
// Ohne Zusatzpakete: Das Zertifikat wird von Hand als DER/ASN.1 zusammengesetzt und mit Node signiert.
import crypto from 'node:crypto';

const len = (n) => {
  if (n < 0x80) return Buffer.from([n]);
  const b = [];
  while (n > 0) { b.unshift(n & 0xff); n >>= 8; }
  return Buffer.from([0x80 | b.length, ...b]);
};
const tlv = (tag, ...inhalt) => { const c = Buffer.concat(inhalt); return Buffer.concat([Buffer.from([tag]), len(c.length), c]); };
const seq = (...x) => tlv(0x30, ...x);
const set = (...x) => tlv(0x31, ...x);
const int = (buf) => tlv(0x02, buf[0] & 0x80 ? Buffer.concat([Buffer.from([0]), buf]) : buf);
const oid = (s) => {
  const t = s.split('.').map(Number);
  const out = [40 * t[0] + t[1]];
  for (const v of t.slice(2)) {
    const b = [v & 0x7f];
    let x = v >> 7;
    while (x > 0) { b.unshift((x & 0x7f) | 0x80); x >>= 7; }
    out.push(...b);
  }
  return tlv(0x06, Buffer.from(out));
};
const utf8 = (s) => tlv(0x0c, Buffer.from(s, 'utf8'));
const zeit = (d) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const ip4 = (s) => Buffer.from(s.split('.').map(Number));

export function erzeugeZertifikat(ips = []) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const sha256Rsa = seq(oid('1.2.840.113549.1.1.11'), Buffer.from([0x05, 0x00]));
  const name = seq(set(seq(oid('2.5.4.3'), utf8('Kunst & Kurioses Vorschau'))));
  const jetzt = new Date();
  const bis = new Date(jetzt.getTime() + 365 * 24 * 3600 * 1000);
  const san = seq(
    tlv(0x82, Buffer.from('localhost')),
    ...['127.0.0.1', ...ips].map((ip) => tlv(0x87, ip4(ip))),
  );
  const erweiterungen = tlv(0xa3, seq(seq(oid('2.5.29.17'), tlv(0x04, san))));
  const tbs = seq(
    tlv(0xa0, int(Buffer.from([2]))), // Version 3
    int(crypto.randomBytes(12)),
    sha256Rsa,
    name,
    seq(zeit(jetzt), zeit(bis)),
    name,
    spki,
    erweiterungen,
  );
  const signatur = crypto.sign('sha256', tbs, privateKey);
  const der = seq(tbs, sha256Rsa, tlv(0x03, Buffer.concat([Buffer.from([0]), signatur])));
  const pem = (b, typ) => `-----BEGIN ${typ}-----\n${b.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END ${typ}-----\n`;
  return { cert: pem(der, 'CERTIFICATE'), key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

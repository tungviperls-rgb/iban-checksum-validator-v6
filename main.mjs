import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Fast bulk IBAN checksum validation.
//
// The rearranged IBAN (body, then the 4 header characters) is folded
// into a running remainder mod 97, two characters at a time. A pair
// table indexed by the two raw bytes packs, for every [A-Z0-9] pair,
//   (multiplier mod 97) << 7 | (pair value mod 97) + 1
// where a digit contributes 1 decimal digit and a letter 2. The
// multiplier mod 97 is 3 (digit,digit), 30 (mixed) or 9 (letter,letter),
// which also identifies the header pattern: country pair must give 9,
// check-digit pair must give 3. Invalid pairs (spaces, lowercase, any
// other byte) map to 0.
//
// One step is r = RED[r * (t >> 7) + (t & 127)]. RED[x] = (x - 1) % 97
// for every x a valid step can produce (x <= 96*30 + 97 = 2977; the +1
// packed into the table keeps x >= 1). An invalid pair gives x = 0 and
// RED[0] is a large sentinel; every further step from the sentinel
// lands in RED's sentinel region and stays there, so a single check
// (r > 96) after the line routes it to the slow path. No per-character
// branches, no division, no allocation in the hot loop.
const SENT = 10000;
const RED = new Int32Array(SENT * 30 + 256).fill(SENT);
for (let i = 1; i <= 2977; i++) RED[i] = (i - 1) % 97;

const PAIR = new Int32Array(65536); // invalid pairs stay 0
const SINGLE = new Int32Array(256);
{
  const chars = [];
  for (let c = 48; c <= 57; c++) chars.push([c, 10, c - 48]); // digit
  for (let c = 65; c <= 90; c++) chars.push([c, 100, c - 55]); // letter
  for (const [c, m, v] of chars) SINGLE[c] = ((m % 97) << 7) | ((v % 97) + 1);
  for (const [a, ma, va] of chars) {
    for (const [b, mb, vb] of chars) {
      PAIR[a | (b << 8)] = (((ma * mb) % 97) << 7) | (((va * mb + vb) % 97) + 1);
    }
  }
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Slow path: strip spaces, uppercase, then validate the cleaned form.
// Returns [cc0, cc1, valid01]. Reached only for lines the fast path
// cannot take as-is (spaces, lowercase, stray bytes, bad length/header).
const clean = new Uint8Array(40);
function slow(buf, s, e) {
  let n = 0; // cleaned length, counted in full, stored up to 40
  for (let i = s; i < e; i++) {
    let c = buf[i];
    if (c === 32) continue;
    if (c >= 97 && c <= 122) c -= 32;
    if (n < 40) clean[n] = c;
    n++;
  }
  if (n < 2 || clean[0] < 65 || clean[0] > 90 || clean[1] < 65 || clean[1] > 90) {
    return [88, 88, 0]; // 'XX'
  }
  const cc0 = clean[0], cc1 = clean[1];
  if (n < 15 || n > 34) return [cc0, cc1, 0];
  if (clean[2] < 48 || clean[2] > 57 || clean[3] < 48 || clean[3] > 57) return [cc0, cc1, 0];
  let r = 0;
  for (let i = 4; i < n; i++) {
    const t = SINGLE[clean[i]];
    r = RED[r * (t >> 7) + (t & 127)]; // invalid byte -> sentinel
  }
  for (let i = 0; i < 4; i++) {
    const t = SINGLE[clean[i]];
    r = RED[r * (t >> 7) + (t & 127)];
  }
  return [cc0, cc1, r === 1 ? 1 : 0];
}

function processFile(buf) {
  // Local aliases keep the hot loop off module-scope lookups.
  const P = PAIR, R = RED, S = SINGLE;
  const len = buf.length;
  let cap = len > 1048576 ? (len >> 1) + 1048576 : 1048576;
  let out = Buffer.allocUnsafe(cap);
  let op = 0;
  let s = 0;
  while (s < len) {
    let e = buf.indexOf(10, s);
    if (e === -1) e = len;
    let end = e;
    if (end > s && buf[end - 1] === 13) end--; // CRLF
    const L = end - s;
    let cc0, cc1, valid;
    if (L >= 15 && L <= 34) {
      const h0 = P[buf[s] | (buf[s + 1] << 8)];
      const h1 = P[buf[s + 2] | (buf[s + 3] << 8)];
      if ((h0 >> 7) === 9 && (h1 >> 7) === 3) {
        // Clean [A-Z]{2}[0-9]{2} header; fold body pairs, then header.
        let r = 0;
        let i = s + 4;
        while (i + 2 <= end) {
          const t = P[buf[i] | (buf[i + 1] << 8)];
          r = R[r * (t >> 7) + (t & 127)];
          i += 2;
        }
        if (i < end) {
          const t = S[buf[i]];
          r = R[r * (t >> 7) + (t & 127)];
        }
        r = R[r * (h0 >> 7) + (h0 & 127)];
        r = R[r * (h1 >> 7) + (h1 & 127)];
        if (r > 96) {
          [cc0, cc1, valid] = slow(buf, s, end); // body had a stray byte
        } else {
          cc0 = buf[s]; cc1 = buf[s + 1];
          valid = r === 1 ? 1 : 0;
        }
      } else {
        [cc0, cc1, valid] = slow(buf, s, end);
      }
    } else {
      [cc0, cc1, valid] = slow(buf, s, end);
    }
    if (op + 11 > cap) {
      const bigger = Buffer.allocUnsafe(cap * 2);
      out.copy(bigger, 0, 0, op);
      out = bigger;
      cap *= 2;
    }
    out[op++] = cc0;
    out[op++] = cc1;
    out[op++] = 32;
    if (valid) {
      out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
    } else {
      out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
    }
    s = e + 1;
  }
  return out.subarray(0, op);
}

for (const name of readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const buf = readFileSync(inDir + '/' + name);
  writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', processFile(buf));
}

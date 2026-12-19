// Bulk IBAN validator: one pass over the raw bytes, no strings per line.
// Spaces are skipped and a-z folded to A-Z as bytes arrive. The first four
// characters belong at the end of the mod-97 number, so instead of rotating
// we accumulate the tail (chars 5+) in `rem` and the head's 6-digit value
// (two letters = 2 digits each, two check digits) in `head`, then combine:
// total = tail * 10^6 + head. Valid iff shape, length 15..34 and total%97==1.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, chmodSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);

// Lookup tables over all 256 byte values.
// KIND: 0 = other, 1 = digit, 2 = letter. VAL: digit value or letter 10..35.
// UP: upper-case byte for letters.
const KIND = new Int8Array(256);
const VAL = new Int8Array(256);
const UP = new Uint8Array(256);
for (let c = 48; c <= 57; c++) { KIND[c] = 1; VAL[c] = c - 48; }
for (let c = 65; c <= 90; c++) { KIND[c] = 2; VAL[c] = c - 55; UP[c] = c; }
for (let c = 97; c <= 122; c++) { KIND[c] = 2; VAL[c] = c - 87; UP[c] = c - 32; }

// Answers are written straight into a preallocated buffer: at most 11 bytes
// ("XX INVALID\n") per line, and real lines are longer than that, so the
// input size is a safe first guess; grow only for floods of empty lines.
let out = Buffer.allocUnsafe(Math.max(1024, buf.length));
let o = 0;
let pos = 0;      // non-space characters seen on this line
let bad = false;  // shape violation anywhere on the line
let rem = 0;      // tail value, reduced mod 97 only when it grows past 1e7
let head = 0;     // numeric value of first 4 chars (6 digits when well-formed)
let cc1 = 88, cc2 = 88, firstLetter = false, ccOk = false; // XX unless both lead letters

function endLine() {
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2);
    out.copy(bigger);
    out = bigger;
  }
  const valid = !bad && pos >= 15 && pos <= 34 && (rem * 1000000 + head) % 97 === 1;
  out[o++] = ccOk ? cc1 : 88;
  out[o++] = ccOk ? cc2 : 88;
  out[o++] = 32;
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68;
  }
  out[o++] = 10;
  pos = 0; bad = false; rem = 0; head = 0; cc1 = 88; cc2 = 88; firstLetter = false; ccOk = false;
}

for (let i = 0; i < buf.length; i++) {
  const b = buf[i];
  if (b === 10) { endLine(); continue; }        // LF
  if (b === 32) continue;                        // space: stripped
  const kind = KIND[b];
  if (pos < 2) {                                 // country letters
    if (kind === 2) {
      if (pos === 0) { cc1 = UP[b]; firstLetter = true; }
      else if (firstLetter) { cc2 = UP[b]; ccOk = true; }
      head = head * 100 + VAL[b];
    } else bad = true;
  } else if (pos < 4) {                          // check digits
    if (kind === 1) head = head * 10 + VAL[b];
    else bad = true;
  } else if (kind === 1) {
    rem = rem * 10 + VAL[b];
    if (rem > 10000000) rem %= 97;
  } else if (kind === 2) {
    rem = rem * 100 + VAL[b];
    if (rem > 10000000) rem %= 97;
  } else bad = true;
  pos++;
}
if (buf.length > 0 && buf[buf.length - 1] !== 10) endLine();

mkdirSync(outDir, { recursive: true, mode: 0o755 });
const outPath = outDir + '/' + name.replace(/\.in$/, '.out');
writeFileSync(outPath, out.subarray(0, o), { mode: 0o644 });
chmodSync(outPath, 0o644);

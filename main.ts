// Last-line deduper: keep each distinct line once, at its last
// occurrence, in the order of those last occurrences.
// Reads the only file in /input (<id>.in), writes /output/<id>.out.
// INPUT_DIR/OUTPUT_DIR overrides exist only for the local self-test.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const inDir = process.env.INPUT_DIR || "/input";
const outDir = process.env.OUTPUT_DIR || "/output";
const name = readdirSync(inDir)[0];
const id = name.endsWith(".in") ? name.slice(0, -3) : name;
const buf = readFileSync(inDir + "/" + name);
const n = buf.length;
const outPath = outDir + "/" + id + ".out";

if (n === 0) {
  writeFileSync(outPath, buf);
} else {
  const imul = Math.imul;

  // Output is built backwards into the tail of `out`: scanning the input
  // from the end, the first meeting of a line is its last occurrence, so
  // kept lines copied backwards end up in forward order. One spare byte
  // covers a missing final LF (output always ends with a single LF).
  const out = Buffer.allocUnsafe(n + 1);
  let writePos = n + 1;

  // Open-addressing hash table, interleaved [hash, start + 1] pairs;
  // start + 1 == 0 marks an empty slot. Sized from the input length and
  // doubled at 70% load, so probing stays short even for tiny lines.
  let cap = 16;
  while (cap * 4 < n) cap <<= 1;
  let mask = cap - 1;
  let threshold = (cap * 7 / 10) | 0;
  let table = new Int32Array(cap * 2);
  let count = 0;

  function grow() {
    const old = table;
    cap <<= 1;
    mask = cap - 1;
    threshold = (cap * 7 / 10) | 0;
    table = new Int32Array(cap * 2);
    for (let j = 0; j < old.length; j += 2) {
      const sp = old[j + 1];
      if (sp !== 0) {
        const x = old[j];
        let idx = x & mask;
        while (table[(idx << 1) + 1] !== 0) idx = (idx + 1) & mask;
        table[idx << 1] = x;
        table[(idx << 1) + 1] = sp;
      }
    }
  }

  // Backward scan: hash each line's bytes in reverse (FNV-1a style, full
  // line, so planted collisions for a forward/sampled hash do not carry
  // over), and at each LF boundary look the line up. Every hash hit is
  // verified byte-for-byte, so a collision can only cost time.
  // `end` excludes a trailing LF: it terminates the last line rather
  // than starting an extra empty one. i == -1 is the start-of-file
  // boundary for the first line.
  const end = buf[n - 1] === 10 ? n - 1 : n;
  let h = 0x811c9dc5;
  let len = 0;
  for (let i = end - 1; i >= -1; i--) {
    if (i >= 0) {
      const b = buf[i];
      if (b !== 10) {
        h = imul(h ^ b, 0x01000193);
        len++;
        continue;
      }
    }
    const start = i + 1;
    // Avalanche the hash (with length) before taking table index bits.
    let x = h ^ len;
    x ^= x >>> 16;
    x = imul(x, 0x85ebca6b);
    x ^= x >>> 13;
    let idx = x & mask;
    for (;;) {
      const base = idx << 1;
      const sp = table[base + 1];
      if (sp === 0) {
        table[base] = x;
        table[base + 1] = start + 1;
        count++;
        writePos -= len + 1;
        out[writePos + len] = 10;
        if (len > 64) buf.copy(out, writePos, start, start + len);
        else for (let k = 0; k < len; k++) out[writePos + k] = buf[start + k];
        if (count > threshold) grow();
        break;
      }
      if (table[base] === x) {
        const s = sp - 1;
        // Same line iff the bytes match and the stored line ends exactly
        // there: the byte after the stored segment is LF or EOF. A
        // shorter stored line mismatches at its LF byte; a longer one
        // fails this terminator test. No separate length array needed.
        if (s + len <= n && (s + len === n || buf[s + len] === 10)) {
          let same = true;
          if (len > 64) {
            same = buf.compare(buf, s, s + len, start, start + len) === 0;
          } else {
            for (let k = 0; k < len; k++) {
              if (buf[start + k] !== buf[s + k]) { same = false; break; }
            }
          }
          if (same) break; // duplicate: an earlier occurrence, drop it
        }
      }
      idx = (idx + 1) & mask;
    }
    h = 0x811c9dc5;
    len = 0;
  }
  writeFileSync(outPath, out.subarray(writePos));
}

// Last-Line Deduper — Node 22, no arguments.
// Reads the only file in /input (<id>.in), writes /output/<id>.out.
// INPUT_DIR / OUTPUT_DIR env vars override the directories for local tests;
// the grader sets neither, so the defaults are what run there.
//
// Method: walk the raw Buffer backwards line by line (LF is the only line
// separator). The first time a line is met from the end is its last
// occurrence, so kept lines are exactly the first meetings. Membership is an
// open-addressing hash table over byte ranges of the input buffer; every hash
// hit is verified byte-for-byte, so hash collisions (planted or accidental)
// can only cost time, never correctness. Kept lines are compacted in place
// from the end of the buffer, which preserves their forward order.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

const inputDir = process.env.INPUT_DIR || "/input";
const outputDir = process.env.OUTPUT_DIR || "/output";

const names = readdirSync(inputDir);
let inName = "";
for (const n of names) {
  if (n.endsWith(".in")) { inName = n; break; }
}
if (!inName) inName = names[0];
const id = inName.endsWith(".in") ? inName.slice(0, -3) : inName;

const buf = readFileSync(inputDir + "/" + inName);
const n = buf.length;

// Hash table: parallel arrays, slot = one distinct line seen so far.
// starts[i] = byte offset of the line, -1 = empty slot.
let cap = 1024;
while (cap < n / 4 && cap < 4194304) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let hashes = new Int32Array(cap);
let used = 0;

function grow() {
  const oldStarts = starts, oldLens = lens, oldHashes = hashes;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  hashes = new Int32Array(cap);
  for (let i = 0; i < oldStarts.length; i++) {
    const s = oldStarts[i];
    if (s < 0) continue;
    let slot = oldHashes[i] & mask;
    while (starts[slot] >= 0) slot = (slot + 1) & mask;
    starts[slot] = s;
    lens[slot] = oldLens[i];
    hashes[slot] = oldHashes[i];
  }
}

// Returns -1 if this exact line was already met (i.e. this is not its last
// occurrence); otherwise records it and returns its table slot, so the caller
// can repoint the slot when in-place compaction moves the line's bytes.
function seenBefore(start, len) {
  if ((used + 1) * 10 > cap * 7) grow();
  // Hash: full bytes for short lines; length + head/middle/tail sample for
  // long ones. Sampling is safe because hits are byte-verified below.
  let h = (2166136261 ^ len) | 0;
  if (len <= 48) {
    for (let i = start; i < start + len; i++) {
      h = Math.imul(h ^ buf[i], 16777619);
    }
  } else {
    const mid = start + (len >> 1) - 8;
    const tail = start + len - 16;
    for (let i = start; i < start + 16; i++) h = Math.imul(h ^ buf[i], 16777619);
    for (let i = mid; i < mid + 16; i++) h = Math.imul(h ^ buf[i], 16777619);
    for (let i = tail; i < tail + 16; i++) h = Math.imul(h ^ buf[i], 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;

  let slot = h & mask;
  for (;;) {
    const s = starts[slot];
    if (s < 0) {
      starts[slot] = start;
      lens[slot] = len;
      hashes[slot] = h;
      used++;
      return slot;
    }
    if (hashes[slot] === h && lens[slot] === len) {
      let equal = true;
      if (len > 64) {
        // Offset form of Buffer.compare: same byte check, but no subarray
        // views allocated per hash hit.
        equal = buf.compare(buf, start, start + len, s, s + len) === 0;
      } else {
        for (let i = 0; i < len; i++) {
          if (buf[s + i] !== buf[start + i]) { equal = false; break; }
        }
      }
      if (equal) return -1;
    }
    slot = (slot + 1) & mask;
  }
}

let out;
if (n === 0) {
  out = buf;
} else if (buf[n - 1] === 10) {
  // Official shape: every line ends with one LF. Compact kept lines in place
  // from the end; the destination never starts before the source line, and
  // Buffer.copy handles the overlap.
  let writeEnd = n;
  let lineEnd = n - 1; // index of the LF ending the current line
  for (;;) {
    const lf = lineEnd === 0 ? -1 : buf.lastIndexOf(10, lineEnd - 1);
    const start = lf + 1;
    const len = lineEnd - start;
    const slot = seenBefore(start, len);
    if (slot >= 0) {
      writeEnd -= len + 1;
      if (writeEnd !== start) buf.copy(buf, writeEnd, start, start + len);
      buf[writeEnd + len] = 10;
      // The line's bytes now live in the compacted tail; later comparisons
      // must read them there, not at the (possibly overwritten) original.
      starts[slot] = writeEnd;
    }
    if (lf < 0) break;
    lineEnd = lf;
  }
  out = buf.subarray(writeEnd);
} else {
  // Tolerated shape: last line has no trailing LF. Collect kept ranges in
  // backward order, then write them forward with one LF each.
  const keptStarts = [];
  const keptLens = [];
  let total = 0;
  let lineEnd = n;
  for (;;) {
    const lf = lineEnd === 0 ? -1 : buf.lastIndexOf(10, lineEnd - 1);
    const start = lf + 1;
    const len = lineEnd - start;
    if (seenBefore(start, len) >= 0) {
      keptStarts.push(start);
      keptLens.push(len);
      total += len + 1;
    }
    if (lf < 0) break;
    lineEnd = lf; // previous line's content ends just before this LF
  }
  out = Buffer.alloc(total);
  let pos = 0;
  for (let i = keptStarts.length - 1; i >= 0; i--) {
    buf.copy(out, pos, keptStarts[i], keptStarts[i] + keptLens[i]);
    pos += keptLens[i];
    out[pos++] = 10;
  }
}

try { mkdirSync(outputDir, { recursive: true }); } catch { /* exists */ }
writeFileSync(outputDir + "/" + id + ".out", out);

import fs from 'node:fs';
import path from 'node:path';

const INPUT_DIR = process.env.INPUT_DIR || '/input';
const OUTPUT_DIR = process.env.OUTPUT_DIR || '/output';

// Pick the first regular file in /input (sorted by name for determinism).
let inputName = null;
try {
  const names = fs.readdirSync(INPUT_DIR).sort();
  // Prefer a "<id>.in" file if the directory holds anything else.
  const orderedNames = [
    ...names.filter((n) => n.endsWith('.in')),
    ...names.filter((n) => !n.endsWith('.in')),
  ];
  for (const name of orderedNames) {
    try {
      if (fs.statSync(path.join(INPUT_DIR, name)).isFile()) {
        inputName = name;
        break;
      }
    } catch {
      // Ignore entries that vanish or cannot be stat'ed.
    }
  }
} catch {
  inputName = null;
}

if (inputName !== null) {
  const buf = fs.readFileSync(path.join(INPUT_DIR, inputName));
  const len = buf.length;

  // Map from 32-bit line hash -> entry [start, end, lastLineIndex],
  // or an array of such entries when distinct lines collide on the hash.
  const byHash = new Map();
  let lineIndex = 0;
  let start = 0;

  while (start < len) {
    // Native memchr-style scan for the next newline.
    let nl = buf.indexOf(10, start);
    const hasNewline = nl !== -1;
    if (!hasNewline) nl = len;
    const end = nl; // line is buf[start..end), excluding '\n'

    // FNV-1a hash over the raw line bytes, seeded with the length.
    // Long lines hash 4 bytes per step; short lines stay byte-wise.
    // (Same line => same length => same path, so hashes stay consistent;
    // any collision is resolved by the byte comparison below.)
    let h = (0x811c9dc5 ^ (end - start)) | 0;
    let i = start;
    if (end - start >= 16) {
      const chunkEnd = end - 3;
      for (; i < chunkEnd; i += 4) {
        h = Math.imul(h ^ buf.readUInt32LE(i), 0x01000193);
      }
    }
    for (; i < end; i++) {
      h = Math.imul(h ^ buf[i], 0x01000193);
    }
    h ^= h >>> 16;

    const existing = byHash.get(h);
    if (existing === undefined) {
      byHash.set(h, [start, end, lineIndex]);
    } else if (typeof existing[0] === 'number') {
      // Single entry in this bucket: compare bytes to rule out collision.
      if (
        existing[1] - existing[0] === end - start &&
        buf.compare(buf, start, end, existing[0], existing[1]) === 0
      ) {
        existing[0] = start;
        existing[1] = end;
        existing[2] = lineIndex;
      } else {
        byHash.set(h, [existing, [start, end, lineIndex]]);
      }
    } else {
      // Collision bucket: find the byte-identical entry, if any.
      let found = null;
      for (let i = 0; i < existing.length; i++) {
        const e = existing[i];
        if (
          e[1] - e[0] === end - start &&
          buf.compare(buf, start, end, e[0], e[1]) === 0
        ) {
          found = e;
          break;
        }
      }
      if (found !== null) {
        found[0] = start;
        found[1] = end;
        found[2] = lineIndex;
      } else {
        existing.push([start, end, lineIndex]);
      }
    }

    lineIndex++;
    if (!hasNewline) break;
    start = nl + 1;
  }

  // Place each unique line at its last-occurrence index (linear, no sort),
  // then emit in that order.
  const ordered = new Array(lineIndex);
  let outSize = 0;
  for (const bucket of byHash.values()) {
    if (typeof bucket[0] === 'number') {
      ordered[bucket[2]] = bucket;
      outSize += bucket[1] - bucket[0] + 1;
    } else {
      for (const e of bucket) {
        ordered[e[2]] = e;
        outSize += e[1] - e[0] + 1;
      }
    }
  }

  // Every output line is newline-terminated (empty input -> empty output).
  const out = Buffer.allocUnsafe(outSize);
  let offset = 0;
  for (let i = 0; i < lineIndex; i++) {
    const e = ordered[i];
    if (e === undefined) continue;
    buf.copy(out, offset, e[0], e[1]);
    offset += e[1] - e[0];
    out[offset++] = 10;
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const outputName = inputName.endsWith('.in')
    ? inputName.slice(0, -3) + '.out'
    : inputName;
  fs.writeFileSync(path.join(OUTPUT_DIR, outputName), out.subarray(0, offset));
}

// Self-test for main.ts: runs it as the grader does (no arguments, one
// <id>.in in the input dir, expects <id>.out), with INPUT_DIR/OUTPUT_DIR
// pointed at temp dirs. Run: node test.mjs
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;

function run(input) {
  const root = mkdtempSync(join(tmpdir(), "dedup-"));
  const inDir = join(root, "input"), outDir = join(root, "output");
  mkdirSync(inDir); mkdirSync(outDir);
  writeFileSync(join(inDir, "case1.in"), input);
  const r = spawnSync(process.execPath, [join(here, "main.ts")], {
    env: { ...process.env, INPUT_DIR: inDir, OUTPUT_DIR: outDir },
    encoding: "buffer",
  });
  if (r.status !== 0) throw new Error("exit " + r.status + ": " + r.stderr);
  return readFileSync(join(outDir, "case1.out"));
}

function check(name, input, expected) {
  const got = run(Buffer.isBuffer(input) ? input : Buffer.from(input, "utf8"));
  const want = Buffer.isBuffer(expected) ? expected : Buffer.from(expected, "utf8");
  if (got.equals(want)) { pass++; console.log("ok   " + name); }
  else {
    fail++;
    console.log("FAIL " + name);
    console.log("  input:    " + JSON.stringify(input.toString()));
    console.log("  expected: " + JSON.stringify(want.toString()));
    console.log("  got:      " + JSON.stringify(got.toString()));
  }
}

// Brief example 1 (corrected answer has cherry first).
check("brief example", "apple\nbanana\ncherry\nbanana\ndate\napple\n",
  "cherry\nbanana\ndate\napple\n");
check("single line", "only\n", "only\n");
check("all same", "x\nx\nx\n", "x\n");
check("no duplicates", "a\nb\nc\n", "a\nb\nc\n");
check("empty file", "", "");
check("one empty line", "\n", "\n");
check("empty lines dedup", "a\n\nb\n\na\n", "b\n\na\n");
check("no trailing newline", "a\nb\na", "b\na\n");
check("no trailing newline single", "abc", "abc\n");
check("blanks and tabs distinct", "a\na \na\t\n a\na\n", "a \na\t\n a\na\n");
check("case distinct", "Apple\napple\nApple\n", "apple\nApple\n");
check("leading zeros distinct", "01\n1\n01\n", "1\n01\n");
check("js object names", "__proto__\nconstructor\n__proto__\ntoString\n",
  "constructor\n__proto__\ntoString\n");
check("numeric lines keep order", "10\n2\n10\n1\n", "2\n10\n1\n");
check("unicode composed vs decomposed",
  "caf\u00e9\ncafe\u0301\ncaf\u00e9\n", "cafe\u0301\ncaf\u00e9\n");
check("emoji and CJK", "\u732b\n\ud83d\ude00\n\u732b\n", "\ud83d\ude00\n\u732b\n");
check("U+2028 inside line", "a\u2028b\nc\na\u2028b\n", "c\na\u2028b\n");
check("BOM kept as bytes", "\ufeffx\ny\n\ufeffx\n", "y\n\ufeffx\n");
check("long line shift (overlap copy)", "abcd\na\na\n", "abcd\na\n");
const long1 = "L".repeat(70000);
const long2 = "L".repeat(69999) + "M";
check("very long alike lines", long1 + "\n" + long2 + "\n" + long1 + "\n",
  long2 + "\n" + long1 + "\n");
check("single huge line", "z".repeat(200000) + "\n", "z".repeat(200000) + "\n");

// Fuzz against a naive reference.
function naive(lines) {
  const last = new Map();
  lines.forEach((l, i) => last.set(l, i));
  return [...last.entries()].sort((a, b) => a[1] - b[1]).map(([l]) => l);
}
let seed = 123456789;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pool = ["", "a", "bb", "ccc", "a ", " A", "\u00e9", "e\u0301", "123", "0123",
  "__proto__", "x".repeat(100), "y".repeat(99) + "z", "\t", "  "];
let fuzzOk = true;
for (let t = 0; t < 200; t++) {
  const count = 1 + Math.floor(rnd() * 60);
  const lines = Array.from({ length: count }, () => pool[Math.floor(rnd() * pool.length)]);
  const input = lines.join("\n") + "\n";
  const expected = naive(lines).join("\n") + "\n";
  const got = run(Buffer.from(input, "utf8")).toString("utf8");
  if (got !== expected) {
    fuzzOk = false;
    console.log("FAIL fuzz case " + t + ": " + JSON.stringify(input));
    break;
  }
}
if (fuzzOk) { pass++; console.log("ok   fuzz x200 vs naive reference"); } else fail++;

// Perf smoke: 600k short lines with repeats.
{
  const lines = [];
  for (let i = 0; i < 600000; i++) lines.push("code" + (i * 7919 % 50000));
  const input = Buffer.from(lines.join("\n") + "\n", "utf8");
  const t0 = Date.now();
  const got = run(input);
  const ms = Date.now() - t0;
  const expected = Buffer.from(naive(lines).join("\n") + "\n", "utf8");
  if (got.equals(expected)) { pass++; console.log("ok   perf smoke 600k lines in " + ms + "ms (incl. node start)"); }
  else { fail++; console.log("FAIL perf smoke output mismatch"); }
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);

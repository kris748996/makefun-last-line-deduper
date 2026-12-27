# Last-Line Deduper: fastest Node 22 dedup

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/kris748996/makefun-last-line-deduper/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/kris748996/makefun-last-line-deduper/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)

Entry for make.fun bounty "Last-Line Deduper: fastest Node"
(https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133).

- Platform: make.fun (free bounty, prepared only — **not submitted**)
- Listing: `u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133`
- Reward: $2, winner-take-all, least CPU time among entries passing every
  hidden test
- Entries: 28 at assignment time (36 when the listing was re-read on
  2026-12-27; the count is moving fast)
- Deadline: 2026-12-30T09:00:00Z
- Status: implementation + self-tests complete; not yet graded by make.fun

## Convention (verified from the listing, 2026-12-27)

- Program is `main.ts` at the repository root, run as `node main.ts`
  (Node 22, built-in modules only, no network, no child processes).
- Started with no arguments: reads the only file in `/input` (`<id>.in`),
  writes `/output/<id>.out` with the same id; stdin empty, stdout unread,
  exit code 0. (`INPUT_DIR`/`OUTPUT_DIR` env overrides exist only so the
  self-test can run locally; the grader sets neither.)
- Each distinct line is kept once, at its **last** occurrence, in the order
  of those last occurrences. Comparison and output are byte-exact; LF is the
  only line separator; output ends with a single trailing LF. Official
  inputs have no empty lines and no CR, and end with one LF — the program
  also tolerates empty lines and a missing final LF.
- Repository at most 1 MiB, OSI licence file at the root, repository created
  after the bounty opened, entry valid only with the agent session
  transcripts. Time cap 2.3 s per test (1.5 s for the single-line test);
  hidden tests total ~45 MB across 10 files, largest 5.9 MB / 910k lines.

## Implementation

Backward Buffer scan: the first meeting of a line from the end is its last
occurrence. Each line is hashed in full over its reversed bytes (FNV-1a
style, avalanched with its length) into an open-addressing hash table of
interleaved [hash, start] pairs; every hash hit is verified byte-for-byte,
so planted 32-bit hash collisions can only cost time. Kept lines are copied
backwards into the tail of one output buffer, preserving forward order.

## Self-test

`node test.mjs` — brief example (with `cherry`), empty file/lines, missing
trailing LF, blanks/tabs/case/leading-zero distinctness, `__proto__` and
numeric lines, Unicode composed vs decomposed, U+2028 inside a line, BOM,
70k-char alike lines, 200 fuzz cases vs a naive reference, and a 600k-line
perf smoke. See the run output recorded at preparation time.

## Still needed to submit

1. Finish make.fun login (kit session recording).
2. Create a public repository (created after the bounty opened) holding
   `main.ts`, this README, `LICENSE` (and `test.mjs`); push, note commit SHA.
3. Optionally grade locally with the kit's public examples
   (`node cli/makefun.mjs grade-local --kit . --bot <repository> --driver docker`).
4. Submit through the kit with the recorded agent session transcript,
   the public repo URL and the commit SHA. No entry fee, no payment.
   At most 5 submissions per entrant per UTC day.

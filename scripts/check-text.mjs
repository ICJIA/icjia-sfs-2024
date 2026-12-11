#!/usr/bin/env node
/**
 * check-text.mjs — compare every built page's visible text with a snapshot.
 *
 * Catches the upgrade that builds green and ships broken prose: Astro 7's
 * `compressHTML` default joined words across inline tags on all 11 pages
 * ("Visit theResources page", "© 2026Illinois Criminal Justice…") and no
 * other check noticed. See scripts/lib/page-text.mjs for how text is
 * extracted and why block-level whitespace is ignored.
 *
 *   pnpm build && pnpm check:text        # compare, exit 1 on any difference
 *   pnpm build && pnpm check:text:update # accept the current build's text
 *
 * The snapshots in tests/snapshots/text/ are the site's words. When you
 * change wording on purpose (edit a markdown page, add a page), this check
 * fails by design: read the diff, confirm it shows your edit and nothing
 * else, then run `pnpm check:text:update` and commit the snapshot with the
 * change.
 */
import fs from "node:fs";
import path from "node:path";
import { pageText } from "./lib/page-text.mjs";

const DIST = "dist";
const SNAP = "tests/snapshots/text";
const UPDATE = process.argv.includes("--update");

if (!fs.existsSync(path.join(DIST, "index.html"))) {
  console.error("dist/index.html not found. Run `pnpm build` first.");
  process.exit(1);
}

const pages = fs.readdirSync(DIST).filter((f) => f.endsWith(".html")).sort();
const current = new Map(
  pages.map((f) => [f.replace(/\.html$/, ".txt"), pageText(fs.readFileSync(path.join(DIST, f), "utf8"))]),
);

if (UPDATE) {
  fs.mkdirSync(SNAP, { recursive: true });
  for (const f of fs.readdirSync(SNAP)) {
    if (f.endsWith(".txt") && !current.has(f)) fs.rmSync(path.join(SNAP, f));
  }
  for (const [name, text] of current) fs.writeFileSync(path.join(SNAP, name), text);
  console.log(`Wrote ${current.size} snapshots to ${SNAP}/. Review the git diff before committing.`);
  process.exit(0);
}

/** Minimal line diff (LCS). Pages are under ~300 lines, so O(n·m) is fine. */
function diffLines(a, b) {
  const n = a.length, m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { i++; j++; }
    else if (t[i + 1][j] >= t[i][j + 1]) out.push(`  - ${a[i++]}`);
    else out.push(`  + ${b[j++]}`);
  }
  while (i < n) out.push(`  - ${a[i++]}`);
  while (j < m) out.push(`  + ${b[j++]}`);
  return out;
}

const saved = fs.existsSync(SNAP) ? fs.readdirSync(SNAP).filter((f) => f.endsWith(".txt")) : [];
let failed = 0;

for (const [name, text] of current) {
  const file = path.join(SNAP, name);
  const page = "/" + name.replace(/\.txt$/, "").replace(/^index$/, "");
  if (!fs.existsSync(file)) {
    failed++;
    console.error(`✗ ${page}: no snapshot (new page?)`);
    continue;
  }
  const want = fs.readFileSync(file, "utf8");
  if (want === text) continue;
  failed++;
  const d = diffLines(want.split("\n"), text.split("\n"));
  console.error(`✗ ${page}: visible text changed (- snapshot, + this build)`);
  console.error(d.slice(0, 40).join("\n"));
  if (d.length > 40) console.error(`  … ${d.length - 40} more lines`);
}
for (const name of saved) {
  if (!current.has(name)) {
    failed++;
    console.error(`✗ snapshot ${name} has no page in dist/ (page removed?)`);
  }
}

if (failed) {
  console.error(
    `\nText check FAILED on ${failed} page(s).\n` +
      "If the diff shows only wording you meant to change: pnpm check:text:update, then commit the snapshots.\n" +
      "If it shows joined words or text you did not touch, the build has regressed; do not update.",
  );
  process.exit(1);
}
console.log(`✓ Text check passed: ${current.size} pages match their snapshots.`);

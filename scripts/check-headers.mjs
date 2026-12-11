#!/usr/bin/env node
/**
 * check-headers.mjs — fail when netlify.toml and public/_headers disagree.
 *
 * The production header rules are written twice: `[[headers]]` in
 * netlify.toml and public/_headers. Netlify applies both, so an edit made
 * to only one of them ships a half-applied change. `pnpm check:csp` covers
 * the script hashes; this covers every other header and every other CSP
 * directive.
 *
 *   pnpm check:headers
 *
 * The `[[context.*.headers]]` blocks in netlify.toml are preview-only and
 * have no counterpart in _headers, so they are not compared.
 */
import fs from "node:fs";
import { parseHeadersFile, parseNetlifyToml } from "./lib/headers.mjs";

/** @returns {string[]} one human-readable line per difference */
export function diffRules(tomlRules, fileRules) {
  const problems = [];
  const index = (rules, label) => {
    const map = new Map();
    for (const r of rules) {
      if (map.has(r.for)) problems.push(`${label}: path ${r.for} is declared twice`);
      map.set(r.for, r.values);
    }
    return map;
  };
  const a = index(tomlRules, "netlify.toml");
  const b = index(fileRules, "public/_headers");

  for (const p of new Set([...a.keys(), ...b.keys()])) {
    if (!a.has(p)) { problems.push(`${p}: in public/_headers but not netlify.toml`); continue; }
    if (!b.has(p)) { problems.push(`${p}: in netlify.toml but not public/_headers`); continue; }
    const av = a.get(p);
    const bv = b.get(p);
    const lower = (o) => new Map(Object.entries(o).map(([k, v]) => [k.toLowerCase(), [k, v]]));
    const al = lower(av);
    const bl = lower(bv);
    for (const k of new Set([...al.keys(), ...bl.keys()])) {
      const name = (al.get(k) ?? bl.get(k))[0];
      if (!al.has(k)) problems.push(`${p}: ${name} is in public/_headers but not netlify.toml`);
      else if (!bl.has(k)) problems.push(`${p}: ${name} is in netlify.toml but not public/_headers`);
      else if (al.get(k)[1] !== bl.get(k)[1]) {
        problems.push(
          `${p}: ${name} differs\n    netlify.toml:    ${al.get(k)[1]}\n    public/_headers: ${bl.get(k)[1]}`,
        );
      }
    }
  }

  // A catch-all Cache-Control silently overrides every per-path cache rule
  // (red/blue finding R7). Keep it out for good.
  for (const [label, map] of [["netlify.toml", a], ["public/_headers", b]]) {
    const all = map.get("/*");
    if (all && Object.keys(all).some((k) => k.toLowerCase() === "cache-control")) {
      problems.push(`${label}: the /* rule sets Cache-Control, which overrides the per-path cache rules`);
    }
  }
  return problems;
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const tomlRules = parseNetlifyToml(fs.readFileSync("netlify.toml", "utf8"));
  const fileRules = parseHeadersFile(fs.readFileSync("public/_headers", "utf8"));
  const problems = diffRules(tomlRules, fileRules);
  if (problems.length) {
    for (const p of problems) console.error(`✗ ${p}`);
    console.error(`\nHeader check FAILED: ${problems.length} difference(s). Make the same edit in both files.`);
    process.exit(1);
  }
  const count = tomlRules.reduce((n, r) => n + Object.keys(r.values).length, 0);
  console.log(`✓ Header check passed: ${tomlRules.length} rules, ${count} headers identical in netlify.toml and public/_headers.`);
}

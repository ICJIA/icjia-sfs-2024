#!/usr/bin/env node
/**
 * csp-hashes.mjs — print every unique sha256 hash for inline <script>s
 * across dist/. Run after `pnpm build` whenever a CSP report shows a
 * blocked inline script; copy the list into netlify.toml + _headers.
 *
 *   pnpm build && node scripts/csp-hashes.mjs
 *
 * With --check (`pnpm check:csp`) it also verifies every hash is present in
 * every CSP block of netlify.toml and public/_headers and exits 1 if not.
 * The Netlify build runs this, so a stale hash fails the deploy.
 */
import fs from "node:fs";
import path from "node:path";
import c from "node:crypto";

const DIST = "dist";
const hashes = new Map();

function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && e.name.endsWith(".html")) {
      const html = fs.readFileSync(p, "utf8");
      // Match every <script>…</script> WITHOUT a src= attribute. We capture
      // the attribute string (group 1) so we can skip data blocks — CSP
      // doesn't enforce on type="application/ld+json" or any other
      // non-executable type, so hashing them only adds noise.
      const rx = /<script\b((?![^>]*\bsrc=)[^>]*)>([\s\S]*?)<\/script>/g;
      let m;
      while ((m = rx.exec(html)) !== null) {
        const attrs = m[1] ?? "";
        const body = m[2];
        if (/\btype\s*=\s*["']?application\/ld\+json/i.test(attrs)) continue;
        const h =
          "sha256-" +
          c.createHash("sha256").update(body, "utf8").digest("base64");
        if (!hashes.has(h)) {
          hashes.set(h, {
            preview: body.slice(0, 80).replace(/\s+/g, " ").trim(),
            files: new Set(),
          });
        }
        hashes.get(h).files.add(p.replace(DIST + "/", ""));
      }
    }
  }
}

walk(DIST);

console.log(`Found ${hashes.size} unique inline-script hashes:\n`);
for (const [h, info] of hashes) {
  const fileList = [...info.files];
  const scope =
    fileList.length > 5 ? `${fileList.length} files` : fileList.join(", ");
  console.log(`'${h}'`);
  console.log(`  in: ${scope}`);
  console.log(`  preview: ${info.preview}`);
  console.log();
}

console.log("CSP script-src snippet (paste after 'self'):");
console.log([...hashes.keys()].map((h) => `'${h}'`).join(" "));

// ---------------------------------------------------------------------------
// --check: fail (exit 1) when an inline script in dist/ is not hash-allowed
// by every CSP block in netlify.toml and public/_headers. Wired into the
// Netlify build command, so a stale hash fails the deploy instead of
// silently CSP-blocking the nav drawer in production (which is what an
// Astro upgrade does: it re-minifies inline scripts and rotates hashes).
// ---------------------------------------------------------------------------
if (process.argv.includes("--check")) {
  const needed = [...hashes.keys()];
  let failed = false;
  let blocks = 0;
  for (const file of ["netlify.toml", "public/_headers"]) {
    const text = fs.readFileSync(file, "utf8");
    // One CSP block = from a `script-src` directive to the next `object-src`
    // (the last directive in every block). Comment lines are skipped so the
    // prose in netlify.toml that mentions script-src isn't read as a policy.
    const live = text
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    const rx = /script-src\s[\s\S]*?object-src/g;
    let m;
    let n = 0;
    while ((m = rx.exec(live)) !== null) {
      n++;
      blocks++;
      const allowed = new Set(m[0].match(/sha256-[A-Za-z0-9+/=]+/g) ?? []);
      for (const h of needed) {
        if (!allowed.has(h)) {
          failed = true;
          console.error(
            `✗ ${file} CSP block #${n}: missing '${h}'\n    (${hashes.get(h).preview})`,
          );
        }
      }
      for (const h of allowed) {
        if (!hashes.has(h))
          console.warn(`! ${file} CSP block #${n}: stale hash '${h}' matches no inline script`);
      }
    }
    if (n === 0) {
      failed = true;
      console.error(`✗ ${file}: no CSP block found`);
    }
  }
  if (hashes.size === 0) {
    failed = true;
    console.error("✗ no inline scripts found in dist/ — did the build run?");
  }
  if (failed) {
    console.error(
      "\nCSP check FAILED. Paste the snippet above into every script-src in netlify.toml and public/_headers.",
    );
    process.exit(1);
  }
  console.log(`\n✓ CSP check passed: ${needed.length} inline-script hashes present in all ${blocks} CSP blocks.`);
}

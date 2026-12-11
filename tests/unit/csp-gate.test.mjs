// The CSP gate (`pnpm check:csp`) is what stops a stale script hash from
// reaching production, so prove it both passes and fails. Each case runs
// the real script against a throwaway project directory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../scripts/csp-hashes.mjs", import.meta.url));
const INLINE = 'document.documentElement.dataset.ready="1"';
const HASH = "sha256-" + createHash("sha256").update(INLINE).digest("base64");
const csp = (hash) => `default-src 'self'; script-src 'self' '${hash}'; object-src 'none'`;

function project({ tomlHash = HASH, fileHash = HASH, html } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sfs-csp-"));
  fs.mkdirSync(path.join(dir, "dist"));
  fs.mkdirSync(path.join(dir, "public"));
  fs.writeFileSync(
    path.join(dir, "dist/index.html"),
    html ?? `<html><head><script type="application/ld+json">{"a":1}</script><script>${INLINE}</script><script src="/x.js"></script></head></html>`,
  );
  fs.writeFileSync(
    path.join(dir, "netlify.toml"),
    `# script-src is mentioned in this comment and must not count as a policy\n[[headers]]\n  for = "/*"\n  [headers.values]\n    Content-Security-Policy = "${csp(tomlHash)}"\n`,
  );
  fs.writeFileSync(path.join(dir, "public/_headers"), `/*\n  Content-Security-Policy: ${csp(fileHash)}\n`);
  return dir;
}

function run(dir) {
  const r = spawnSync(process.execPath, [SCRIPT, "--check"], { cwd: dir, encoding: "utf8" });
  fs.rmSync(dir, { recursive: true, force: true });
  return r;
}

const STALE = "sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

test("passes when every CSP block allows the inline script", () => {
  const r = run(project());
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /CSP check passed: 1 inline-script hashes present in all 2 CSP blocks/);
});

test("fails when netlify.toml has a stale hash", () => {
  const r = run(project({ tomlHash: STALE }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /netlify\.toml CSP block #1: missing/);
});

test("fails when public/_headers has a stale hash", () => {
  const r = run(project({ fileHash: STALE }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /public\/_headers CSP block #1: missing/);
});

test("ignores JSON-LD data blocks and external scripts", () => {
  const r = run(project());
  assert.doesNotMatch(r.stdout, /"a":1/);
  assert.match(r.stdout, /Found 1 unique inline-script hashes/);
});

test("fails when the build has no inline scripts at all (empty or missing build)", () => {
  const r = run(project({ html: "<html></html>" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no inline scripts found/);
});

// Unit tests for the header-rule helpers and the drift check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHeadersFile, parseNetlifyToml, headersFor } from "../../scripts/lib/headers.mjs";
import { diffRules } from "../../scripts/check-headers.mjs";

const FILE = `# comment
/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/*
  X-Frame-Options: SAMEORIGIN
  Content-Security-Policy: default-src 'self'; img-src 'self'
`;

const TOML = `
[build]
  command = "pnpm build"

[[headers]]
  for = "/_astro/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "SAMEORIGIN"
    # a comment inside the block
    Content-Security-Policy = """\\
default-src 'self'; \\
img-src 'self'\\
"""

[[context.deploy-preview.headers]]
  for = "/*"
  [context.deploy-preview.headers.values]
    Content-Security-Policy = "default-src *"
`;

test("_headers and netlify.toml parse to the same rules", () => {
  const a = parseNetlifyToml(TOML);
  const b = parseHeadersFile(FILE);
  assert.deepEqual(a, b);
  assert.equal(a.length, 2, "context blocks are not production rules");
  assert.deepEqual(diffRules(a, b), []);
});

test("a header value that differs is reported", () => {
  const b = parseHeadersFile(FILE.replace("img-src 'self'", "img-src 'self' data:"));
  const problems = diffRules(parseNetlifyToml(TOML), b);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Content-Security-Policy differs/);
});

test("a header present in only one file is reported", () => {
  const b = parseHeadersFile(FILE + "  Referrer-Policy: no-referrer\n");
  assert.match(diffRules(parseNetlifyToml(TOML), b).join("\n"), /Referrer-Policy is in public\/_headers but not netlify\.toml/);
});

test("a path present in only one file is reported", () => {
  const b = parseHeadersFile(FILE + "\n/*.pdf\n  Cache-Control: public, max-age=86400\n");
  assert.match(diffRules(parseNetlifyToml(TOML), b).join("\n"), /\/\*\.pdf: in public\/_headers but not netlify\.toml/);
});

test("a catch-all Cache-Control is rejected even when both files agree (R7)", () => {
  const file = FILE.replace("\n/*\n", "\n/*\n  Cache-Control: public, max-age=0, must-revalidate\n");
  const toml = TOML.replace('X-Frame-Options = "SAMEORIGIN"', 'X-Frame-Options = "SAMEORIGIN"\n    Cache-Control = "public, max-age=0, must-revalidate"');
  const problems = diffRules(parseNetlifyToml(toml), parseHeadersFile(file));
  assert.equal(problems.length, 2, problems.join("\n"));
  for (const p of problems) assert.match(p, /overrides the per-path cache rules/);
});

test("headersFor merges every matching rule", () => {
  const rules = parseHeadersFile(FILE);
  assert.deepEqual(Object.keys(headersFor(rules, "/_astro/app.abc.js")).sort(), ["Cache-Control", "Content-Security-Policy", "X-Frame-Options"]);
  assert.deepEqual(Object.keys(headersFor(rules, "/about")).sort(), ["Content-Security-Policy", "X-Frame-Options"]);
});

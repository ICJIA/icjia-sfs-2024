// The Node and pnpm versions are written in four places. CI's first run
// failed because two of them had fallen below what Astro requires while
// Netlify quietly built with something newer. Keep them in step.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { parse } from "smol-toml";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const netlify = parse(fs.readFileSync("netlify.toml", "utf8")).build.environment;
const workflow = fs.readFileSync(".github/workflows/ci.yml", "utf8");

const num = (v) => v.split(".").map(Number);
const gte = (a, b) => {
  const [x, y] = [num(a), num(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return true;
};
const minimum = (range) => range.match(/>=\s*(\d+\.\d+\.\d+)/)?.[1];

test("CI and Netlify build with the same Node version", () => {
  const ci = workflow.match(/node-version:\s*"([^"]+)"/)?.[1];
  assert.equal(ci, netlify.NODE_VERSION, "ci.yml node-version and netlify.toml NODE_VERSION differ");
});

test(".nvmrc names the same Node version", () => {
  assert.equal(fs.readFileSync(".nvmrc", "utf8").trim().replace(/^v/, ""), netlify.NODE_VERSION);
});

test("the pinned Node version satisfies Astro and package.json engines", () => {
  const require = createRequire(import.meta.url);
  const astroPkg = JSON.parse(
    fs.readFileSync(require.resolve("astro/package.json"), "utf8"),
  );
  const astroMin = minimum(astroPkg.engines.node);
  const ownMin = minimum(pkg.engines.node);
  assert.ok(astroMin && ownMin);
  assert.ok(gte(netlify.NODE_VERSION, astroMin), `NODE_VERSION ${netlify.NODE_VERSION} is below Astro's minimum ${astroMin}`);
  assert.ok(gte(ownMin, astroMin), `package.json engines.node (>=${ownMin}) admits versions Astro ${astroPkg.version} rejects (needs >=${astroMin})`);
  assert.ok(gte(netlify.NODE_VERSION, ownMin), "NODE_VERSION is below package.json engines.node");
});

test("pnpm is pinned to one version everywhere", () => {
  assert.equal(pkg.packageManager, `pnpm@${netlify.PNPM_VERSION}`);
});

// tests/dist/ was once swallowed by the `dist/` rule in .gitignore: the file
// existed locally, never reached the repository, and `node --test` on a glob
// that matches nothing exits 0. So CI ran zero tests and reported success.
test("every test glob in package.json matches at least one file", () => {
  const globs = Object.values(pkg.scripts).flatMap((s) => [...s.matchAll(/"(tests\/[^"]+)"/g)].map((m) => m[1]));
  assert.ok(globs.length >= 2, "no test globs found in package.json scripts");
  for (const g of globs) {
    const [dir, pattern] = [g.slice(0, g.lastIndexOf("/")), g.slice(g.lastIndexOf("/") + 1)];
    const rx = new RegExp("^" + pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
    const found = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => rx.test(f)) : [];
    assert.ok(found.length > 0, `${g} matches no files`);
  }
});

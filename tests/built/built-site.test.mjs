// Assertions on the built site in dist/. Run: pnpm build && pnpm test:built
//
// Each test pins down something the December 2026 red/blue review either
// fixed or checked and found sound (README > Security), so it stays that way.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const DIST = "dist";
const pages = new Map();

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

before(() => {
  assert.ok(fs.existsSync(path.join(DIST, "index.html")), "dist/ is missing. Run `pnpm build` first.");
  for (const f of fs.readdirSync(DIST).filter((f) => f.endsWith(".html"))) {
    pages.set(f, fs.readFileSync(path.join(DIST, f), "utf8"));
  }
});

test("the expected pages are built", () => {
  for (const f of ["index.html", "404.html", "about.html", "accessibility.html", "childhood-exposure.html", "privacy.html", "program-summary.html", "research.html", "resources.html", "search.html", "sites.html"]) {
    assert.ok(pages.has(f), `${f} was not built`);
  }
});

test("JSON-LD parses and contains no raw '<' (R5)", () => {
  for (const [name, html] of pages) {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length, 1, `${name}: expected one JSON-LD block`);
    const raw = blocks[0][1];
    assert.ok(!raw.includes("<"), `${name}: JSON-LD contains a raw "<"`);
    const data = JSON.parse(raw);
    assert.equal(data["@type"], "WebPage", name);
    assert.ok(data.name && data.url, `${name}: JSON-LD is missing name or url`);
  }
});

test("search index holds page text only: no CSS, markup or comments (R6)", () => {
  const docs = JSON.parse(fs.readFileSync(path.join(DIST, "search-index.json"), "utf8"));
  assert.ok(docs.length >= 9, "search index is missing pages");
  for (const d of docs) {
    assert.ok(d.title && d.url.startsWith("/"), `bad entry: ${JSON.stringify(d).slice(0, 80)}`);
    assert.doesNotMatch(d.url, /^\/\//, `${d.url}: protocol-relative URL in the index`);
    assert.doesNotMatch(d.body, /<\/?[a-z!]/i, `${d.url}: markup in the index`);
    assert.doesNotMatch(d.body, /@media|\{[^}]*:[^}]*\}|-->/, `${d.url}: CSS or a comment in the index`);
    assert.ok(d.body.length > 100, `${d.url}: body is suspiciously short`);
  }
  assert.ok(!docs.some((d) => /^\/(404|search)$/.test(d.url)), "404 or search page is in the index");
});

test("every target=_blank link carries rel=noopener", () => {
  for (const [name, html] of pages) {
    for (const [tag] of html.matchAll(/<a\b[^>]*\btarget="_blank"[^>]*>/g)) {
      assert.match(tag, /\brel="[^"]*\bnoopener\b/, `${name}: ${tag.slice(0, 120)}`);
    }
  }
});

test("no inline event handlers and no javascript: URLs", () => {
  for (const [name, html] of pages) {
    const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "");
    assert.doesNotMatch(body, /<[a-z][^>]*\son[a-z]+\s*=/i, `${name}: inline event handler`);
    assert.doesNotMatch(body, /(href|src)\s*=\s*["']?\s*javascript:/i, `${name}: javascript: URL`);
  }
});

test("the only third-party script is Plausible; no third-party images, frames or styles", () => {
  for (const [name, html] of pages) {
    const srcs = [...html.matchAll(/<(script|img|iframe|source|link)\b[^>]*?\b(?:src|href)="(https?:)?\/\/([^/"]+)[^"]*"[^>]*>/g)];
    for (const [tag, el, , host] of srcs) {
      if (el === "link" && /\brel="(canonical|alternate)"/.test(tag)) continue;
      assert.ok(el === "script" && host === "plausible.icjia.cloud", `${name}: unexpected third-party <${el}> from ${host}`);
    }
  }
});

test("no data: images (img-src does not allow them) (R8)", () => {
  for (const [name, html] of pages) assert.ok(!html.includes("data:image"), `${name}: data: image`);
});

test("no http:// subresources (mixed content)", () => {
  for (const [name, html] of pages) {
    assert.doesNotMatch(html, /<(script|img|iframe|link|source)\b[^>]*\b(src|href)="http:\/\//, name);
  }
});

test("no source maps and no generator tag are shipped", () => {
  const files = walk(DIST);
  assert.deepEqual(files.filter((f) => f.endsWith(".map")), []);
  for (const f of files.filter((f) => f.endsWith(".js"))) {
    assert.ok(!fs.readFileSync(f, "utf8").includes("sourceMappingURL"), `${f} references a source map`);
  }
  for (const [name, html] of pages) assert.doesNotMatch(html, /<meta[^>]+name="generator"/i, name);
});

test("nothing unexpected is published at the site root", () => {
  const top = fs.readdirSync(DIST).filter((f) => !f.endsWith(".html")).sort();
  assert.deepEqual(top, ["_astro", "_headers", "favicon.ico", "llms.txt", "og-image.png", "robots.txt", "search-index.json", "sitemap-0.xml", "sitemap-index.xml"]);
  assert.deepEqual(walk(DIST).filter((f) => /(^|\/)\.(env|git)|\.(bak|orig|log|sql|zip)$/i.test(f)), []);
});

test("dist/_headers is the checked-in public/_headers", () => {
  assert.equal(fs.readFileSync(path.join(DIST, "_headers"), "utf8"), fs.readFileSync("public/_headers", "utf8"));
});

test("the sitemap lists real pages and leaves out 404 and search", () => {
  const xml = fs.readFileSync(path.join(DIST, "sitemap-0.xml"), "utf8");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 9);
  for (const loc of locs) {
    assert.ok(loc.startsWith("https://sfs.icjia.illinois.gov"), loc);
    assert.doesNotMatch(loc, /\/(404|search)\/?$/);
    const p = new URL(loc).pathname.replace(/\/$/, "");
    assert.ok(pages.has((p === "" ? "index" : p.slice(1)) + ".html"), `${loc} has no built page`);
  }
});

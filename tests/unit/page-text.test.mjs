// Unit tests for the visible-text extractor behind `pnpm check:text`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageText } from "../../scripts/lib/page-text.mjs";

const page = (body) => `<!doctype html><html><head><title>T</title><style>p{}</style></head><body>${body}</body></html>`;

test("a word joined to an inline tag shows up as a joined word", () => {
  const good = pageText(page("<p>Visit the <a href='/r'>Resources</a> page</p>"));
  const bad = pageText(page("<p>Visit the<a href='/r'>Resources</a> page</p>"));
  assert.equal(good, "Visit the Resources page\n");
  assert.equal(bad, "Visit theResources page\n");
  assert.notEqual(good, bad);
});

test("the Astro 7 footer regression is visible", () => {
  const good = pageText(page("<p>&copy; <span data-footer-year>2026</span> Illinois Criminal Justice Information Authority</p>"));
  const bad = pageText(page("<p>&copy; <span data-footer-year>2026</span>Illinois Criminal Justice Information Authority</p>"));
  assert.equal(good, "© YEAR Illinois Criminal Justice Information Authority\n");
  assert.equal(bad, "© YEARIllinois Criminal Justice Information Authority\n");
});

test("whitespace between blocks is ignored", () => {
  const a = pageText(page("<h1>Title</h1><p>One.</p><p>Two.</p>"));
  const b = pageText(page("<h1>Title</h1>\n\n   <p>One.</p>  <p>Two.</p>\n"));
  assert.equal(a, b);
  assert.equal(a, "Title\nOne.\nTwo.\n");
});

test("scripts, styles, comments and <head> are not text", () => {
  assert.equal(
    pageText(page("<p>Shown</p><script>var hidden = 1</script><style>.x{}</style><!-- note -->")),
    "Shown\n",
  );
});

test("the footer year is masked so snapshots don't expire", () => {
  const a = pageText(page("<p>&copy; <span data-footer-year>2026</span> ICJIA</p>"));
  const b = pageText(page("<p>&copy; <span data-footer-year>2031</span> ICJIA</p>"));
  assert.equal(a, b);
});

test("entities are decoded", () => {
  assert.equal(pageText(page("<p>Ages 0&nbsp;&ndash;&nbsp;5 &amp; families &#8212; &#x2014;</p>")), "Ages 0 – 5 & families — —\n");
});

test("a newline inside a paragraph is a space, not a new line", () => {
  assert.equal(pageText(page("<p>Visit the\n   <a href='/r'>Resources</a>\n page</p>")), "Visit the Resources page\n");
});

test("a '>' inside a quoted attribute does not end the tag", () => {
  assert.equal(pageText(page('<div class="md:[&>*:first-child]:order-2 a">Text</div>')), "Text\n");
});

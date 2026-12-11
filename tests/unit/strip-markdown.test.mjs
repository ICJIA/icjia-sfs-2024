// Unit tests for the search-index text stripper. Run: pnpm test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { stripMarkdown } from "../../src/lib/strip-markdown.ts";

test("keeps prose, drops markdown syntax", () => {
  assert.equal(
    stripMarkdown("## History\n\nIn **June 1999**, the _U.S._ Department of ~~Health~~ Justice."),
    "History In June 1999, the U.S. Department of Health Justice.",
  );
});

test("keeps a link's label and drops its URL", () => {
  assert.equal(
    stripMarkdown("See the [Resources page](/resources) and [ICJIA](https://icjia.illinois.gov)."),
    "See the Resources page and ICJIA.",
  );
});

test("drops images, list markers and blockquote markers", () => {
  assert.equal(
    stripMarkdown("![A photo](/a.jpg)\n\n- one\n* two\n1. three\n> quoted"),
    "one two three quoted",
  );
});

test("drops fenced and inline code", () => {
  assert.equal(stripMarkdown("before\n```js\nconst secret = 1;\n```\nafter `x = 2` end"), "before after end");
});

// Red/blue finding R6: the tag strip removed <style> and </style> but kept
// the CSS between them, so ~200 lines of /sites table CSS were searchable.
test("drops <style> blocks with their contents (R6)", () => {
  const out = stripMarkdown(
    "Current SFS Programs\n\n<style>\n/* Two layouts from one table. */\n.sfs-sites td { padding: 4px }\n@media (min-width: 768px) { .sfs-sites { display: table } }\n</style>\n\nAgency list",
  );
  assert.equal(out, "Current SFS Programs Agency list");
});

test("drops <script> blocks with their contents", () => {
  assert.equal(stripMarkdown("a <script>document.title = 'x'</script> b"), "a b");
  assert.equal(stripMarkdown("a <SCRIPT type=module>\nlet y\n</SCRIPT > b"), "a b");
});

test("drops HTML comments, including multi-line maintainer notes (R6)", () => {
  assert.equal(
    stripMarkdown("Center for Childhood Resilience <!-- link removed 2026-06-10:\n  site serves an invalid TLS certificate --> The Attachment Project"),
    "Center for Childhood Resilience The Attachment Project",
  );
});

test("removes inline tags but keeps their text", () => {
  assert.equal(stripMarkdown('Ages 0<sup>1</sup> to 5<br>and <a href="/x">families</a>'), "Ages 0 1 to 5 and families");
});

test("output never contains markup", () => {
  const out = stripMarkdown('<div class="x"><style>a{b:c}</style><p>Text</p><!-- n --></div>');
  assert.equal(out, "Text");
  assert.doesNotMatch(out, /[<>{}]/);
});

test("empty and whitespace-only input give an empty string", () => {
  assert.equal(stripMarkdown(""), "");
  assert.equal(stripMarkdown("  \n\n  "), "");
});

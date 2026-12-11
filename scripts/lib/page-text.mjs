/**
 * Visible text of a built HTML page, one line per block of text.
 *
 * Inline tags (<a>, <strong>, <span> …) are deleted without leaving a space;
 * every other tag becomes a line break. So
 *
 *     <p>Visit the <a>Resources</a> page</p>   ->   Visit the Resources page
 *     <p>Visit the<a>Resources</a> page</p>    ->   Visit theResources page
 *
 * which is exactly the regression this exists to catch: an Astro upgrade
 * that drops the whitespace between a word and an inline tag joins the two
 * words in the browser, and nothing else in the build notices. Whitespace
 * BETWEEN blocks, which the browser doesn't render, is ignored — that does
 * shift between Astro versions and is harmless.
 */
const INLINE = new Set([
  "a", "abbr", "b", "bdi", "bdo", "cite", "code", "data", "dfn", "em", "i",
  "kbd", "mark", "q", "s", "samp", "small", "span", "strong", "sub", "sup",
  "time", "u", "var", "wbr",
]);

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", raquo: "»", laquo: "«", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function pageText(html) {
  const body = html.slice(Math.max(0, html.search(/<body[\s>]/i)));
  // BREAK marks a block boundary. A raw newline in the source is ordinary
  // whitespace (browsers render it as a space), so it must not be the marker.
  const BREAK = "\u0000";
  const marked = body
    .replace(/\u0000/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, BREAK)
    // The footer year is stamped at build time; a snapshot must not expire
    // every January.
    .replace(/(<span\b[^>]*\bdata-footer-year\b[^>]*>)\d{4}(<\/span>)/g, "$1YEAR$2")
    // Quoted attribute values may contain ">" (Tailwind's `[&>*]` classes
    // do), so skip over them instead of stopping at the first ">".
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g, (m, tag) =>
      INLINE.has(tag.toLowerCase()) ? "" : BREAK,
    );
  return (
    decode(marked)
      .split(BREAK)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join("\n") + "\n"
  );
}

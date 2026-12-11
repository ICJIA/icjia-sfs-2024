/**
 * Markdown -> plain text for the build-time search index
 * (src/pages/search-index.json.ts). Lives in its own module, free of Astro
 * imports, so tests/unit/strip-markdown.test.mjs can load it with plain Node.
 *
 * Keep it to erasable TypeScript (type annotations only): the tests run it
 * through Node's built-in type stripping, which rejects enums, namespaces
 * and parameter properties.
 */
export function stripMarkdown(md: string): string {
  return md
    // <style>/<script> blocks, contents included — the generic tag strip
    // below removes only the tags, which left ~200 lines of /sites table
    // CSS as searchable "body text" in the public index
    .replace(/<(style|script)\b[\s\S]*?<\/\1\s*>/gi, " ")
    // HTML comments (maintainer notes in the markdown sources)
    .replace(/<!--[\s\S]*?-->/g, " ")
    // fenced code blocks
    .replace(/```[\s\S]*?```/g, " ")
    // inline code
    .replace(/`[^`]*`/g, " ")
    // images
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    // links — keep the label, drop the URL
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    // headings / blockquote / list markers
    .replace(/^\s{0,3}(#{1,6}|>+|[-*+])\s+/gm, "")
    // ordered list markers
    .replace(/^\s{0,3}\d+\.\s+/gm, "")
    // emphasis / strong / strikethrough
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    // HTML tags (the resources page has the occasional inline tag)
    .replace(/<[^>]+>/g, " ")
    // HTML entities — leave them; Fuse will tokenize fine
    // collapse whitespace
    .replace(/\s+/g, " ")
    .trim();
}

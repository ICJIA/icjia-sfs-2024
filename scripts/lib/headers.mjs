/**
 * Shared header-rule helpers for the check and test scripts.
 *
 *   parseHeadersFile(text)  -> rules from a Netlify `_headers` file
 *   parseNetlifyToml(text)  -> the production `[[headers]]` rules from netlify.toml
 *   headersFor(rules, path) -> the headers a request for `path` would receive
 *
 * A rule is { for: "/path/*", values: { "Header-Name": "value" } }.
 */
import { parse as parseToml } from "smol-toml";

/** Collapse runs of whitespace so formatting differences don't count as drift. */
export const normalize = (v) => String(v).replace(/\s+/g, " ").trim();

export function parseHeadersFile(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split("\n")) {
    if (!raw.trim() || raw.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = { for: raw.trim(), values: {} };
      rules.push(current);
    } else if (current) {
      const i = raw.indexOf(":");
      if (i === -1) continue;
      current.values[raw.slice(0, i).trim()] = normalize(raw.slice(i + 1));
    }
  }
  return rules;
}

export function parseNetlifyToml(text) {
  const doc = parseToml(text);
  return (doc.headers ?? []).map((h) => ({
    for: h.for,
    values: Object.fromEntries(
      Object.entries(h.values ?? {}).map(([k, v]) => [k, normalize(v)]),
    ),
  }));
}

/** Netlify path pattern -> RegExp. `*` matches anything, including `/`. */
function matcher(pattern) {
  const rx = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${rx}$`);
}

/**
 * Every matching rule contributes its headers, as on Netlify. Where two
 * rules set the same header the later one in the file wins; the site's
 * rules are written so that never happens (that was red/blue finding R7).
 */
export function headersFor(rules, pathname) {
  const out = {};
  for (const rule of rules) {
    if (matcher(rule.for).test(pathname)) Object.assign(out, rule.values);
  }
  return out;
}

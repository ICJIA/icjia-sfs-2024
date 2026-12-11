#!/usr/bin/env node
/**
 * a11y.mjs — axe-core on every page, desktop and mobile, failing on any
 * violation.
 *
 *   pnpm build && pnpm test:a11y
 *
 * `pnpm audit:axe` writes reports for a person to read and always exits 0;
 * this is the gate. Rules: WCAG 2.0/2.1 Level A and AA plus axe's
 * best-practice rules, the same set the accessibility statement's
 * "0 violations" figure was measured with. Pages are loaded under the
 * production CSP (axe is evaluated through the DevTools protocol, which
 * the page's policy does not govern).
 *
 * Automated rules find a minority of accessibility problems. Passing this
 * does not replace the evaluation by hand described on /accessibility.
 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { start, routes, runner, VIEWPORTS } from "./harness.mjs";

const axeSource = createRequire(import.meta.url)("axe-core").source;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];

async function violations(page) {
  await page.evaluate(axeSource);
  const result = await page.evaluate((tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }), TAGS);
  return result.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help}\n        ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n        ")}${v.nodes.length > 3 ? `\n        … ${v.nodes.length - 3} more` : ""}`,
  );
}

const site = await start();
const t = runner("Accessibility test");
const all = [...routes(), "/no-such-page"];
console.log(`Accessibility test: ${all.length} pages × ${Object.keys(VIEWPORTS).length} viewports at ${site.origin}\n`);

try {
  // A scan that silently ran no rules would report zero violations.
  await t.check("control: axe reports a violation when there is one", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/about");
    await page.evaluate(() => {
      const img = document.createElement("img");
      img.src = "/og-image.png";
      document.querySelector("main").appendChild(img);
    });
    const found = await violations(page);
    assert.ok(found.some((v) => v.startsWith("image-alt")), "axe did not flag an image with no alt");
    await page.context().close();
  });

  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    for (const route of all) {
      await t.check(`${route} (${name})`, async () => {
        const page = await site.newPage(viewport);
        await page.goto(site.origin + route, { waitUntil: "load" });
        const found = await violations(page);
        assert.equal(found.length, 0, found.join("\n      "));
        await page.context().close();
      });
    }
  }

  await t.check("/about (mobile, menu open)", async () => {
    const page = await site.newPage(VIEWPORTS.mobile);
    await page.goto(site.origin + "/about");
    await page.locator("[data-nav-toggle]").click();
    await page.waitForFunction(() => document.getElementById("site-sidebar").contains(document.activeElement));
    await page.waitForTimeout(400); // let the slide-in finish before contrast is sampled
    const found = await violations(page);
    assert.equal(found.length, 0, found.join("\n      "));
    await page.context().close();
  });

  await t.check("/search (with results)", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/search?q=violence");
    await page.locator('ul[aria-label="Search results"] a').first().waitFor();
    const found = await violations(page);
    assert.equal(found.length, 0, found.join("\n      "));
    await page.context().close();
  });
} finally {
  await site.stop();
}
process.exit(t.finish());

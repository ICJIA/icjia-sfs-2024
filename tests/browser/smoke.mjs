#!/usr/bin/env node
/**
 * smoke.mjs — the built site, in real Chrome, under the production CSP.
 *
 *   pnpm build && pnpm test:smoke
 *
 * `pnpm check:csp` proves the script hashes are listed. This proves the
 * policy as a whole lets the site work: every page loads with zero CSP
 * violations and zero script errors, the menu opens and closes, search
 * returns results, and hostile input in the search box stays text.
 */
import assert from "node:assert/strict";
import { start, routes, runner, VIEWPORTS } from "./harness.mjs";

const site = await start();
const t = runner("Smoke test");
const all = routes();
console.log(`Smoke test: ${all.length} pages at ${site.origin} (production headers, CSP enforced)\n`);

try {
  // Without this, a harness that had stopped hearing CSP reports would
  // pass every "zero violations" check below.
  await t.check("control: the harness sees a CSP violation when one happens", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/about");
    await page.evaluate(() => {
      const s = document.createElement("script");
      s.textContent = "window.__injected = true";
      document.head.appendChild(s);
    });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__injected), undefined, "an injected inline script ran");
    assert.ok(page.sfs.csp.some((v) => v.startsWith("script-src")), "no violation was reported");
    await page.context().close();
  });

  for (const route of all) {
    await t.check(`${route} loads clean`, async () => {
      const page = await site.newPage();
      const res = await page.goto(site.origin + route, { waitUntil: "load" });
      assert.equal(res.status(), 200);
      const h = res.headers();
      for (const name of ["content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy", "strict-transport-security", "cross-origin-opener-policy"]) {
        assert.ok(h[name], `response is missing ${name}`);
      }
      assert.ok(!/unsafe-eval|script-src[^;]*'unsafe-inline'/.test(h["content-security-policy"]), "CSP allows eval or inline scripts");

      // The three inline scripts ran (a CSP-blocked one would not have).
      await page.waitForFunction(() => document.querySelector("[data-footer-year]")?.textContent === String(new Date().getFullYear()));
      // Top-level nav links get aria-current from an inline script. Pages
      // that live in a dropdown, or aren't in the nav, have no such link.
      const unmarked = await page.evaluate(() =>
        [...document.querySelectorAll("[data-nav-link]")]
          .filter((el) => ((el.dataset.href || "").replace(/\/$/, "") || "/") === location.pathname)
          .filter((el) => el.getAttribute("aria-current") !== "page").length,
      );
      assert.equal(unmarked, 0, "this page's nav link is not marked aria-current");
      assert.deepEqual(page.sfs.plausible, ["/js/script.file-downloads.outbound-links.js"], "analytics script was not requested exactly once");
      assert.equal(await page.evaluate(() => typeof window.plausible), "function");

      const broken = await page.evaluate(() =>
        [...document.images].filter((i) => i.loading !== "lazy" && i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
      );
      assert.deepEqual(broken, [], "broken images");
      assert.deepEqual(page.sfs.csp, [], "CSP violations");
      assert.deepEqual(page.sfs.errors, [], "JavaScript errors");
      await page.context().close();
    });
  }

  await t.check("unknown URL serves the 404 page, with the same policy and no violations", async () => {
    const page = await site.newPage();
    const res = await page.goto(site.origin + "/no-such-page");
    assert.equal(res.status(), 404);
    assert.ok(res.headers()["content-security-policy"]);
    assert.match(await page.title(), /not found|404/i);
    assert.deepEqual(page.sfs.csp, []);
    assert.deepEqual(page.sfs.errors, []);
    await page.context().close();
  });

  await t.check("hashed assets are immutable; HTML is not cached (R7)", async () => {
    const page = await site.newPage();
    const assets = [];
    page.on("response", (r) => {
      if (new URL(r.url()).pathname.startsWith("/_astro/")) assets.push(r);
    });
    const res = await page.goto(site.origin + "/search", { waitUntil: "networkidle" });
    assert.ok(!res.headers()["cache-control"], "HTML has an explicit Cache-Control (Netlify's default should apply)");
    assert.ok(assets.length > 0, "page loaded nothing from /_astro/");
    for (const a of assets) {
      assert.match(a.headers()["cache-control"] ?? "", /immutable/, `${a.url()} is not immutable`);
    }
    await page.context().close();
  });

  await t.check("mobile: the menu opens, traps nothing, and closes on Escape", async () => {
    const page = await site.newPage(VIEWPORTS.mobile);
    await page.goto(site.origin + "/about");
    const toggle = page.locator("[data-nav-toggle]");
    const drawer = page.locator("#site-sidebar");
    await toggle.waitFor({ state: "visible" });
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.equal(await drawer.evaluate((d) => d.inert), true, "closed drawer is not inert");

    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    assert.equal(await drawer.evaluate((d) => d.inert), false, "open drawer is still inert");
    await page.waitForFunction(() => document.getElementById("site-sidebar").contains(document.activeElement));

    await page.keyboard.press("Escape");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.equal(await drawer.evaluate((d) => d.inert), true);
    assert.equal(await toggle.evaluate((b) => b === document.activeElement), true, "focus did not return to the menu button");
    assert.deepEqual(page.sfs.csp, []);
    assert.deepEqual(page.sfs.errors, []);
    await page.context().close();
  });

  await t.check("desktop: the inline nav replaces the menu button and its dropdown opens", async () => {
    const page = await site.newPage(VIEWPORTS.desktop);
    await page.goto(site.origin + "/");
    assert.equal(await page.locator("[data-nav-toggle]").isVisible(), false, "menu button is visible at desktop width");
    const button = page.locator("[data-dropdown] button").first();
    const panel = page.locator("[data-dropdown] ul").first();
    assert.equal(await panel.isVisible(), false);
    await button.click();
    assert.equal(await button.getAttribute("aria-expanded"), "true");
    assert.equal(await panel.isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    assert.equal(await panel.isVisible(), false);
    await page.context().close();
  });

  await t.check("search returns results that link into the site", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/search?q=violence");
    const links = page.locator('ul[aria-label="Search results"] a');
    await links.first().waitFor();
    const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    assert.ok(hrefs.length >= 2, `only ${hrefs.length} result(s) for "violence"`);
    for (const h of hrefs) assert.match(h, /^\/(?!\/)/, `result links off-site: ${h}`);
    assert.match(await page.locator("[data-search-status]").innerText(), /\d+ results? for/);
    assert.equal(await page.locator("[data-search-input]").inputValue(), "violence");
    assert.deepEqual(page.sfs.csp, []);
    assert.deepEqual(page.sfs.errors, []);
    await page.context().close();
  });

  await t.check("typing a search works without a page load", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/search");
    await page.locator("[data-search-input]").fill("grant");
    await page.locator("[data-search-input]").press("Enter");
    await page.locator('ul[aria-label="Search results"] a').first().waitFor();
    assert.deepEqual(page.sfs.errors, []);
    await page.context().close();
  });

  await t.check("markup in the search box is shown as text, never run", async () => {
    const probe = `<img src=x onerror=alert(1)><script>alert(2)</script>"><svg onload=alert(3)>`;
    const page = await site.newPage();
    await page.goto(site.origin + "/search?q=" + encodeURIComponent(probe));
    const status = page.locator("[data-search-status]");
    await page.waitForFunction(() => /results? for|No results/.test(document.querySelector("[data-search-status]").textContent));
    assert.ok((await status.innerText()).includes("<img src=x onerror=alert(1)>"), "the query is not echoed as literal text");
    assert.equal(await page.locator('main img[src="x"], main svg[onload], main script').count(), 0, "markup from the query reached the DOM");
    assert.equal(await page.locator("[data-search-input]").inputValue(), probe);
    assert.deepEqual(page.sfs.dialogs, [], "a script from the query ran");
    assert.deepEqual(page.sfs.csp, [], "the CSP had to step in; the page should not have tried");
    await page.context().close();
  });

  await t.check("the CSP blocks what it should", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/about");
    const before = page.sfs.csp.length;
    const outcomes = await page.evaluate(async () => {
      const tryFetch = (u) => fetch(u).then(() => "allowed", () => "failed");
      const img = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r("allowed"); i.onerror = () => r("failed"); i.src = src; });
      // A string handed to setTimeout is compiled like eval(). (Calling
      // eval() here directly would prove nothing: code run through the
      // DevTools protocol is exempt from the page's eval restriction.)
      setTimeout("window.__evald = true", 0);
      await new Promise((r) => setTimeout(r, 100));
      const evalWorked = window.__evald === true;
      return {
        offsiteFetch: await tryFetch("https://example.com/"),
        analyticsOtherPath: await tryFetch("https://plausible.icjia.cloud/api/other"),
        dataImage: await img("data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="),
        offsiteImage: await img("https://example.com/x.png"),
        evalWorked,
      };
    });
    assert.deepEqual(outcomes, { offsiteFetch: "failed", analyticsOtherPath: "failed", dataImage: "failed", offsiteImage: "failed", evalWorked: false });
    await page.waitForTimeout(200);
    const blocked = page.sfs.csp.slice(before).join("\n");
    for (const d of ["connect-src blocked https://example.com", "connect-src blocked https://plausible.icjia.cloud/api/other", "img-src blocked data", "img-src blocked https://example.com", "script-src blocked eval"]) {
      assert.ok(blocked.includes(d), `expected a "${d}" violation, got:\n${blocked}`);
    }
    assert.deepEqual(page.sfs.plausible.filter((p) => p !== "/js/script.file-downloads.outbound-links.js"), [], "a forbidden analytics path got through");
    await page.context().close();
  });

  await t.check("the analytics beacon endpoint is allowed", async () => {
    const page = await site.newPage();
    await page.goto(site.origin + "/about");
    const before = page.sfs.csp.length;
    await page.evaluate(() => fetch("https://plausible.icjia.cloud/api/event").catch(() => {}));
    assert.ok(page.sfs.plausible.includes("/api/event"), "the request never left the page");
    assert.equal(page.sfs.csp.length, before, "the CSP blocked /api/event");
    await page.context().close();
  });

  await t.check("a trailing slash redirects to the canonical URL", async () => {
    const page = await site.newPage();
    const res = await page.goto(site.origin + "/about/");
    assert.equal(res.status(), 200);
    assert.equal(new URL(page.url()).pathname, "/about");
    await page.goto(site.origin + "/search/?q=violence");
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, "/search?q=violence");
    await page.context().close();
  });
} finally {
  await site.stop();
}
process.exit(t.finish());

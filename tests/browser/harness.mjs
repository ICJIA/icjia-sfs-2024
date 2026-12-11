/**
 * Shared setup for the browser tests: dist/ served with the production
 * headers (scripts/lib/serve-dist.mjs) and a real Chrome driven by
 * playwright-core.
 *
 * No browser is downloaded. The tests use the Google Chrome already on the
 * machine (GitHub's ubuntu runners ship one; so does a developer Mac).
 * Set SFS_BROWSER_CHANNEL (e.g. "msedge", "chrome-beta") or
 * SFS_BROWSER_PATH (an executable) to use a different browser.
 *
 * Every page opened through `newPage()` records, on page.sfs:
 *   csp        Content-Security-Policy violations the browser reported
 *   errors     uncaught JavaScript errors
 *   dialogs    alert/confirm/prompt attempts (always dismissed)
 *   plausible  requests the page made to the analytics host
 *
 * The analytics host is never contacted. Requests to it are answered with
 * a stub, so the suite runs offline and sends no page views. A request the
 * CSP forbids is blocked by Chrome before it reaches the stub, so "the
 * request was made" still proves the CSP allows it.
 */
import fs from "node:fs";
import { chromium } from "playwright-core";
import { serveDist } from "../../scripts/lib/serve-dist.mjs";

export const VIEWPORTS = {
  desktop: { width: 1366, height: 900 },
  mobile: { width: 390, height: 844 },
};

/** Routes of every built page, "/" first. The 404 page is not a route. */
export function routes() {
  return fs
    .readdirSync("dist")
    .filter((f) => f.endsWith(".html") && f !== "404.html")
    .map((f) => (f === "index.html" ? "/" : "/" + f.replace(/\.html$/, "")))
    .sort();
}

export async function start() {
  const server = await serveDist();
  let browser;
  try {
    browser = await chromium.launch(
      process.env.SFS_BROWSER_PATH
        ? { executablePath: process.env.SFS_BROWSER_PATH }
        : { channel: process.env.SFS_BROWSER_CHANNEL ?? "chrome" },
    );
  } catch (e) {
    await server.close();
    throw new Error(
      "Could not start Chrome. Install Google Chrome, or set SFS_BROWSER_PATH to a Chromium-based browser.\n" + e.message,
    );
  }

  async function newPage(viewport = VIEWPORTS.desktop) {
    const context = await browser.newContext({ viewport });
    const seen = { csp: [], errors: [], dialogs: [], plausible: [] };

    await context.route("https://plausible.icjia.cloud/**", (route) => {
      seen.plausible.push(new URL(route.request().url()).pathname);
      return route.fulfill({
        status: 200,
        contentType: "text/javascript",
        body: "window.plausible = function () {};",
      });
    });
    await context.exposeBinding("__sfsCsp", (_source, v) => seen.csp.push(v));
    await context.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        window.__sfsCsp(`${e.effectiveDirective} blocked ${e.blockedURI || "inline"}`);
      });
    });

    const page = await context.newPage();
    page.on("pageerror", (e) => seen.errors.push(e.message));
    page.on("dialog", (d) => {
      seen.dialogs.push(d.message());
      d.dismiss().catch(() => {});
    });
    page.sfs = seen;
    return page;
  }

  return {
    origin: server.origin,
    newPage,
    async stop() {
      await browser.close();
      await server.close();
    },
  };
}

/** Tiny runner: named checks, all run, non-zero exit if any failed. */
export function runner(title) {
  const failures = [];
  let passed = 0;
  return {
    async check(name, fn) {
      try {
        await fn();
        passed++;
        console.log(`  ✓ ${name}`);
      } catch (e) {
        failures.push(name);
        console.log(`  ✗ ${name}\n      ${String(e.message).split("\n").join("\n      ")}`);
      }
    },
    finish() {
      console.log(
        failures.length
          ? `\n${title} FAILED: ${failures.length} of ${passed + failures.length} checks.`
          : `\n✓ ${title} passed: ${passed} checks.`,
      );
      return failures.length ? 1 : 0;
    },
  };
}

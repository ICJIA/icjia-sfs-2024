<p align="center">
  <img src="./public/og-image.png" alt="Safe From the Start — direct services for children exposed to violence" width="820" />
</p>

# Safe From the Start (SFS)

[![CI](https://github.com/ICJIA/icjia-sfs-2024/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ICJIA/icjia-sfs-2024/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-See%20LICENSE-yellow.svg)](./LICENSE)
[![Astro 7](https://img.shields.io/badge/Astro-7-FF5D01?logo=astro&logoColor=white)](https://astro.build)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Fuse.js 7](https://img.shields.io/badge/Fuse.js-7-7E57C2)](https://www.fusejs.io)
[![Node ≥24](https://img.shields.io/badge/Node-%E2%89%A524-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![pnpm 10](https://img.shields.io/badge/pnpm-10-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![Built with Sharp](https://img.shields.io/badge/images-Sharp-99CC00?logo=sharp&logoColor=white)](https://sharp.pixelplumbing.com)

The Safe From the Start (SFS) program provides developmentally and culturally appropriate direct services to children, ages 0 – 5, who have witnessed or been exposed to violence and their families. SFS focuses on serving young children who are victims of abuse, neglect, or maltreatment, and/or witnesses to domestic violence, sexual assault, or other violent crimes.

**Live site:** https://sfs.icjia.illinois.gov/

## Stack

- **Framework:** Astro 7 (static SSG)
- **Styling:** Tailwind v4 via `@tailwindcss/vite`
- **Interactivity:** ~100 lines of vanilla DOM in `Layout.astro` (nav drawer,
  dropdowns, footer year) — no framework island, so the CSP carries no
  `'unsafe-eval'`
- **Content:** Astro Content Collections (markdown in `src/content/pages/`)
- **Search:** Fuse.js client island over a build-time JSON index (`/search` + `/search-index.json`)
- **SEO/AI:** `astro-seo` (OG/Twitter/canonical/hreflang), JSON-LD `WebPage`, `/llms.txt`, `/sitemap.xml`
- **Fonts:** Self-hosted via Fontsource (`@fontsource/lato`, `/roboto`, `/raleway`)
- **Images:** Astro `<Image>` + Sharp — build-time WebP variants from `src/assets/`, immutably cached under `/_astro/`
- **Deploy:** Netlify static hosting
- **Node:** 24.x (pinned to 24.24.0 in `.nvmrc`, `netlify.toml` and CI)
- **Package manager:** **pnpm 10.x — never yarn, never npm.** Pinned via `packageManager` + `engines.pnpm` + `PNPM_VERSION` in `netlify.toml`.

## Project layout

```
/
├── astro.config.mjs          # Astro config (output: static, Tailwind, sitemap)
├── netlify.toml              # Build command + cache + security headers
├── package.json
├── public/                   # Static assets served as-is
│   ├── og-image.png          # Generated 1200×630 share card (pnpm og-image)
│   ├── llms.txt              # AI-crawler site summary
│   ├── robots.txt
│   ├── _headers              # Mirrors netlify.toml for non-Netlify hosts
│   └── favicon.ico
└── src/
    ├── components/
    │   ├── Footer.astro      # Context footer + ICJIA brand + socials
    │   ├── HomeSplits.astro  # "Core Components" 3-section grid
    │   ├── Nav.astro         # App bar (logo + wordmark + nav)
    │   ├── Sidebar.astro     # Nav drawer for < lg viewports
    │   ├── SplashHome.astro  # Hero w/ LCP preload
    │   └── SplashHomeSecondary.astro
    ├── config/
    │   └── nav.ts            # Primary / sidebar / footer menus
    ├── content/
    │   └── pages/*.md        # Page content (Content Collections)
    ├── content.config.ts     # Collection schema
    ├── layouts/
    │   ├── Layout.astro      # HTML shell + head + interactions script
    │   └── MarkdownPage.astro# Shared layout for /about, /privacy, …
    ├── assets/              # Local images Astro/Sharp optimizes at build
    │   └── *.jpg            # → WebP variants emitted to /_astro/
    ├── lib/
    │   └── strip-markdown.ts # Markdown → text for the search index
    ├── pages/
    │   ├── index.astro       # /
    │   ├── [slug].astro      # /about, /childhood-exposure, /privacy,
    │   │                       /program-summary, /resources
    │   ├── research.astro    # /research (markdown + custom layout)
    │   └── sites.astro       # /sites (markdown + agency table)
    └── styles/
        └── global.css        # Tailwind theme tokens + brand styles
```

## Local development

```bash
pnpm install
pnpm dev          # http://localhost:4321
pnpm build        # outputs to ./dist
pnpm preview      # serve the built site locally
```

### `./dev-server.sh` — the safe way to run the dev server

Since Astro 7 the dev server runs as a **background daemon**. It writes a lock
file and keeps holding the port after you close the terminal that launched it —
`Ctrl-C` or killing the shell does *not* stop it. Use the root-level wrapper so
nothing gets orphaned:

```bash
./dev-server.sh            # status: what's running, and what to type next
./dev-server.sh start      # start detached on http://localhost:4321
./dev-server.sh watch      # attached: stream the server log until you stop it
./dev-server.sh stop       # stop it and free the port
./dev-server.sh restart
./dev-server.sh logs -f    # follow the background server's log
```

It checks pnpm, installs deps if `node_modules` is missing, and refuses to
double-start. `stop` clears **both** the Astro-managed server and anything else
squatting on the port (a stray `pnpm dev`, an old `astro preview`) — Astro's
lock file only knows about servers it started itself.

#### Where did my `console.log` go?

This is the part of Astro 7 that surprises people. **Server-side** output —
`console.log` and errors in `.astro` frontmatter, endpoints, `getStaticPaths`,
`astro.config.mjs` — used to stream to the terminal running `pnpm dev`. The
daemon has no terminal, so it goes to the daemon's log instead:

```bash
./dev-server.sh logs -f    # follow it
./dev-server.sh watch      # or get the whole old-style session back
```

This works whether or not the script that started the server is still
running — the log belongs to the server, not to your shell.

It also works **after the server has stopped**, which is when you most need it.
`astro dev logs` refuses at that point (*"No dev server is running"*), so the
wrapper falls back to reading `.astro/dev.log` directly — that file outlives
the server, so a crash is still readable afterwards. Note `astro dev` and "the
daemon" are the same single process: stopping the server stops everything, and
`.astro/dev.log` is what survives.

`watch` is the closest thing to the old `pnpm dev`: it streams the server log
live (including full error stack traces), prints a heartbeat every 60s, and
runs until you stop it.

| key | effect |
|---|---|
| `q` | stop the server **and** exit |
| `d` | detach — leave the server running, exit the watcher |
| `Ctrl-C` | same as `d` (losing your server because you wanted to stop *watching* would be a nasty surprise) |

It also exits on its own if the server dies, so the watcher never outlives what
it is watching. Set the heartbeat interval with `DEV_SERVER_INTERVAL=10`.

**Browser** `console.log` still goes to the browser devtools console, as always —
it never appears in the terminal.

**HMR is unaffected** by any of this. The server does its own file watching and
pushes updates over its own websocket, so edits hot-reload whether or not the
script is still running. (Verified: a CSS edit hot-patched an already-open tab
without a reload, with `dev-server.sh` long since exited.)

Flags pass through to `astro dev`:

```bash
./dev-server.sh start --host          # bind to LAN
./dev-server.sh start --port 5000     # change port
./dev-server.sh stop  --port 5000     # ...then stop that one
./dev-server.sh stop  --all           # also sweep the preview port (4322)
```

The bare command reports status rather than toggling: a toggle does the wrong
thing precisely when you've lost track of the state.

**Package manager policy:** this repo uses **pnpm 10.x exclusively** —
never yarn, never npm. The version is pinned in three places (`packageManager`
in `package.json`, `engines.pnpm` in `package.json`, `PNPM_VERSION` in
`netlify.toml`) so CI and contributors can't accidentally fall back to a
different installer.

## Routes

| Path | Source |
|---|---|
| `/` | `src/pages/index.astro` |
| `/about` | `src/content/pages/about.md` via `[slug].astro` |
| `/childhood-exposure` | `src/content/pages/childhood-exposure.md` |
| `/privacy` | `src/content/pages/privacy.md` |
| `/program-summary` | `src/content/pages/program-summary.md` |
| `/research` | `src/pages/research.astro` (markdown + custom layout) |
| `/resources` | `src/content/pages/resources.md` |
| `/sites` | `src/pages/sites.astro` (markdown + agency table) |

## Accessibility

The site is WCAG 2.1 AA. Across all 8 routes at both desktop and mobile viewports, axe-core (4.11) reports **0 violations**. Lighthouse Accessibility is 100/100 on every page.

Key practices in the build:

- Native HTML elements (`<a>`, `<button>`, `<nav>`, `<ul>`) instead of framework components that obscure ARIA semantics
- Skip-link to `#main-content`; smooth scrolling and transitions honor `prefers-reduced-motion`
- Nav drawer is `<nav><ul>` and `inert` while closed (links leave the tab order and accessibility tree); opening moves focus to the first link, Escape closes and restores focus to the hamburger
- Vuetify-matching breakpoints (`sm=600`, `md=960`, `lg=1280`); the hamburger shows below `lg`, exactly where the inline primary nav takes over, so every viewport width has navigation

## Performance

Local `pnpm preview` Lighthouse (mobile, 4x CPU throttle, no compression):

- **/about:** Perf 100, A11y 100, BP 100, SEO 100
- **/research:** Perf 98, A11y 100, BP 100, SEO 100
- **Home:** Perf 96, A11y 100, BP 100, SEO 100 (LCP 2.3s on the hero)
- **/sites:** Perf 96, A11y 100, BP 100, SEO 100 (was 93/96 while the 4 MB
  ArcGIS iframe was embedded; removing it for the agency table lifted both)
- Other routes: Perf 96+

Production Netlify deploy adds gzip/brotli + real-network behavior, which
typically lifts every score another 2-3 points — so the prod-deployed
mobile run should land at 98-100 across the board.

Key optimizations:

- `inlineStylesheets: "always"` removes the render-blocking external CSS link (tested `"auto"` — it gained 2 pts on /resources but cost 3 on the image-heavy / and /sites; the inline cost is the right tradeoff)
- `build.format: "file"` + `trailingSlash: "never"` emits flat `/about.html` so internal nav skips the Netlify trailing-slash redirect (~800 ms saved per nav on mobile)
- All fonts self-hosted with immutable cache; fallback `@font-face` with `size-adjust` so font swap is invisible (CLS = 0)
- LCP hero rendered via Astro `<Image>` with `loading="eager"` + `fetchpriority="high"`; build-time Sharp emits a `widths=[480, 768, 1024, 1200, 1600]` WebP `srcset` so mobile picks the smallest variant via `sizes="100vw"` (1200w variant for DPR 3 = 34 KB)
- Section images use `<Image>` with `loading="lazy"` + `decoding="async"`; everything ships from `/_astro/` with `Cache-Control: immutable`
- Splash images dropped from raw 9+ MB on disk to ~18-35 KB per mobile variant after Sharp WebP conversion
- `must-revalidate` (not `no-store`) on HTML so the back/forward cache stays eligible

## Testing

```bash
pnpm test    # everything below, in order; builds the site along the way
```

One command, about 15 seconds. It needs Google Chrome installed (no browser is
downloaded). GitHub Actions runs the same steps on every pull request, on
every push to `main`, and every Monday
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

| Step | Command | What it catches |
|---|---|---|
| Unit tests | `pnpm test:unit` | The search-index text stripper, the visible-text extractor, the header parsers, the CSP gate itself (it is run against a good project and three broken ones), and that the Node and pnpm pins agree across `netlify.toml`, CI and `package.json` and satisfy Astro |
| Header drift | `pnpm check:headers` | A header or CSP directive edited in `netlify.toml` but not `public/_headers`, or the reverse; a catch-all `Cache-Control` creeping back in |
| CSP hashes | `pnpm check:csp` | An inline script whose hash is missing from any CSP block. Also runs in the Netlify build and fails the deploy |
| Text snapshots | `pnpm check:text` | Words joined, dropped or changed in any page's visible text |
| Built site | `pnpm test:built` | JSON-LD that doesn't parse or holds a raw `<`; CSS or markup in the search index; `target="_blank"` without `noopener`; inline event handlers; an unexpected third-party resource; source maps; a stray file at the site root |
| Links | `pnpm check:links:internal` | An internal link to a page or file that isn't in the build |
| Smoke test | `pnpm test:smoke` | In real Chrome, with the production headers and CSP enforced: any CSP violation or script error on any page; a menu that doesn't open, close on Escape or return focus; search that returns nothing; markup in the search box reaching the DOM; a CSP that has stopped blocking off-site requests, `data:` images or `eval` |
| Accessibility | `pnpm test:a11y` | Any axe-core violation (WCAG 2.1 A and AA plus best-practice rules) on any page, at desktop and mobile widths, with the menu open and with search results showing |

`pnpm audit` runs as its own CI job, so a new advisory in a dependency reads
as that and not as a broken pull request.

### When a check fails

- **`check:text` after you edited content.** Expected: the snapshots in
  `tests/snapshots/text/` are the site's words. Read the diff. If it shows
  your edit and nothing else, run `pnpm check:text:update` and commit the
  snapshot files with your change. If it shows joined words
  (`theResources`) or text you didn't touch, the build has regressed; fix
  that instead of updating.
- **`check:csp` after an Astro or Vite upgrade.** The upgrade re-minified an
  inline script. Paste the snippet the check prints into every `script-src`
  in `netlify.toml` and `public/_headers`.
- **`check:headers`.** Make the same edit in the other file.
- **`test:smoke` or `test:a11y` cannot start Chrome.** Install Google
  Chrome, or point `SFS_BROWSER_PATH` at any Chromium-based browser.

### Why the browser tests use their own server

`astro preview` sends none of the production headers, so a script the CSP
would block in production runs fine there. `scripts/lib/serve-dist.mjs`
serves `dist/` with the headers from `dist/_headers`, the way Netlify does.
To look around by hand: `pnpm build && node scripts/lib/serve-dist.mjs`.

The tests never contact the analytics server. Requests to it are answered
by a stub, so nothing is counted as a page view and the suite runs offline.
Both browser suites begin with a control that plants a real fault (an
injected inline script; an image with no alt text) and confirms it is
reported, so neither can pass by having gone blind.

### What is not tested

- **Production itself.** CI tests the build with a local copy of the
  headers. That Netlify serves those headers was confirmed by hand on
  December 11, 2026, not by a recurring check.
- **External links.** `pnpm check:links` checks them but is not in CI:
  other people's sites go down for reasons unrelated to a pull request.
- **Performance.** `pnpm audit:lh` (Lighthouse) is run by hand; scores vary
  too much between CI machines to gate on.
- **Accessibility beyond automated rules.** axe finds a minority of
  problems. The evaluation by hand described on `/accessibility` is still
  what the conformance claim rests on.
- **Browsers other than Chrome.**

## Security

The site is static: no server code, no forms, no logins, no cookies, no
database. What can go wrong is narrower than on most sites — a poisoned
dependency at build time, a weak or broken Content-Security-Policy, or
something shipped publicly that was not meant to be.

### Red/blue review — December 11, 2026

A red-team pass attacked the source, the build tooling, the git history and
the live site (18 read-only requests). A blue-team pass then checked every
claim, fixed what was real, and re-tested the fixes in Chrome against a local
build served with the production headers, CSP enforced.

**Result: no Critical, High or Medium findings.** No working XSS, no open
redirect, no secret in the repository. Six findings were fixed in 2.1.3 and
three need a decision from the site's owners.

#### Dependencies

All 30 open Dependabot alerts were closed by upgrading, none by dismissal:

| Package | Was | Now | Alerts |
|---|---|---|---|
| `astro` | 7.2.0 | 7.4.14 | 4 |
| `vite` | 8.2.1 | 8.4.2 | 6 |
| `devalue` | 5.8.1 | 6.0.4 | 8 |
| `fast-uri` | 3.1.2 | removed from the tree | 5 |
| `sharp` | 0.35.0 | 0.35.6 | 2 |
| `smol-toml` | 1.6.1 | 1.9.1 | 2 |
| `zod` | 4.4.3 | 4.6.7 | 1 |
| `js-yaml` | 4.3.1 | removed from the tree | 1 |
| `source-map-js` | 1.2.1 | 1.3.0 | 1 |

`pnpm audit` also reported three `css-what` advisories Dependabot had not yet
raised. The fix exists only in `css-what` 8.1.0, and `svgo` (pulled in by
Astro) asks for `^7`, so it is forced with a pnpm override; svgo's selector
plugins were run against 8.1.0 to confirm they still work. `pnpm audit` now
reports no known vulnerabilities.

None of these were reachable by a visitor. They are build-time and
dev-server packages, and the deployed site is plain files.

Astro is on 7.4.14, not the newest 7.5.0, on purpose: 7.5.0 was one day old
at the time, and the new release cooldown (R9 below) holds back anything
younger than three days. 7.4.14 has every fix.

#### Findings and fixes

| ID | Severity | Finding | Status |
|---|---|---|---|
| R1 | Low | Netlify Real User Metrics posts page path, device category and web vitals to a Netlify host on every page view; the privacy page says analytics data is not sent to third parties | **Open — owner decision** |
| R2 | Low | CSP script hashes were copied by hand into four places with nothing checking them; an Astro upgrade rotates them | Fixed |
| R3 | Info | A default image-proxy signing key sits in git history from before the Astro migration | **Open — owner to confirm** |
| R4 | Low | No `/.well-known/security.txt` and no `SECURITY.md` | **Open — needs a contact address** |
| R5 | Info | JSON-LD block written without escaping `<` | Fixed |
| R6 | Info | About 200 lines of CSS from the `/sites` page leaked into the public search index | Fixed |
| R7 | Info | A catch-all `Cache-Control` rule overrode the per-path rules, so hashed assets were served `max-age=0` | Fixed |
| R8 | Info | CSP and header loose ends | Fixed |
| R9 | Info | No release cooldown; open-ended override ranges | Fixed |

**R2 — the CSP is now checked by the build.** The policy allows inline
scripts by sha256 hash. Astro re-minifies those scripts when it is upgraded,
which changes the hashes; this very upgrade rotated the hash of the script
that runs the menu, drawer and dropdowns. Shipping it with the old hash would
have left the mobile menu dead on every page, with a green build and no error
anywhere. `pnpm check:csp` (`scripts/csp-hashes.mjs --check`) now compares
every inline script in `dist/` against every CSP block in `netlify.toml` and
`public/_headers` and exits 1 on a mismatch, and the Netlify build command
runs it, so a stale hash fails the deploy instead of reaching production.

**R5 — JSON-LD.** `Layout.astro` now escapes `<` as `\u003c` in the
structured-data block, so a page title or summary containing `</script>`
cannot close the block and inject markup. Only someone with commit access
could have done this, and the CSP would have blocked any script; the fix
matters if page metadata ever comes from a CMS.

**R6 — search index.** `/search-index.json` is built by stripping markdown
to text. The stripper removed HTML tags but kept what was between
`<style>` and `</style>`, so a search for "viewport" returned `/sites` with a
CSS snippet as the result. `<style>`/`<script>` blocks and HTML comments are
now dropped whole. Nothing sensitive was exposed.

**R7 — caching.** The `/*` header block set `Cache-Control`, and that
overrode the specific rules for `/_astro/*`, fonts and images. The catch-all
`Cache-Control` is gone; HTML falls back to Netlify's default
(`public, max-age=0, must-revalidate`), which is the value it had.

**R8 — CSP and headers.**
- Plausible is allowed by path, not by host: `script-src` takes only
  `https://plausible.icjia.cloud/js/`, `connect-src` only `/api/event`.
- `img-src` no longer allows `data:`. The site ships no `data:` images.
- `Permissions-Policy` drops `interest-cohort` (FLoC, removed from browsers)
  and adds `browsing-topics=()`, `payment=()` and `usb=()`.
- The Netlify host in `connect-src` is now explained in `netlify.toml`
  (see R1).

**R9 — supply chain.** `pnpm-workspace.yaml` sets
`minimumReleaseAge: 4320`: pnpm refuses any package version published less
than three days ago. Most hijacked npm releases are pulled within hours.
`@types/node` is exempt (type declarations only; the reason is in the file).
The two `overrides` are bounded to a major version (`^2.8.3`, `^8.1.0`)
instead of `>=`. Install scripts were already limited to `esbuild` and
`sharp`.

#### Open items

- **R1 — Netlify Real User Metrics.** Netlify adds a script
  (`/.netlify/scripts/rum`) to production pages at the edge; it is not in
  this repository. It sends the page path, an operating-system category,
  screen size and performance timings to
  `ingesteer.services-prod.nsvcs.net`, a Netlify host. The privacy page says
  usage data "is not transmitted to, shared with, or sold to third parties".
  Either turn Real User Metrics off for the `icjia-sfs` project in the
  Netlify UI and then delete that host from `connect-src` in `netlify.toml`
  and `public/_headers`, or add a sentence about it to the privacy page.
- **R3 — old image-proxy key.** Before the Astro migration the site signed
  image URLs for `image.icjia.cloud` (Thumbor), and the code fell back to a
  default key when none was configured. That default is in git history
  (file `src/lib/thumbor.ts`, removed in `c9f888d`). The site no longer uses
  Thumbor. Whether the default was ever the real key was not tested. Confirm
  the Thumbor server's `SECURITY_KEY` is something else, rotate it if not,
  and remove any `VITE_THUMBOR_KEY` left in the Netlify environment.
- **R4 — disclosure contact.** A `security.txt` needs a monitored address.
  Once the agency names one, add `public/.well-known/security.txt`
  (RFC 9116: `Contact`, `Expires`, `Preferred-Languages`, `Canonical`) and a
  short `SECURITY.md`.

Accepted as they are: `style-src 'unsafe-inline'` (the pages carry inline
`style` attributes, and there is nothing secret in the DOM for injected CSS
to read); the Plausible script loads without Subresource Integrity (it is
agency-hosted, and a hash would break on every Plausible upgrade); HSTS has
no `preload` (that is decided for `illinois.gov`, not for a subdomain).

#### Checked and found sound

- **Search page.** The `?q=` value reaches only `input.value`,
  `textContent` and Fuse. Results are built with `createElement`.
  `/search?q=<img src=x onerror=alert(1)>` renders as text (confirmed in
  Chrome).
- **Trailing-slash script.** Uses `history.replaceState`, never a `location`
  assignment, so `//example.com/` cannot redirect.
- **Redirects.** All three rules have fixed targets; `http://` goes to
  `https://`.
- **External links.** Every `target="_blank"` has `rel="noopener noreferrer"`.
- **Served headers match the repository,** on HTML, JSON, JS, images and the
  404 page. Framing is limited to the same origin; `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`, no `unsafe-eval`.
- **No source maps, no generator tag,** nothing in `public/` that should not
  be public, `/_headers` is not served.
- **Git history** searched in full for keys and tokens: only R3.
- **Build scripts and `dev-server.sh`:** no shell interpolation, no `eval`,
  no remote code, no temp files in shared directories.

### Keeping it that way

Most of what the review fixed or checked is now a test (see
[Testing](#testing)): the CSP gate, the header-drift check, the smoke test's
CSP probes and the built-site assertions each cite the finding they guard.
CI also runs `pnpm audit` on every pull request and every Monday.

After any Astro or Vite upgrade, run `pnpm test` before merging.

## Deploy

`main` deploys to production on push via Netlify (`netlify.toml` declares the build command and `publish = dist`). The build fails if the CSP hashes are stale (see [Security](#security)).

```toml
[build]
  command = "pnpm build && pnpm check:csp"
  publish = "dist"

[build.environment]
  NODE_VERSION = "24.24.0"
  PNPM_VERSION = "10.33.0"
```

## Docs

- [**Astro 6 → 7 migration guide**](docs/astro-6-to-7-migration-guide.md) —
  written from this site's 6.4.6 → 7.2.0 upgrade, generalized for the rest of
  the ICJIA portfolio. Four traps that ship a **green build and a broken site**
  (markdown plugins silently stop running, `compressHTML` joins words, CSP
  hashes rotate, `astro dev` daemonizes), a copy-paste audit script, the
  output-diffing method that actually catches them, and measured build numbers.
- [Astro conversion checklist v6.4](docs/astro-conversion-checklist-v6.4.md) —
  the canonical ICJIA Vue/Nuxt → Astro conversion reference.

## License

See [LICENSE](LICENSE).

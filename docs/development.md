# Development

## Contents

1. [Requirements and setup](#1-requirements-and-setup)
2. [Scripts](#2-scripts)
3. [Configuration](#3-configuration)
4. [Checks](#4-checks)
5. [Tests](#5-tests)
6. [Build and deployment](#6-build-and-deployment)
7. [Screenshots and demo of the README](#7-screenshots-and-demo-of-the-readme)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Requirements and setup

- Node.js 20.19 or later (CI uses Node.js 22).
- npm.
- For the end-to-end tests: the Chromium of Playwright (`npx playwright install chromium`), or an
  installed Chrome with `PW_CHANNEL=chrome`.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The development server includes the proxy; nothing else is needed.

**Stack.** React 19, TypeScript 7 (`strict`, `erasableSyntaxOnly`: no enums, namespaces or
parameter properties), Vite 8, CSS Modules, react-intl 12, fflate 0.8 (pinned version), Vitest 5,
Playwright, oxlint.

## 2. Scripts

| Script                  | Function                                                             |
|-------------------------|----------------------------------------------------------------------|
| `npm run dev`           | Development server with hot reload and the local proxy.              |
| `npm run build`         | Type check (`tsc -b`) and production build into `dist/`.             |
| `npm run preview`       | Serves `dist/` with the local proxy.                                 |
| `npm run typecheck`     | `tsc -b` for the application, the Node.js files and the e2e tests.   |
| `npm run lint`          | oxlint.                                                              |
| `npm test`              | Unit tests (Vitest).                                                 |
| `npm run test:watch`    | Unit tests in watch mode.                                            |
| `npm run test:coverage` | Unit tests with a coverage report in `coverage/`, and minimum thresholds. |
| `npm run test:e2e`      | End-to-end tests (Playwright).                                       |
| `npm run test:e2e:ui`   | End-to-end tests in the Playwright interface.                        |

## 3. Configuration

No variable is needed to run the application locally. Copy `.env.example` to `.env.local` to set
them.

| Variable         | Used by         | Default      | Function                                              |
|------------------|-----------------|--------------|-------------------------------------------------------|
| `VITE_PROXY_URL` | The application | `/api/proxy` | Address of the proxy, for example the Cloudflare Worker. |
| `BASE_PATH`      | The build       | `/`          | Public path of the site (`/<repository>/` on GitHub Pages). |
| `ALLOWED_ORIGINS`| The Worker      | none         | Sites allowed to call the Worker ([CORS proxy](proxy.md#5-the-cloudflare-worker)). |
| `PW_CHANNEL`     | Playwright      | none         | `chrome` to use the installed Chrome.                 |

**TypeScript projects.** `tsconfig.app.json` (browser code: `src`), `tsconfig.node.json` (Node.js
code: configuration files, `proxy`, `scripts`) and `tsconfig.e2e.json` (the e2e tests).

## 4. Checks

Run them before every pull request:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e   # for changes of the interface
```

**Continuous integration** (`.github/workflows/ci.yml`) runs on every push to `main` and every pull
request, in two jobs:

| Job     | Steps                                                                                  |
|---------|----------------------------------------------------------------------------------------|
| `check` | `npm ci`, type check, lint, unit tests with the coverage thresholds (`npm run test:coverage`), build. |
| `e2e`   | `npm ci`, Chromium of Playwright, end-to-end tests. The Playwright report is kept 7 days when they fail. |

Neither job reaches a store: the unit tests read fixtures and the end-to-end tests answer with a
fake of the stores.

**Dependabot** (`.github/dependabot.yml`) opens weekly pull requests for npm packages (minor and
patch updates grouped) and for GitHub Actions. fflate is pinned to an exact version: update it on
purpose, and check the export.

## 5. Tests

### 5.1 Unit tests

Vitest runs in Node.js (no DOM), in five projects that follow the layers (`vitest.config.ts`):

| Project          | Files                                                     | What they test                                       |
|------------------|-----------------------------------------------------------|------------------------------------------------------|
| `core`           | `src/core/**/*.test.ts`                                   | Domain, services, naming and algorithms.             |
| `providers`      | `src/providers/**/*.test.ts`                              | Parsers with fixtures of real pages, providers with fake HTTP clients. |
| `infrastructure` | `src/infrastructure/**/*.test.ts`                         | HTTP client, archive pace, ZIP writer, inspection cache in memory. |
| `ui`             | `src/features`, `src/shared`, `src/i18n` (`*.test.ts`)    | Reducers, selection, sections, groups, labels, preferences, catalogues. |
| `proxy`          | `proxy/**/*.test.ts`                                      | Handler, host policy, Node.js client, Worker.       |

Run one project with `npx vitest run --project providers`.

**Fakes** (`src/testing/fakes.ts`): fakes of the ports, such as `FakeHttpClient`, which answers by
address and records the requests; `framedArt.ts` draws synthetic pictures for the analysis. Never reach a
real site in a unit test.

**Fixtures.** Parsers are tested with copies of real pages, trimmed and without personal data, next
to the tests (`src/providers/<site>/__fixtures__`). When a site changes its pages, add a new fixture and
keep the old one while the old format can still be met (archived pages).

**Coverage.** `npm run test:coverage` fails below 80 % of statements and lines, 75 % of branches and
functions. Code that needs a browser (canvas, IndexedDB, downloads, clipboard) and the React hooks
are not covered by unit tests.

### 5.2 End-to-end tests

Playwright (`e2e/`, `playwright.config.ts`) starts a development server on port 5174 whose
application calls a proxy address that does not exist; `e2e/support/fixtures.ts` answers those
requests with a fake Steam store (`steamStore.ts`) and generated PNG files (`png.ts`). The tests
never reach a real store.

The tests drive the search through a page object, `e2e/support/SearchPage.ts`: it finds the
search box, starts a search, waits for the analysis and clicks the checkboxes of the gallery. Every
test gets one as the `searchPage` fixture, so a change of the interface is fixed in one place.

| File               | Covers                                                                |
|--------------------|-----------------------------------------------------------------------|
| `home.spec.ts`     | Start page, "Try an example", invalid and unsupported links (without any request). |
| `search.spec.ts`   | A search with DLC, no request to other stores or the archive until asked, the address bar, shared links, errors of the store. |
| `gallery.spec.ts`  | Selection, copies, sort, index, folded sections; preview: moving, zoom, leaving an image out. |
| `export.spec.ts`   | ZIP file with and without `sources.txt`, single download, nothing selected. |
| `settings.spec.ts` | Preferences, theme and interface language.                            |
| `errors.spec.ts`   | The error page when the interface cannot start (the catalogues are blocked), and its reload. |
| `proxy.api.spec.ts` | API tests of the local proxy with the `request` fixture, without a browser: missing address, sites outside the allow-list, other methods and origins. Nothing is sent to a site. |

Only the Steam provider is driven end to end; the other providers are covered by unit tests.

## 6. Build and deployment

### 6.1 Build

`npm run build` writes a static site to `dist/`: the main bundle, one chunk per interface language,
the CSS and the font. Serve it from any static host, with a proxy (`VITE_PROXY_URL`) on another
address.

### 6.2 Publish on GitHub Pages

1. **Deploy the proxy.** Set `ALLOWED_ORIGINS` in `proxy/wrangler.toml` to the address of the site
   (`https://<user>.github.io`), then run:

   ```bash
   npx wrangler deploy --config proxy/wrangler.toml
   ```

   Wrangler 4.69 or later is needed for Workers Caching. Note the address of the Worker.
2. **Configure the repository.** Settings → Pages → Source: "GitHub Actions". Settings → Secrets and
   variables → Actions → Variables: `VITE_PROXY_URL` = the address of the Worker.
3. **Publish.** Actions → "Deploy to GitHub Pages" → Run workflow
   (`.github/workflows/deploy-pages.yml`). It runs lint, the unit tests and the build with
   `BASE_PATH=/<repository>/`, and publishes `dist/`.

The workflow only runs when launched by hand, and the Worker is deployed by hand.

### 6.3 Desktop application and installers

`desktop/` is a separate npm package (so the web application does not depend on Electron) that shows
`dist/` in a window. The main process (`desktop/src/main.ts`) serves the site and the proxy, the
same `createProxyHandler`, on the private scheme `app://`: no port is opened, so other programs and
web pages cannot reach the proxy. The page runs in the sandbox, without access to Node.

It needs Node.js 22.12 or later:

```bash
npm ci && npm run build            # the site
cd desktop && npm ci
npm start                          # opens the application without packaging it
npm run dist                       # installers of this system, in desktop/release/
```

On Linux, the `.deb` also needs `ar` (package `binutils`). The version comes from the main
`package.json`.

`npm run test:installed -- <executable>` drives an installed copy with the fake store of the
end-to-end tests; `--online` uses the real one. The workflow `.github/workflows/installers.yml` builds the
installers on every change, installs them on clean machines, runs that test and removes them. It also
installs the `.deb` on minimal Debian and Ubuntu images, where a missing dependency shows.

### 6.4 Publish a version

Actions → [New version](https://github.com/Tito-Pinardo/game-art-downloader/actions/workflows/new-version.yml)
→ **Run workflow**, and choose what changes. The rest is automatic: the version rises on `main`, the
checks start, and when they pass `release.yml` publishes the release (about 10 minutes).
**rehearsal** runs the same checks and publishes nothing.

It can also be done by hand: `npm version minor --no-git-tag-version`, commit and push to `main`.

Installed copies update themselves to what is published, so a broken version must not get out:

| What could go wrong                        | What stops it                                                           |
|--------------------------------------------|-------------------------------------------------------------------------|
| The code has an error                      | Types, lint, unit tests and end-to-end tests (CI).                      |
| It installs but does not open or work      | Each installer is installed on a clean machine; the installed copy opens, searches a game, exports its ZIP file and is removed (Installers). |
| It works only with the fake store          | The same search in the real Steam, up to three attempts. Not in pull requests. |
| A library is not declared in the `.deb`    | It is installed on minimal Debian and Ubuntu images.                    |
| Installed copies cannot update to it       | An old version updates itself to it, on Windows and with the AppImage.  |
| A check is skipped or deleted              | `REQUIRED_JOBS`: each one must have passed on that very commit.         |
| The wrong files are published              | One installer of each kind, of that version, matching the hashes of the update files. |
| The upload is damaged                      | The release is a draft until its files are downloaded and compared. If the public ones fail later, it is withdrawn. |

When something fails, nothing is published: correct it on `main`, and the first commit that passes
publishes the version. If a published version turns out to be bad, edit its release and mark it as a
draft, so that nobody else gets it, and publish a new one: applications never go back to a lower
version.

A version with a suffix (`-beta.1`) is a pre-release, and only other pre-releases update to it. The
decision is in `scripts/release/releasePlan.ts`, with its tests (`npm test -- --project release`).

## 7. Screenshots and demo of the README

`scripts/capture-readme-screenshots.mjs` takes the screenshots of `docs/images/` from a running
development server, with Playwright and the installed Chrome:

```bash
npm run dev
node scripts/capture-readme-screenshots.mjs                    # every scene
node scripts/capture-readme-screenshots.mjs results preview    # some scenes
```

It uses a 1440 × 900 window at 1.25 × (dark theme, English, reduced motion) and writes WebP files.
The scenes search one PlayStation Store page in the real stores (HELLDIVERS 2), so they make real
requests, and `older-art` reads the Internet Archive, which can take many minutes. Take them again
when the interface changes visibly. Set `APP_URL` for another server and `PW_CHANNEL` for another
browser channel.

The animation at the top of the README, `docs/images/demo.webp`, is made in two steps. The first
needs the development server; the second needs Python 3 with Pillow:

```bash
node scripts/record-readme-demo.mjs     # frames of the demo, in test-results/demo-frames
py scripts/frames-to-webp.py             # docs/images/demo.webp (1280 pixels, 30 frames a second)
```

The recorder searches Persona 3 Reload on the PlayStation Store (United States), Steam and
Nintendo.com, scrolls through each result and saves the frames that Chrome paints (about 60 a
second), with a drawn pointer. The assembler plays each wait for the stores in 2 seconds at most
and writes an animated WebP: full colour, unlike a GIF, and smaller. Arguments change the width,
the frames per second and the quality (75 by default). Encoding takes a few minutes.

## 8. Troubleshooting

| Problem                                                     | Cause and solution                                                  |
|-------------------------------------------------------------|---------------------------------------------------------------------|
| "Couldn’t connect to the proxy" for every search            | The proxy is not answering. Run the application with `npm run dev` or `npm run preview`, or check `VITE_PROXY_URL`. |
| `403 origin_not_allowed` from the Worker                    | The site is not in `ALLOWED_ORIGINS`.                               |
| `403 host_not_allowed`                                      | No provider declares the host. Add it to `pageHosts` or `assetHosts`. |
| "…is refusing the requests of this app for now (error 403)" | The store blocked the address after many requests. Wait some hours ([KI-5](known-issues.md#ki-5-the-playstation-store-blocks-an-address-that-sends-too-many-requests)). |
| The older-art search waits and retries                      | The Internet Archive is overloaded. Wait, or stop and search what is missing later ([KI-19](known-issues.md#ki-19-the-internet-archive-is-slow-and-limits-its-clients)). |
| `ReferenceError: … is not defined` after an edit             | Hot reload kept an old module. Restart the development server ([KI-13](known-issues.md#ki-13-the-development-server-keeps-old-modules-after-some-changes)). |
| An old inspection after a change of the analysis            | Increase `INSPECTION_VERSION`, or delete the IndexedDB database `game-art-downloader` in the developer tools. |
| The end-to-end tests cannot start the browser               | Run `npx playwright install chromium`, or set `PW_CHANNEL=chrome`.  |

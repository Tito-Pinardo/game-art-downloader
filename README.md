# Game Art Downloader

[![CI](https://github.com/DiegoDev314/game-art-downloader/actions/workflows/ci.yml/badge.svg)](https://github.com/DiegoDev314/game-art-downloader/actions/workflows/ci.yml)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)
[![Node.js >= 20.19](https://img.shields.io/badge/node-%3E%3D20.19-339933?logo=nodedotjs&logoColor=white)](#run-it-from-the-source-code)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.app.json)

Get the official art of a PlayStation, Nintendo or Steam game (covers, screenshots, artwork and
logos) at its original resolution, without duplicates, in one ZIP file.

Store pages show their art small, cropped and spread over the page. Saved by hand, it gives
thumbnails, several copies of one picture and files with meaningless names. Game Art Downloader
reads the page for you and gives you each picture once, at full size, with a clear name: for wikis,
articles, videos, collections or wallpapers.

It runs in your browser. The only server it needs is a small proxy that relays its requests to the
supported sites, because browsers cannot read store pages directly.

![Three searches of Persona 3 Reload, on the PlayStation Store, Steam and Nintendo.com: each link gives its covers, screenshots, artwork, logos and DLC at their original resolution](docs/images/demo.webp)

## How to use it

1. Open the page of a game on a supported site and copy its link.
2. Paste the link and select **Find images**.
3. Uncheck the images you do not want and select **Download ZIP**, or download any image on its
   own.

Not sure what to paste? Select **Try an example** under the search box.

![The start page, with the search box and the list of supported sites](docs/images/home.webp)

### Supported links

Use the link of the game itself, from any country or language:

| Site              | Page to use                                                              | Example                                                        |
|-------------------|--------------------------------------------------------------------------|----------------------------------------------------------------|
| PlayStation Store | The page of the game or of one of its editions.                          | `store.playstation.com/en-us/concept/10000657`                 |
| PlayStation.com   | The page of the game.                                                    | `www.playstation.com/en-us/games/helldivers-2/`                |
| Nintendo.com      | The store page of the game (Americas) or its game page (Europe).         | `www.nintendo.com/us/store/products/…/`                        |
| My Nintendo Store | The product page of the game, in Europe or in Japan.                     | `store.nintendo.com/…`, `store-jp.nintendo.com/item/software/D…` |
| Nintendo eShop    | The title page of the game on the web eShop.                             | `ec.nintendo.com/AU/en/titles/…`                               |
| Steam             | The store page of the game.                                              | `store.steampowered.com/app/1091500/`                          |
| Wayback Machine   | An archived copy of any of the pages above, except Steam.                | `web.archive.org/web/2023…/https://store.playstation.com/…`    |

Category, news and search pages do not work: open the game and copy that link.

## What it does

### Original files, sorted

- Each image is the original file (for example 3840 × 2160 or a transparent PNG), not the
  thumbnail that the page shows. Its real resolution is shown under it.
- Images are grouped into covers, screenshots, artwork and logos, and sorted by shape, resolution,
  date or page order. Each section can also be split by size, shape, date or store.
- Each add-on (DLC) gets a section. The images of the game show first; the add-ons follow while
  they load.
- On PlayStation, the character and background layers of the PS5 menu are included. Not every
  country publishes them, so a few other stores are checked when the page lacks them.
- An index takes you to any section. Checkboxes select a section, the whole game or every
  add-on; Shift + click selects a range.

![The results of a search: covers in their real proportions with their resolution, an index of sections and the download bar](docs/images/results.webp)

![The preview of a cover, with zoom, its link and a download button](docs/images/preview.webp)

### No duplicates

Stores publish the same picture several times: under another link, in another format, at a lower
resolution, or zoomed for another layout. The application compares the pictures themselves, keeps
the largest version and hides the others. A cover with a translated logo or subtitle is different
art, so it stays.

Copies are hidden, not deleted. Select **Show** to see them, each with the reason why it is a
copy, and compare any of them side by side with the image that was kept.

![Copies shown on request: greyed out, unselected and marked as duplicates](docs/images/duplicates.webp)

### Art in other languages

The same game often has other art in other countries: a translated logo, a localized cover,
another edition. Open **Art in other languages**, pick the stores and search.

![The store picker, with the stores grouped by region](docs/images/languages-picker.webp)

- New images go into their sections with a badge such as `JA-JP`. When an image is in several
  stores, the badge lists them all.
- Copies of the art you already have are hidden, so you only see what is new.
- Unchecking a store hides its images; checking it again shows them without a new download.
- Nothing is searched until you ask, because stores limit the number of requests. If a store stops
  answering, the search stops and keeps what it found.
- PlayStation links can search 23 stores; Nintendo links, 13 stores of the Americas, Europe,
  Australia, Japan and Hong Kong; Steam links, the 30 languages of the store.

![Covers from other stores, each with a badge naming its store](docs/images/languages-results.webp)

### Older art

Stores replace their art over time. **Search older art** looks for the earlier versions that the
[Internet Archive](https://web.archive.org) kept:

- On PlayStation and Nintendo it reads one archived copy of the page per month, the most recent
  first, in every store shown, and takes each old image from the store when it still has it.
  **Between two dates** reads the copy of every day of a range instead, for art that lasted less
  than a month.
- On Steam it reads the captures of the art files of the former Steam image servers, and finds the
  seasonal art of past events.
- Each older image has a badge with its version (`Past event`, `Jun 2019`…). Group by **Date** to
  see them by year.

The archive is slow and often busy, so the search can take several minutes. The images appear as
they are found, and you can stop and keep them. If the archive does not answer, **Search what is
missing** later reads only the rest.

![Older covers grouped by date, each with a badge giving the date of its version](docs/images/older-art.webp)

### A ready-to-use ZIP file

The ZIP file is named after the game and sorted in folders. File names follow the order shown on
the screen:

```text
HELLDIVERS™ 2.zip
├── covers/        cover-wide-01.jpg, cover-square-01.png, cover-wide-ja-jp-01.png…
├── screenshots/   screenshot-01.jpg…
├── artwork/       artwork-background-01.png…
├── logos/         logo-01.png (transparent)…
├── dlc/
│   └── <add-on name>/
└── sources.txt    the original link of each file (optional)
```

### Other features

- **Old pages.** Paste a Wayback Machine link of a supported page to get the art that the game had
  at that time.
- **Shareable results.** The address of the application repeats the search
  (`?url=https://store.playstation.com/…`); **Share link** copies it.
- **Preferences.** Order, groups, copies, index, DLC and `sources.txt`, remembered in your browser
  only. This can be turned off.
- **Nine languages.** English (UK and US), Spanish, German, Portuguese (Brazil), Russian, French,
  Japanese and Simplified Chinese.
- **Light and dark theme.** It follows your system until you choose one.

### Privacy

The application has no accounts, no analytics and no cookies. Preferences, the theme, the
language and the results of the image analysis are kept in your browser. Pages, APIs and downloads
go through the proxy, which forwards no cookies to the stores; the gallery loads its previews
straight from the image servers of the stores, without sending the address of the application. The
desktop application also asks GitHub, when it opens, whether there is a newer version.

## How it works

What happens behind each search, and why you can trust the result:

- **It reads the data of the store, not the thumbnails of the page.** Store pages embed the
  description of their art (the page data of PlayStation, the product data of Nintendo, the public
  API of Steam). The application reads it, knows what each picture is (cover, screenshot, logo,
  DLC art…) and asks each image server for the original file instead of the resized copy.
- **It measures each file without downloading it whole.** The first 128 KiB of a file give its
  real resolution and an identity; a small preview gives a fingerprint of the picture. The results
  stay in your browser for 30 days, so opening the same game again is instant.
- **It tells copies apart by looking at the pictures.** Two images are the same when they are the
  same file, when their fingerprints match and no area differs (a translated logo is a difference),
  or when they are the same cover zoomed or moved for another layout. The largest version is kept.
- **It is gentle with the stores.** Nothing beyond the page you paste is read until you ask. Large
  searches in other regions slow down, and stop at the first refusal of a store, keeping what was
  found. Requests to the Internet Archive keep one pace for the whole application.
- **The ZIP file is built in your browser.** Files are downloaded four at a time and written in
  the order shown on screen, without compressing them again; the proxy never sees the archive.
- **The proxy only does what it must.** It forwards `GET` and `HEAD` requests over HTTPS to the
  hosts of the supported sites, sends no cookies, and returns pages as plain text, so no store page
  can run code in the application.

It is a React 19 and TypeScript application built with Vite, translated into 9 languages, and
checked by about 2,400 unit tests and end-to-end tests with Playwright on every change. The
[documentation](docs/README.md) explains each part in detail.

## Install it on your computer

The desktop application is the same one in its own window, with the proxy inside: it needs neither
Node.js nor a browser. **[Download the latest version](https://github.com/Tito-Pinardo/game-art-downloader/releases/latest)**:

| System                  | File        | How to install it                                                        |
|-------------------------|-------------|--------------------------------------------------------------------------|
| Windows 10 or later     | `.exe`      | Open it. It asks for no administrator password.                          |
| Debian, Ubuntu and Mint | `.deb`      | `sudo apt install ./game-art-downloader-*.deb`                           |
| Other Linux systems     | `.AppImage` | Make it executable (`chmod +x`) and open it. Nothing is installed.       |

The Windows installer is not signed, so SmartScreen warns about it: select **More info** and
**Run anyway**.

It keeps itself up to date: when it opens, it asks GitHub for a newer version. On Windows and with the
AppImage it downloads it and offers to restart, or installs it when you close the application. With the
`.deb`, which only an administrator can install, it tells you and opens the download page. Version
1.0.0 does not do this yet: install a newer one over it.

## Run it from the source code

You need [Node.js](https://nodejs.org) 20.19 or later.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The development server includes the proxy, restricted to the
supported sites.

For an optimized build, run `npm run build` and `npm run preview` (<http://localhost:4173>). To
publish it on GitHub Pages or another static host, deploy the proxy as a Cloudflare Worker: see
[Build and deployment](docs/development.md#6-build-and-deployment).

## For developers

The [documentation](docs/README.md) explains the [architecture](docs/architecture.md), how
[each site is read](docs/providers.md), the [image analysis and the export](docs/image-analysis.md),
the [proxy and its security rules](docs/proxy.md), the [interface](docs/interface.md) and the
[development workflow](docs/development.md). [Known issues](docs/known-issues.md) lists the current
problems and limits.

The [contributing guide](CONTRIBUTING.md) explains how to propose a change. Report vulnerabilities
as described in the [security policy](SECURITY.md).

| Script                  | Function                                        |
|-------------------------|-------------------------------------------------|
| `npm run dev`           | Development server, with the proxy.             |
| `npm run build`         | Type check and production build.                |
| `npm run preview`       | Serves the production build, with the proxy.    |
| `npm run typecheck`     | Type check only.                                |
| `npm run lint`          | Linter (oxlint).                                |
| `npm test`              | Unit tests (Vitest).                            |
| `npm run test:coverage` | Unit tests with coverage and its thresholds.    |
| `npm run test:e2e`      | End-to-end tests of the interface (Playwright). |

## License

The code is free software under the [GNU General Public License v3.0 or later](LICENSE). The
license covers the code of the application only, not the images that it downloads.

## Disclaimer

This is an unofficial tool, not affiliated with Sony Interactive Entertainment, Nintendo or Valve.
The images belong to their owners: use them according to their terms.

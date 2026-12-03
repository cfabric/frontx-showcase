# Feature: Production build layout


<!-- toc -->

- [1. Feature Context](#1-feature-context)
  - [1.1 Overview](#11-overview)
  - [1.2 Purpose](#12-purpose)
  - [1.3 Actors](#13-actors)
  - [1.4 References](#14-references)
- [2. Actor Flows (CDSL)](#2-actor-flows-cdsl)
  - [Load the screens at any mount point](#load-the-screens-at-any-mount-point)
  - [Serve the build from Node](#serve-the-build-from-node)
  - [Build when needed, then serve](#build-when-needed-then-serve)
  - [Build and check what the site publishes](#build-and-check-what-the-site-publishes)
  - [Check that every screen mounts](#check-that-every-screen-mounts)
- [3. Processes / Business Logic (CDSL)](#3-processes--business-logic-cdsl)
  - [Report a failed screen mount](#report-a-failed-screen-mount)
  - [Start a screen's stylesheet download at its mount](#start-a-screens-stylesheet-download-at-its-mount)
  - [Resolve the remote addresses](#resolve-the-remote-addresses)
  - [Decide whether the build is fresh](#decide-whether-the-build-is-fresh)
  - [Resolve what the site publishes](#resolve-what-the-site-publishes)
  - [Find links to unlisted screens](#find-links-to-unlisted-screens)
  - [Check the indexing of a build](#check-the-indexing-of-a-build)
  - [List the screens' routes from the aggregate](#list-the-screens-routes-from-the-aggregate)
  - [Take the base address](#take-the-base-address)
  - [Load the runner's modules once](#load-the-runners-modules-once)
  - [Keep the page's failure signals on the session](#keep-the-pages-failure-signals-on-the-session)
  - [Launch the check's browser](#launch-the-checks-browser)
  - [Check one route](#check-one-route)
  - [Decide one route's verdict](#decide-one-routes-verdict)
- [4. States (CDSL)](#4-states-cdsl)
  - [No Lifecycle to Model](#no-lifecycle-to-model)
- [5. Definitions of Done](#5-definitions-of-done)
  - [Mount-independent registration](#mount-independent-registration)
  - [Failed mounts reported to the page](#failed-mounts-reported-to-the-page)
  - [A screen's styles requested when its mount starts](#a-screens-styles-requested-when-its-mount-starts)
  - [The build served as the image serves it](#the-build-served-as-the-image-serves-it)
  - [A start that builds when needed](#a-start-that-builds-when-needed)
  - [Every screen built, only listed screens linked](#every-screen-built-only-listed-screens-linked)
  - [Every screen mounts](#every-screen-mounts)
- [6. Acceptance Criteria](#6-acceptance-criteria)

<!-- /toc -->

- [x] `p2` - **ID**: `cpt-site-featstatus-production-build-layout`

## 1. Feature Context

- [x] `p2` - `cpt-site-feature-production-build-layout`

### 1.1 Overview

The production build is one static folder, `site/dist/`, that holds the host document, the manifest aggregate, every remote under `mfe/<package>/` and the generated metadata outputs. The shell's own build ends in its layout step (`npm run layout:dist` in `site/`, run by the applied template-shell's `site/scripts/layout-dist.ts`, which is not this repository's code), which copies every remote the aggregate names into that folder and writes each remote's `publicPath` as `mfe/<package>/`, relative to the aggregate; at run time the host's registration bootstrap fetches the aggregate from the shell's own folder, and the MFE handler of `@gears-frontx/mfes` resolves each relative `publicPath` against the document, which sits in the same folder as the aggregate, so the same folder works at the root of an origin and under any sub-path. The bootstrap also reads every screen's stylesheet addresses out of the aggregate, and its screen domain mount handler asks the browser for them when the screen's mount starts instead of after the screen's JavaScript, and reports a failed load or mount to the shell layout's failure store.

The production build carries every screen and links only the ones the site lists. `site.config.json` lists the screens nothing links (`unlistedScreens`, route tokens) and the outline entries it hides (`hiddenEntries`); composition stays whole, and every root command that builds or starts the site from source (the build, and the development run and the UI gate of the dev run feature) applies the same choices, so only a direct start of the site package and the unit tests link every screen; the commands that serve an existing build (`npm run preview`, `npm start` without a rebuild, `npm run site:mount-check`) show whatever that build was made with. An unlisted screen keeps its remote in `dist/mfe/` and its registration in the aggregate, so every page of it opens by its direct address. The build passes the choices to the screens and the shell as build variables, so no listed page and no menu links an unlisted screen; template-site-meta keeps its pages in the page map, not indexable, and leaves them out of the sitemap, `llms.txt`, `seo-manifest.json` and the twins; and a check after generation fails the build while anything links an unlisted screen, while one has no remote or registration, or while one of its pages may be indexed. The GitHub Pages workflows check the indexing of what they upload: the production build is indexable on its origin, a preview is not indexable at all.

### 1.2 Purpose

The shell's build fetches the aggregate from a fixed place while its generator writes absolute remote addresses; the site must be publishable anywhere without a rebuild, GitHub Pages at the root of https://frontx.cfabric.org and its previews under a sub-path among them, and it must link only the screens the site is ready to show, while every screen it builds stays reachable by its address. The build sequence (`npm run build`: compose, the shell build with its layout step, then the metadata outputs generated by template-site-meta's command line from `site.config.json`, the screens' `seo` blocks and the raster record `assets/rasters.json` of `assets/og-image.svg`) is declared in the root `package.json`, which carries no markers; the generator, its outputs and the metadata check are specified in [template-site-meta DESIGN](../../../template-site-meta/architecture/DESIGN.md). The root's share of the metadata requirements is the site-level values declared once in `site.config.json` and the build step that derives every output from them. The relative build base itself is set in `site/vite.config.ts`, a configuration file the registry ignores.

**Requirements**: `cpt-site-fr-static-build`, `cpt-site-fr-metadata-single-source`, `cpt-site-fr-discovery-files`

**Principles**: `cpt-site-principle-metadata-once`

### 1.3 Actors

| Actor | Role in Feature |
|-------|-----------------|
| `cpt-site-actor-site-developer` | Runs the production build, previews `site/dist/`, serves it with `npm start` on a Node host |
| `cpt-site-actor-visitor` | Opens a page of the built site at whatever mount point it is served from |

### 1.4 References

- **PRD**: [PRD.md](../../PRD.md)
- **Design**: [DESIGN.md](../../DESIGN.md), section 3.2 (deploy layout component), section 3.6 (compose and build the site, crawl the site), section 3.8 (deployment topology), section 4.3.4 (mount-independent addresses)
- **Decomposition**: [DECOMPOSITION.md](../../DECOMPOSITION.md), entry 2.6
- **Dependencies**: `cpt-site-feature-template-composition`, `cpt-site-feature-shell-layout-navigation`
- **Code**: `scripts/site-publish.mjs`, `scripts/indexing-check.mjs`, `scripts/mount-check.mjs`, `site/src-app/app/mfe/bootstrap.ts`, `site/src-app/app/mfe/screenDomain.ts`, `scripts/serve-dist.mjs`, `scripts/start.mjs`

## 2. Actor Flows (CDSL)

### Load the screens at any mount point

- [x] `p2` - **ID**: `cpt-site-flow-production-build-layout-load-screens`

**Actor**: `cpt-site-actor-visitor`

**Use case**: `cpt-site-usecase-visit-page`

**Success Scenarios**:
- The visitor opens the built site at the root of an origin or under a sub-path; the host reads its own copy of the aggregate next to the document, registers every package with the remote addresses the aggregate writes and mounts the screens the address names.

**Error Scenarios**:
- The aggregate does not answer: bootstrap fails with the address and status, and the shell layout shows its bootstrap failure state.
- The aggregate is empty: bootstrap warns and registers no package.

**Steps**:
1. [x] - `p2` - **IF** the app has no MFE registry, fail the bootstrap - `inst-if-no-registry`
2. [x] - `p2` - Register the host chrome action schemas, and the language code type they reference, on the registry's type system before the screen domain that opts into them - `inst-register-chrome-schemas`
3. [x] - `p2` - Register the domains the screen container hands in: the screen domain, opted into the four chrome actions its handlers answer (theme, menu collapse, language, page reload) and built with the failure-reporting mount handler, and the popup domain of the modal layer - `inst-register-domains`
4. [x] - `p2` - Broadcast the current theme and language as shared properties - `inst-broadcast-properties`
5. [x] - `p2` - Resolve the aggregate's address in the shell's own folder from the build base and the address of the bootstrap's own module - `inst-resolve-aggregate-url`
6. [x] - `p2` - Fetch the aggregate, asking the server to confirm any copy the browser stored (the aggregate keeps its name across builds and names content-hashed chunks, so an unchecked copy of an earlier build names removed files); **IF** it does not answer successfully, fail the bootstrap naming the address and status - `inst-fetch-aggregate`
7. [x] - `p2` - **IF** the aggregate lists no package, warn and **RETURN** - `inst-if-empty`
8. [x] - `p2` - Register every schema with an id that any package ships, its action schemas included, before any instance, so a domain, an entry or an extension finds every type it references whatever the aggregate's order; **IF** a package's schema is rejected, disable that package alone and go on - `inst-register-schemas-first`
9. [x] - `p2` - Register the packages that are not disabled, first each package's declarations and then each package's extensions, disabling alone a package or an extension the registry or the type system rejects and going on with the rest - `inst-register-packages`
   1. [x] - `p2` - Register the package's manifest, its domains and its entries on the type system - `inst-register-declarations`
   2. [x] - `p2` - Register each extension of a domain the host owns with the registry, and put an extension of a domain another runtime owns only on the type system, which every runtime of the page shares - `inst-register-extensions`

### Serve the build from Node

- [x] `p2` - **ID**: `cpt-site-flow-production-build-layout-serve-dist`

**Actor**: `cpt-site-actor-site-developer`

**Use case**: `cpt-site-usecase-change-screen`

**Success Scenarios**:
- The developer, or a Node host such as DigitalOcean App Platform, runs `npm start` after `npm run build`; `site/dist/` answers on `PORT` (8080 by default) with the headers, cache policy and content types of the image's server (`deploy/site/Caddyfile`).

**Error Scenarios**:
- `site/dist/index.html` is missing: the command exits with a failure that names `npm run build`.
- `PORT` is not an integer from 0 to 65535, or the address cannot be listened on (already in use, for one): the command prints one line naming the problem, the host and port where it applies, and exits with a failure.
- A request names no file under `site/dist/`: dot segments are resolved inside the build root, so a path can never leave `site/dist/`, and the answer is `404 Not Found` as plain text that is never cached.
- A file cannot be opened: the answer is `500 Internal Server Error` as plain text that is never cached, and the failure is logged with the file and the reason.

**Steps**:
1. [x] - `p2` - **IF** `site/dist/index.html` is missing, exit with a failure that names `npm run build` - `inst-if-no-build`
2. [x] - `p2` - Listen on `SERVE_HOST` (`0.0.0.0` by default; not `HOST`, which shells set to the hostname) and `PORT` (8080 by default) and print the address with the port bound, which `PORT=0` leaves to the system, keeping an idle connection open for 65 seconds (headers allowed 66, a socket that moves no bytes for 120 seconds closed), longer than a platform load balancer keeps its upstream sockets; **IF** `PORT` is not an integer from 0 to 65535 or the listen fails, print one line and exit with a failure - `inst-listen`
3. [x] - `p2` - **IF** the method is not GET or HEAD, answer 405 - `inst-if-method`
4. [x] - `p2` - Decode the path without its query string; **IF** it does not decode, carries a NUL byte, it names nothing; otherwise resolve its dot segments inside `site/dist/`, so it never leaves it - `inst-resolve-path`
5. [x] - `p2` - **IF** the path names a folder, serve its `index.html` without a redirect; **IF** it names nothing, or a file whose real path, links followed, lies outside `site/dist/`, answer 404; open the file before any header goes out and read everything after from that handle, its size and time from the handle's own stat; **IF** it cannot be opened, answer 500 - `inst-folder-index`
6. [x] - `p2` - Set the security headers, `Cache-Control` immutable for a file of the resolved path under the host's or a remote's `assets/` folder (`/assets/`, `/mfe/<package>/assets/`) or `shared/` folder (`/shared/`, `/mfe/<package>/shared/`) whose name carries a run of 16 or more hex characters (every `assets/` file counts as hashed; a `shared/` file without such a run keeps its name across builds and stays `no-cache`) and `no-cache` elsewhere, the content type by extension (`*.md` as `text/plain; charset=utf-8`, `*.webmanifest` as `application/manifest+json`), and the validators, one strong `ETag` per file from its size and time - `inst-headers`
7. [x] - `p2` - **IF** the request's `If-None-Match` is `*` or lists the file's tag, compared weakly, or, with no `If-None-Match`, its `If-Modified-Since` is a date at or after the file's time in whole seconds, answer 304 with the same headers - `inst-if-unchanged`
8. [x] - `p2` - Send the file as it is, uncompressed whatever `Accept-Encoding` asks (a CDN or proxy in front compresses), with its length: stream exactly the size the file was found with from the open handle, closing the file when the client leaves mid-body; a HEAD request gets the headers only - `inst-stream`
9. [x] - `p2` - Answer an error as plain text `<code> <status>` with `Cache-Control: no-store`; log a failure on the server's side (open, read) to stderr with the file and the reason, a client that left mid-body excepted - `inst-error`

### Build when needed, then serve

- [x] `p2` - **ID**: `cpt-site-flow-production-build-layout-start`

Temporary: remove once FrontX templates share the UI kit across MFEs and the build fits the default heap. A Node host such as Virtuozzo Application Platform installs the dependencies and runs only `npm start`, with no build phase, on as little as 0.4 of a core and 1 GB; a first start there installs and builds in about 12 to 13 minutes with this workaround, while with Node's default heap the build runs out of memory.

**Actor**: `cpt-site-actor-site-developer`

**Use case**: `cpt-site-usecase-change-screen`

**Success Scenarios**:
- The first `npm start` installs the site when it has no finished install from its current lockfile, builds it, then serves `site/dist/` as `cpt-site-flow-production-build-layout-serve-dist` does; a later start with no input changed, the same origin and the same indexing mode serves at once.

**Error Scenarios**:
- `PORT` is not an integer from 0 to 65535: the command says so and exits with a failure before installing or building anything.
- `npm run setup` or `npm run build` fails or is stopped by a signal: the command prints which one and why and exits with its failure; a setup leaves no mark and a build that started leaves no stamp, so the next start runs it again; a build refused at its stamp step keeps the last stamp (step 1), as nothing the stamp describes changed.

**Steps**:
1. [x] - `p2` - **IF** started with `--stamp-begin` (the step of `npm run build` after the composition), refuse a `site.config.json` it cannot read or a `PORT` step 2 refuses, keeping the last stamp, then remove `site/.dist-stamp`, so a build that stops midway is never fresh, and write a pending stamp with the origin the build bakes in, by the rule of step 5, its indexing mode (`SITE_INDEXING`, `on` when unset) and the digest of the input files; **IF** started with `--stamp` (its last step), refuse without a pending stamp or `site/dist/index.html`, and otherwise rename the pending stamp to `site/.dist-stamp`, keeping its time, the build's start; both live outside `site/dist/`, so they are never served; **IF** started with `--setup-done` (the last step of `npm run setup`), write the digest of `site/package-lock.json` into `site/node_modules`; then stop - `inst-stamp`
2. [x] - `p2` - **IF** `PORT` is not an integer from 0 to 65535, exit with a failure - `inst-port`
3. [x] - `p2` - **IF** started with `--no-build` or `START_SKIP_BUILD=1`, go to step 7 - `inst-if-skip`
4. [x] - `p2` - **IF** `site/node_modules` carries no mark of a finished setup, or one from another lockfile, run `npm run setup`, whose `npm ci --include=dev` installs the site's devDependencies (its build tools) under `NODE_ENV=production` too - `inst-setup`
5. [x] - `p2` - **IF** `site/dist/` is not fresh (`cpt-site-algo-production-build-layout-dist-fresh`) for the origin, `SITE_ORIGIN`, else `site.config.json`'s, else `http://localhost:$PORT` with a warning, run `npm run build` with that origin and, when `NODE_OPTIONS` sets no heap (`--max-old-space-size` or `--max_old_space_size`), a heap of 75% of the memory limit, the smaller of `process.constrainedMemory()` and `os.totalmem()` (`os.totalmem()` alone when the constrained reading is 0), and `FRONTX_BUILD_CONCURRENCY=1` unless the environment sets it, as a heap cap, this one or the host's, is per process - `inst-build`
6. [x] - `p2` - Run each `npm` step with its output on the terminal, on POSIX in its own process group, passing SIGINT, SIGTERM and SIGHUP on to the whole group, with SIGKILL to what is left of the group after 10 seconds, also when `npm` has ended first (settling a second later even if unreaped members still answer), at once on a second signal, and when the script itself exits first (a fatal signal the script does not pass on, SIGKILL among them, ends it without that and leaves the group running) (on Windows, where only a console Ctrl+C reaches a handler, ending the process tree with `taskkill`); **IF** it fails, exit with its code, **IF** a signal stopped it, or one was passed on, exit with 128 plus the signal's number, without serving - `inst-run`
7. [x] - `p2` - Serve `site/dist/` (`cpt-site-flow-production-build-layout-serve-dist`) - `inst-serve`

### Build and check what the site publishes

- [x] `p2` - **ID**: `cpt-site-flow-production-build-layout-publish`

**Actor**: `cpt-site-actor-site-developer`

**Use case**: `cpt-site-usecase-change-screen`

**Success Scenarios**:
- `npm run build` runs `node scripts/site-publish.mjs build`, which builds the site with the publishing choices in the build variables of the screens and the shell, and, after the layout and the metadata outputs, `npm run site:publish-check`, which finds no link to an unlisted screen, finds each one's remote and registration and its pages not indexable, and says how many screens are unlisted.
- Without `unlistedScreens` and `hiddenEntries` every screen is listed and every entry shown, as before the setting existed.

**Error Scenarios**:
- A list is not one of non-empty strings, names a screen no composed package declares, names the home screen, or names a screen `footerScreens` links, or the config still carries the former key `unpublishedScreens`: the command fails naming it.
- The check finds an unlisted screen without its registration in the aggregate or without the remote entry file it names in `dist/mfe/`, a page it declares that the page map lacks or lets be indexed, its address in a generated file outside the page map, a twin or a listed screen's data outside code, or anywhere in the shell's sources and the shared content, its extension id in a generated machine file other than the aggregate and the page map, a link to it that a listed outline still holds, or a code fence that never closes: the build fails naming each.

**Steps**:
1. [x] - `p2` - Read the site config and the composed screens, and resolve what the build publishes (`cpt-site-algo-production-build-layout-publishing`) - `inst-load-choices`
2. [x] - `p2` - **IF** the command is `build`, run the site build with the publishing choices in `VITE_SITE_HIDDEN_SCREENS` and `VITE_SITE_HIDDEN_ENTRIES`, and exit with its status - `inst-build-site`
3. [x] - `p2` - **IF** the command is `check`, check the built site against the unlisted screens (`cpt-site-algo-production-build-layout-check-links`); print each finding and fail, or print that nothing links an unlisted screen and each one is built, registered and not indexable - `inst-check-site`
4. [x] - `p2` - **IF** the config cannot be read or refuses its rules, print the message and exit with a failure - `inst-report-error`

### Check that every screen mounts

- [x] `p2` - **ID**: `cpt-site-flow-production-build-layout-screen-mounts`

**Actor**: `cpt-site-actor-site-developer`

**Use case**: `cpt-site-usecase-change-screen`

**Success Scenarios**:
- The developer, or CI, runs `node scripts/mount-check.mjs` after `npm run build`; every screen of the built site mounts, the command prints `mount-check: <mounted>/<total> screen(s) mount` and exits with success.

**Error Scenarios**:
- A route fails: the command prints the route with its reasons, and exits with a failure while any route fails.
- `site/dist/` is missing or registers no screen: the command fails naming the build step to run first.
- A page target of the browser crashes on attach, which a hardened CI or agent sandbox causes: the check relaunches Chrome once without its own sandbox, and says so.
- `--base` is given without an address: the command prints its usage and exits with a failure.

**Steps**:
1. [x] - `p2` - Read the arguments: the base address `--base` names and the file `--json` names - `inst-read-args`
2. [x] - `p2` - **IF** `--base` is given without an address, print the usage and exit with a failure - `inst-if-base-arg`
3. [x] - `p2` - Check every screen of the built site: the steps below, each route in a fresh page of the browser - `inst-run-check`
4. [x] - `p2` - Take the base address: the one `--base` names, or `site/dist/` served by `cpt-site-flow-production-build-layout-serve-dist` on a free local port (`cpt-site-algo-production-build-layout-open-base`); **IF** the build is missing, fail naming `npm run build` - `inst-open-base`
5. [x] - `p2` - Read the build's own aggregate and the shell's screen domain instance, and list one route per screen extension of the screen domain (`cpt-site-algo-production-build-layout-screen-routes`); **IF** the build registers no screen, fail - `inst-list-routes`
6. [x] - `p2` - Launch headless Chrome the design-verify runner launches it (`cpt-site-algo-production-build-layout-launch-chrome`); **IF** a page target of that browser cannot answer a command, relaunch it once without its own sandbox and say so - `inst-launch-browser`
7. [x] - `p2` - Check each route in a fresh page of the browser (`cpt-site-algo-production-build-layout-check-route`) - `inst-check-route`
8. [x] - `p2` - Decide each route's verdict (`cpt-site-algo-production-build-layout-route-verdict`) and count the failed ones - `inst-decide-route`
9. [x] - `p2` - Print one line per route, a failed one with its reasons, and keep its record with its verdict and reasons - `inst-report-route`
10. [x] - `p2` - **RETURN** the records and the number of failed routes - `inst-return-records`
11. [x] - `p2` - Stop the browser once every route is checked - `inst-stop-browser`
12. [x] - `p2` - Close the server the check started - `inst-close-server`
13. [x] - `p2` - **IF** `--json` names a file, write the records to it - `inst-write-json`
14. [x] - `p2` - Print the summary `mount-check: <mounted>/<total> screen(s) mount` and exit 1 while any route failed, 0 otherwise - `inst-print-exit`

## 3. Processes / Business Logic (CDSL)

### Report a failed screen mount

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-report-mount-failure`

**Input**: A `mount_ext` action on the screen domain: its subject and its history intent.

**Output**: The screen mounted with no failure report left, or the failure reported and the action still failed.

**Steps**:
1. [x] - `p2` - Clear the failure report of the previous mount before the new mount starts, so a new navigation drops the error state of the one before it - `inst-clear-on-start`
2. [x] - `p2` - **TRY** mount the subject through the screen domain's exclusive mount strategy - `inst-try-mount`
3. [x] - `p2` - **CATCH** a failed load or mount: end the screen's pending state, report the subject and the history intent (`replace` and `none` kept, anything else `push`) to the shell layout's failure store while this mount is still the latest one, and rethrow, so the action still fails - `inst-catch-report`

### Start a screen's stylesheet download at its mount

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-screen-styles`

The framework loader injects a screen's stylesheet links into its shadow root only when the screen's JavaScript has arrived and mounts, so a first visit paints unstyled text on a slow network. The shell starts the download itself: after the aggregate arrives it reads every screen's stylesheet addresses out of it, and the screen domain's mount handler asks the browser for them when the mount starts, not after the JavaScript. The addresses are built the way the loader builds its own stylesheet base (`publicPath` resolved against the document, as a directory, then the path joined under it), so the preloaded address and the loader's `link[rel="stylesheet"]` are one URL and the browser downloads each file once. The shell layout holds the screen back and shows its own loader meanwhile (the shell layout feature).

**Input**: The fetched manifest aggregate; a `mount_ext` action on the screen domain with its subject.

**Output**: A `<link rel="preload" as="style">` per not-yet-preloaded stylesheet address, requested while the screen's JavaScript is still arriving.

**Steps**:
1. [x] - `p2` - After the aggregate arrives, collect for every screen extension the addresses of the two lists of stylesheets its entry names (the loader puts both into the screen at its mount), each resolved against the package's public path, itself resolved against the document as a folder; an extension with no entry or no stylesheet collects none - `inst-collect-stylesheet-addresses`
2. [x] - `p2` - When the mount of a screen starts, before its JavaScript is asked for, ask the browser to preload the screen's first list and to fetch its second list at the lowest priority (so the many small stylesheets of a large screen neither wait for the screen's code nor compete with it), each address exactly as built and without a cross-origin mode (a mismatch would make the browser download the file twice), each address hinted once - `inst-preload-at-mount`

### Resolve the remote addresses

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-resolve-addresses`

**Input**: The build base, the address of the module that asks.

**Output**: The aggregate's absolute address.

**Steps**:
1. [x] - `p2` - Resolve the aggregate's file name in the shell's own folder: for a relative build base, one folder above the asking module's address, since every built module sits in the shell's `assets/` folder; for an absolute build base, joined to the base, given a trailing slash, and resolved against the module's address - `inst-aggregate-address`

### Decide whether the build is fresh

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-dist-fresh`

**Input**: `site/dist/`, the stamp `site/.dist-stamp`, the origin and the indexing mode the build is for, and the build inputs: every template (a folder with `frontx-template.json`), `site.config.json`, the root `package.json`, `package-lock.json`, `scripts/` and `assets/`, and the whole of `site/`.

**Output**: Whether `site/dist/` can be served without a build.

**Steps**:
1. [x] - `p2` - **IF** `site/dist/index.html` is missing, it is not fresh - `inst-if-no-index`
2. [x] - `p2` - Walk the inputs' files, counting a link below an input as a file without following it, skipping `node_modules`, `dist`, `dist-lib`, `@mf-types`, `coverage`, dot entries and `generated-mfe-manifests.json`, which the build writes, for their newest modification time and a digest of their paths with forward slashes; an unreadable folder counts as changed - `inst-scan`
3. [x] - `p2` - It is fresh when the stamp is a record this script wrote, names the same origin, the same indexing mode (a stamp with none counts as `on`) and the same digest (no input file added, deleted or renamed), and no input file is newer than the stamp, the build's start - `inst-compare-stamp`

### Resolve what the site publishes

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-publishing`

**Input**: The repository root: `site.config.json` and the composed packages under `site/src-app/mfe_packages/`.

**Output**: The unlisted screens' tokens and extension ids, the hidden entries, and the build variables that carry them to the screens and the shell.

**Steps**:
1. [x] - `p2` - Read `unlistedScreens` and `hiddenEntries`, each a list of non-empty strings, empty when absent; fail on any other shape, and on the former key `unpublishedScreens` - `inst-read-lists`
2. [x] - `p2` - Read the screen domain of the applied shell and the screen extensions of the composed packages with the shell scanner rules (no `shared`, no dot entries, no template example), each with its token and package - `inst-read-screens`
3. [x] - `p2` - **IF** a listed token names no composed screen, the home screen, or a screen `footerScreens` links, fail naming it; **ELSE** take the listed screens' extension ids - `inst-resolve-tokens`
4. [x] - `p2` - Write the hidden extension ids and the hidden entries as JSON arrays into `VITE_SITE_HIDDEN_SCREENS` and `VITE_SITE_HIDDEN_ENTRIES` - `inst-build-variables`
5. [x] - `p2` - **RETURN** the site directory, the composed screens and the resolved choices - `inst-load`

### Find links to unlisted screens

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-check-links`

**Input**: The site directory with its build, the composed screens and the resolved publishing choices.

**Output**: One message for each place the built site links an unlisted screen and for each unlisted screen that would not open or could be indexed; none when there is none.

**Steps**:
1. [x] - `p2` - **FOR EACH** unlisted screen, **IF** the aggregate in `dist/` does not register its extension, does not declare the entry the extension names, or gives that entry no manifest (one it carries, or its config's manifest by id), or the remote entry file that manifest names (`publicPath`, `remoteEntry` path and name, a path under `mfe/`) is not in `dist/`, report it - `inst-check-remotes`
2. [x] - `p2` - **FOR EACH** unlisted screen, report every Markdown file in its twin folder `dist/<token>/`, a twin left from an earlier configuration; **FOR EACH** text file of `dist/` outside the remotes and the host's assets, the aggregate aside (the document without its page map, the discovery files, the twins), report an unlisted screen's address (`?screen=<token>`), anywhere in markup (HTML, XML), where a backtick opens no code, and outside fenced and inline code in every other file, where a quoted source file may name one, and, in the generated machine files, its extension id; a fenced block counts as code only up to its matching closing fence and an inline code span only within one line, so a stray backtick cannot hide a link on another line, and a fence that never closes is reported, since the check cannot tell code from links after it - `inst-check-outputs`
3. [x] - `p2` - **FOR EACH** unlisted screen, **IF** the page map in `dist/index.html` has no pages for it, lacks its root or a route its `seo.routes` declares (static pages and pattern routes alike), or lets one of its pages or pattern routes be indexed, report it: head-sync writes the head and the robots meta from the map - `inst-check-noindex`
4. [x] - `p2` - **FOR EACH** package with a listed screen, report an unlisted screen's address in its sources under `src/`, tests aside: outside code in its JSON data, strings included, and anywhere in its TypeScript and Markdown, code included, since that code is what its bundle ships and the scan of `dist/` skips the built code; and report an unlisted screen's extension id its outline still holds after the pruning the page applies - `inst-check-content`
5. [x] - `p2` - **FOR EACH** TypeScript, JSON and Markdown file of the shell's own sources (`site/src-app/app/`) and of the screens' shared content (`site/src-app/mfe_packages/shared/`), tests aside, report an unlisted screen's address anywhere in it, code included: that code is bundled into every page, and the scan of `dist/` skips the built code - `inst-check-shell`
6. [x] - `p2` - **RETURN** the messages - `inst-return-findings`

### Check the indexing of a build

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-check-indexing`

**Input**: `site/dist/`, the mode (`indexed` with the production origin, or `unindexed`).

**Output**: One message for each thing that keeps the build from being published in that mode; the command fails when there is any.

**Steps**:
1. [x] - `p2` - Indexed: the document's canonical address sits on the origin and its robots tag is `index, follow`, robots.txt allows crawling and names the sitemap on the origin, and the sitemap lists an address on the origin - `inst-check-indexed`
2. [x] - `p2` - Unindexed: every HTML file of the build carries a robots tag with `noindex` - `inst-check-html`
3. [x] - `p2` - Unindexed: the document carries the page map, and its home page, its fallback page and every static and pattern page of every screen is not indexable - `inst-check-page-map`
4. [x] - `p2` - Unindexed: robots.txt is `User-agent: *` and `Disallow: /`, the sitemap lists no address and no `llms.txt` is published - `inst-check-discovery`
5. [x] - `p2` - **RETURN** the messages - `inst-return-findings`
6. [x] - `p2` - Run the mode the command names on `site/dist/`; print each message and fail, or print that the build holds; refuse an unknown mode or an indexed check without an origin - `inst-run-check`

### List the screens' routes from the aggregate

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-screen-routes`

**Input**: The build's parsed manifest aggregate, and the shell's screen domain instance.

**Output**: One route per screen extension of the screen domain, the listed and the unlisted screens alike.

**Steps**:
1. [x] - `p2` - Walk the aggregate's package configs, taking an aggregate that is not a list as an empty one - `inst-walk-configs`
2. [x] - `p2` - Keep the extensions of the screen domain only (the widgets of the demo fixtures live in another domain and mount no screen) - `inst-keep-screen-extensions`
3. [x] - `p2` - Read the route token off the extension's declared route, a leading slash dropped; an extension without a token or an id mounts no route; keep the route with its token, its extension id and its `/?screen=<token>` address - `inst-read-token`
4. [x] - `p2` - **RETURN** the routes - `inst-return-routes`

### Take the base address

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-open-base`

**Input**: The base address `--base` names, if any.

**Output**: The base address of the checked site, with its trailing slash, and the way to close what the check started.

**Steps**:
1. [x] - `p2` - **IF** `--base` names an address, take it with a trailing slash added when it lacks one, and **RETURN** it with nothing to close - `inst-if-base-given`
2. [x] - `p2` - **IF** `site/dist/` is missing its build, fail naming `npm run build` - `inst-if-missing-build`
3. [x] - `p2` - Serve `site/dist/` with the repository's server on a free port of 127.0.0.1 - `inst-serve-dist`
4. [x] - `p2` - Read the port the server took and **RETURN** `http://127.0.0.1:<port>/` with the server's close - `inst-return-base`

### Load the runner's modules once

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-load-runner`

**Input**: The computed file URLs of the design-verify runner's browser and protocol modules, held in variables so no static import leads the root type-check into the runner's files.

**Output**: The runner's browser module, its protocol module, and the check's own session class built on the runner's, loaded once for the whole check.

**Steps**:
1. [x] - `p2` - **IF** the modules are already loaded, **RETURN** the remembered trio - `inst-check-cache`
2. [x] - `p2` - Import the two modules over their computed file URLs and build the check's session class on the runner's (`cpt-site-algo-production-build-layout-mount-session`) - `inst-import-modules`
3. [x] - `p2` - Remember the trio and **RETURN** it - `inst-cache-modules`

### Keep the page's failure signals on the session

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-mount-session`

**Input**: The runner's protocol module, imported over its computed file URL.

**Output**: The check's session class: the runner's session that also keeps the page's thrown exceptions and the network's failed requests, which the runner's session leaves to the console log.

**Steps**:
1. [x] - `p2` - Build every session with two empty lists: the page's thrown exceptions and the failed requests - `inst-init-lists`
2. [x] - `p2` - Keep the message handling a field of the session, and read every message as JSON - `inst-keep-handler`
3. [x] - `p2` - **IF** the message reports a thrown exception, keep its first description - `inst-if-exception`
4. [x] - `p2` - **IF** the message reports a failed network load, keep it with its error text and type - `inst-if-request-failed`
5. [x] - `p2` - **IF** the message reports a response with a status of 400 or more, keep it with its status and address - `inst-if-bad-status`
6. [x] - `p2` - **CATCH** a message that is not JSON: ignore it as the runner's session does; hand every message to the runner's handling - `inst-forward-message`

### Launch the check's browser

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-launch-chrome`

The check borrows the design-verify runner's way of finding and launching headless Chrome, which takes no extra arguments, and spawns Chrome itself when the fallback needs one more flag. Before the check starts it holds the browser to a probe: a fresh page target must answer a command, which a hardened CI or agent sandbox (an environment that cannot give Chrome its renderer sandbox) prevents.

**Input**: The runner's browser and protocol modules.

**Output**: The DevTools HTTP endpoint of a headless Chrome whose page targets answer a command, and the way to stop the browser.

**Steps**:
1. [x] - `p2` - Load the runner's modules once, find this machine's Chrome the runner's way, and launch it headless the runner launches it - `inst-find-chrome`
2. [x] - `p2` - Make the browser's throwaway profile directory - `inst-new-profile`
3. [x] - `p2` - Spawn headless Chrome the runner spawns it: a free DevTools port, the throwaway profile, the runner's own flags, the extra ones, and `about:blank`, its stderr piped - `inst-spawn-chrome`
4. [x] - `p2` - Stop the browser: kill the child, a gone one included - `inst-stop-chrome`
5. [x] - `p2` - Remove the throwaway profile, best effort - `inst-remove-profile`
6. [x] - `p2` - **IF** Chrome announces no DevTools endpoint within 20s, stop it and fail with the stderr it printed - `inst-if-no-endpoint`
7. [x] - `p2` - Read the stderr for the endpoint announcement; **IF** it comes, stop the timer and **RETURN** the endpoint with the browser's stop - `inst-read-endpoint`
8. [x] - `p2` - **CATCH** a Chrome that could not be spawned: stop it and fail naming the executable - `inst-if-spawn-error`
9. [x] - `p2` - **CATCH** a Chrome that exits before announcing the endpoint: stop it and fail with its exit code and stderr - `inst-if-early-exit`
10. [x] - `p2` - Open a throwaway page target of the running browser with a short command timeout - `inst-new-target`
11. [x] - `p2` - Connect to the target and enable its runtime: the target answers - `inst-probe-target`
12. [x] - `p2` - **CATCH** a target that crashes on attach: the browser does not answer, and the session closes in every case - `inst-if-target-crashes`
13. [x] - `p2` - **IF** a page target of the browser answers a command, **RETURN** it; **ELSE** stop it - `inst-if-target-answers`
14. [x] - `p2` - Relaunch Chrome once without its own sandbox and say so, and **RETURN** it - `inst-relaunch-unsandboxed`

### Check one route

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-check-route`

**Input**: The browser's DevTools HTTP endpoint, the site's base address with its trailing slash, and one screen's route.

**Output**: The route's record: whether it rendered, whether the shell showed its load-failure text, the page errors, the console errors, the failed requests, the final address, and the time the route took.

**Steps**:
1. [x] - `p2` - Load the runner's modules once (`cpt-site-algo-production-build-layout-load-runner`), time the route, and open the route's fresh page target with the check's own session (`cpt-site-algo-production-build-layout-mount-session`) - `inst-new-session`
2. [x] - `p2` - Open the route: connect the session, inject the error collector before anything loads, watch the network, and navigate to the route's address - `inst-open-route`
3. [x] - `p2` - Probe the screen's container; **IF** the probe itself failed, record it and stop waiting; keep the page errors the collector gathered since the last probe - `inst-probe-once`
4. [x] - `p2` - **IF** the shell shows its load-failure text, record it and stop waiting - `inst-if-failure-text`
5. [x] - `p2` - **IF** the container holds rendered content (an element of a host's shadow root that carries its own text or an element child, the mount machinery's own tags excluded), record it and stop waiting - `inst-if-rendered`
6. [x] - `p2` - **IF** the wait ran out, stop; **ELSE** wait a probe interval and probe again - `inst-if-timed-out`
7. [x] - `p2` - Read the final address and the collector's page errors off the page; a mount failure that also rewrites the address stays visible - `inst-collect-signals`
8. [x] - `p2` - **CATCH** a check that itself failed: record it as a page error - `inst-record-failure`
9. [x] - `p2` - In every case, deduplicate the page errors, keep the session's failed requests and console errors, time the route, and close the session - `inst-finalize-record`
10. [x] - `p2` - **RETURN** the record - `inst-return-record`

### Decide one route's verdict

- [x] `p2` - **ID**: `cpt-site-algo-production-build-layout-route-verdict`

**Input**: One route's record: whether it rendered, whether the shell showed its load-failure text, the page errors, the failed requests.

**Output**: Whether the route holds, and the reasons it does not.

**Steps**:
1. [x] - `p2` - **IF** the screen never rendered content, keep the reason - `inst-if-not-rendered`
2. [x] - `p2` - **IF** the shell showed its load-failure text, keep the reason - `inst-if-failure-text`
3. [x] - `p2` - Keep a reason for every page error and every failed request; console errors alone never fail a route, a screen may log while it still mounts - `inst-keep-errors`
4. [x] - `p2` - **RETURN** that the route holds when no reason was kept, and the reasons - `inst-return-verdict`

## 4. States (CDSL)

### No Lifecycle to Model

The registration bootstrap runs once and keeps no entity with a lifecycle; the failure state the mount handler reports into is specified by the shell layout and navigation feature.

## 5. Definitions of Done

### Mount-independent registration

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-mount-independent-bootstrap`

The system **MUST** fetch the manifest aggregate from the build base resolved against the document and register every relative remote address as the aggregate writes it, for the MFE handler to resolve against the document, so one build works at the root of an origin and under any sub-path with no origin or path fixed at build time.

**Implements**:
- `cpt-site-flow-production-build-layout-load-screens`
- `cpt-site-algo-production-build-layout-resolve-addresses`

**Touches**:
- API: `GET ./generated-mfe-manifests.json`, `npm run preview`
- Entities: Screen MFE package, Site config

### Failed mounts reported to the page

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-failure-report`

The system **MUST** report every failed load or mount of a screen to the shell layout's failure store with the failed action's history intent while the action still fails, and **MUST** clear the previous report when a new screen mount starts.

**Implements**:
- `cpt-site-algo-production-build-layout-report-mount-failure`

**Touches**:
- API: `mount_ext` on the screen domain
- Entities: Screen extension

### A screen's styles requested when its mount starts

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-screen-styles`

The system **MUST** read every screen's stylesheet addresses from the manifest aggregate resolved the way the MFE handler resolves them, and **MUST** ask the browser for them when the screen's mount starts instead of after the screen's JavaScript, so the stylesheets are arriving while the JavaScript loads and a first visit does not paint unstyled text.

**Implements**:
- `cpt-site-algo-production-build-layout-screen-styles`

**Touches**:
- API: `mount_ext` on the screen domain
- Entities: Screen MFE package, Screen extension

### The build served as the image serves it

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-serve-dist`

The system **MUST** serve `site/dist/` from Node's standard library with the security headers, cache policy, content types and folder handling of `deploy/site/Caddyfile`, **MUST** send each file as it is and leave compression to a CDN or proxy in front, **MUST** never serve a file outside `site/dist/` and any method other than GET and HEAD, and **MUST** refuse to start without a build.

**Implements**:
- `cpt-site-flow-production-build-layout-serve-dist`

**Touches**:
- API: `npm start`, `GET /`, `GET /mfe/<package>/remoteEntry.js`
- Entities: Production build (`site/dist/`)

### A start that builds when needed

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-start`

Temporary: remove once FrontX templates share the UI kit across MFEs and the build fits the default heap. The system **MUST** install the site on `npm start` when it has no finished install from its current lockfile, **MUST** build it when the build is missing, for another origin, or older than its inputs, **MUST** serve an up-to-date build without building it again, **MUST** size the build's heap from the memory limit (measured: 1 GB builds at 0.4 of a core, 768 MB does not), and **MUST** serve only when told to skip the build.

**Implements**:
- `cpt-site-flow-production-build-layout-start`
- `cpt-site-algo-production-build-layout-dist-fresh`

**Touches**:
- API: `npm start`, `npm start -- --no-build`, `START_SKIP_BUILD`, `SITE_ORIGIN`, `PORT`, `NODE_OPTIONS`, `FRONTX_BUILD_CONCURRENCY`
- Entities: Production build (`site/dist/`), build stamp (`site/.dist-stamp`, `site/.dist-stamp.pending`), setup mark (`site/node_modules/.frontx-setup`)

### Every screen built, only listed screens linked

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-publishing`

The system **MUST** list every screen unless `site.config.json` names it in `unlistedScreens`, **MUST** build an unlisted screen like any other (its remote in `dist/mfe/`, its registration in the aggregate, every page of it open by its direct address from `npm start` and from a static server with no fallback page), **MUST** carry the choices to the screens and the shell so that no listed page, no menu and no footer links an unlisted screen and no listed page shows a hidden entry, **MUST** leave the unlisted screens out of the sitemap, `llms.txt`, `seo-manifest.json` and the twins and give their pages `noindex`, **MUST** fail the build while anything links an unlisted screen or one would not open or could be indexed, and **MUST** check before a GitHub Pages upload that the production build is indexable on its origin and a preview is not indexable.

**Implements**:
- `cpt-site-flow-production-build-layout-publish`
- `cpt-site-algo-production-build-layout-publishing`
- `cpt-site-algo-production-build-layout-check-links`
- `cpt-site-algo-production-build-layout-check-indexing`

**Touches**:
- API: `npm run build`, `npm run site:publish-check`, `node scripts/site-publish.mjs build | check`, `node scripts/indexing-check.mjs indexed <origin> | unindexed`, `unlistedScreens` and `hiddenEntries` in `site.config.json`, `VITE_SITE_HIDDEN_SCREENS`, `VITE_SITE_HIDDEN_ENTRIES`, `SITE_INDEXING`
- Entities: Production build (`site/dist/`), manifest aggregate, site config

### Every screen mounts

- [x] `p2` - **ID**: `cpt-site-dod-production-build-layout-screen-mounts`

The system **MUST** check every screen of the built site by its `/?screen=<token>` address in a headless browser, reading the routes from the build's own aggregate and the shell's screen domain (the unlisted screens included), **MUST** fail a route whose screen never renders content, whose shell shows its load-failure text, that threw, or that failed a request, **MUST** record the final address of each route and **MUST** exit with a failure while any route fails, so a screen that breaks at mount fails the check before the site is served or published.

**Implements**:
- `cpt-site-flow-production-build-layout-screen-mounts`
- `cpt-site-algo-production-build-layout-screen-routes`
- `cpt-site-algo-production-build-layout-route-verdict`
- `cpt-site-algo-production-build-layout-open-base`
- `cpt-site-algo-production-build-layout-load-runner`
- `cpt-site-algo-production-build-layout-mount-session`
- `cpt-site-algo-production-build-layout-launch-chrome`
- `cpt-site-algo-production-build-layout-check-route`

**Touches**:
- API: `node scripts/mount-check.mjs [--base <url>] [--json <file>]`
- Entities: Production build (`site/dist/`), manifest aggregate, Screen extension

## 6. Acceptance Criteria

- [x] The publishing choices: absent lists list everything; tokens resolve to extension ids with the scanner rules; a wrong shape, an unknown token, the home screen, a footer screen and the former key `unpublishedScreens` are refused; the build variables carry JSON arrays (`scripts/site-publish.test.mjs`).
- [x] The check finds nothing in a clean build that registers, lays out and keeps unindexable every unlisted screen, a link the page prunes, a remote's bundle and the page map aside, and turns red on a planted address in a listed screen's strings, in a twin and in the document outside its page map, on an extension id in the sitemap, on an unlisted screen whose remote entry file alone is missing, whose entry declaration is gone or that is not registered, on an indexable page of it in the page map, on a map without its pages, on a map that leaves out an inner or a pattern route it declares, on a twin left in its folder and on an outline link the pruning cannot take out; an address inside code is quoted text, not a link, except in markup, where backticks hide nothing (`scripts/site-publish.test.mjs`).
- [x] The header's menu leaves out the unlisted screens the build variable names, inside a group too, and a group they empty; the variable is read as a JSON array, none when unset, and the variables the build writes are the ones the header reads (`site/src-app/app/layout/Header.test.tsx`, `site.test.ts`, `scripts/site-publish.test.mjs`).
- [x] The production build serves one page of every unlisted and of every listed screen by its direct address from `npm start`, each with the screen's document, and `site/dist` holds no link to an unlisted screen (manual check, 2026-11-14).
- [x] The indexing check holds for a production build on its origin and for a preview, refuses a build for another origin and a preview in the indexed mode, and refuses a production build and any HTML file without `noindex` in the unindexed mode (`scripts/indexing-check.test.mjs`).
- [x] The bootstrap resolves the aggregate in the shell's own folder from the build base and its module's address, fetches it from there and registers a relative `publicPath` as the aggregate writes it, and an absolute one unchanged (`site/src-app/app/mfe/bootstrap.test.ts`, "production layout addressing").
- [x] The bootstrap registers the four base domains before fetching, throws when the fetch fails and registers schemas, manifest, entries and the host's extensions per package (`bootstrap.test.ts`).
- [x] A failed screen mount is reported with its screen and still fails the action; the report clears when the next mount starts (`bootstrap.test.ts`, "screen load failures").
- [x] The bootstrap collects every screen's stylesheet addresses from the aggregate resolved against a relative public path under a sub-path document address, byte-identical to the address the MFE handler later puts in its `link[rel="stylesheet"]`, collects none for an extension without an entry or without CSS, and preloads them while the screen's mount runs (`bootstrap.test.ts`, "screen styles").
- [x] `npm run build` followed by `npm run preview` serves every address of DESIGN section 4.5 from `site/dist/`, with the generated discovery files beside the host.
- [x] `npm start` serves the document at `/` and `/?screen=docs`, a folder's index without a trailing slash, hashed assets and hashed shared units as immutable and every other file with `no-cache`, decided by the resolved file rather than the raw path, the twins as plain text and the web manifest with its type, the security headers without a `Server` header, both they and the hashed-file pattern held to `deploy/site/Caddyfile`, every file as it is with one tag and no `Content-Encoding` or `Vary` whatever `Accept-Encoding` asks; it answers 304 to a matching, listed, weak or `*` `If-None-Match`, and to an `If-Modified-Since` at or after the file's time when no `If-None-Match` is sent, answers 500 to a file it cannot open and logs it, sends an empty file with a zero length, closes the file when a client leaves mid-body and keeps answering, refuses a `PORT` outside 0 to 65535; it answers 404 to a missing file and to a named pipe, resolves `/../package.json` and `/%2e%2e/package.json` inside the build root (never a file outside it) and answers 404 to a link that leads out of the build, sends no body to HEAD, answers 405 to POST and refuses to start without a build (`scripts/serve-dist.test.mjs`).
- [x] `npm start` treats the build as stale without `site/dist/index.html`, without a stamp or with one it did not write, for another origin, when an input file is deleted, or when a template, `site.config.json`, the root manifest, lockfile, scripts or assets, or a file of `site/` is newer than the stamp, an input as old as the stamp counting as fresh, and ignores installs, outputs, dot entries and the manifests file the build writes; it runs setup without a mark of a finished setup or with one from another lockfile; it sizes the build's heap to 75% of the smaller of the constrained and the total memory, falls back to the total when the constrained reading is 0 or larger than the total, keeps a heap `NODE_OPTIONS` already sets in either spelling, builds the MFEs one at a time unless the environment sets `FRONTX_BUILD_CONCURRENCY`, records the origin it checks with in the stamp, refuses to close a stamp without a build in progress or without `site/dist/index.html`, and defaults `SITE_ORIGIN` to the local server with a warning only when neither the environment nor `site.config.json` names an origin; `npm run build` opens the stamp after the composition and closes it last, and `npm run setup` marks the install last (`scripts/start.test.mjs`).
- [x] At 0.4 of a core and 1 GB with `NODE_ENV=production`, a clean `npm install && npm start` answers with the site, a restart without changes serves without building, and a start after an MFE edit rebuilds (manual check in a container, 2026-11-06).

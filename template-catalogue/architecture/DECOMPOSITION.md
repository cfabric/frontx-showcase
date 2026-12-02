# Decomposition: template-catalogue

<!-- toc -->

- [1. Overview](#1-overview)
- [2. Entries](#2-entries)
  - [2.1 Catalogue Coverage Check - HIGH](#21-catalogue-coverage-check---high)
  - [2.2 Cross-Screen Navigation - HIGH](#22-cross-screen-navigation---high)
  - [2.3 Catalogue Screen - HIGH](#23-catalogue-screen---high)
- [3. Feature Dependencies](#3-feature-dependencies)

<!-- /toc -->

## 1. Overview

The [DESIGN](./DESIGN.md) of template-catalogue describes one screen MFE package, `catalogue-mfe`, made of two halves: the example files the package owns, held to the installed kit by a check (`cpt-template-catalogue-adr-catalogue-owns-examples`), and the screen around them. The decomposition follows that boundary and splits off the part of the screen that crosses the screen's own boundary, which gives three features:

- **Catalogue coverage check** owns the check that holds the example files to the installed kit, and the example files it holds. It runs on request and in CI, never in a build.
- **Cross-screen navigation** owns what enters the screen from another one: the catalogue's own `show_component` action and its handler. The catalogue opens no other screen and reads no list of screens.
- **Catalogue screen** owns the package as the host sees it and the pages a visitor reads: the screen manifest, the lifecycle, the frame that brings theme and language into the shadow root, the page registry, the route tree and layout, and the pages.

Every DESIGN component, principle and constraint is assigned below. Two elements are shared, each with its reason stated in the entries that share it: the principle `cpt-template-catalogue-principle-host-lists-screens`, shared by the screen and the navigation feature (the screen discovers the component pages from the example files; the navigation feature keeps the catalogue to its own pages, reachable through its own action, and lists no other screen), and the NFR `cpt-template-catalogue-nfr-self-contained`, shared by all three features (the screen owns the exact pins and the manifest, the navigation module references nothing outside the package, and the coverage check runs on Node built-ins only). The DESIGN has no data entities (section 3.7), so no feature has a Data entry.

Each feature lists its code scope. A file belongs to exactly one feature. The template's paths that are no feature's code scope are: the tests and test support (`*.test.*`, `src/test-support/`), the build and test configuration (`vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `index.html`, `src/vite-env.d.ts`), the template manifest `frontx-template.json` and the documentation (the template's and the package's `README.md`). The example files belong to the coverage feature, which holds them to the kit; the registry excludes them from the marker scan, because they show the kit's public surface rather than implement a requirement.

Each feature is a single phase with no sub-decomposition. Catalogue screen is the largest feature by code: its six components form one route tree under one lifecycle and frame and are specified and marked together; splitting it would cut through the route tree and the page registry every page reads.

How the template is composed into the site, and the site's own decisions, are described in the site's [DESIGN](../../architecture/DESIGN.md) and [ADR directory](../../architecture/ADR/); this decomposition names none of their ids.

## 2. Entries

**Overall implementation status:**

- [x] `p1` - **ID**: `cpt-template-catalogue-status-overall`

### 2.1 [Catalogue Coverage Check](features/catalogue-coverage/) - HIGH

- [x] `p1` - **ID**: `cpt-template-catalogue-feature-catalogue-coverage`

- **Purpose**: Hold the catalogue's own example files (one example per kit component, the foundation pages and their shared helper) to the installed kit: a page for every component the kit exports, no example without a component, and no import outside the kit, React, the kit's dependencies and the catalogue's helpers. This is what keeps the catalogue equal to the kit the application installs, and what names the pages to add or remove when the kit moves.

- **Depends On**: None

- **Scope**:
  - Reading the installed kit's barrel `dist/index.d.ts` (its components) and `package.json` (its version and dependencies), resolved from the package or named with `--kit <dir>`, and refusing a barrel that names no component.
  - Listing the examples `src/examples/<name>.tsx` and the foundation pages `src/pages/<name>-page.tsx`.
  - Reporting each exported component without a page and each example without an exported component.
  - Reporting each import of the example files, the foundation pages and `src/shared.tsx` outside the kit (the package or any subpath of it), React, the kit's dependencies and the catalogue's helpers.
  - The package's `catalogue:check` command, the root's `catalogue:coverage` and the kit bump procedure in the template's AI bundle.

- **Out of scope**:
  - Reading or rendering the example files at runtime (Catalogue screen).
  - Writing a new component's example or its metadata (family, label, description, page metadata): the developer writes them, and the check and the screen's tests name what is missing.
  - Running during a build.

- **Code**:
  - `src-app/mfe_packages/catalogue-mfe/scripts/check-catalogue.mjs`
  - `src-app/mfe_packages/catalogue-mfe/src/examples/`, `src-app/mfe_packages/catalogue-mfe/src/pages/`, `src-app/mfe_packages/catalogue-mfe/src/shared.tsx` (the example files the check holds, excluded from the marker scan)
  - `.frontx/ai/@gears-frontx/frontx-template-catalogue/guidelines/catalogue-coverage.md`

- **Requirements Covered**:

  - [x] `p1` - `cpt-template-catalogue-fr-examples-from-kit-components`
  - [x] `p1` - `cpt-template-catalogue-fr-coverage-check`
  - [x] `p1` - `cpt-template-catalogue-fr-kit-release-move`
  - [x] `p1` - `cpt-template-catalogue-nfr-offline-build`
  - [x] `p1` - `cpt-template-catalogue-nfr-self-contained` (the check's part: Node built-ins and the package's own files only)

- **Design Principles Covered**:

  - [x] `p1` - `cpt-template-catalogue-principle-examples-are-kit-only`

- **Design Constraints Covered**:

  - [x] `p1` - `cpt-template-catalogue-constraint-no-published-demo`
  - [x] `p2` - `cpt-template-catalogue-constraint-examples-layout`

- **Domain Model Entities**:
  - Catalogue entry (the example files it is derived from)

- **Design Components**:

  - [x] `p1` - `cpt-template-catalogue-component-coverage-check`

- **API**:
  - `cpt-template-catalogue-interface-coverage-command`: `npm run catalogue:check`, `catalogue:check -- --kit <dir>`, at the repository root `npm run catalogue:coverage`
  - `cpt-template-catalogue-contract-installed-kit`: the installed kit's `dist/index.d.ts` and `package.json`

- **Sequences**:

  - `cpt-template-catalogue-seq-check-coverage`

- **Data**: none; the check reads installed files and the package's sources and writes nothing.

### 2.2 [Cross-Screen Navigation](features/cross-screen-navigation/) - HIGH

- [x] `p1` - **ID**: `cpt-template-catalogue-feature-cross-screen-navigation`

- **Purpose**: Let other screens of the host application open the catalogue at a component's page through the catalogue's own typed `show_component` action, with one history entry, a working Back and no reload, while the catalogue itself names, lists and reads no other screen.

- **Depends On**: None

- **Scope**:
  - The `show_component` action type the package declares, and the handler that moves the catalogue's router to the named component's page by replacing the entry `mount_ext` wrote.
  - Keeping the catalogue free of links to other screens and of reads of the host's screen list.

- **Out of scope**:
  - The `mfe.json` file and the lifecycle that carry the action's schema and register the handler (Catalogue screen owns both files; the schema's content and the registration point are this feature's contract, which its DoD states).
  - Listing the application's screens, the example screens among them (the host's menu).
  - Writing the URL by hand: the framework router writes it.

- **Code**:
  - `src-app/mfe_packages/catalogue-mfe/src/frame/showComponent.ts`

- **Requirements Covered**:

  - [x] `p2` - `cpt-template-catalogue-fr-links-to-screens`
  - [x] `p1` - `cpt-template-catalogue-fr-show-component`
  - [x] `p1` - `cpt-template-catalogue-nfr-self-contained` (shared with the other two features: this feature references nothing outside the package)

- **Design Principles Covered**:

  - [x] `p2` - `cpt-template-catalogue-principle-host-lists-screens` (shared with Catalogue screen: this feature lists no other screen; the screen discovers the component pages from the example files)

- **Design Constraints Covered**:

  - [x] `p1` - `cpt-template-catalogue-constraint-query-addressing`

- **Domain Model Entities**:
  - Catalogue entry

- **Design Components**:

  - [x] `p1` - `cpt-template-catalogue-component-cross-screen-navigation`

- **API**:
  - `cpt-template-catalogue-interface-show-component`: `gts.frontx.mfes.comm.action.v1~frontx.catalogue.nav.show_component.v1~` with payload `{ component }`, handled when targeted at the catalogue's extension
  - `cpt-template-catalogue-contract-host-application`: the screen domain, and the host's registration of the action schema and validation of every chain against it

- **Sequences**:

  - `cpt-template-catalogue-seq-show-component`

- **Data**: none.

### 2.3 [Catalogue Screen](features/catalogue-screen/) - HIGH

- [x] `p2` - **ID**: `cpt-template-catalogue-feature-catalogue-screen`

- **Purpose**: Give every kit component and foundation its own page at its own address inside one screen, with an index, a not-found page and in-screen navigation, rendered in the host's theme and language inside the shadow root, each page failing alone. This is the catalogue a visitor and a crawler read.

- **Depends On**: `cpt-template-catalogue-feature-catalogue-coverage` (the page registry derives the component pages from the example files the check holds to the kit); `cpt-template-catalogue-feature-cross-screen-navigation` (the lifecycle registers its `show_component` handler)

- **Scope**:
  - The screen manifest: the remote, the exposed lifecycle module, the required shared properties, the accepted action and its closed schema, the screen extension (route token, label, order) and the `seo` block with one entry per page.
  - The lifecycle and the package's app: the token stylesheet injected once per shadow root, the frame rendered with the extension router over the route tree, the `show_component` handler registered in `mount()`, and a module that exports its lifecycle only.
  - The screen frame: the host theme mapped onto the kit's light or dark scope, the text direction on the frame and the shadow host, the kit's `:root` selectors rewritten for the shadow host, and the screen's strings loaded in the host's language with English as the fallback.
  - The page registry: a lazy loader and a lazy source loader per example file, the foundation entries, the families in fixed order with their icons, the paths of every page, the installed kit version and the type definitions address, and the build plugin that serves an example's source as base64.
  - The route tree and the layout: the section bar, the navigation panel and its row reveal, the page select below the narrow breakpoint, the screen-wide search and the toast region.
  - The pages: index, component page (Preview and Code tabs, "Use in your app", "Component contract"), the Examples section's pages, foundation page, not found; each example behind its own error boundary.
  - The blocks the layout and the pages are drawn with (layout CSS Modules on the kit's tokens, every other declaration a ledger row with its kit gap), and the package's dependency pins.

- **Out of scope**:
  - Checking the example files against the installed kit (Catalogue Coverage Check).
  - The `show_component` handler's behaviour (Cross-Screen Navigation).
  - A theme switch or a stored theme, a contracts page, a States tab, an evaluation lab page and the reference showcase's extra pages (excluded by the PRD).

- **Code**:
  - `src-app/mfe_packages/catalogue-mfe/mfe.json`
  - `src-app/mfe_packages/catalogue-mfe/package.json` (the exact pins; its `catalogue:check` script is the coverage feature's command)
  - `src-app/mfe_packages/catalogue-mfe/exampleSourcePlugin.ts`
  - `src-app/mfe_packages/catalogue-mfe/src/lifecycle.tsx`, `src-app/mfe_packages/catalogue-mfe/src/init.ts`
  - `src-app/mfe_packages/catalogue-mfe/src/catalog.ts`, `src-app/mfe_packages/catalogue-mfe/src/exampleSource.ts`, `src-app/mfe_packages/catalogue-mfe/src/routes.tsx`
  - `src-app/mfe_packages/catalogue-mfe/src/frame/ScreenFrame.tsx`, `kitThemeScope.ts`, `anchorKitThemeOnShadowHost.ts`, `useScreenTranslations.ts`, `kitVersion.ts`, `ExampleErrorBoundary.tsx` (all in `src/frame/`)
  - `src-app/mfe_packages/catalogue-mfe/src/screens/catalogue/` (`CatalogueLayout.tsx`, `CataloguePages.tsx`, `CatalogueSearch.tsx`, `CatalogueText.tsx`, `revealRow.ts`, `i18n/en.json`)
  - `src-app/mfe_packages/catalogue-mfe/src/blocks/` (one folder per block, `anchor.tsx`, `styles-exemptions.json`, `blocks-policy.test.ts`)
  - `.frontx/ai/@gears-frontx/frontx-template-catalogue/extension.json` and `guidelines/catalogue-contract.md`

- **Requirements Covered**:

  - [x] `p1` - `cpt-template-catalogue-fr-component-pages`
  - [x] `p1` - `cpt-template-catalogue-fr-foundation-pages`
  - [x] `p1` - `cpt-template-catalogue-fr-index`
  - [x] `p1` - `cpt-template-catalogue-fr-component-page-content`
  - [x] `p1` - `cpt-template-catalogue-fr-screen-navigation`
  - [x] `p1` - `cpt-template-catalogue-fr-host-theme-language`
  - [x] `p1` - `cpt-template-catalogue-fr-page-metadata`
  - [x] `p1` - `cpt-template-catalogue-nfr-failure-containment`
  - [x] `p1` - `cpt-template-catalogue-nfr-self-contained` (the package's exact pins and its manifest)
  - [x] `p2` - `cpt-template-catalogue-nfr-page-semantics`

- **Design Principles Covered**:

  - [x] `p2` - `cpt-template-catalogue-principle-host-lists-screens` (shared with Cross-Screen Navigation, reason stated there)
  - [x] `p1` - `cpt-template-catalogue-principle-page-per-address`
  - [x] `p2` - `cpt-template-catalogue-principle-contain-failures`

- **Design Constraints Covered**:

  - [x] `p1` - `cpt-template-catalogue-constraint-shadow-root`
  - [x] `p1` - `cpt-template-catalogue-constraint-loader-scans-imports`
  - [x] `p2` - `cpt-template-catalogue-constraint-lifecycle-default-export`
  - [x] `p2` - `cpt-template-catalogue-constraint-styling-and-pins`

- **Domain Model Entities**:
  - Catalogue entry
  - Family
  - Section
  - Page metadata

- **Design Components**:

  - [x] `p1` - `cpt-template-catalogue-component-screen-manifest`
  - [x] `p1` - `cpt-template-catalogue-component-screen-lifecycle`
  - [x] `p1` - `cpt-template-catalogue-component-screen-frame`
  - [x] `p1` - `cpt-template-catalogue-component-page-registry`
  - [x] `p1` - `cpt-template-catalogue-component-layout`
  - [x] `p1` - `cpt-template-catalogue-component-pages`
  - [x] `p1` - `cpt-template-catalogue-component-blocks`

- **API**:
  - `cpt-template-catalogue-interface-catalogue-addresses`: `/?screen=catalogue`, `route=components/<slug>`, `route=foundations/<slug>`
  - `cpt-template-catalogue-contract-host-application`: the screen domain mount, the theme and language shared properties

- **Sequences**:

  - `cpt-template-catalogue-seq-open-component-page`

- **Data**: none.

---

## 3. Feature Dependencies

```text
cpt-template-catalogue-feature-catalogue-coverage    cpt-template-catalogue-feature-cross-screen-navigation
                         |                                                  |
                         +--------------------------+-----------------------+
                                                    v
                              cpt-template-catalogue-feature-catalogue-screen
```

**Dependency Rationale**:

- `cpt-template-catalogue-feature-catalogue-screen` requires `cpt-template-catalogue-feature-catalogue-coverage`: the page registry builds one component page per example file and renders the foundation pages, which the coverage check holds to the installed kit.
- `cpt-template-catalogue-feature-catalogue-screen` requires `cpt-template-catalogue-feature-cross-screen-navigation`: the lifecycle registers the `show_component` handler that feature owns.
- `cpt-template-catalogue-feature-catalogue-coverage` and `cpt-template-catalogue-feature-cross-screen-navigation` are independent of each other and can be developed in parallel.

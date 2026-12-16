# template-catalogue

The `@gears-frontx/ui-kit` catalogue as a FrontX template.

## What it contributes

One screen MFE package, `src-app/mfe_packages/catalogue-mfe/`: the kit's component examples and design-token foundation pages as one screen with a page per example, the two pages of the Examples section and the Widgets foundation page, plus an index. Its AI bundle, `.frontx/ai/@gears-frontx/frontx-template-catalogue/`, carries two guidelines: the catalogue contract and how the examples stay equal to the kit.

The example files (`src/examples/*.tsx`), the foundation pages (`src/pages/`) and `src/shared.tsx` are the package's own sources, one example per kit component, checked against the installed kit (see Source of the examples); the widget sources of the Examples and Widgets pages live beside them under `src/pages/widgets/`. The package adds the screen around them: the route tree, a tab bar (Examples, Components, Foundations), the navigation panel (the Examples pages, All components, the foundations, then the components by family; a page select on a phone), the index (the page header, the intro with a search, the families as list cards with a count each), the component page (the way back, title and family, description, Preview and Code tabs, then "Use in your app" with the install line for the installed kit version and the example to download, and "Component contract" with the type definitions link), the page names and other strings in `i18n/en.json`, the theme from the shell, the screen root as the target the kit's overlays without a target of their own portal their popups into (inside the shadow root, where the kit's styles are), and the page metadata. The screen's layout and page components under `src/screens/` are compositions with no stylesheet: they are drawn with the package's blocks in `src/blocks/` (one folder per block with its layout CSS Module, its card, its showcase fixture and its test), built from the kit's components; the demo zone (`src/examples/`, `src/pages/`) carries its own styles (the pages' CSS Modules and the examples' inline styles); a declaration a block keeps that is not layout is a row of `src/blocks/styles-exemptions.json` naming the kit gap it waits for, and `src/blocks/blocks-policy.test.ts` holds those rules. The Code tab's source reaches the page base64-encoded, through the package's own Vite plugin `exampleSourcePlugin.ts`: the MFE loader scans each chunk's text for import statements, and it would take the import lines inside a plain source string for real ones.

## Source of the examples

`src/examples/`, `src/pages/` and `src/shared.tsx` are sources the template owns (ADR 0001, `architecture/ADR/0001-catalogue-owns-its-examples.md`). The kit's own demo, from which they were first taken, is gone from gears-frontx (812ab2c8, closes #689), and the published kit never carried it (its `files[]` holds `dist`, `llms.txt`, `README.md`, `LICENSE` and `NOTICE`).

`npm run catalogue:check` in `catalogue-mfe/` (`scripts/check-catalogue.mjs`, Node built-ins only, no network) reads the installed kit and fails on:
- a component the kit exports (each `./components/<name>/public.js` of its `dist/index.d.ts`) that has no page, an example `src/examples/<name>.tsx` or a foundations page `src/pages/<name>-page.tsx`;
- an example whose component the kit no longer exports;
- an import in an example, a foundations page or `src/shared.tsx` outside `@gears-frontx/ui-kit` (the package or any subpath of it), `react`, a package the installed kit declares in its `package.json` `dependencies` or `peerDependencies` (`lucide-react`, `recharts`, `react-day-picker`, read from the kit, not from a list here) and the catalogue's own helpers. An example also writes no CSS of its own to work around a kit gap: the gap is reported to the kit.

At the repository root it runs as `npm run catalogue:coverage`, after `npm run setup`, and its tests run with the package's `npm run test:unit`.

Origin: the 72 examples, three of the foundation pages, `src/pages/token-utils.ts` and `src/shared.tsx` were taken from gears-frontx `packages/ui-kit/demo` at `9eac75d1` (the commit `@gears-frontx/ui-kit` 0.4.3 was published from). Every file had its long dashes replaced by "-", the design tool's vendor name by "the design source" and internal mail addresses by `example.com` addresses (the repository's text policy refuses all three); the Grid foundations page (`src/pages/grid-page.tsx`) and the Portal Container example (`src/examples/portal-container.tsx`, for the component ui-kit 0.7 added) are the catalogue's own. The files changed beyond that, and how (`mechanical`: the behaviour is the kit's, the edit meets a site rule such as jsx-a11y or links that stay on the page; `substantive`: the page does or shows something else):

| File | Kind | Change |
|---|---|---|
| `src/examples/alert.tsx` | mechanical | the title's heading element given through `render` made a function so jsx-a11y sees its content (same rendered DOM) |
| `src/examples/badge.tsx` | mechanical | an element given through `render` made a function so jsx-a11y sees its content (same rendered DOM) |
| `src/examples/breadcrumb.tsx` | mechanical | the same for the stand-in router link; every link points at a `#` fragment instead of `/` or `/components`, which would leave the site |
| `src/examples/button.tsx` | mechanical | the link-styled button is a function `render` for jsx-a11y and points at `#button-link` instead of `#` |
| `src/examples/card.tsx` | mechanical | the link card's anchor and its title's heading element given through `render` made functions so jsx-a11y sees their content (same rendered DOM, the click is still prevented) |
| `src/examples/empty.tsx` | mechanical | the title's heading element given through `render` made a function so jsx-a11y sees its content (same rendered DOM) |
| `src/examples/heading.tsx` | mechanical | each heading element given through `render` made a function so jsx-a11y sees its content (same rendered DOM) |
| `src/examples/item.tsx` | mechanical | the link item and the current-page item are a function `render` for jsx-a11y and point at `#notes` and `#current-page` instead of `#` |
| `src/examples/link.tsx` | mechanical | the heading element given through `render` made a function so jsx-a11y sees its content (same rendered DOM) |
| `src/examples/marker.tsx` | mechanical | an element given through `render` made a function so jsx-a11y sees its content (same rendered DOM) |
| `src/examples/page-header.tsx` | mechanical | the back link's anchor and each title's heading element given through `render` made functions so jsx-a11y sees their content (same rendered DOM) |
| `src/examples/sidebar.tsx` | mechanical | the same for the search group's label |
| `src/examples/spinner.tsx` | mechanical | the search input's value is a neutral word |
| `src/examples/carousel.tsx` | substantive | the API example reads the current slide when the API arrives and removes its `select` listener on cleanup |
| `src/examples/data-table.tsx` | substantive | the row-actions column has a header |
| `src/examples/input.tsx` | substantive | the Button group example's input has its own value, which its Clear button clears; the invalid and the file inputs have accessible names |
| `src/pages/layout-elevation-page.tsx` | substantive | token values are read on an element of the page; every token name and value breaks anywhere, so on a phone a long one wraps inside its half-width column instead of running past it |
| `src/pages/semantic-colors-page.tsx` | substantive | token values are read on an element of the page; no second title under the page's H1; the note describes the chips instead of pointing at the demo's theme toggle |
| `src/pages/token-utils.ts` | substantive | values are read on an element of the page inside the shadow root, and re-read when the `data-theme` of its scope or of the shadow host changes |
| `src/pages/typography-page.tsx` | substantive | token values are read on an element of the page; no second title under the page's H1 |
| `src/shared.tsx` | substantive | `Measure` renders its children only, without the demo's measurement readout, and keeps its signature; `Section` takes an optional title and lays its content in one column no wider than the page, so a wide example scrolls inside the preview instead of widening the page on a phone |

## Prerequisites

A project with template-shell and template-mfe applied (the shell supplies the host, the screen domain, `src-app/vitest.mfe.base.ts` and `src-app/__test-utils__/`; template-mfe supplies the `vitePluginMfeGts()` build plugin). The package depends on no shell package: the two shell ids it reads are written out in `src/shellContract.ts`. It pins `@gears-frontx/ui-kit` `0.7.1`, `@gears-frontx/routing` `0.4.1`, `@gears-frontx/routing-tanstack` `0.4.3`, `@gears-frontx/vite-plugin-mfe-gts` `0.1.0-alpha.2`, the shell's workspace versions and the kit's own `lucide-react` `1.33.0`, `react-day-picker` `10.0.1` and `recharts` `3.10.1` exactly.

## Screens and routes

| Token | Internal routes | Menu | Port |
|---|---|---|---|
| `catalogue` | `/` (index), `/examples/<slug>` (one per page of the Examples section), `/components/<slug>` (one per example file), `/foundations/<slug>` (one per foundation page) | 30 UI Kit | 3060 |

Address: `/?screen=catalogue`, and a page inside it: `/?screen=catalogue;route=components/button`. Component slugs are the example file names; the Examples section's pages are `widgets` and `dashboard`; foundations are `semantic-colors`, `typography`, `layout-elevation`, `grid`, `widgets`. An unknown slug or path renders the catalogue's not-found page. Another screen opens a component page without reloading with the screen domain's `mount_ext` and the catalogue's own `show_component` action (`gts.frontx.mfes.comm.action.v1~frontx.catalogue.nav.show_component.v1~`, payload `{ component }`, the component's slug) as its `next` step: `mfe.json` declares the action with a closed schema (target: the catalogue's screen; payload: an enum of the component slugs), and the lifecycle registers the handler from `src/frame/showComponent.ts` when it mounts. The catalogue opens no other screen and reads no list of the host's screens; the host lists them in its menu.

## SEO metadata

Declared once, in the `seo` block of the screen extension in `src-app/mfe_packages/catalogue-mfe/mfe.json`: the screen's `title` and `description` describe `/`, and `seo.routes` has one entry per other page. The package's manifest test holds the declared paths equal to the pages of the route tree (its pattern routes expanded over the Examples pages, the example files and the foundation pages they serve), each page's title equal to its navigation label, and the titles unique.

## Develop

Edit the files here, never the copy under `site/`. From `src-app/mfe_packages/catalogue-mfe/` in an installed copy, or with `--kit <dir>` naming an installed kit:

```bash
npm run catalogue:check    # every kit component has a page; the examples import only the kit, React, the kit's dependencies and peer dependencies and the catalogue's helpers
```

A kit update that adds a component fails the check, which names it: write its example from kit components, then its `seo.routes` entry and its slug in the `show_component` enum in `mfe.json`, its family in `FAMILY_OF`, and its `label.<slug>` and `description.<slug>` in `src/screens/catalogue/i18n/en.json` (the catalog and manifest tests name what is missing). A component the update drops fails the check on its example: remove the example and those entries. From the repository root:

```bash
npm run site:assemble             # copy into site/
npm install --prefix site         # once, after adding or renaming a package
npm run dev                       # http://localhost:5173/?screen=catalogue
```

`npm run site:assemble -- --check` reports any difference between this template and the site copy.

## Moving into another project

Copy `src-app/mfe_packages/catalogue-mfe/` and `.frontx/ai/@gears-frontx/frontx-template-catalogue/` into a project that has template-shell and template-mfe applied, then run `npm install` there. Pick another port if 3060 is taken (`package.json` scripts and `mfe.json` `remoteEntry`). The package references no file outside its own directory.

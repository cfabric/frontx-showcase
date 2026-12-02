# How the catalogue's examples stay equal to the kit

`src/examples/`, `src/pages/` and `src/shared.tsx` of `catalogue-mfe` are the catalogue's own sources: one example per kit component, the foundations pages and the helper they share. They were first taken from the ui-kit demo, which the kit no longer ships, and are edited like any other source. `npm run catalogue:check` in `catalogue-mfe/` (at the repository root `npm run catalogue:coverage`, after `npm run setup`) holds them to the installed `@gears-frontx/ui-kit`.

## What the check holds

- Every component the installed kit exports (each `./components/<name>/public.js` its `dist/index.d.ts` re-exports) has a page: `src/examples/<name>.tsx`, or a foundations page `src/pages/<name>-page.tsx` (the Grid's).
- Every example names a component the installed kit exports.
- The examples, the foundations pages and `src/shared.tsx` import only `@gears-frontx/ui-kit` (the package or any subpath of it, `utilities.css` among them; the check does not hold a subpath to the kit's `exports`), `react`, a package the installed kit declares in its `package.json` `dependencies` or `peerDependencies` (the icons of `lucide-react`, the `recharts` primitives a chart is drawn with, the `react-day-picker` types), read from the kit itself and never from a list kept here, and the catalogue's own helpers (`../shared`, a file beside them). Site code, another FrontX package or any other library is refused.

The check uses Node built-ins only, reads the installed kit and needs no network. Its tests sit beside it in `scripts/check-catalogue.test.mjs` and run it on temporary kits and catalogues; the catalogue itself is held to the installed kit by the check, which continuous integration runs as `npm run catalogue:coverage`.

## Changing an example, a foundation page or `shared.tsx`

Edit the file in the template (never the copy under `site/`), with kit components first. The examples and the pages taken from the demo keep its style (inline `style` objects on kit variables), so the folders are exempt from `policy:own-styles` by path; the Grid foundations page is the catalogue's own code and carries its own CSS Module (`src/pages/grid-page.module.css`), which that exemption leaves unchecked as well; a new screen part outside them follows the styling rules of `catalogue-contract.md`. A change that every consumer of the kit needs (a bug fix, a missing accessible name) is reported to the kit as well. An example writes no CSS of its own to work around a kit gap: the gap is reported to the kit and the example shows the kit as it is.

## Moving to a new kit version

1. Pin the new `@gears-frontx/ui-kit` version in `package.json` and install it.
2. Run the check. It names each component the new version adds without a page and each example whose component the new version dropped.
3. For a new component, write `src/examples/<name>.tsx` from kit components (a default export), then its `seo.routes` entry in `mfe.json`, its slug in the `show_component` enum there, its family in `FAMILY_OF`, its `label.<slug>` and `description.<slug>` in `src/screens/catalogue/i18n/en.json`; the catalog and manifest tests fail until they exist. A component better shown as a foundations page gets `src/pages/<name>-page.tsx`, its entry in `FOUNDATIONS` of `src/catalog.ts`, its `label.<slug>` and its `seo.routes` entry.
4. For a dropped component, remove its example and those entries; its address then shows the not-found page.
5. Run the type-check and the package's tests: an example that uses a changed kit API fails there.

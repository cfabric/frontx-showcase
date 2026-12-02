---
status: accepted
date: 2026-11-14
---

# The Catalogue Owns Its Examples and a Check Holds Them to the Installed Kit

<!-- toc -->

- [Context and Problem Statement](#context-and-problem-statement)
- [Decision Drivers](#decision-drivers)
- [Considered Options](#considered-options)
- [Decision Outcome](#decision-outcome)
  - [Consequences](#consequences)
  - [Confirmation](#confirmation)
- [Pros and Cons of the Options](#pros-and-cons-of-the-options)
  - [Examples as owned sources with a coverage check](#examples-as-owned-sources-with-a-coverage-check)
  - [Examples as owned sources without a check](#examples-as-owned-sources-without-a-check)
  - [Examples generated from the installed kit](#examples-generated-from-the-installed-kit)
  - [Examples kept in step with an older kit demo](#examples-kept-in-step-with-an-older-kit-demo)
- [More Information](#more-information)
- [Traceability](#traceability)

<!-- /toc -->

**ID**: `cpt-template-catalogue-adr-catalogue-owns-examples`

## Context and Problem Statement

The catalogue renders one example per kit component, the foundations pages and the helper module they share. The kit ships no example sources: the published `@gears-frontx/ui-kit` carries `dist`, `llms.txt`, `README.md`, `LICENSE` and `NOTICE`, and gears-frontx removed the kit's in-package demo application on purpose (812ab2c8, closes #689), so no kit release after 0.4.3 has demo sources anywhere. The kit still exports its components through one barrel, `dist/index.d.ts`, which re-exports each component's `public.js`. Where do the catalogue's examples come from, and what keeps them equal to the kit the application installs: a page for every component the kit exports, and nothing in an example that a consumer of the kit would not have?

## Decision Drivers

* **The catalogue must cover the installed kit** - a visitor expects a page for every component the installed version exports; a component without a page is invisible, and a page for a component the kit dropped shows something that does not exist.
* **An example shows the kit and nothing else** - a reader copies an example into an application; an import of site code or of a library the kit does not bring would not work there.
* **A kit release must name what to do** - moving the pin should list the components to add and the pages to remove, not leave it to a reader to notice.
* **Builds and checks must not need the network** - a build, a test run, a page load and the check work from the repository and the installed packages alone.
* **The template is self-contained** - whatever guards the examples lives inside the template and references nothing outside it.

## Considered Options

* **Examples as owned sources with a coverage check** - the example files, the foundations pages and their helper are the template's own sources, and a check reads the installed kit's barrel and the examples' imports.
* **Examples as owned sources without a check** - the same files, kept in step by review only.
* **Examples generated from the installed kit** - the catalogue builds each page from the kit's published declarations at build time.
* **Examples kept in step with an older kit demo** - the files keep following the last kit demo (ui-kit 0.4.3) through a generator, a lock and recorded patches.

## Decision Outcome

Chosen option: **Examples as owned sources with a coverage check**, because it is the only option that both survives the kit's removal of its demo and proves on every change that the catalogue covers the installed kit with examples made of the kit alone.

**The files are sources.** `src/examples/<name>.tsx` (one per kit component), the foundations pages `src/pages/<slug>-page.tsx` with their helper `src/pages/token-utils.ts`, and `src/shared.tsx` are edited like the rest of the package. They keep the style of the kit demo they were first taken from (inline `style` objects on kit variables), which is why the site's styling policy exempts them by path.

**An example uses what any kit consumer has.** An example, a foundations page and `src/shared.tsx` import only `@gears-frontx/ui-kit` (the package or any subpath of it), `react`, the packages the kit itself declares in its `package.json` `dependencies` and `peerDependencies` (the `lucide-react` icons, `recharts` for the chart, the `react-day-picker` types), and the catalogue's own helpers, as any consumer of the kit can. The allowed packages are read from the installed kit's `package.json`, never from a list kept in the catalogue. An example writes no CSS of its own to work around a kit gap (the gap is reported to the kit), and it imports no other library.

**The check holds them to the installed kit.** `scripts/check-catalogue.mjs` reads the installed kit's `dist/index.d.ts` and fails on a component it exports that has neither an example nor a foundations page of the same name, on an example whose component the kit does not export, and on an import in those files outside what they may use. After a kit bump the check lists exactly the components to add and the examples to remove.

### Consequences

* Good, because a component the kit adds or drops fails the change that moves the pin, naming the component.
* Good, because an example cannot quietly depend on site code or on a library the kit does not bring, and the allowed packages follow the kit's own `package.json` on every bump.
* Good, because the check reads only installed files: no network, no source commit, no cache.
* Good, because the files carry no generator, lock or patch machinery; a change to an example is an ordinary edit.
* Bad, because a new component's example and its metadata (family, name, description, page metadata, the `show_component` enum entry) are written by hand; the check and the screen's tests only name what is missing.
* Bad, because nothing compares an example with the kit's own idea of how the component is used; a stale but compiling example is caught only by the type-check and the page tests.

### Confirmation

The package's `catalogue:check` command (at the repository root `npm run catalogue:coverage`, run in CI after the site is installed) must exit 0; its unit tests hold each failure case (a component without a page, an example without a component, a refused import, a kit barrel in another shape). The package's type-check holds each example to the installed kit's API, and its pages test renders every page with one heading and no error boundary. The FrontX CLI's template validation confirms that the check references nothing outside the template.

## Pros and Cons of the Options

### Examples as owned sources with a coverage check

* Good, because it meets every driver: full coverage of the installed kit, kit-only examples, a named list on every bump, no network, self-contained.
* Bad, because the check knows a component only by its barrel entry: a component's page is matched by name, so a page named differently from its component would not count.

### Examples as owned sources without a check

* Good, because there is nothing to maintain beyond the files.
* Bad, because a component the kit adds stays without a page until someone notices, and a removed one leaves a page that fails only at build time.
* Bad, because an import of site code into an example is caught by nobody.

### Examples generated from the installed kit

* Good, because coverage would follow the kit without any hand work.
* Bad, because the kit publishes no examples and no component manifest: declarations give props, not a composition worth showing, so the pages would be property tables, not examples.

### Examples kept in step with an older kit demo

* Good, because every difference from the last kit demo stays recorded.
* Bad, because that demo no longer moves: the lock could only ever name ui-kit 0.4.3, so the check would compare the catalogue with a release the application no longer installs.
* Bad, because it says nothing about a component the kit added after the demo was removed.

## More Information

The examples, three foundations pages, `src/pages/token-utils.ts` and `src/shared.tsx` were first taken from gears-frontx `packages/ui-kit/demo` at `9eac75d18be2ca289764ce7dc71330afd124fbe3` (the commit ui-kit 0.4.3 was published from); the template's [README](../../README.md), section "Source of the examples", lists the files that differ from that demo and how. The template's AI guideline `catalogue-coverage.md` gives the developer's procedure for a kit bump.

Applicability of the remaining checklist categories: **PERF** - Not applicable, because the check never runs in a build or a page load. **SEC** - Not applicable, because the check reads installed files only. **REL** - addressed: builds and the check depend on no remote source. **DATA** - Not applicable, because no schema is fixed. **INT** - addressed: the integration with the kit is its published barrel and `package.json`. **OPS** - addressed: CI runs the check once the site is installed. **MAINT** - addressed: a kit release is a list of components to add or remove. **TEST** - addressed: the check's unit tests hold every failure case on fixtures, and the package itself is held by the CI gate `catalogue:coverage`. **COMPL** - addressed: the files are held to the repository's text rules by its text policy. **UX** - addressed: every component the kit exports has a page. **BIZ** - Not applicable.

## Traceability

- **PRD**: [PRD.md](../PRD.md)
- **DESIGN**: [DESIGN.md](../DESIGN.md)

This decision directly addresses the following requirements and design elements:

* `cpt-template-catalogue-fr-examples-from-kit-components` - The examples are the template's own sources, built from kit components only.
* `cpt-template-catalogue-fr-coverage-check` - The check that every exported component has a page and every example imports only what it may.
* `cpt-template-catalogue-fr-kit-release-move` - A kit bump lists the components to add and the examples to remove.
* `cpt-template-catalogue-nfr-offline-build` - The files are stored and the check reads installed files only.
* `cpt-template-catalogue-component-coverage-check` - The component that implements this decision.

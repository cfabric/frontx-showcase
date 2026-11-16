# Feature: Catalogue Coverage Check

- [x] `p1` - **ID**: `cpt-template-catalogue-featstatus-catalogue-coverage`

<!-- toc -->

- [1. Feature Context](#1-feature-context)
  - [1.1 Overview](#11-overview)
  - [1.2 Purpose](#12-purpose)
  - [1.3 Actors](#13-actors)
  - [1.4 References](#14-references)
- [2. Actor Flows (CDSL)](#2-actor-flows-cdsl)
  - [Check the Catalogue Against the Installed Kit](#check-the-catalogue-against-the-installed-kit)
- [3. Processes / Business Logic (CDSL)](#3-processes--business-logic-cdsl)
  - [List the Kit's Components](#list-the-kits-components)
  - [List the Catalogue's Pages](#list-the-catalogues-pages)
  - [Compare the Pages With the Components](#compare-the-pages-with-the-components)
  - [Check the Examples' Imports](#check-the-examples-imports)
  - [Read a File's Imports](#read-a-files-imports)
- [4. States (CDSL)](#4-states-cdsl)
  - [No Lifecycle to Model](#no-lifecycle-to-model)
- [5. Definitions of Done](#5-definitions-of-done)
  - [Every Exported Component Has a Page](#every-exported-component-has-a-page)
  - [Examples Import Only the Kit](#examples-import-only-the-kit)
  - [The Check Command](#the-check-command)
- [6. Acceptance Criteria](#6-acceptance-criteria)

<!-- /toc -->

## 1. Feature Context

- [x] `p1` - `cpt-template-catalogue-feature-catalogue-coverage`

### 1.1 Overview

The package's check, `scripts/check-catalogue.mjs`, holds the catalogue's own example files, foundations pages and their shared helper to the installed `@gears-frontx/ui-kit`: it reads the kit's barrel and `package.json`, lists the catalogue's pages, and fails on a component the kit exports without a page, on an example whose component the kit does not export, and on an import those files may not make. It reads installed files only and runs on request and in CI, never in a build.

### 1.2 Purpose

The catalogue owns its examples (`cpt-template-catalogue-adr-catalogue-owns-examples`); the check keeps them equal to the kit the application installs: every component the kit exports has a page, a kit bump names exactly the pages to add and remove, and an example stays a piece of kit code a reader can copy.

**Requirements**: `cpt-template-catalogue-fr-examples-from-kit-components`, `cpt-template-catalogue-fr-coverage-check`, `cpt-template-catalogue-fr-kit-release-move`, `cpt-template-catalogue-nfr-offline-build`, `cpt-template-catalogue-nfr-self-contained`

**Principles**: `cpt-template-catalogue-principle-examples-are-kit-only`

### 1.3 Actors

| Actor | Role in Feature |
|-------|-----------------|
| `cpt-template-catalogue-actor-template-developer` | Runs the check, adds the page of each component it names and removes the example of each dropped one |
| `cpt-template-catalogue-actor-installed-kit` | Provides its barrel `dist/index.d.ts`, which lists its components, and its `package.json`, which gives its version and the packages it declares in `dependencies` and `peerDependencies` |

### 1.4 References

- **PRD**: [PRD.md](../../PRD.md)
- **Design**: [DESIGN.md](../../DESIGN.md), component `cpt-template-catalogue-component-coverage-check`, sequence `cpt-template-catalogue-seq-check-coverage`
- **ADR**: [0001 The catalogue owns its examples](../../ADR/0001-catalogue-owns-its-examples.md)
- **Decomposition**: [DECOMPOSITION.md](../../DECOMPOSITION.md), entry 2.1
- **Procedure**: the template's AI guideline `catalogue-coverage.md` in `.frontx/ai/@gears-frontx/frontx-template-catalogue/guidelines/`
- **Dependencies**: None

## 2. Actor Flows (CDSL)

**Use cases**: `cpt-template-catalogue-usecase-move-kit-release`

### Check the Catalogue Against the Installed Kit

- [x] `p1` - **ID**: `cpt-template-catalogue-flow-catalogue-coverage-check`

**Actor**: `cpt-template-catalogue-actor-template-developer`

**Success Scenarios**:
- Every component the installed kit exports has a page, every example names an exported component, and every import is allowed: the run names the kit version and the counts and exits 0.

**Error Scenarios**:
- A component without a page, an example without a component or a refused import: the run lists every problem with its file and line or the page to add, and exits non-zero.
- The kit is not installed where the package resolves it, the folder named with `--kit` holds another package, or its barrel reaches a component outside the `./components/<name>/public.js` form or lists no component: the run says so, naming `--kit <dir>` or the barrel, and exits non-zero.

**Steps**:
1. [x] - `p1` - The developer, or continuous integration, runs `npm run catalogue:check` in the package (at the repository root `npm run catalogue:coverage`), optionally with `--kit <dir>` - `inst-run-check`
2. [x] - `p1` - Accept no argument or `--kit <dir>`; refuse any other argument, naming the one option - `inst-parse-args`
3. [x] - `p1` - **IF** no folder is named, resolve the installed kit from the package; **IF** it does not resolve, fail naming `--kit <dir>` - `inst-resolve-kit`
4. [x] - `p1` - Read the installed kit (List the Kit's Components) - `inst-read-kit`
5. [x] - `p1` - List the catalogue's pages (List the Catalogue's Pages) - `inst-read-pages`
6. [x] - `p1` - Collect the coverage problems (Compare the Pages With the Components) and the import problems (Check the Examples' Imports) - `inst-collect-problems`
7. [x] - `p1` - **RETURN** the kit, the pages and the problems - `inst-return-problems`
8. [x] - `p1` - **IF** there is any problem, print every one under the kit version and exit non-zero - `inst-report-problems`
9. [x] - `p1` - **ELSE** say which kit version the catalogue covers, with the number of components, examples and foundations pages - `inst-report-match`
10. [x] - `p1` - **CATCH** any failure of the run: print its message and exit non-zero - `inst-fail-on-error`

## 3. Processes / Business Logic (CDSL)

### List the Kit's Components

- [x] `p1` - **ID**: `cpt-template-catalogue-algo-catalogue-coverage-list-kit-components`

**Input**: The installed kit's folder.

**Output**: The kit's version, the packages it depends on and its components in name order.

**Steps**:
1. [x] - `p1` - Read the kit's `package.json`, refusing one that names another package, and its barrel `dist/index.d.ts` - `inst-read-barrel`
2. [x] - `p1` - Take the name of each `./components/<name>/public.js` the barrel re-exports, once; a deeper `public.js` path (a data grid plugin) of a component that form names belongs to it - `inst-take-components`
3. [x] - `p1` - **IF** the barrel reaches a component folder outside the `./components/<name>/public.js` form, or re-exports no component, fail naming the barrel, so a changed kit layout is never read as an empty or partial kit - `inst-refuse-empty`
4. [x] - `p1` - **RETURN** the version, the names of the packages the kit declares in `dependencies` and `peerDependencies`, and the components - `inst-return-components`

### List the Catalogue's Pages

- [x] `p1` - **ID**: `cpt-template-catalogue-algo-catalogue-coverage-list-pages`

**Input**: The package directory.

**Output**: The example slugs and the foundations page slugs.

**Steps**:
1. [x] - `p1` - Take the name of each `src/examples/<slug>.tsx` - `inst-list-examples`
2. [x] - `p1` - Take the slug of each foundations page `src/pages/<slug>-page.tsx` - `inst-list-foundations`
3. [x] - `p1` - **RETURN** both lists in name order - `inst-return-pages`

### Compare the Pages With the Components

- [x] `p1` - **ID**: `cpt-template-catalogue-algo-catalogue-coverage-compare`

**Input**: The kit's components, the catalogue's pages and the kit version.

**Output**: The coverage problems, sorted.

**Steps**:
1. [x] - `p1` - Index the examples and the foundations pages together, and the exported components - `inst-index-pages`
2. [x] - `p1` - **FOR EACH** component that is neither an example nor a foundations page, report it with the file to add - `inst-missing-page`
3. [x] - `p1` - **FOR EACH** example that names no exported component, report it - `inst-orphan-example`
4. [x] - `p1` - **RETURN** the problems sorted - `inst-return-sorted`

### Check the Examples' Imports

- [x] `p1` - **ID**: `cpt-template-catalogue-algo-catalogue-coverage-check-imports`

**Input**: The package directory and the packages the kit depends on.

**Output**: The import problems, each with its file and line.

**Steps**:
1. [x] - `p1` - Allow `@gears-frontx/ui-kit`, `react` and the packages the kit declares in `dependencies` and `peerDependencies` as packages, and `src/shared.tsx`, `src/examples/` and `src/pages/` as relative targets - `inst-allowed-sets`
2. [x] - `p1` - List every script file below `src/examples/` and `src/pages/`, subfolders included, and `src/shared.tsx`, in name order - `inst-list-files`
3. [x] - `p1` - **FOR EACH** listed file - `inst-each-file`
   1. [x] - `p1` - Read the modules it imports with their lines (Read a File's Imports) - `inst-read-specifiers`
   2. [x] - `p1` - **IF** the module is relative, allow it when it resolves to an allowed relative target, and report it otherwise - `inst-allow-own-helpers`
   3. [x] - `p1` - Take the module's package name: the first two path parts of a scoped name, the first part of any other - `inst-package-name`
   4. [x] - `p1` - **IF** the package is allowed (any import from it, a subpath of the kit included), allow it - `inst-allow-packages`
   5. [x] - `p1` - **ELSE** report the file, the line and the module - `inst-report-other`
4. [x] - `p1` - **RETURN** the problems - `inst-return-problems`

### Read a File's Imports

- [x] `p1` - **ID**: `cpt-template-catalogue-algo-catalogue-coverage-read-imports`

**Input**: A source file's text.

**Output**: Each imported module with the line its module specifier sits on.

**Steps**:
1. [x] - `p1` - Walk the syntax tree the TypeScript parser builds (`ts.createSourceFile`, every node visited with `ts.forEachChild`): the tree is the language's own reading of the text, so a quote inside a regex literal or JSX text opens no string, a specifier inside a template literal's interpolation is read and comments hide nothing, and every static (default, named, namespace, type-only, side-effect, over several lines), re-export, dynamic import, `require` and type-position `import()` specifier is reported, a namespace re-export `export * as ns from` among them, an identifier holding `$` and a dynamic import named by a template literal without interpolation too - `inst-match-forms`
2. [x] - `p1` - **RETURN** the modules in line order - `inst-return-in-line-order`

## 4. States (CDSL)

### No Lifecycle to Model

Not applicable: the check keeps no state between runs; it reads installed files and the package's sources each time.

## 5. Definitions of Done

### Every Exported Component Has a Page

- [x] `p1` - **ID**: `cpt-template-catalogue-dod-catalogue-coverage-every-component`

The system **MUST** fail, naming each, on a component the installed kit's barrel exports that has neither an example nor a foundations page of its name, and on an example that names no exported component, reading installed files only.

**Implements**:
- `cpt-template-catalogue-flow-catalogue-coverage-check`
- `cpt-template-catalogue-algo-catalogue-coverage-list-kit-components`
- `cpt-template-catalogue-algo-catalogue-coverage-list-pages`
- `cpt-template-catalogue-algo-catalogue-coverage-compare`

**Constraints**: `cpt-template-catalogue-constraint-no-published-demo`, `cpt-template-catalogue-constraint-examples-layout`

**Touches**:
- API: the installed kit's `dist/index.d.ts` and `package.json`
- DB: none
- Entities: Catalogue entry

### Examples Import Only the Kit

- [x] `p1` - **ID**: `cpt-template-catalogue-dod-catalogue-coverage-imports`

The system **MUST** fail on an import in an example, a foundations page file or `src/shared.tsx` of anything other than `@gears-frontx/ui-kit` (any subpath of it), `react`, a package the installed kit declares in `dependencies` or `peerDependencies` and the catalogue's own example files, foundations pages and shared helper, naming the file, the line and the module.

**Implements**:
- `cpt-template-catalogue-flow-catalogue-coverage-check`
- `cpt-template-catalogue-algo-catalogue-coverage-check-imports`
- `cpt-template-catalogue-algo-catalogue-coverage-read-imports`

**Constraints**: `cpt-template-catalogue-constraint-examples-layout`

**Touches**:
- API: the installed kit's `package.json` `dependencies` and `peerDependencies`
- DB: none
- Entities: none

### The Check Command

- [x] `p2` - **ID**: `cpt-template-catalogue-dod-catalogue-coverage-command`

The system **MUST** accept exactly the check's interface (no argument, or `--kit <dir>`), refuse any other argument, and exit non-zero on every failure.

**Implements**:
- `cpt-template-catalogue-flow-catalogue-coverage-check`

**Constraints**: `cpt-template-catalogue-constraint-examples-layout`

**Touches**:
- API: `npm run catalogue:check`, `npm run catalogue:coverage`
- DB: none
- Entities: none

## 6. Acceptance Criteria

- [x] The kit's components are the barrel's `./components/<name>/public.js` re-exports, a plugin path folded into its component, and a barrel naming none, or re-exporting a component outside that form, is refused; a `package.json` that names another package is refused too (`scripts/check-catalogue.test.mjs`, "the kit").
- [x] A component without a page fails, naming the version and the file to add; an example whose component the kit dropped fails; a foundations page covers its component ("coverage").
- [x] Static, type-only, side-effect, multi-line, re-exported and dynamic imports (a template literal without interpolation and a `require` call included), and identifiers with `$`, are read with their lines; every source file below the examples and foundation pages folders, subfolders included, is held to the rule; the kit, its entries, React, the packages the kit declares in `dependencies` and `peerDependencies` and the catalogue's helpers pass; another package, a package the kit declares in neither list and site code fail, in the shared helper too ("imports").
- [x] The command takes `--kit <dir>` only ("the command").
- [x] The kit resolves from the package when no folder is named, and a kit that does not resolve names `--kit <dir>` ("the kit"); the catalogue itself is held to the installed kit by the CI gate `npm run catalogue:coverage`, not by a unit test.

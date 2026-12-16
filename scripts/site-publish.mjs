#!/usr/bin/env node
// What the site links (architecture/DESIGN.md section 4.15, "Unlisted screens and indexing"). `site.config.json` lists the screens nothing links (`unlistedScreens`, route tokens) and the outline entries it hides (`hiddenEntries`); without them every screen is listed. Every screen is built either way: an unlisted screen keeps its remote and its registration, and its pages open by their address with `noindex`. Composition stays whole; every root command that builds or starts the site from source (`npm run build`, `npm run dev`, `npm start` when it rebuilds, through the build, `npm run verify:ui`) passes the same choices in the same build variables. Commands that serve an existing build (`npm run preview`, `npm start -- --no-build`, `START_SKIP_BUILD=1 npm start`, `npm run site:mount-check`) show whatever that build was made with.
//   node scripts/site-publish.mjs build   runs the site build (the steps of the site's `npm run build`; a step that runs one TypeScript or Node script through npm, `npm run <name>` whose script is `npx tsx <file>`, `tsx <file>` or `node <file>`, runs as a direct child with its pre and post scripts, so no npm, npx or tsx process stays between this script and those steps) with the publishing choices in the build variables the screens and the shell read (VITE_SITE_HIDDEN_SCREENS, VITE_SITE_HIDDEN_ENTRIES)
//   node scripts/site-publish.mjs dev     runs the shell's development run (`npm run dev:all` in the site) with the same build variables, set before its screen packages build; it refuses FRONTX_DEV_SKIP_MFE_BUILD=1, which would serve screen packages built earlier with choices it cannot change, and a host port (5173, or FRONTX_VERIFY_HOST_PORT when set) something already answers on, which the root refuses before the workspace package builds; it passes that port to the run as FRONTX_VERIFY_HOST_PORT, so the shell's host starts with `--strictPort` and fails instead of moving to another port
//   node scripts/site-publish.mjs check   fails when the built site links an unlisted screen (an address of it in the document, the discovery files or the twins, a link in a listed screen's content), when an unlisted screen has no registration or a file its entry loads is not in dist/, or when the page map lacks a page it declares or lets one be indexed
// The site build's last step (`layout:dist`, `site/scripts/layout-dist.ts`) lays out every remote under dist/mfe/<package>/, and template-site-meta keeps the unlisted screens in the page map, not indexable, and leaves them out of the discovery files and the twins.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HOST_PORT, portInUse } from './dev-smoke.mjs';
import { isEntryPoint } from './entry-point.mjs';
import { pruneOutline } from '../template-site/src-app/mfe_packages/shared/site/content/publish.ts';

/** The shell's screen domain instance, relative to the site: its `id` names the domain, its `route` is the address key (`screen`). */
const SCREEN_DOMAIN_FILE = ['src', 'gts', 'instances', 'domains', 'screen.v1.json'];
/** The outline files a screen package may carry, as template-site-meta reads them. */
const OUTLINE_FILES = ['src/content/outline.json', 'src/content/outline.generated.json'];
/** The folders of dist/ that hold built code, never generated text: a screen's bundle carries its whole content, which the build-time checks read from the sources instead. */
const CODE_DIRS = new Set(['mfe', 'assets']);
/** The text files of dist/ the check reads; in the generated machine files (the document, the discovery files) an extension id is a link too. */
const TEXT_FILE = /\.(html|md|txt|xml|json|webmanifest)$/;
const MACHINE_FILE = /\.(html|xml|json|webmanifest)$/;
/** The markup files of dist/: a backtick opens no code in HTML or XML, so they are read whole, their inline scripts included, and nothing between two backticks of one line is skipped. */
const MARKUP_FILE = /\.(html|xml)$/;
/** The aggregate the shell registers the screens from: it must carry the unlisted screens, so the link scan leaves it to the registration check. */
const AGGREGATE_FILE = 'generated-mfe-manifests.json';
/** The page map template-site-meta inlines into the document: head-sync gives each page, an unlisted one included, its head from it, so the link scan leaves it to the noindex check. */
const PAGE_MAP = /<script type="application\/json" id="site-meta-map">([\s\S]*?)<\/script>/;
/** The shell's own sources and the content the screens share, relative to the site: their code is bundled into every page, so a literal address in it is a link the dist scan cannot see (it skips the built code). */
const SHELL_SOURCE_DIRS = [['src-app', 'app'], ['src-app', 'mfe_packages', 'shared']];
const SOURCE_FILE = /\.(ts|tsx|json|md)$/;
/** Tests are not bundled, and may plant an address on purpose. */
const TEST_FILE = /\.test\.[^/\\]+$/;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const NOT_A_PACKAGE = (name) => name === 'shared' || name.startsWith('.');

/**
 * The site's publishing choices from its config, each list checked: `unlistedScreens` and `hiddenEntries`, empty when absent. The key's former name, `unpublishedScreens`, is refused, so a config written for the old meaning (screens left out of the build) is renamed, not read as listing every screen.
 * @param {Record<string, unknown>} config - the parsed site config
 * @returns {{ unlisted: string[], hiddenEntries: string[] }}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-publishing:p2
export function publishingChoices(config) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-read-lists
  const list = (name) => {
    const value = config[name] ?? [];
    if (!Array.isArray(value) || !value.every((item) => typeof item === 'string' && item !== '')) throw new Error(`site-publish: site.config.json ${name} must be a list of non-empty strings`);
    return value;
  };
  if (Object.hasOwn(config, 'unpublishedScreens')) throw new Error('site-publish: site.config.json unpublishedScreens is now unlistedScreens: an unlisted screen is built and opens by its address, only its links go; rename the key');
  return { unlisted: list('unlistedScreens'), hiddenEntries: list('hiddenEntries') };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-read-lists
}

/**
 * The screen extensions of the composed packages, read with the shell scanner rules (no `shared`, no dot entries, no package marked `templateExample`).
 * @param {string} siteDir - the site directory
 * @returns {{ domainKey: string, screens: { token: string, id: string, packageDir: string, routes: string[] }[] }} - `routes` are the paths the screen's `seo.routes` declares
 */
export function composedScreens(siteDir) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-read-screens
  const domain = readJson(path.join(siteDir, ...SCREEN_DOMAIN_FILE));
  const packagesDir = path.join(siteDir, 'src-app', 'mfe_packages');
  const screens = [];
  for (const name of fs.readdirSync(packagesDir).sort()) {
    const file = path.join(packagesDir, name, 'mfe.json');
    if (NOT_A_PACKAGE(name) || !fs.existsSync(file)) continue;
    const manifest = readJson(file);
    if (manifest.templateExample === true) continue;
    for (const extension of manifest.extensions ?? []) {
      if (extension.domain === domain.id) screens.push({ token: String(extension.route).replace(/^\//, ''), id: extension.id, packageDir: name, routes: Object.keys(extension.seo?.routes ?? {}) });
    }
  }
  return { domainKey: domain.route, screens };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-read-screens
}

/**
 * What the build links: the unlisted screens resolved to their extension ids. Fails on a token no screen declares, on the home screen, which the brand and the bare address open, and on a footer screen, which every page links.
 * @param {Record<string, unknown>} config - the parsed site config
 * @param {{ token: string, id: string, packageDir: string }[]} screens - the composed screen extensions
 */
export function resolvePublishing(config, screens) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-resolve-tokens
  const { unlisted, hiddenEntries } = publishingChoices(config);
  const tokens = new Set(screens.map((screen) => screen.token));
  const unknown = unlisted.filter((token) => !tokens.has(token));
  if (unknown.length > 0) throw new Error(`site-publish: site.config.json unlistedScreens names ${unknown.join(', ')}, which no composed screen declares`);
  if (unlisted.includes(String(config.homeScreen))) throw new Error(`site-publish: site.config.json unlistedScreens names the home screen ${config.homeScreen}`);
  const footer = (Array.isArray(config.footerScreens) ? config.footerScreens : []).filter((token) => unlisted.includes(token));
  if (footer.length > 0) throw new Error(`site-publish: site.config.json footerScreens links ${footer.join(', ')}, which unlistedScreens names`);
  const hidden = screens.filter((screen) => unlisted.includes(screen.token));
  return { unlisted, hiddenEntries, hiddenScreens: hidden.map((screen) => screen.id) };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-resolve-tokens
}

/**
 * The build variables that carry the publishing choices to the screens (template-site's `shared/site/content/publish.ts` reads them) and to the shell's header (`site/src-app/app/layout/site.ts`).
 * @param {{ hiddenScreens: string[], hiddenEntries: string[] }} publishing
 * @returns {Record<string, string>}
 */
export function publishingEnv(publishing) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  return { VITE_SITE_HIDDEN_SCREENS: JSON.stringify(publishing.hiddenScreens), VITE_SITE_HIDDEN_ENTRIES: JSON.stringify(publishing.hiddenEntries) };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/** The variable with which the shell's `dev:all` serves the screen packages already on disk instead of building them (`site/scripts/dev-all.ts`). */
export const SKIP_MFE_BUILD = 'FRONTX_DEV_SKIP_MFE_BUILD';

/**
 * Why a development run started from the repository root cannot serve the config's choices, or undefined when it can: screen packages built earlier keep the build variables they were built with, which the run's variables cannot change.
 * @param {NodeJS.ProcessEnv} env - the environment the run would start with
 * @returns {string | undefined}
 */
export function devRunRefusal(env) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  return env[SKIP_MFE_BUILD] === '1' ? `site-publish: ${SKIP_MFE_BUILD}=1 would serve screen packages built earlier, whose links this run cannot change; unset it so the run builds them with the choices of site.config.json` : undefined;
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/** The variable that names the shell's host port to dev:all (site/scripts/verify-preflight.ts). */
const HOST_PORT_ENV = 'FRONTX_VERIFY_HOST_PORT';

/**
 * The port the shell's host will serve on: FRONTX_VERIFY_HOST_PORT when it is set, else 5173. The value is read as `resolveEnvHostPort` in site/scripts/verify-preflight.ts reads it for dev:all (a TypeScript module the root's plain node cannot import): unset or empty names no port; otherwise digits only, a safe integer from 1 to 65535, and any other value is the same error dev:all fails with. `value` is what the run passes on: the given text, or "5173".
 * @param {NodeJS.ProcessEnv} env
 * @returns {{ port: number, value: string } | { error: string }}
 */
export function devHostPort(env) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  const raw = env[HOST_PORT_ENV];
  if (typeof raw !== 'string' || raw === '') return { port: HOST_PORT, value: String(HOST_PORT) };
  const port = /^\d+$/.test(raw) ? Number(raw) : undefined;
  return port !== undefined && Number.isSafeInteger(port) && port > 0 && port <= 65535 ? { port, value: raw } : { error: `${HOST_PORT_ENV} expects a port between 1 and 65535, got "${raw}"` };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/**
 * Why a development run started from the repository root cannot start its host, or undefined: a port that is no port, or a server already answering on the host port. dev:all checks the same port again in its step 0, but only after `predev:all` has built the workspace packages, and a port still taken then stops the host when it starts with `--strictPort`; this check refuses before the workspace package builds.
 * @param {ReturnType<typeof devHostPort>} host - the validated host port
 * @param {(port: number) => Promise<boolean>} [inUse] - the port probe (`npm run dev:smoke`'s, which `npm run verify:ui` also uses)
 * @returns {Promise<string | undefined>}
 */
export async function devHostRefusal(host, inUse = portInUse) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  if ('error' in host) return `site-publish: ${host.error}`;
  return (await inUse(host.port)) ? `site-publish: something already answers on port ${host.port}; stop it and run npm run dev again, so the site at that address is the one started with the choices of site.config.json` : undefined;
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/**
 * The environment of the development run: the caller's, the build variables of the publishing choices, and FRONTX_VERIFY_HOST_PORT set to the validated host port. With the variable set, the shell's dev:all starts its host as `vite --port <port> --strictPort`, which prevents the port fallback: when the port is taken by then, the host fails instead of moving to another port, where the address would show another run.
 * @param {NodeJS.ProcessEnv} env
 * @param {{ hiddenScreens: string[], hiddenEntries: string[] }} publishing
 * @param {{ port: number, value: string }} host - a valid result of `devHostPort`
 * @returns {NodeJS.ProcessEnv}
 */
export function devRunEnv(env, publishing, host) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  return { ...env, ...publishingEnv(publishing), [HOST_PORT_ENV]: host.value };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/**
 * How the development run is spawned on a platform. Windows starts npm through `npm.cmd`, which Node 24 spawns only through a shell, and it deprecates passing an argument list together with a shell: there the run is one fixed command string with nothing interpolated into it. Every other platform spawns npm directly with its arguments.
 * @param {NodeJS.Platform} platform
 * @returns {{ command: string, args?: string[], shell?: boolean }}
 */
export function devSpawn(platform) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  return platform === 'win32' ? { command: 'npm run dev:all', shell: true } : { command: 'npm', args: ['run', 'dev:all'] };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/**
 * Runs the shell's development run, `npm run dev:all` in the site folder, with the given environment: its screen package builds, its manifest step and its host's Vite server inherit it, so the build variables reach every screen as they reach the production build.
 * @param {string} siteDir
 * @param {NodeJS.ProcessEnv} env - the run's environment, the build variables included
 * @returns {number} the exit code: the run's, or 1 when a signal ended it or it could not start
 */
export function runSiteDev(siteDir, env) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
  const { command, args, shell } = devSpawn(process.platform);
  const result = args === undefined ? spawnSync(command, { cwd: siteDir, stdio: 'inherit', env, shell }) : spawnSync(command, args, { cwd: siteDir, stdio: 'inherit', env });
  if (result.error) {
    console.error(`site-publish: could not start npm run dev:all: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-build-variables
}

/** The folder of dist/ that holds one sub-folder per remote (`layout:dist` of the site build). */
const MFE_DIR = 'mfe';

/**
 * The files of dist/ a registered screen loads, or why it has none. The screen's extension names its entry, which the config must declare; the entry's manifest is the config's manifest when the entry names it by id (the aggregate's shape), or the object the entry carries (the earlier shape, which inlined it). The MFE handler loads the entry's first synchronous script and every stylesheet of its `exposeAssets`, each resolved against the manifest's `publicPath` (it never loads `remoteEntry.js`); every such file must sit under `mfe/`.
 * @param {object} config - the aggregate config that registers the screen
 * @param {string} extensionId - the screen's extension id
 * @returns {{ files: string[] } | { problem: string }}
 */
export function entryFiles(config, extensionId) {
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-remotes
  const extension = (config.extensions ?? []).find((candidate) => candidate.id === extensionId);
  const entry = (config.entries ?? []).find((candidate) => candidate.id === extension?.entry);
  if (!entry) return { problem: `declares no entry ${extension?.entry ?? '(none named)'} for the unlisted screen ${extensionId}` };
  const manifest = typeof entry.manifest === 'object' && entry.manifest !== null ? entry.manifest : typeof entry.manifest === 'string' && entry.manifest === config.manifest?.id ? config.manifest : undefined;
  if (!manifest) return { problem: `gives the entry ${entry.id} of the unlisted screen ${extensionId} no manifest it carries or its config's manifest names` };
  const publicPath = manifest.metaData?.publicPath;
  const script = entry.exposeAssets?.js?.sync?.[0];
  if (typeof publicPath !== 'string' || typeof script !== 'string' || script === '') return { problem: `gives the unlisted screen ${extensionId} no script to load (a publicPath and exposeAssets.js.sync)` };
  const stylesheets = [...(entry.exposeAssets?.css?.sync ?? []), ...(entry.exposeAssets?.css?.async ?? [])];
  const files = [script, ...stylesheets].map((file) => path.posix.normalize(`${publicPath}/${file}`));
  const outside = files.find((file) => !file.startsWith(`${MFE_DIR}/`));
  return outside === undefined ? { files } : { problem: `gives the unlisted screen ${extensionId} the file ${outside}, which is not under ${MFE_DIR}/` };
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-remotes
}

/**
 * The address of an unlisted screen in a text: `screen=<token>` ended by anything that cannot continue a token.
 * @param {string} domainKey - the screen domain's address key
 * @param {string} token - the screen's route token
 */
function addressPattern(domainKey, token) {
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-outputs
  return new RegExp(`[?&;]${domainKey}=${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_-])`);
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-outputs
}

/**
 * A text without its code: fenced blocks and inline code spans, where an address is quoted source text, not a link. A fenced block goes only between two matching fence lines and a code span only when it opens and closes on one line, so a stray backtick cannot hide a link on another line; a fence that never closes throws, so the check fails closed.
 * @param {string} text
 * @returns {string}
 */
export function withoutCode(text) {
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-outputs
  const lines = text.split('\n');
  const kept = [];
  for (let index = 0; index < lines.length; index += 1) {
    const fence = /^(`{3,})[^`]*$/.exec(lines[index])?.[1];
    if (fence) {
      const close = lines.findIndex((line, at) => at > index && new RegExp(`^${fence}\`*[ \\t\\r]*$`).test(line));
      if (close === -1) throw new Error(`a code fence opened on line ${index + 1} never closes`);
      kept.push('');
      index = close;
      continue;
    }
    kept.push(lines[index].replace(/(`+)(?!`).*?(?<!`)\1(?!`)/g, ''));
  }
  return kept.join('\n');
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-outputs
}

/** Every file under a folder, as paths relative to it, skipping the folders `skip` names at the top. */
function filesUnder(dir, skip = new Set(), prefix = '') {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) return prefix === '' && skip.has(entry.name) ? [] : filesUnder(path.join(dir, entry.name), skip, relative);
    return [relative];
  });
}

/**
 * Where the built site links an unlisted screen, or would not open or would let be indexed one, as messages; empty when it does neither.
 * - the aggregate in `dist/` does not register an unlisted screen's extension, or a file its entry loads (`mfe/<package>/assets/...`: the script and the stylesheets of its `exposeAssets`) is not in `dist/`, so its pages would not open;
 * - Markdown sits in an unlisted screen's twin folder (`dist/<token>/`), a twin left from an earlier configuration;
 * - a generated text file of `dist/` (the document without its page map, the discovery files, the twins; the aggregate is the registry and is left to the check above) names an unlisted screen's address (`?screen=<token>`): anywhere in markup (HTML, XML), where a backtick opens no code, and outside code elsewhere, where a quoted source file may mention one; a generated machine file (the document, the manifests, the sitemap) names its extension id;
 * - the page map in `dist/index.html` lacks a page an unlisted screen declares (its root, a route of its `seo.routes`), or lets one of its pages or pattern routes be indexed: head-sync writes the head and the robots meta from it;
 * - a listed screen package's sources under `src/` (tests aside) name such an address: its JSON data outside code, strings included, its TypeScript and Markdown anywhere, code included, since that code is what ships; or its outline, pruned as the page shows it, still links such a screen;
 * - the shell's own sources or the screens' shared content (`src-app/app/`, `src-app/mfe_packages/shared/`; TypeScript, JSON and Markdown, tests aside) name such an address anywhere, code included, since that code is what ships;
 * - a text the check reads opens a code fence that never closes, so it cannot tell its code from its links.
 * The unlisted screens' own packages are not read: a link between two unlisted pages (a demo's own navigation) leads to no listed page.
 * @param {string} siteDir - the site directory
 * @param {{ domainKey: string, screens: { token: string, id: string, packageDir: string, routes: string[] }[] }} composed - the composed screens
 * @param {{ unlisted: string[], hiddenScreens: string[], hiddenEntries: string[] }} publishing - what the build links
 * @returns {string[]}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-check-links:p2
export function unlistedFindings(siteDir, composed, publishing) {
  const findings = [];
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-remotes
  const distDir = path.join(siteDir, 'dist');
  const unlisted = composed.screens.filter((screen) => publishing.unlisted.includes(screen.token));
  const aggregateFile = path.join(distDir, AGGREGATE_FILE);
  if (!fs.existsSync(aggregateFile)) findings.push(`dist/${AGGREGATE_FILE} is missing, so no screen would open`);
  const configs = fs.existsSync(aggregateFile) ? readJson(aggregateFile) : [];
  for (const screen of unlisted) {
    const config = configs.find((candidate) => (candidate.extensions ?? []).some((extension) => extension.id === screen.id));
    if (!config) {
      if (fs.existsSync(aggregateFile)) findings.push(`dist/${AGGREGATE_FILE} does not register the unlisted screen ${screen.id}, so its pages would not open`);
      continue;
    }
    const entry = entryFiles(config, screen.id);
    if ('problem' in entry) findings.push(`dist/${AGGREGATE_FILE} ${entry.problem}, so its pages would not open`);
    else for (const file of entry.files) if (!fs.existsSync(path.join(distDir, ...file.split('/')))) findings.push(`dist/${file} is missing, so the unlisted screen ${screen.token} would not open`);
  }
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-remotes
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-outputs
  const addresses = publishing.unlisted.map((token) => ({ token, pattern: addressPattern(composed.domainKey, token) }));
  /** The text outside code, or undefined with a finding when the check cannot tell code from links. */
  const prose = (label, text) => {
    try {
      return withoutCode(text);
    } catch (error) {
      findings.push(`${label}: ${error instanceof Error ? error.message : String(error)}; the check cannot tell its code from its links`);
      return undefined;
    }
  };
  const scan = (label, text, ids, markup) => {
    const outside = markup ? text : prose(label, text);
    if (outside !== undefined) for (const { token, pattern } of addresses) if (pattern.test(outside)) findings.push(`${label} links the unlisted screen ${token} (${composed.domainKey}=${token})`);
    if (ids) for (const id of publishing.hiddenScreens) if (text.includes(id)) findings.push(`${label} names the unlisted screen ${id}`);
  };
  for (const file of filesUnder(distDir, CODE_DIRS).filter((name) => TEXT_FILE.test(name) && name !== AGGREGATE_FILE)) {
    const text = fs.readFileSync(path.join(distDir, file), 'utf8');
    scan(`dist/${file.split(path.sep).join('/')}`, file.endsWith('.html') ? text.replace(PAGE_MAP, '') : text, MACHINE_FILE.test(file), MARKUP_FILE.test(file));
  }
  // An unlisted screen has no twin: its outline is not rendered, so Markdown in its token's folder is one left from an earlier configuration.
  for (const screen of unlisted) for (const file of filesUnder(path.join(distDir, screen.token)).filter((name) => name.endsWith('.md'))) findings.push(`dist/${screen.token}/${file.split(path.sep).join('/')} is a twin of the unlisted screen ${screen.token}, which publishes none`);
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-outputs
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-noindex
  const documentFile = path.join(distDir, 'index.html');
  const mapText = fs.existsSync(documentFile) ? PAGE_MAP.exec(fs.readFileSync(documentFile, 'utf8'))?.[1] : undefined;
  if (mapText === undefined) {
    if (unlisted.length > 0) findings.push('dist/index.html carries no page map, so the unlisted screens get no noindex head');
  } else {
    const screens = JSON.parse(mapText).screens ?? {};
    for (const screen of unlisted) {
      const own = Object.hasOwn(screens, screen.token) ? screens[screen.token] : undefined;
      const pages = own ? [...Object.values(own.pages ?? {}), ...(own.patterns ?? [])] : [];
      if (pages.length === 0) findings.push(`dist/index.html: the page map has no pages of the unlisted screen ${screen.token}, so they would take the site's head instead of their own`);
      else {
        // Every page the screen declares in seo.routes (and its root) needs its own head, or it would take the site's.
        const mapped = new Set([...Object.keys(own.pages ?? {}), ...(own.patterns ?? []).map((page) => page.route)]);
        for (const route of ['/', ...screen.routes]) if (!mapped.has(route)) findings.push(`dist/index.html: the page map has no page ${route} of the unlisted screen ${screen.token}, so it would take the site's head instead of its own`);
      }
      for (const page of pages) if (page.indexable !== false) findings.push(`dist/index.html: the page map lets ${page.address} of the unlisted screen ${screen.token} be indexed; its robots meta needs noindex`);
    }
  }
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-noindex
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-content
  const packagesDir = path.join(siteDir, 'src-app', 'mfe_packages');
  const listedPackages = new Set(composed.screens.filter((screen) => !publishing.unlisted.includes(screen.token)).map((screen) => screen.packageDir));
  for (const packageDir of [...listedPackages].sort()) {
    const dir = path.join(packagesDir, packageDir);
    for (const file of filesUnder(path.join(dir, 'src')).filter((name) => SOURCE_FILE.test(name) && !TEST_FILE.test(name))) {
      const label = `${packageDir}/src/${file.split(path.sep).join('/')}`;
      const source = fs.readFileSync(path.join(dir, 'src', file), 'utf8');
      // A data file's text is read outside code, where a quoted source may mention an address; a screen's code and Markdown are bundled as they are, so they are read whole, as the shell's are.
      const text = file.endsWith('.json') ? prose(label, source) : source;
      if (text !== undefined) for (const { token, pattern } of addresses) if (pattern.test(text)) findings.push(`${label} links the unlisted screen ${token} (${composed.domainKey}=${token})`);
    }
    for (const name of OUTLINE_FILES.filter((candidate) => fs.existsSync(path.join(dir, candidate)))) {
      const shown = JSON.stringify(pruneOutline(readJson(path.join(dir, name)), publishing));
      for (const id of publishing.hiddenScreens) if (shown.includes(id)) findings.push(`${packageDir}/${name} still links the unlisted screen ${id} after pruning; the page would show the link`);
    }
  }
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-content
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-check-shell
  for (const parts of SHELL_SOURCE_DIRS) {
    const dir = path.join(siteDir, ...parts);
    for (const file of filesUnder(dir).filter((name) => SOURCE_FILE.test(name) && !TEST_FILE.test(name))) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const { token, pattern } of addresses) if (pattern.test(text)) findings.push(`${[...parts, ...file.split(path.sep)].join('/')} links the unlisted screen ${token} (${composed.domainKey}=${token})`);
    }
  }
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-check-shell
  // @cpt-begin:cpt-site-algo-production-build-layout-check-links:p2:inst-return-findings
  return findings;
  // @cpt-end:cpt-site-algo-production-build-layout-check-links:p2:inst-return-findings
}

/**
 * Reads the config and the composed screens of a repository.
 * @param {string} root - the repository root
 */
export function loadPublishing(root) {
  // @cpt-begin:cpt-site-algo-production-build-layout-publishing:p2:inst-load
  const siteDir = path.join(root, 'site');
  const composed = composedScreens(siteDir);
  return { siteDir, composed, publishing: resolvePublishing(readJson(path.join(root, 'site.config.json')), composed.screens) };
  // @cpt-end:cpt-site-algo-production-build-layout-publishing:p2:inst-load
}

/**
 * The steps of a site `build` script, read from its `&&` chain, run on this Node binary wherever a step runs one script: `node <file>`, `vite <args>`, `npx tsx <file>` and `tsx <file>` (with tsx's loader in this process instead of its CLI), and `npm run <name>` when the named script is one such step, which then runs with its `pre<name>` and `post<name>` scripts in npm's order. So the MFE builds, the manifests, the host's Vite build and the layout keep the npm, npx and tsx processes that `npm run build --prefix site` would hold for the whole build out of the memory a constrained host shares between them. Any other `npm run <name>` stays an npm step (the workspace packages, which end before any MFE build starts), and any other step is refused, so a new kind of step cannot be skipped silently.
 * @param {string} script - the `build` script's text
 * @param {() => string} viteCli - the path of the site's Vite CLI, asked for only when a step runs vite
 * @param {{ scripts?: Record<string, unknown>, tsxLoader?: () => string }} [site] - the site's scripts, which `npm run <name>` names, and the address of tsx's loader, asked for only when a step runs tsx
 * @returns {{ command: string, args: string[] }[]}
 */
export function buildScriptSteps(script, viteCli, { scripts = {}, tsxLoader = () => 'tsx' } = {}) {
  // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const refuse = (/** @type {string} */ segment) => new Error(`the site's build script has a step site-publish cannot run directly: ${segment.trim() === '' ? '(an empty step)' : segment.trim()}`);
  // A step may hold only ASCII letters, digits, spaces, tabs and . / _ - @ : = + , which a shell passes through unchanged; anything else (quotes, variables, globs, braces, brackets, a home directory, line breaks, non-ASCII) may mean something to a shell, so such a step is not run differently: refused in the build script, left to npm in a script it names.
  const plain = (/** @type {string} */ segment) => /^[A-Za-z0-9 \t./_@:=+,-]*$/.test(segment) && segment.trim() !== '';
  /** One script run on this Node binary, or undefined when the words are not one. */
  const direct = (/** @type {string[]} */ [command, ...args]) => {
    if (command === 'node' && args.length >= 1) return { command: process.execPath, args };
    if (command === 'vite') return { command: process.execPath, args: [viteCli(), ...args] };
    const tsx = command === 'npx' && args[0] === 'tsx' ? args.slice(1) : command === 'tsx' ? args : undefined;
    if (tsx !== undefined && tsx.length >= 1 && !tsx[0].startsWith('-')) return { command: process.execPath, args: ['--import', tsxLoader(), ...tsx] };
    return undefined;
  };
  /** A script of the site as one direct step, or undefined when it is not a single step that runs one script. */
  const named = (/** @type {string} */ name) => {
    const body = Object.hasOwn(scripts, name) ? scripts[name] : undefined;
    return typeof body === 'string' && plain(body) && !body.includes('&&') ? direct(body.trim().split(/\s+/)) : undefined;
  };
  return script.split('&&').flatMap((segment) => {
    if (!plain(segment) && segment.trim() !== '') throw refuse(segment);
    const words = segment.trim().split(/\s+/);
    const step = direct(words);
    if (step) return [step];
    const [command, ...args] = words;
    if (command === 'npm' && args[0] === 'run' && args.length >= 2) {
      const main = args.length === 2 ? named(args[1]) : undefined;
      if (!main) return [{ command: npm, args }];
      const hook = (/** @type {string} */ name) => (typeof scripts[name] === 'string' && Object.hasOwn(scripts, name) ? [named(name) ?? { command: npm, args: ['run', name] }] : []);
      return [...hook(`pre${args[1]}`), main, ...hook(`post${args[1]}`)];
    }
    throw refuse(segment);
  });
  // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
}

/**
 * The steps of the site's `build` script (`site/package.json`), run in the site folder (`buildScriptSteps`).
 * @param {string} siteDir
 */
export function siteBuildSteps(siteDir) {
  // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
  const manifest = readJson(path.join(siteDir, 'package.json'));
  const script = manifest.scripts?.build;
  if (typeof script !== 'string' || script.trim() === '') throw new Error(`${path.join(siteDir, 'package.json')} has no build script`);
  const require = createRequire(path.resolve(siteDir, 'package.json'));
  /** @type {string | undefined} */
  let cli;
  return buildScriptSteps(
    script,
    () => {
      if (cli === undefined) {
        const vitePackage = require.resolve('vite/package.json');
        const { bin } = readJson(vitePackage);
        cli = path.join(path.dirname(vitePackage), typeof bin === 'string' ? bin : bin.vite);
      }
      return cli;
    },
    // The loader `node --import tsx` registers, as a file URL so it does not depend on the folder a step runs in.
    { scripts: manifest.scripts ?? {}, tsxLoader: () => pathToFileURL(require.resolve('tsx')).href },
  );
  // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
}

/**
 * Runs the site build steps in order and stops at the first that fails, as the `&&` chain of the `build` script does.
 * @param {string} siteDir
 * @param {NodeJS.ProcessEnv} env - the build's environment; the site's `node_modules/.bin` goes first on its PATH, as under `npm run`
 * @returns {number} the exit code: 0, the failing step's code, or 1 when a signal ended it or it could not start
 */
export function runSiteBuild(siteDir, env) {
  // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
  const binDir = path.join(siteDir, 'node_modules', '.bin');
  const stepEnv = { ...env, PATH: [binDir, env.PATH].filter(Boolean).join(path.delimiter) };
  for (const { command, args } of siteBuildSteps(siteDir)) {
    const result = spawnSync(command, args, { cwd: siteDir, stdio: 'inherit', env: stepEnv });
    const step = [command, ...args].join(' ');
    if (result.error) {
      console.error(`site-publish: could not start ${step}: ${result.error.message}`);
      return 1;
    }
    if (result.status !== 0) {
      if (result.signal) console.error(`site-publish: ${step} was stopped by ${result.signal}`);
      return result.status ?? 1;
    }
  }
  return 0;
  // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
}

// @cpt-flow:cpt-site-flow-production-build-layout-publish:p2
// @cpt-dod:cpt-site-dod-production-build-layout-publishing:p2
if (isEntryPoint(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const command = process.argv[2];
  try {
    // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-load-choices
    const { siteDir, composed, publishing } = loadPublishing(root);
    // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-load-choices
    if (command === 'build') {
      // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
      console.log(`site-publish: building with ${publishing.unlisted.length} unlisted screen(s)${publishing.unlisted.length > 0 ? `: ${publishing.unlisted.join(', ')}` : ''}`);
      process.exitCode = runSiteBuild(siteDir, { ...process.env, ...publishingEnv(publishing) });
      // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
    } else if (command === 'dev') {
      // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
      const host = devHostPort(process.env);
      const refusal = devRunRefusal(process.env) ?? (await devHostRefusal(host));
      if (refusal !== undefined || 'error' in host) {
        console.error(refusal);
        process.exitCode = 1;
      } else {
        console.log(`site-publish: starting the development run with ${publishing.unlisted.length} unlisted screen(s)${publishing.unlisted.length > 0 ? `: ${publishing.unlisted.join(', ')}` : ''}`);
        process.exitCode = runSiteDev(siteDir, devRunEnv(process.env, publishing, host));
      }
      // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-build-site
    } else if (command === 'check') {
      // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-check-site
      const findings = unlistedFindings(siteDir, composed, publishing);
      for (const finding of findings) console.error(`site-publish: ${finding}`);
      if (findings.length > 0) process.exitCode = 1;
      else console.log(`site-publish: nothing links the ${publishing.unlisted.length} unlisted screen(s), and each is laid out, registered and noindex`);
      // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-check-site
    } else {
      console.error('usage: node scripts/site-publish.mjs build | dev | check');
      process.exitCode = 2;
    }
  } catch (error) {
    // @cpt-begin:cpt-site-flow-production-build-layout-publish:p2:inst-report-error
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
    // @cpt-end:cpt-site-flow-production-build-layout-publish:p2:inst-report-error
  }
}

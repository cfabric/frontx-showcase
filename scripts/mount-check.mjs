#!/usr/bin/env node
// The screen mount gate: every screen of the built site must mount. It reads the screen extensions and their route tokens from the build's own registry (site/dist/generated-mfe-manifests.json, the aggregate the shell registers the screens from; the unlisted screens included), opens each screen's address (`/?screen=<token>`, the form `scripts/verify-ui.mjs` sweeps) in a fresh page of a headless Chrome launched the way the design-verify runner launches it, and waits until the screen's container holds rendered content (an element in the container's shadow root that carries text or an element) or the wait runs out. A route fails when the screen never renders, when the shell's load-failure text is shown, or when the page threw or a request failed; the final address is recorded, so a mount failure that also rewrites the address is visible. Exits 1 when any route failed, 0 otherwise; `--json <file>` writes the records.
//   node scripts/mount-check.mjs                 serves site/dist with scripts/serve-dist.mjs on a free local port
//   node scripts/mount-check.mjs --base URL      checks an already served site
//   node scripts/mount-check.mjs --json FILE     also writes the records as JSON
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isEntryPoint } from './entry-point.mjs';
import { createServer, DIST, missingBuild } from './serve-dist.mjs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';

/** The repository root, resolved from this file so the working directory does not matter. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The design-verify runner's folder, whose browser and protocol modules the check borrows: applied template territory, whose files the root type-check does not read and this script does not edit. */
const RUNNER_DIR = path.join(ROOT, 'site', 'src-app', 'verify_packages', 'design-verify', 'runner');
/** The file URL of the runner's browser module, held in a variable so the dynamic import's specifier is computed and never followed statically. */
const RUNNER_CHROME_URL = pathToFileURL(path.join(RUNNER_DIR, 'chrome.mjs')).href;
/** The file URL of the runner's protocol module, held in a variable so the dynamic import's specifier is computed and never followed statically. */
const RUNNER_CDP_URL = pathToFileURL(path.join(RUNNER_DIR, 'cdp.mjs')).href;
/** The build's registry of screens: the aggregate the shell registers the screens from. */
const AGGREGATE_FILE = path.join(ROOT, 'site', 'dist', 'generated-mfe-manifests.json');
/** The shell's screen domain instance: its `id` names the domain its extensions belong to, its `route` is the address key (`screen`). */
const SCREEN_DOMAIN_FILE = path.join(ROOT, 'site', 'src', 'gts', 'instances', 'domains', 'screen.v1.json');
/** How long one screen may take to render before the route fails. */
const RENDER_TIMEOUT_MS = 30_000;
/** The gap between two probes of the screen's container. */
const PROBE_INTERVAL_MS = 250;
/** The words of the shell's two load-failure states (`MfeScreenContainer.tsx` renders the site's one, `ScreenLoadFailed.tsx` the shell namespace's one). */
const FAILURE_TEXTS = Object.freeze(['This page could not be loaded', 'This screen could not be loaded']);

/**
 * The design-verify runner's browser module, the members the check borrows. The module belongs to an applied template, which the root type-check does not read and this script does not edit, so it is imported over a computed file URL and its shape is described here, once, at the cast.
 * @typedef {object} RunnerChromeModule
 * @property {(options?: { chromePath?: string, env?: Record<string, string | undefined>, exists?: (p: string) => boolean, home?: string, listDir?: (dir: string) => string[] }) => string} findChrome - the Chrome executable of this machine, found the runner's way
 * @property {(execPath: string, options?: { timeoutMs?: number }) => Promise<{ endpoint: string, stop: () => void }>} launchChrome - headless Chrome launched with a throwaway profile, resolved to its DevTools HTTP endpoint
 */

/**
 * The runner's CDP session, the members the check uses on a session.
 * @typedef {object} RunnerCdpSession
 * @property {() => Promise<void>} connect
 * @property {(data: string) => void} handleMessage
 * @property {(method: string, params?: object) => Promise<any>} send
 * @property {(expression: string, options?: { awaitPromise?: boolean }) => Promise<{ value?: any, error?: string | undefined }>} evaluate
 * @property {(url: string) => Promise<void>} navigate
 * @property {(reason?: Error) => void} close
 * @property {string[]} consoleLines
 */

/**
 * The design-verify runner's protocol module: its session class, which the check's own session extends, and the target factory.
 * @typedef {object} RunnerCdpModule
 * @property {{ new (wsUrl: string, options?: { WebSocketImpl?: typeof WebSocket, commandTimeoutMs?: number }): RunnerCdpSession }} CdpSession
 * @property {(cdpHttpUrl: string, fetchImpl?: typeof fetch) => Promise<string>} newTarget
 */

/**
 * The check's own session: the runner's session with the two lists its message handler keeps.
 * @typedef {RunnerCdpSession & { pageErrors: string[], failedRequests: string[] }} MountCdpSessionInstance
 */

/**
 * @typedef {{ new (wsUrl: string, options?: { commandTimeoutMs?: number }): MountCdpSessionInstance }} MountCdpSessionClass
 */

/** @type {{ chrome: RunnerChromeModule, cdp: RunnerCdpModule, MountCdpSession: MountCdpSessionClass } | undefined} */
let runner;

/**
 * Loads the two runner modules once, the first check that needs them. Their specifiers are the computed file URLs held above, so no static import ever leads the root type-check into the runner's files.
 * @returns {Promise<{ chrome: RunnerChromeModule, cdp: RunnerCdpModule, MountCdpSession: MountCdpSessionClass }>}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-load-runner:p2
async function loadRunner() {
  // @cpt-begin:cpt-site-algo-production-build-layout-load-runner:p2:inst-check-cache
  let loaded = runner;
  if (loaded === undefined) {
  // @cpt-end:cpt-site-algo-production-build-layout-load-runner:p2:inst-check-cache
  // @cpt-begin:cpt-site-algo-production-build-layout-load-runner:p2:inst-import-modules
    const chrome = /** @type {RunnerChromeModule} */ (await import(RUNNER_CHROME_URL));
    const cdp = /** @type {RunnerCdpModule} */ (await import(RUNNER_CDP_URL));
    loaded = { chrome, cdp, MountCdpSession: createMountSessionClass(cdp) };
  // @cpt-end:cpt-site-algo-production-build-layout-load-runner:p2:inst-import-modules
  // @cpt-begin:cpt-site-algo-production-build-layout-load-runner:p2:inst-cache-modules
    runner = loaded;
  }
  return loaded;
  // @cpt-end:cpt-site-algo-production-build-layout-load-runner:p2:inst-cache-modules
}

/**
 * The check's own CDP session class, built on the runner's: it also keeps the page's thrown exceptions and the network's failed requests, which the design-verify runner's session leaves to the console log. A factory builds it after the dynamic import, because the runner's class exists only then.
 * @param {RunnerCdpModule} runner - the runner's protocol module
 * @returns {MountCdpSessionClass}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-mount-session:p2
function createMountSessionClass(runner) {
  return class MountCdpSession extends runner.CdpSession {
    /**
     * @param {string} wsUrl - the target's webSocketDebuggerUrl
     * @param {{ commandTimeoutMs?: number }} [options]
     */
    // @cpt-begin:cpt-site-algo-production-build-layout-mount-session:p2:inst-init-lists
    constructor(wsUrl, options = {}) {
      super(wsUrl, options);
      /** @type {string[]} */
      this.pageErrors = [];
      /** @type {string[]} */
      this.failedRequests = [];
    }
    // @cpt-end:cpt-site-algo-production-build-layout-mount-session:p2:inst-init-lists

    /** The runner's message handling with the two lists kept: a field, so it matches the session's property-shaped member. @param {string} data */
    // @cpt-begin:cpt-site-algo-production-build-layout-mount-session:p2:inst-keep-handler
    handleMessage = (data) => {
      try {
        const msg = JSON.parse(data);
    // @cpt-end:cpt-site-algo-production-build-layout-mount-session:p2:inst-keep-handler
        // @cpt-begin:cpt-site-algo-production-build-layout-mount-session:p2:inst-if-exception
        if (msg.method === 'Runtime.exceptionThrown') {
          const details = msg.params?.exceptionDetails;
          this.pageErrors.push(String(details?.exception?.description ?? details?.text ?? 'an exception the page threw'));
        // @cpt-end:cpt-site-algo-production-build-layout-mount-session:p2:inst-if-exception
        // @cpt-begin:cpt-site-algo-production-build-layout-mount-session:p2:inst-if-request-failed
        } else if (msg.method === 'Network.loadingFailed') {
          this.failedRequests.push(`${msg.params?.errorText ?? 'failed'} (${msg.params?.type ?? 'request'})`);
        // @cpt-end:cpt-site-algo-production-build-layout-mount-session:p2:inst-if-request-failed
        // @cpt-begin:cpt-site-algo-production-build-layout-mount-session:p2:inst-if-bad-status
        } else if (msg.method === 'Network.responseReceived') {
          const status = msg.params?.response?.status ?? 0;
          if (status >= 400) this.failedRequests.push(`HTTP ${status} ${msg.params?.response?.url ?? ''}`);
        // @cpt-end:cpt-site-algo-production-build-layout-mount-session:p2:inst-if-bad-status
        // @cpt-begin:cpt-site-algo-production-build-layout-mount-session:p2:inst-forward-message
        }
      } catch {
        /* not JSON: the base class ignores it too */
      }
      super.handleMessage(data);
      // @cpt-end:cpt-site-algo-production-build-layout-mount-session:p2:inst-forward-message
    };
  };
}

/**
 * One route per screen extension of the aggregate: the extensions of the screen domain only (the widgets of the demo fixtures live in another domain and mount no screen), their token read off the declared route, listed and unlisted screens alike.
 * @param {unknown} aggregate - the parsed generated-mfe-manifests.json
 * @param {{ id: string, route: string }} domain - the shell's screen domain instance
 * @returns {{ token: string, id: string, route: string }[]}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-screen-routes:p2
export function screenRoutesFromAggregate(aggregate, domain) {
  const routes = [];
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-routes:p2:inst-walk-configs
  for (const config of Array.isArray(aggregate) ? aggregate : []) {
    // @cpt-end:cpt-site-algo-production-build-layout-screen-routes:p2:inst-walk-configs
    // @cpt-begin:cpt-site-algo-production-build-layout-screen-routes:p2:inst-keep-screen-extensions
    for (const extension of /** @type {{ extensions?: { id?: unknown, domain?: unknown, route?: unknown }[] }} */ (config)?.extensions ?? []) {
      if (extension?.domain !== domain.id) continue;
      // @cpt-end:cpt-site-algo-production-build-layout-screen-routes:p2:inst-keep-screen-extensions
      // @cpt-begin:cpt-site-algo-production-build-layout-screen-routes:p2:inst-read-token
      const token = String(extension.route ?? '').replace(/^\//, '');
      if (token === '' || typeof extension.id !== 'string') continue;
      routes.push({ token, id: extension.id, route: `/?screen=${token}` });
      // @cpt-end:cpt-site-algo-production-build-layout-screen-routes:p2:inst-read-token
    }
  }
  // @cpt-begin:cpt-site-algo-production-build-layout-screen-routes:p2:inst-return-routes
  return routes;
  // @cpt-end:cpt-site-algo-production-build-layout-screen-routes:p2:inst-return-routes
}

/**
 * The verdict over one screen's record: a route fails when the screen never rendered, the shell showed its load-failure text, the page threw, or a request failed. Console errors are recorded but never fail a route on their own: a screen may log while it still mounts.
 * @param {{ rendered: boolean, failureTextShown: boolean, pageErrors: string[], failedRequests: string[] }} record
 * @returns {{ ok: boolean, reasons: string[] }}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-route-verdict:p2
export function routeVerdict(record) {
  const reasons = [];
  // @cpt-begin:cpt-site-algo-production-build-layout-route-verdict:p2:inst-if-not-rendered
  if (!record.rendered) reasons.push('the screen never rendered content');
  // @cpt-end:cpt-site-algo-production-build-layout-route-verdict:p2:inst-if-not-rendered
  // @cpt-begin:cpt-site-algo-production-build-layout-route-verdict:p2:inst-if-failure-text
  if (record.failureTextShown) reasons.push('the shell shows its load-failure text');
  // @cpt-end:cpt-site-algo-production-build-layout-route-verdict:p2:inst-if-failure-text
  // @cpt-begin:cpt-site-algo-production-build-layout-route-verdict:p2:inst-keep-errors
  for (const error of record.pageErrors) reasons.push(`page error: ${error}`);
  for (const request of record.failedRequests) reasons.push(`failed request: ${request}`);
  // @cpt-end:cpt-site-algo-production-build-layout-route-verdict:p2:inst-keep-errors
  // @cpt-begin:cpt-site-algo-production-build-layout-route-verdict:p2:inst-return-verdict
  return reasons.length === 0 ? { ok: true, reasons } : { ok: false, reasons };
  // @cpt-end:cpt-site-algo-production-build-layout-route-verdict:p2:inst-return-verdict
}

/**
 * The first line of an exception, without the stack: the message a record carries.
 * @param {unknown} error
 * @returns {string}
 */
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

/** Unique values in their first-seen order. @param {string[]} values */
function unique(values) {
  return [...new Set(values)];
}

/** The error collector injected into the page before anything loads: the window's error events and unhandled rejections, which the CDP session's own capture does not separate from the console. */
const ERROR_COLLECTOR = `
  window.__mountCheck = { pageErrors: [] };
  window.addEventListener('error', (event) => {
    if (event.error) {
      window.__mountCheck.pageErrors.push(event.error.stack ? String(event.error.stack).split('\\n')[0] : String(event.error.message ?? event.error));
    } else if (event.target && (event.target.src || event.target.href)) {
      window.__mountCheck.pageErrors.push('failed to load ' + (event.target.src || event.target.href));
    }
  }, true);
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    window.__mountCheck.pageErrors.push('unhandled rejection: ' + (reason && reason.message ? reason.message : String(reason)));
  });
`;

/**
 * The probe of the screen's container: rendered content is an element of the container's shadow root (the element the mounter attaches the screen's root to) that carries its own text or an element child, the style and script tags the mount machinery itself injects excluded; the failure text is read off the document the shell renders the error state into.
 */
const SCREEN_PROBE = `
  (() => {
    const container = document.querySelector('[data-mfe-screen-container]');
    if (!container) return { mounted: false, failureText: false, pageErrors: window.__mountCheck ? window.__mountCheck.pageErrors : [] };
    const hosts = container.querySelectorAll('[data-extension-id]');
    let mounted = false;
    for (const host of hosts) {
      const root = host.shadowRoot;
      if (!root) continue;
      for (const element of root.querySelectorAll('*')) {
        if (['STYLE', 'LINK', 'SCRIPT', 'TEMPLATE'].includes(element.tagName)) continue;
        const ownText = [...element.childNodes].some((node) => node.nodeType === 3 && (node.textContent ?? '').trim() !== '');
        const elementChild = [...element.children].some((child) => !['STYLE', 'LINK', 'SCRIPT', 'TEMPLATE'].includes(child.tagName));
        if (ownText || elementChild) { mounted = true; break; }
      }
      if (mounted) break;
    }
    const text = document.body.textContent ?? '';
    return { mounted, failureText: ${JSON.stringify(FAILURE_TEXTS)}.some((needle) => text.includes(needle)), pageErrors: window.__mountCheck ? window.__mountCheck.pageErrors : [] };
  })()
`;

/**
 * Checks one screen's route in a fresh page of the browser at `endpoint`: navigates to the address, probes the screen's container until it holds rendered content or the shell shows its failure text or the wait runs out, and records what the page reported.
 * @param {string} endpoint - the browser's DevTools HTTP endpoint
 * @param {string} base - the site's base address, with its trailing slash
 * @param {{ route: string }} screen - the route to open
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<{ route: string, address: string | undefined, rendered: boolean, failureTextShown: boolean, pageErrors: string[], consoleErrors: string[], failedRequests: string[], elapsedMs: number }>}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-check-route:p2
async function checkRoute(endpoint, base, screen, options = {}) {
  // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-new-session
  const { cdp, MountCdpSession } = await loadRunner();
  const timeoutMs = options.timeoutMs ?? RENDER_TIMEOUT_MS;
  const started = Date.now();
  /** @type {{ route: string, address: string | undefined, rendered: boolean, failureTextShown: boolean, pageErrors: string[], consoleErrors: string[], failedRequests: string[], elapsedMs: number }} */
  const record = { route: screen.route, address: undefined, rendered: false, failureTextShown: false, pageErrors: [], consoleErrors: [], failedRequests: [], elapsedMs: 0 };
  const session = new MountCdpSession(await cdp.newTarget(endpoint));
  // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-new-session
  try {
    // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-open-route
    await session.connect();
    await session.send('Page.addScriptToEvaluateOnNewDocument', { source: ERROR_COLLECTOR });
    await session.send('Network.enable');
    await session.navigate(`${base}${screen.route.slice(1)}`);
    // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-open-route
    // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-probe-once
    for (;;) {
      const probe = await session.evaluate(SCREEN_PROBE);
      if (probe.error !== undefined) {
        record.pageErrors.push(`the check's probe failed: ${probe.error}`);
        break;
      }
      const value = /** @type {{ mounted: boolean, failureText: boolean, pageErrors: string[] }} */ (probe.value ?? {});
      record.pageErrors.push(...(value.pageErrors ?? []));
    // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-probe-once
      // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-if-failure-text
      if (value.failureText) {
        record.failureTextShown = true;
        break;
      }
      // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-if-failure-text
      // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-if-rendered
      if (value.mounted) {
        record.rendered = true;
        break;
      }
      // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-if-rendered
      // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-if-timed-out
      if (Date.now() - started >= timeoutMs) break;
      await new Promise((resolve) => setTimeout(resolve, PROBE_INTERVAL_MS));
    }
    // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-if-timed-out
    // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-collect-signals
    const final = await session.evaluate('({ address: location.href, pageErrors: window.__mountCheck ? window.__mountCheck.pageErrors : [] })');
    if (final.error !== undefined) record.pageErrors.push(`the check's final read failed: ${final.error}`);
    else {
      const value = /** @type {{ address: string, pageErrors: string[] }} */ (final.value ?? {});
      record.address = value.address;
      record.pageErrors.push(...(value.pageErrors ?? []));
    }
    // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-collect-signals
  // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-record-failure
  } catch (error) {
    record.pageErrors.push(`the check failed: ${errorText(error)}`);
  // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-record-failure
  // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-finalize-record
  } finally {
    record.pageErrors = unique(record.pageErrors);
    record.failedRequests = unique(session.failedRequests);
    record.consoleErrors = session.consoleLines.filter((line) => /^error: |^log\.error: /.test(line));
    record.elapsedMs = Date.now() - started;
    session.close();
  }
  // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-finalize-record
  // @cpt-begin:cpt-site-algo-production-build-layout-check-route:p2:inst-return-record
  return record;
  // @cpt-end:cpt-site-algo-production-build-layout-check-route:p2:inst-return-record
}

/**
 * The base address of the checked site: the given one, or site/dist served by the repository's own server on a free local port (the server is returned with it, so the caller closes it).
 * @param {string | undefined} baseArg
 * @returns {Promise<{ base: string, close: () => void }>}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-open-base:p2
async function openBase(baseArg) {
  // @cpt-begin:cpt-site-algo-production-build-layout-open-base:p2:inst-if-base-given
  if (baseArg !== undefined) {
    return { base: baseArg.endsWith('/') ? baseArg : `${baseArg}/`, close: () => {} };
  }
  // @cpt-end:cpt-site-algo-production-build-layout-open-base:p2:inst-if-base-given
  // @cpt-begin:cpt-site-algo-production-build-layout-open-base:p2:inst-if-missing-build
  const missing = missingBuild(DIST);
  if (missing) throw new Error(missing);
  // @cpt-end:cpt-site-algo-production-build-layout-open-base:p2:inst-if-missing-build
  // @cpt-begin:cpt-site-algo-production-build-layout-open-base:p2:inst-serve-dist
  const server = createServer(DIST);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(undefined);
    });
  });
  // @cpt-end:cpt-site-algo-production-build-layout-open-base:p2:inst-serve-dist
  // @cpt-begin:cpt-site-algo-production-build-layout-open-base:p2:inst-return-base
  const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
  const opened = { base: `http://127.0.0.1:${port}/`, close: () => server.close() };
  return opened;
  // @cpt-end:cpt-site-algo-production-build-layout-open-base:p2:inst-return-base
}

/**
 * Whether a fresh page target answers a command: the probe the browser launch is held to before the check starts, so an environment whose renderer sandbox is unavailable (a hardened CI or agent sandbox: the target crashes on attach) falls back to a browser without its own sandbox instead of failing every route with a closed WebSocket.
 * @param {string} endpoint - the browser's DevTools HTTP endpoint
 * @returns {Promise<boolean>}
 */
async function targetAnswers(endpoint) {
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-new-target
  const { cdp } = await loadRunner();
  const session = new cdp.CdpSession(await cdp.newTarget(endpoint), { commandTimeoutMs: 5_000 });
  try {
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-new-target
    // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-probe-target
    await session.connect();
    await session.send('Runtime.enable');
    return true;
    // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-probe-target
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-target-crashes
  } catch {
    return false;
  } finally {
    session.close();
  }
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-target-crashes
}

/**
 * The runner's launch with extra Chrome flags: the same spawn, the same throwaway profile and the same endpoint announcement as `launchChrome`, which takes no extra arguments. The fallback of `launchBrowser` passes `--no-sandbox` for an environment that cannot give Chrome its renderer sandbox.
 * @param {string} execPath - the Chrome executable
 * @param {string[]} extraArgs - flags appended after the runner's own
 * @returns {Promise<{ endpoint: string, stop: () => void }>}
 */
function launchChromeWithArgs(execPath, extraArgs) {
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-new-profile
  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'mount-check-chrome-'));
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-new-profile
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-spawn-chrome
  const child = spawn(
    execPath,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      ...extraArgs,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-spawn-chrome
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-stop-chrome
  const stop = () => {
    try {
      child.kill();
    } catch {
      /* already gone */
    }
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-stop-chrome
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-remove-profile
    try {
      rmSync(profileDir, { recursive: true, force: true });
    } catch {
      /* best effort */
    }
  };
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-remove-profile
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-no-endpoint
  return new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => {
      stop();
      reject(new Error(`Chrome did not announce a DevTools endpoint within 20s:\n${stderr}`));
    }, 20_000);
    timer.unref?.();
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-no-endpoint
    // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-read-endpoint
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
      const match = stderr.match(/DevTools listening on ws:\/\/([^:\s]+):(\d+)\//);
      if (match) {
        clearTimeout(timer);
        resolve({ endpoint: `http://${match[1]}:${match[2]}`, stop });
      }
    });
    // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-read-endpoint
    // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-spawn-error
    child.on('error', (error) => {
      clearTimeout(timer);
      stop();
      reject(new Error(`failed to launch Chrome at ${execPath}: ${error.message}`));
    });
    // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-spawn-error
    // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-early-exit
    child.on('exit', (code) => {
      clearTimeout(timer);
      stop();
      reject(new Error(`Chrome exited before announcing DevTools (code ${code}):\n${stderr}`));
    });
  });
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-early-exit
}

/**
 * The browser the check runs in: headless Chrome found and launched the way the design-verify runner launches it. When a page target of that browser cannot answer a command, which a hardened environment's renderer sandbox causes, the check relaunches it once with `--no-sandbox` and says so.
 * @returns {Promise<{ endpoint: string, stop: () => void }>}
 */
// @cpt-algo:cpt-site-algo-production-build-layout-launch-chrome:p2
async function launchBrowser() {
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-find-chrome
  const { chrome } = await loadRunner();
  const execPath = chrome.findChrome();
  const running = await chrome.launchChrome(execPath);
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-find-chrome
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-target-answers
  if (await targetAnswers(running.endpoint)) return running;
  running.stop();
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-if-target-answers
  // @cpt-begin:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-relaunch-unsandboxed
  console.log('mount-check: a page target of the browser crashes on attach; relaunching Chrome without its own sandbox');
  return launchChromeWithArgs(execPath, ['--no-sandbox']);
  // @cpt-end:cpt-site-algo-production-build-layout-launch-chrome:p2:inst-relaunch-unsandboxed
}

/**
 * Checks every screen of the built site and returns its records.
 * @param {{ base?: string, timeoutMs?: number }} [options]
 * @returns {Promise<{ records: object[], failed: number }>}
 */
// @cpt-dod:cpt-site-dod-production-build-layout-screen-mounts:p2
export async function mountCheck(options = {}) {
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-list-routes
  const aggregate = JSON.parse(fs.readFileSync(AGGREGATE_FILE, 'utf8'));
  const domain = JSON.parse(fs.readFileSync(SCREEN_DOMAIN_FILE, 'utf8'));
  const screens = screenRoutesFromAggregate(aggregate, domain);
  if (screens.length === 0) throw new Error('mount-check: the build registers no screen; run npm run build first');
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-list-routes
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-open-base
  const { base, close } = await openBase(options.base);
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-open-base
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-launch-browser
  const browser = launchBrowser();
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-launch-browser
  try {
    const { endpoint, stop } = await browser;
    try {
      // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-check-route
      const records = [];
      let failed = 0;
      for (const screen of screens) {
        const record = await checkRoute(endpoint, base, screen, { timeoutMs: options.timeoutMs });
      // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-check-route
        // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-decide-route
        const verdict = routeVerdict(record);
        if (!verdict.ok) failed += 1;
        // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-decide-route
        // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-report-route
        console.log(`${verdict.ok ? 'ok  ' : 'fail'} ${screen.route}${verdict.ok ? '' : `: ${verdict.reasons.join('; ')}`}`);
        records.push({ ...record, ok: verdict.ok, reasons: verdict.reasons });
        // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-report-route
      }
      // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-return-records
      return { records, failed };
      // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-return-records
    // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-stop-browser
    } finally {
      stop();
    }
    // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-stop-browser
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-close-server
  } finally {
    close();
  }
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-close-server
}

/** @returns {Promise<void>} */
// @cpt-flow:cpt-site-flow-production-build-layout-screen-mounts:p2
async function main() {
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-read-args
  const argv = process.argv.slice(2);
  const baseArg = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : undefined;
  const jsonArg = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : undefined;
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-read-args
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-if-base-arg
  if (argv.includes('--base') && baseArg === undefined) {
    console.error('usage: node scripts/mount-check.mjs [--base <url>] [--json <file>]');
    process.exitCode = 2;
    return;
  }
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-if-base-arg
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-run-check
  const { records, failed } = await mountCheck({ base: baseArg });
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-run-check
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-write-json
  if (jsonArg !== undefined) fs.writeFileSync(jsonArg, `${JSON.stringify(records, null, 2)}\n`);
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-write-json
  // @cpt-begin:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-print-exit
  console.log(`mount-check: ${records.length - failed}/${records.length} screen(s) mount`);
  if (failed > 0) process.exitCode = 1;
  // @cpt-end:cpt-site-flow-production-build-layout-screen-mounts:p2:inst-print-exit
}

if (isEntryPoint(import.meta.url)) {
  main().catch((error) => {
    console.error(`mount-check: ${errorText(error)}`);
    process.exitCode = 1;
  });
}

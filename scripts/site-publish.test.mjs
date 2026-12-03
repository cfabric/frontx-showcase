import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildScriptSteps, composedScreens, devHostPort, devHostRefusal, devRunEnv, devRunRefusal, devSpawn, loadPublishing, publishingChoices, publishingEnv, resolvePublishing, runSiteBuild, runSiteDev, siteBuildSteps, unlistedFindings, withoutCode } from './site-publish.mjs';

const SCREEN = 'gts.frontx.mfes.ext.domain.v1~frontx.screensets.layout.screen.v1';
const ext = (name) => `ext.${name}`;

let site;

function write(file, content) {
  mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
  writeFileSync(path.join(site, file), typeof content === 'string' ? content : JSON.stringify(content));
}

/** A composed package with screen extensions of the given tokens. */
function screenPackage(name, tokens, extra = {}, routes = {}) {
  write(`src-app/mfe_packages/${name}/mfe.json`, { ...extra, extensions: tokens.map((token) => ({ id: ext(token), domain: SCREEN, route: `/${token}`, ...(routes[token] ? { seo: { routes: routes[token] } } : {}) })) });
}

beforeEach(() => {
  site = mkdtempSync(path.join(tmpdir(), 'site-publish-'));
  write('src/gts/instances/domains/screen.v1.json', { id: SCREEN, route: 'screen' });
  screenPackage('home-mfe', ['home']);
  screenPackage('kit-mfe', ['kit']);
  screenPackage('demo-mfe', ['demo-a', 'demo-b'], {}, { 'demo-b': { '/week': { title: 'Week' }, '/$id': { title: 'One' } } });
  screenPackage('example-mfe', ['example'], { templateExample: true });
  write('src-app/mfe_packages/shared/site/x.json', {});
});

afterEach(() => {
  rmSync(site, { recursive: true, force: true });
});

describe('publishingChoices and resolvePublishing', () => {
  it('lists everything when the config has no lists', () => {
    expect(publishingChoices({})).toEqual({ unlisted: [], hiddenEntries: [] });
    expect(resolvePublishing({ homeScreen: 'home' }, composedScreens(site).screens)).toEqual({ unlisted: [], hiddenEntries: [], hiddenScreens: [] });
  });

  it('resolves unlisted tokens to their extension ids, reading screens with the scanner rules', () => {
    const { domainKey, screens } = composedScreens(site);
    expect(domainKey).toBe('screen');
    expect(screens.map((screen) => [screen.token, screen.routes])).toEqual([['demo-a', []], ['demo-b', ['/week', '/$id']], ['home', []], ['kit', []]]);
    expect(resolvePublishing({ homeScreen: 'home', unlistedScreens: ['kit', 'demo-b'], hiddenEntries: ['teams'] }, screens)).toEqual({ unlisted: ['kit', 'demo-b'], hiddenEntries: ['teams'], hiddenScreens: [ext('demo-b'), ext('kit')] });
  });

  it('refuses a list of the wrong shape, an unknown token, the home screen, a footer screen and the former key', () => {
    const { screens } = composedScreens(site);
    expect(() => publishingChoices({ unlistedScreens: 'kit' })).toThrow('unlistedScreens must be a list of non-empty strings');
    expect(() => resolvePublishing({ homeScreen: 'home', unlistedScreens: ['nope'] }, screens)).toThrow('names nope, which no composed screen declares');
    expect(() => resolvePublishing({ homeScreen: 'home', unlistedScreens: ['home'] }, screens)).toThrow('names the home screen home');
    expect(() => resolvePublishing({ homeScreen: 'home', unlistedScreens: ['kit'], footerScreens: ['kit'] }, screens)).toThrow('footerScreens links kit');
    expect(() => publishingChoices({ unpublishedScreens: ['kit'] })).toThrow('unpublishedScreens is now unlistedScreens');
  });

  it('carries the choices to the screens as JSON arrays in the build variables', () => {
    expect(publishingEnv({ hiddenScreens: [ext('kit')], hiddenEntries: [] })).toEqual({ VITE_SITE_HIDDEN_SCREENS: '["ext.kit"]', VITE_SITE_HIDDEN_ENTRIES: '[]' });
  });

  it("reaches the shell's header: the build variables it writes are the ones the header's site choices read", async () => {
    for (const [name, value] of Object.entries(publishingEnv({ hiddenScreens: [ext('kit'), ext('demo-a')], hiddenEntries: [] }))) vi.stubEnv(name, value);
    vi.resetModules();
    try {
      // Imported by path, as verify-ui reads the composed site-meta: the shell's module is the site's to type-check, not the repository's.
      const { UNLISTED_SCREENS } = await import(path.join(import.meta.dirname, '..', 'site', 'src-app', 'app', 'layout', 'site.ts'));
      expect(UNLISTED_SCREENS).toEqual([ext('kit'), ext('demo-a')]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('unlistedFindings', () => {
  const publishing = { unlisted: ['kit', 'demo-a', 'demo-b'], hiddenEntries: [], hiddenScreens: [ext('demo-a'), ext('demo-b'), ext('kit')] };
  const outline = (entries) => ({ screen: 'home', strings: 'x', pages: [{ route: '/', title: 't', lead: 'l', entries }] });
  const page = (address, indexable, route) => ({ address, indexable, ...(route ? { route } : {}) });
  /** The page map template-site-meta inlines: every screen with its pages, the unlisted ones none of them indexable. */
  const pageMap = (screens = {}) => ({
    screens: {
      home: { pages: { '/': page('/?screen=home', true) }, patterns: [] },
      kit: { pages: { '/': page('/?screen=kit', false) }, patterns: [] },
      'demo-a': { pages: { '/': page('/?screen=demo-a', false) }, patterns: [] },
      'demo-b': { pages: { '/': page('/?screen=demo-b', false), '/week': page('/?screen=demo-b;route=week', false) }, patterns: [page('/?screen=demo-b;route=$id', false, '/$id')] },
      ...screens,
    },
  });
  const documentWith = (map, body = '') => `<head><link rel="canonical" href="https://site.example/?screen=home" /><script type="application/json" id="site-meta-map">${JSON.stringify(map)}</script></head><body>${body}</body>`;
  const PACKAGE = { home: 'home-mfe', kit: 'kit-mfe', 'demo-a': 'demo-mfe', 'demo-b': 'demo-mfe' };
  /** The files an entry loads: its first synchronous script and its stylesheets, under its package's assets/. */
  const exposeAssets = (token) => ({ js: { sync: [`assets/lifecycle-${token}.js`] }, css: { sync: [`assets/lifecycle-${token}.css`], async: [`assets/lazy-${token}.css`] } });
  /** The aggregate the site build lays out: one config per package, its manifest's publicPath the remote folder, each entry naming that manifest by id and listing the files it loads. */
  const registrations = (tokens) =>
    [...new Set(tokens.map((token) => PACKAGE[token]))].map((name) => ({
      manifest: { id: `m.${name}`, metaData: { publicPath: `mfe/${name}/`, sharedBase: './shared/' }, units: [], lists: {} },
      entries: tokens.filter((token) => PACKAGE[token] === name).map((token) => ({ id: `${ext(token)}.entry`, manifest: `m.${name}`, exposedModule: './lifecycle', exposeAssets: exposeAssets(token) })),
      extensions: tokens.filter((token) => PACKAGE[token] === name).map((token) => ({ id: ext(token), entry: `${ext(token)}.entry` })),
    }));
  /** Writes every file the entries of the tokens load. */
  const laidOut = (tokens) => {
    for (const token of tokens) for (const file of Object.values(exposeAssets(token)).flatMap((kind) => Object.values(kind).flat())) write(`dist/mfe/${PACKAGE[token]}/${file}`, '/* built */');
  };
  const clean = () => {
    write('dist/index.html', documentWith(pageMap()));
    write('dist/sitemap.xml', '<loc>https://site.example/?screen=home</loc>');
    write('dist/home/index.md', '- [Home](https://site.example/?screen=home)\n\n```json\n{ "id": "ext.kit", "route": "/?screen=kit" }\n```\n');
    write('dist/generated-mfe-manifests.json', registrations(['home', 'kit', 'demo-a', 'demo-b']));
    laidOut(['home', 'kit', 'demo-a', 'demo-b']);
    write('dist/mfe/home-mfe/assets/chunk.js', `"${ext('kit')}"`);
    write('src-app/mfe_packages/home-mfe/src/content/outline.json', outline([{ type: 'card-tiles', items: [{ title: 'Kit', href: { extension: ext('kit') } }, { title: 'Docs', href: { url: 'https://docs.example/' } }] }]));
    write('src-app/mfe_packages/home-mfe/src/i18n/en.json', { title: 'Home', note: 'see ?screen=kitchen, another screen' });
    // A demo's own navigation between two unlisted screens leads to no listed page.
    write('src-app/mfe_packages/demo-mfe/src/nav.tsx', 'export const next = "?screen=demo-b";');
  };
  const findings = () => unlistedFindings(site, composedScreens(site), publishing);

  it('finds nothing in a build that lays out, registers and keeps noindex every unlisted screen, with a link the page prunes, a remote bundle, the page map and a link between two unlisted screens aside', () => {
    clean();
    expect(findings()).toEqual([]);
  });

  it('turns red on a planted address in content, in a twin, in the document outside its page map and in the sitemap, and on an id in the page manifest', () => {
    clean();
    write('src-app/mfe_packages/home-mfe/src/i18n/en.json', { title: 'Home', note: 'Open [the kit](?screen=kit;route=components/button).' });
    write('dist/home/index.md', '- [Kit](https://site.example/?screen=kit)');
    write('dist/index.html', documentWith(pageMap(), '<a href="./?screen=demo-a">Demo</a>'));
    write('dist/sitemap.xml', '<loc>https://site.example/?screen=demo-b</loc>');
    write('dist/seo-manifest.json', { pages: { 'https://site.example/?screen=home': { screen: 'home', note: ext('kit') } } });
    expect(findings()).toEqual([
      'dist/home/index.md links the unlisted screen kit (screen=kit)',
      'dist/index.html links the unlisted screen demo-a (screen=demo-a)',
      `dist/seo-manifest.json names the unlisted screen ${ext('kit')}`,
      'dist/sitemap.xml links the unlisted screen demo-b (screen=demo-b)',
      'home-mfe/src/i18n/en.json links the unlisted screen kit (screen=kit)',
    ]);
  });

  it('turns red on an unlisted screen whose entry script is missing, its folder and its remoteEntry.js still there, or that is not registered, and on a page map that lets one of its pages be indexed or has none of them', () => {
    clean();
    rmSync(path.join(site, 'dist/mfe/kit-mfe/assets/lifecycle-kit.js'));
    // The handler never loads remoteEntry.js, so its presence does not stand in for the entry script.
    write('dist/mfe/kit-mfe/remoteEntry.js', 'export {};');
    write('dist/generated-mfe-manifests.json', registrations(['home', 'kit', 'demo-b']));
    const screens = Object.entries(pageMap({ 'demo-b': { pages: { '/': page('/?screen=demo-b', false), '/week': page('/?screen=demo-b;route=week', true) }, patterns: [page('/?screen=demo-b;route=$id', false, '/$id')] } }).screens).filter(([token]) => token !== 'kit');
    write('dist/index.html', documentWith({ screens: Object.fromEntries(screens) }));
    expect(findings()).toEqual([
      `dist/generated-mfe-manifests.json does not register the unlisted screen ${ext('demo-a')}, so its pages would not open`,
      'dist/mfe/kit-mfe/assets/lifecycle-kit.js is missing, so the unlisted screen kit would not open',
      'dist/index.html: the page map lets /?screen=demo-b;route=week of the unlisted screen demo-b be indexed; its robots meta needs noindex',
      "dist/index.html: the page map has no pages of the unlisted screen kit, so they would take the site's head instead of their own",
    ]);
  });

  it('turns red on a missing stylesheet of an unlisted screen, on an entry with no script to load and on a file outside mfe/', () => {
    clean();
    rmSync(path.join(site, 'dist/mfe/demo-mfe/assets/lazy-demo-b.css'));
    const configs = registrations(['home', 'kit', 'demo-a', 'demo-b']).map((config) => ({
      ...config,
      entries: config.entries.map((entry) => (entry.id === `${ext('kit')}.entry` ? { ...entry, exposeAssets: { js: { sync: [] }, css: { sync: [], async: [] } } } : entry.id === `${ext('demo-a')}.entry` ? { ...entry, exposeAssets: { ...entry.exposeAssets, css: { sync: ['../../assets/host.css'], async: [] } } } : entry)),
    }));
    write('dist/generated-mfe-manifests.json', configs);
    expect(findings()).toEqual([
      `dist/generated-mfe-manifests.json gives the unlisted screen ${ext('demo-a')} the file assets/host.css, which is not under mfe/, so its pages would not open`,
      'dist/mfe/demo-mfe/assets/lazy-demo-b.css is missing, so the unlisted screen demo-b would not open',
      `dist/generated-mfe-manifests.json gives the unlisted screen ${ext('kit')} no script to load (a publicPath and exposeAssets.js.sync), so its pages would not open`,
    ]);
  });

  it('reads an entry that carries its manifest inline, the shape before the manifest was named by id', () => {
    clean();
    const configs = registrations(['home', 'kit', 'demo-a', 'demo-b']).map((config) => ({ ...config, entries: config.entries.map((entry) => ({ ...entry, manifest: structuredClone(config.manifest) })) }));
    write('dist/generated-mfe-manifests.json', configs);
    expect(findings()).toEqual([]);
    rmSync(path.join(site, 'dist/mfe/kit-mfe/assets/lifecycle-kit.css'));
    expect(findings()).toEqual(['dist/mfe/kit-mfe/assets/lifecycle-kit.css is missing, so the unlisted screen kit would not open']);
  });

  it('turns red on an unlisted screen whose entry declaration is gone while its extension stays registered', () => {
    clean();
    const configs = registrations(['home', 'kit', 'demo-a', 'demo-b']).map((config) => ({ ...config, entries: config.entries.filter((entry) => entry.id !== `${ext('kit')}.entry`) }));
    write('dist/generated-mfe-manifests.json', configs);
    expect(findings()).toEqual([`dist/generated-mfe-manifests.json declares no entry ${ext('kit')}.entry for the unlisted screen ${ext('kit')}, so its pages would not open`]);
  });

  it('turns red on a twin left in the folder of an unlisted screen', () => {
    clean();
    write('dist/kit/index.md', '# Kit\n');
    write('dist/demo-b/week/agent-task.md', '# Task\n');
    expect(findings()).toEqual(['dist/demo-b/week/agent-task.md is a twin of the unlisted screen demo-b, which publishes none', 'dist/kit/index.md is a twin of the unlisted screen kit, which publishes none']);
  });

  it('turns red on a page map that leaves out an inner route or a pattern route an unlisted screen declares', () => {
    clean();
    write('dist/index.html', documentWith(pageMap({ 'demo-b': { pages: { '/': page('/?screen=demo-b', false) }, patterns: [] } })));
    expect(findings()).toEqual([
      "dist/index.html: the page map has no page /week of the unlisted screen demo-b, so it would take the site's head instead of its own",
      "dist/index.html: the page map has no page /$id of the unlisted screen demo-b, so it would take the site's head instead of its own",
    ]);
  });

  it('turns red on a link between two stray backticks on other lines, and on a code fence that never closes', () => {
    clean();
    write('dist/home/index.md', 'A ` b\n[link](https://site.example/?screen=kit)\nC ` d\n');
    write('src-app/mfe_packages/home-mfe/src/i18n/en.json', '{\n  "a": "```md",\n  "b": "[link](?screen=demo-a)"\n}\n');
    write('dist/docs/index.md', 'Text\n\n```md\n[link](https://site.example/?screen=home)\n');
    expect(findings()).toEqual([
      'dist/docs/index.md: a code fence opened on line 3 never closes; the check cannot tell its code from its links',
      'dist/home/index.md links the unlisted screen kit (screen=kit)',
      'home-mfe/src/i18n/en.json links the unlisted screen demo-a (screen=demo-a)',
    ]);
  });

  it('turns red on a link between two backticks of one line in the document and the sitemap, where a backtick opens no code, and still takes such a span for code in a twin', () => {
    clean();
    write('dist/index.html', documentWith(pageMap(), '<script>const a = `x</script><a href="./?screen=kit">Kit</a><script>y`;</script>'));
    write('dist/sitemap.xml', '<!-- ` --><loc>https://site.example/?screen=demo-b</loc><!-- ` -->');
    write('dist/home/index.md', 'The address `?screen=demo-a` opens the demo.');
    expect(findings()).toEqual(['dist/index.html links the unlisted screen kit (screen=kit)', 'dist/sitemap.xml links the unlisted screen demo-b (screen=demo-b)']);
  });

  it("turns red on a literal address in the shell's sources and the shared content, and leaves their tests aside", () => {
    clean();
    write('src-app/app/layout/Header.tsx', 'export const kit = "/?screen=kit";');
    write('src-app/app/layout/Header.test.tsx', 'expect(href).toBe("/?screen=kit");');
    write('src-app/mfe_packages/shared/site/content/links.ts', "export const demo = '?screen=demo-b;route=/';");
    expect(findings()).toEqual([
      'src-app/app/layout/Header.tsx links the unlisted screen kit (screen=kit)',
      'src-app/mfe_packages/shared/site/content/links.ts links the unlisted screen demo-b (screen=demo-b)',
    ]);
  });

  it("turns red on a literal address in a listed screen's code, and leaves its tests aside", () => {
    clean();
    write('src-app/mfe_packages/home-mfe/src/comp.tsx', 'export const href = "?screen=kit";');
    write('src-app/mfe_packages/home-mfe/src/comp.test.tsx', 'expect(href).toBe("?screen=kit");');
    expect(findings()).toEqual(['home-mfe/src/comp.tsx links the unlisted screen kit (screen=kit)']);
  });

  it('turns red on an outline link the pruning cannot take out', () => {
    clean();
    write('src-app/mfe_packages/home-mfe/src/content/outline.json', outline([{ type: 'custom', target: { extension: ext('kit') } }]));
    expect(findings()).toEqual([`home-mfe/src/content/outline.json still links the unlisted screen ${ext('kit')} after pruning; the page would show the link`]);
  });
});

describe('withoutCode', () => {
  it('drops fenced blocks and inline code, where an address is quoted text, and keeps links', () => {
    const text = 'See [it](https://x/?screen=kit).\n\n```md\nOpen /?screen=kit\n```\n\nMeasure on `/?screen=kit;route=a` and ``a `b` c``.';
    expect(withoutCode(text)).toBe('See [it](https://x/?screen=kit).\n\n\n\nMeasure on  and .');
  });

  it('strips a code span only within one line and a fence only up to its matching close, and throws on a fence that never closes', () => {
    expect(withoutCode('A ` b\n[link](https://x/?screen=kit)\nC ` d')).toBe('A ` b\n[link](https://x/?screen=kit)\nC ` d');
    expect(withoutCode('````md\n```\n?screen=kit\n````\nafter')).toBe('\nafter');
    expect(() => withoutCode('text\n```md\n?screen=kit\n')).toThrow('a code fence opened on line 2 never closes');
  });
});

describe('the site build', () => {
  /** A site folder with a vite package whose bin is `bin/vite.js`. */
  function viteSite() {
    write('package.json', '{}');
    write('node_modules/vite/package.json', { name: 'vite', bin: { vite: 'bin/vite.js' } });
    return site;
  }
  const realSite = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');

  it("reads the steps from the site's build script, in its order, and refuses a step it cannot run directly", () => {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    viteSite();
    write('package.json', { scripts: { build: 'npm run build:packages && node scripts/a.ts --flag && vite build --mode x' } });
    expect(siteBuildSteps(site)).toEqual([
      { command: npm, args: ['run', 'build:packages'] },
      { command: process.execPath, args: ['scripts/a.ts', '--flag'] },
      { command: process.execPath, args: [path.join(realpathSync(site), 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--mode', 'x'] },
    ]);
    write('package.json', { scripts: { build: 'node scripts/a.ts && tsc -b' } });
    expect(() => siteBuildSteps(site)).toThrow("the site's build script has a step site-publish cannot run directly: tsc -b");
    write('package.json', { scripts: { build: 'node -e "x" && vite build' } });
    expect(() => siteBuildSteps(site)).toThrow('cannot run directly: node -e "x"');
  });

  it('refuses a line break, which would merge two steps, and names an empty step', () => {
    const vite = () => 'vite.js';
    expect(() => buildScriptSteps('node a.mjs\nnode b.mjs', vite)).toThrow('cannot run directly: node a.mjs\nnode b.mjs');
    expect(() => buildScriptSteps('node a.mjs\r\nnode b.mjs', vite)).toThrow('cannot run directly: node a.mjs');
    expect(() => buildScriptSteps('node a.mjs && && vite build', vite)).toThrow('cannot run directly: (an empty step)');
    expect(() => buildScriptSteps('node a.mjs &&', vite)).toThrow('cannot run directly: (an empty step)');
  });

  it('refuses a comment, an escape, a glob, braces, a home directory and a non-ASCII character, which a shell could read differently', () => {
    const vite = () => 'vite.js';
    expect(() => buildScriptSteps('node a.mjs # note && vite build', vite)).toThrow('cannot run directly: node a.mjs # note');
    for (const step of ['node a\\ b.mjs', 'node scripts/*.mjs', 'node a?.mjs', 'node ~/a.mjs', 'node scripts/[ab].mjs', 'node {a,b}.mjs', 'node aé.mjs', 'node a.mjs\u00a0x']) {
      expect(() => buildScriptSteps(`${step} && vite build`, vite)).toThrow(`cannot run directly: ${step}`);
    }
  });

  it('runs a script npm would run through tsx or node on this Node binary, with its pre and post scripts in order, and leaves any other npm script to npm', () => {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const tools = { scripts: { prebuild: 'npm run packages', build: 'npx tsx scripts/b.ts --x', postbuild: 'node scripts/after.mjs', man: 'tsx scripts/m.ts', chain: 'node a.mjs && node b.mjs', quoted: 'node -e "x"', flag: 'npx tsx --watch a.ts', other: 'tsc -b' }, tsxLoader: () => 'TSX' };
    expect(buildScriptSteps('npm run build && npm run man && npm run chain && npm run quoted && npm run flag && npm run other && npm run man -- --y && npx tsx c.ts', () => 'VITE_CLI', tools)).toEqual([
      { command: npm, args: ['run', 'prebuild'] },
      { command: process.execPath, args: ['--import', 'TSX', 'scripts/b.ts', '--x'] },
      { command: process.execPath, args: ['scripts/after.mjs'] },
      { command: process.execPath, args: ['--import', 'TSX', 'scripts/m.ts'] },
      { command: npm, args: ['run', 'chain'] },
      { command: npm, args: ['run', 'quoted'] },
      { command: npm, args: ['run', 'flag'] },
      { command: npm, args: ['run', 'other'] },
      { command: npm, args: ['run', 'man', '--', '--y'] },
      { command: process.execPath, args: ['--import', 'TSX', 'c.ts'] },
    ]);
    expect(buildScriptSteps('npm run missing', () => 'VITE_CLI', tools)).toEqual([{ command: npm, args: ['run', 'missing'] }]);
  });

  it("parses the real site's build script, without an installed site", () => {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const { scripts } = JSON.parse(readFileSync(path.join(realSite, 'package.json'), 'utf8'));
    expect(buildScriptSteps(scripts.build, () => 'VITE_CLI', { scripts, tsxLoader: () => 'TSX' })).toEqual([
      { command: npm, args: ['run', 'prebuild:mfes'] },
      // The site runs its own build pool with node directly; the steps the shell template ships run through tsx.
      { command: process.execPath, args: ['scripts/build-mfes.ts'] },
      { command: process.execPath, args: ['--import', 'TSX', 'scripts/generate-mfe-manifests.ts'] },
      { command: process.execPath, args: ['VITE_CLI', 'build'] },
      { command: process.execPath, args: ['--import', 'TSX', 'scripts/layout-dist.ts'] },
    ]);
  });

  describe('run for real', () => {
    /** A site whose steps append their name, the build env and the first PATH entry to a marker file; `fail` makes that step exit with 3. */
    function markerSite(fail) {
      const marker = path.join(site, 'marker.txt');
      const step = (name) => `import fs from 'node:fs';\nfs.appendFileSync(${JSON.stringify(marker)}, ${JSON.stringify(name)} + ' ' + process.env.VITE_SITE_HIDDEN_SCREENS + ' ' + process.env.PATH.split(${JSON.stringify(path.delimiter)})[0] + ' ' + process.cwd() + '\\n');\n${name === fail ? 'process.exit(3);\n' : ''}`;
      // Two steps, so npm runs it, as it runs the workspace packages.
      write('package.json', { scripts: { 'build:packages': 'node scripts/packages.mjs && node scripts/done.mjs', build: 'npm run build:packages && node scripts/mfes.ts && node scripts/manifests.ts && vite build' } });
      write('scripts/packages.mjs', step('packages'));
      write('scripts/done.mjs', '');
      write('scripts/mfes.ts', step('mfes'));
      write('scripts/manifests.ts', step('manifests'));
      write('node_modules/vite/package.json', { name: 'vite', bin: { vite: 'bin/vite.mjs' } });
      write('node_modules/vite/bin/vite.mjs', step('vite'));
      return () => readFileSync(marker, 'utf8').trim().split('\n');
    }
    const env = () => ({ PATH: process.env.PATH, HOME: process.env.HOME, VITE_SITE_HIDDEN_SCREENS: '["kit"]' });

    it('runs every step in order in the site folder, with the build env and the site bins first on PATH', () => {
      const ran = markerSite();
      expect(runSiteBuild(site, env())).toBe(0);
      const bin = path.join(site, 'node_modules', '.bin');
      const cwd = realpathSync(site);
      const [packages, ...direct] = ran();
      // npm puts its own resolved .bin first for the script it runs; the direct node steps see the PATH runSiteBuild gives them.
      expect(packages).toMatch(/^packages \["kit"\] \S+ /);
      expect(packages.endsWith(` ${cwd}`)).toBe(true);
      expect(direct).toEqual(['mfes', 'manifests', 'vite'].map((name) => `${name} ["kit"] ${bin} ${cwd}`));
    });

    it('runs an npm script that runs tsx as a direct child with the loader the site installs, after its pre script', () => {
      const ran = markerSite();
      write('node_modules/tsx/package.json', { name: 'tsx', exports: { '.': './loader.mjs' } });
      write('node_modules/tsx/loader.mjs', `import fs from 'node:fs';\nfs.appendFileSync(${JSON.stringify(path.join(site, 'marker.txt'))}, 'loader\\n');\n`);
      write('package.json', { scripts: { 'build:packages': 'node scripts/packages.mjs && node scripts/done.mjs', 'prebuild:mfes': 'npm run build:packages', 'build:mfes': 'npx tsx scripts/mfes.ts', build: 'npm run build:mfes && vite build' } });
      expect(runSiteBuild(site, env())).toBe(0);
      const bin = path.join(site, 'node_modules', '.bin');
      const cwd = realpathSync(site);
      const [packages, ...direct] = ran();
      expect(packages).toMatch(/^packages \["kit"\] \S+ /);
      expect(direct).toEqual(['loader', `mfes ["kit"] ${bin} ${cwd}`, `vite ["kit"] ${bin} ${cwd}`]);
    });

    it("stops at the first failing step with its exit code, as the script's && chain does", () => {
      const ran = markerSite('manifests');
      expect(runSiteBuild(site, env())).toBe(3);
      expect(ran().map((line) => line.split(' ')[0])).toEqual(['packages', 'mfes', 'manifests']);
    });

    it.skipIf(process.platform === 'win32')('fails with 1 on a step a signal ended, naming the signal', () => {
      const ran = markerSite();
      write('scripts/manifests.ts', "process.kill(process.pid, 'SIGKILL');\n");
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        expect(runSiteBuild(site, env())).toBe(1);
        expect(error).toHaveBeenCalledWith(`site-publish: ${process.execPath} scripts/manifests.ts was stopped by SIGKILL`);
      } finally {
        error.mockRestore();
      }
      expect(ran().map((line) => line.split(' ')[0])).toEqual(['packages', 'mfes']);
    });

    it('fails with 1 on a step that could not start', () => {
      markerSite();
      // Without a PATH npm cannot be found, so the first step never starts.
      expect(runSiteBuild(site, {})).toBe(1);
    });
  });
});

describe('root commands that build or start the site from source', () => {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rootScripts = () => JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts;
  /** A step that starts the site's development run or build from its own folder, around this script: the site's `dev`, `dev:all`, `build`, `build:mfes` or `build:clean` through `--prefix site`, `-C site` or `cd site`, or Vite itself. */
  const BYPASS = [/\bnpm (?:--prefix[ =]site |-C site )?run (?:dev|dev:all|build|build:mfes|build:clean)\b[^&]*(?:--prefix[ =]site|-C site)\b/, /(?:--prefix[ =]site|-C site) run (?:dev|dev:all|build|build:mfes|build:clean)\b/, /\bcd site\b[^&]*&&\s*npm run (?:dev|dev:all|build|build:mfes|build:clean)\b/, /(?:^|&&)\s*(?:npx )?vite\b/];
  const bypasses = (scripts) => Object.entries(scripts).filter(([, body]) => BYPASS.some((pattern) => pattern.test(body))).map(([name]) => name);
  /** The root script files a root script runs (`node scripts/<file>`). */
  const scriptFiles = (scripts) => [...new Set(Object.values(scripts).flatMap((body) => [...body.matchAll(/\bnode (scripts\/[\w.-]+\.mjs)\b/g)].map((match) => match[1])))];

  it('finds a root script that builds or starts the site from source around site-publish', () => {
    expect(bypasses({ dev: 'npm run dev:all --prefix site', b: 'npm --prefix site run build', c: 'cd site && npm run dev', v: 'vite', ok: 'npm run type-check --prefix site', publish: 'node scripts/site-publish.mjs dev' })).toEqual(['dev', 'b', 'c', 'v']);
  });

  it('builds and starts the development run through site-publish, and no root script builds or starts the site from source around it', () => {
    const scripts = rootScripts();
    expect(bypasses(scripts)).toEqual([]);
    expect(scripts.dev).toBe('node scripts/site-publish.mjs dev');
    expect(scripts.build.split(' && ')).toContain('node scripts/site-publish.mjs build');
  });

  it('builds or starts the site from source in every other root script only through the root build or development run, or with the variables of loadPublishing', () => {
    const scripts = rootScripts();
    const source = (file) => readFileSync(path.join(ROOT, file), 'utf8');
    // npm start builds through the root build, dev:smoke runs the root development run.
    expect(scripts.start).toBe('node scripts/start.mjs');
    expect(source('scripts/start.mjs')).toMatch(/npmRun\('build', env\)/);
    expect(scripts['dev:smoke']).toBe('node scripts/dev-smoke.mjs');
    expect(source('scripts/dev-smoke.mjs')).toMatch(/spawn\(npm, \['run', 'dev'\], \{ cwd: root/);
    // A root script file that starts the shell's development run or build in the site itself must take the variables from site-publish.
    for (const file of scriptFiles(scripts).filter((name) => name !== 'scripts/site-publish.mjs')) {
      // Its code, not its comments, which may name the shell's script.
      const text = source(file).replace(/^\s*(?:\*|\/\/|\/\*\*).*$/gm, '');
      if (/['"`](?:npm run )?dev:all['"`]|'run', 'build'|runSiteBuild/.test(text)) expect(`${file} ${/from '\.\/site-publish\.mjs'/.test(text) && /\bloadPublishing\b/.test(text) && /\bpublishingEnv\b/.test(text)}`).toBe(`${file} true`);
    }
  });

  it('reads the build variables only where links are drawn, so no registration or address depends on them', () => {
    const readers = [];
    const scan = (dir) => {
      for (const name of readdirSync(dir)) {
        const file = path.join(dir, name);
        if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
        if (statSync(file).isDirectory()) scan(file);
        else if (/\.(ts|tsx|mjs|js)$/.test(name) && !/\.test\./.test(name) && /VITE_SITE_HIDDEN_|sitePublishing\(import\.meta\.env\)/.test(readFileSync(file, 'utf8').replace(/^\s*(?:\*|\/\/).*$/gm, ''))) readers.push(path.relative(ROOT, file).split(path.sep).join('/'));
      }
    };
    for (const dir of ['site/src-app/app', 'site/src', 'site/scripts', ...readdirSync(ROOT).filter((name) => name.startsWith('template-')).map((name) => `${name}/src-app`)]) scan(path.join(ROOT, dir));
    // The header's menu (site.ts) and the screens' outlines (publish.ts, read through sitePublishing.ts) hide links; the aggregate, the bootstrap and the routes of a screen never read them.
    expect(readers.sort()).toEqual([
      'site/src-app/app/layout/site.ts',
      'template-site/src-app/mfe_packages/shared/site/content/publish.ts',
      'template-site/src-app/mfe_packages/shared/site/content/sitePublishing.ts',
    ]);
  });

  describe('run for real', () => {
    let root;
    beforeEach(() => {
      root = mkdtempSync(path.join(tmpdir(), 'site-run-'));
    });
    afterEach(() => rmSync(root, { recursive: true, force: true }));

    it('gives the development run and the build the same build variables from one config', () => {
      const put = (file, content) => {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), typeof content === 'string' ? content : JSON.stringify(content));
      };
      put('site.config.json', { homeScreen: 'home', unlistedScreens: ['kit'], hiddenEntries: ['home-teams'] });
      put('site/src/gts/instances/domains/screen.v1.json', { id: SCREEN, route: 'screen' });
      for (const token of ['home', 'kit']) put(`site/src-app/mfe_packages/${token}-mfe/mfe.json`, { extensions: [{ id: ext(token), domain: SCREEN, route: `/${token}` }] });
      const marker = path.join(root, 'marker.txt');
      const record = (name) => `import fs from 'node:fs';\nfs.appendFileSync(${JSON.stringify(marker)}, ${JSON.stringify(name)} + ' ' + process.env.VITE_SITE_HIDDEN_SCREENS + ' ' + process.env.VITE_SITE_HIDDEN_ENTRIES + '\\n');\n`;
      put('site/scripts/build.mjs', record('build'));
      put('site/scripts/dev.mjs', record('dev'));
      put('site/package.json', { scripts: { build: 'node scripts/build.mjs', 'dev:all': 'node scripts/dev.mjs' } });
      const { siteDir, publishing } = loadPublishing(root);
      const env = { PATH: process.env.PATH, HOME: process.env.HOME, ...publishingEnv(publishing) };
      expect(runSiteBuild(siteDir, env)).toBe(0);
      expect(runSiteDev(siteDir, env)).toBe(0);
      expect(readFileSync(marker, 'utf8').trim().split('\n')).toEqual(['build ["ext.kit"] ["home-teams"]', 'dev ["ext.kit"] ["home-teams"]']);
    });
  });

  it('refuses a development run while something answers on the host port, and starts it otherwise', async () => {
    const asked = [];
    expect(await devHostRefusal(devHostPort({}), async (port) => (asked.push(port), true))).toBe('site-publish: something already answers on port 5173; stop it and run npm run dev again, so the site at that address is the one started with the choices of site.config.json');
    expect(asked).toEqual([5173]);
    expect(await devHostRefusal(devHostPort({}), async () => false)).toBeUndefined();
  });

  it('probes the port FRONTX_VERIFY_HOST_PORT moves the host to, and refuses a value that is no port as dev:all does', async () => {
    const asked = [];
    expect(await devHostRefusal(devHostPort({ FRONTX_VERIFY_HOST_PORT: '5199' }), async (port) => (asked.push(port), true))).toBe('site-publish: something already answers on port 5199; stop it and run npm run dev again, so the site at that address is the one started with the choices of site.config.json');
    expect(asked).toEqual([5199]);
    expect(await devHostRefusal(devHostPort({ FRONTX_VERIFY_HOST_PORT: '5199' }), async (port) => (asked.push(port), false))).toBeUndefined();
    expect(asked).toEqual([5199, 5199]);
    expect(await devHostRefusal(devHostPort({ FRONTX_VERIFY_HOST_PORT: '' }), async (port) => (asked.push(port), false))).toBeUndefined();
    expect(asked).toEqual([5199, 5199, 5173]);
    for (const raw of ['0', '65536', '0x1F90', ' 5199', '51.99']) {
      expect(await devHostRefusal(devHostPort({ FRONTX_VERIFY_HOST_PORT: raw }), async () => { throw new Error('no probe for a value that is no port'); })).toBe(`site-publish: FRONTX_VERIFY_HOST_PORT expects a port between 1 and 65535, got "${raw}"`);
    }
  });

  it('hands the development run the validated host port, so the host fails instead of moving to another port', () => {
    const publishing = { hiddenScreens: ['ext.kit'], hiddenEntries: ['home-teams'] };
    const run = (env) => {
      const host = devHostPort(env);
      if ('error' in host) throw new Error(host.error);
      return devRunEnv(env, publishing, host);
    };
    expect(run({ PATH: '/bin' })).toEqual({ PATH: '/bin', VITE_SITE_HIDDEN_SCREENS: '["ext.kit"]', VITE_SITE_HIDDEN_ENTRIES: '["home-teams"]', FRONTX_VERIFY_HOST_PORT: '5173' });
    expect(run({ FRONTX_VERIFY_HOST_PORT: '' }).FRONTX_VERIFY_HOST_PORT).toBe('5173');
    expect(run({ FRONTX_VERIFY_HOST_PORT: '5199' })).toEqual({ VITE_SITE_HIDDEN_SCREENS: '["ext.kit"]', VITE_SITE_HIDDEN_ENTRIES: '["home-teams"]', FRONTX_VERIFY_HOST_PORT: '5199' });
    expect(run({ FRONTX_VERIFY_HOST_PORT: '05199' }).FRONTX_VERIFY_HOST_PORT).toBe('05199');
    expect(devHostPort({ FRONTX_VERIFY_HOST_PORT: 'not-a-port' })).toEqual({ error: 'FRONTX_VERIFY_HOST_PORT expects a port between 1 and 65535, got "not-a-port"' });
  });

  it('spawns the development run without a shell, and on Windows as one fixed command through a shell', () => {
    expect(devSpawn('darwin')).toEqual({ command: 'npm', args: ['run', 'dev:all'] });
    expect(devSpawn('linux')).toEqual({ command: 'npm', args: ['run', 'dev:all'] });
    expect(devSpawn('win32')).toEqual({ command: 'npm run dev:all', shell: true });
  });

  it('refuses a development run that would serve screen packages built earlier', () => {
    expect(devRunRefusal({ FRONTX_DEV_SKIP_MFE_BUILD: '1' })).toBe('site-publish: FRONTX_DEV_SKIP_MFE_BUILD=1 would serve screen packages built earlier, whose links this run cannot change; unset it so the run builds them with the choices of site.config.json');
    expect(devRunRefusal({})).toBeUndefined();
  });
});

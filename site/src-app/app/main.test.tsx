/**
 * The boot wiring of the shell entry (main.tsx) around the theme registry.
 *
 * The design verification reads `data-theme-id` on `<html>` to confirm the
 * theme it asked for took, and the stamping helper
 * (`themes/themeIdAttribute.ts`) only works when the entry calls it. The test
 * therefore imports the entry itself: every collaborator is mocked except the
 * theme registry, which is the real one of `@gears-frontx/react`, so the
 * assertions read what production writes on the document element.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { THEME_ID_ATTRIBUTE } from '@/app/themes/themeIdAttribute';

/** The app object the mocked `createFrontX()` chain builds, for the tests. */
const harness = vi.hoisted(() => ({ app: undefined as unknown }));

vi.mock('@gears-frontx/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@gears-frontx/react')>();
  const themeRegistry = actual.createThemeRegistry();
  const app = {
    themeRegistry,
    mfeRegistry: {},
    store: { dispatch: vi.fn() },
  };
  const chain = {
    useAll: () => chain,
    use: () => chain,
    build: () => app,
  };
  harness.app = app;
  return {
    ...actual,
    FrontXProvider: ({ children }: { children?: ReactNode }) => children ?? null,
    apiRegistry: { register: vi.fn(), initialize: vi.fn() },
    createFrontX: () => chain,
    presets: { full: () => [] },
  };
});

vi.mock('@gears-frontx/react/mfe', () => ({
  microfrontends: () => ({ name: 'microfrontends' }),
  MfeHandlerMF: class MfeHandlerMFStub { constructor(_entry?: unknown) {} },
}));

vi.mock('@gears-frontx/gts-plugin', () => ({
  gtsPlugin: { registerSchema: vi.fn() },
}));

vi.mock('../../src/index', () => ({
  themeSchema: { id: 'theme' },
  languageCodeSchema: { id: 'language-code' },
  languageSchema: { id: 'language' },
  screenLabelsSchema: { id: 'screen-labels' },
  FRONTX_MFE_ENTRY_MF: 'frontx.mfes.mfe.entry_mf.v1',
}));

vi.mock('@gears-frontx/ui-kit', () => ({}));
vi.mock('@gears-frontx/ui-kit/toast', () => ({ Toaster: () => null }));
vi.mock('@/app/layout/state', () => ({ layout: () => ({ name: 'layout' }) }));
vi.mock('@/app/api', () => ({ AccountsApiService: class AccountsApiServiceStub {} }));
vi.mock('@/app/events/bootstrapEvents', () => ({}));
vi.mock('@/app/i18n/shellTranslations', () => ({}));
vi.mock('@/app/effects/bootstrapEffects', () => ({ registerBootstrapEffects: vi.fn() }));
vi.mock('./App', () => ({ default: () => null }));
vi.mock('@/app/layout/navGroups', () => ({ registerNavGroups: vi.fn() }));
vi.mock('@/app/mfe/sharedProperties', () => ({ publishThemeAndLanguage: vi.fn(() => () => {}) }));

// The entry's dev-only tail loads the verify packages' dev entries behind
// import.meta.env.DEV; vitest runs with DEV true, so turn it off before the
// entry executes: the dev-time checkers have no business in this suite.
(import.meta.env as { DEV: boolean }).DEV = false;

// The entry renders into #root; jsdom's body ships without one.
document.body.innerHTML = '<div id="root"></div>';

const { DEFAULT_THEME_ID } = await import('@/app/themes');
await import('./main');

const stampedId = (): string | null => document.documentElement.getAttribute(THEME_ID_ATTRIBUTE);

const bootedApp = () =>
  harness.app as { themeRegistry: { apply(id: string): void; getCurrent(): { id: string } | undefined } };

describe('main boot theme stamping', () => {
  afterEach(() => {
    document.getElementById('frontx-theme-vars')?.remove();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute(THEME_ID_ATTRIBUTE);
  });

  it('stamps the applied theme id on <html> at boot', () => {
    expect(stampedId()).toBe(DEFAULT_THEME_ID);
    expect(bootedApp().themeRegistry.getCurrent()?.id).toBe(DEFAULT_THEME_ID);
  });

  it('keeps the stamp on <html> with the right id after a theme change', () => {
    bootedApp().themeRegistry.apply('dark');
    expect(stampedId()).toBe('dark');

    bootedApp().themeRegistry.apply(DEFAULT_THEME_ID);
    expect(stampedId()).toBe(DEFAULT_THEME_ID);
  });
});

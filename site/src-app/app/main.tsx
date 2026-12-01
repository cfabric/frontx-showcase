/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FrontXProvider, apiRegistry, createFrontX, presets } from '@gears-frontx/react';
import { microfrontends, MfeHandlerMF } from '@gears-frontx/react/mfe';
import { gtsPlugin } from '@gears-frontx/gts-plugin';
import { themeSchema, languageCodeSchema, languageSchema, screenLabelsSchema, FRONTX_MFE_ENTRY_MF } from '../../src/index';
// The kit components the shell renders, first and in the kit's own order: their CSS then comes before the shell's own stylesheets, which style on top of them, in the order the kit's root import gave it. A component the shell starts to render joins this list.
import '@gears-frontx/ui-kit/button';
import '@gears-frontx/ui-kit/badge';
import '@gears-frontx/ui-kit/collapsible';
import '@gears-frontx/ui-kit/dialog';
import '@gears-frontx/ui-kit/empty';
import '@gears-frontx/ui-kit/link';
import '@gears-frontx/ui-kit/native-select';
import '@gears-frontx/ui-kit/navigation-menu';
import '@gears-frontx/ui-kit/text';
import '@gears-frontx/ui-kit/toast';
import '@gears-frontx/ui-kit/visually-hidden';
import { Toaster } from '@gears-frontx/ui-kit/toast';
import { layout } from '@/app/layout/state';
import { AccountsApiService } from '@/app/api';
// @cpt-dod:cpt-site-dod-shell-layout-navigation-page-frame:p1
// @cpt-algo:cpt-site-algo-shell-layout-navigation-look-and-strings:p1
// @cpt-begin:cpt-site-algo-shell-layout-navigation-look-and-strings:p1:inst-import-styles
import '@gears-frontx/ui-kit/theme.css'; // UI-kit design tokens (imported exactly once, at the app entry)
import './documentEntries'; // Every src/document.css an installed verify package delivers (the brand's tokens and typeface on this site), after the kit's tokens
import './globals.css'; // Document-level styles on the kit's tokens
import '@gears-frontx/ui-kit/utilities.css'; // The kit's global utility classes in the host document, where MFE shadow roots adopt them (ThemeAwareReactLifecycle); after globals.css so they win ties with its base reset
// Dev only: every kit component's CSS in the host document, where MFE shadow roots adopt it (ThemeAwareReactLifecycle); a lazy screen page whose kit CSS its remote does not deliver still renders styled under `vite dev`. A build resolves this import to an empty module (`devOnlyModules` in vite.config.ts), so the kit's barrel never enters its graph; the shell imports each component it renders from its own module, and a build ships the CSS of those components only, as it did with this import.
import '@gears-frontx/ui-kit';
// @cpt-end:cpt-site-algo-shell-layout-navigation-look-and-strings:p1:inst-import-styles
import '@/app/events/bootstrapEvents'; // Register app-level events (type augmentation)
import '@/app/i18n/shellTranslations'; // Register the shell namespace's translation loader (the words of the shell's own chrome around screens) before the first render
import { registerBootstrapEffects } from '@/app/effects/bootstrapEffects'; // Register app-level effects
import App from './App';
import { registerNavGroups } from '@/app/layout/navGroups';
import { publishThemeAndLanguage } from '@/app/mfe/sharedProperties';

import { DEFAULT_THEME_ID, frontxThemes } from '@/app/themes';

// Register application-specific GTS schemas before constructing the FrontX app.
// These derived schemas encode application-level constraints (valid theme names,
// supported languages) and are not part of the core type system in
// @gears-frontx/gts-plugin. The screen extension type belongs to the screen
// domain, and its implementation (`mfe/screenDomain.ts`) registers it.
gtsPlugin.registerSchema(themeSchema);
gtsPlugin.registerSchema(languageCodeSchema);
gtsPlugin.registerSchema(languageSchema);
gtsPlugin.registerSchema(screenLabelsSchema);
// The navigation groups this host defines, which a screen extension names in presentation.group.
registerNavGroups(gtsPlugin);

// Register accounts service (application-level service for user info)
apiRegistry.register(AccountsApiService);

// Initialize API services
apiRegistry.initialize({});

// Create FrontX app instance
// Register MfeHandlerMF to enable Module Federation MFE loading
const app = createFrontX()
  .useAll(presets.full())
  // The layout state (header, footer, menu, sidebar, popup, overlay slices) lives in the app since the framework dropped it.
  .use(layout())
  .use(microfrontends({
    typeSystem: gtsPlugin,
    mfeHandlers: [new MfeHandlerMF(FRONTX_MFE_ENTRY_MF)],
  }))
  .build();

// The root registry is built eagerly: the shell is the root runtime, so its
// registry is not tied to any mount window. From its construction on, the
// shell publishes its theme and language to its MFEs.
publishThemeAndLanguage(app, app.mfeRegistry!);

// Register app-level effects (pass store dispatch)
registerBootstrapEffects(app.store.dispatch);

// Register the themes (the light one is the default) and apply the default explicitly.
// @cpt-begin:cpt-site-algo-shell-layout-navigation-look-and-strings:p1:inst-apply-default-theme
for (const theme of frontxThemes) app.themeRegistry.register(theme);
app.themeRegistry.apply(DEFAULT_THEME_ID);
// @cpt-end:cpt-site-algo-shell-layout-navigation-look-and-strings:p1:inst-apply-default-theme

/**
 * Render the application. The i18n plugin sets English at init, which loads the registered namespaces (the layout's among them); MfeScreenContainer registers the domains and mounts the screen the address names.
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FrontXProvider app={app}>
      <App />
      <Toaster />
    </FrontXProvider>
  </StrictMode>
);

// Dev-only verification hooks. The shell defines only the convention: any
// installed verify package (src-app/verify_packages/*, delivered by
// templates) may ship src/dev-entry.ts - a side-effect module - and the
// shell loads every one it finds in dev. Which checks arrive, if any, is the
// installing template's business; the shell names no template and no
// package. import.meta.glob (not a bare import) because the packages are
// optional: the glob resolves to an empty map when the subtree is absent,
// and a bare specifier would never resolve anyway - native import() rejects
// bare specifiers even when the package is installed. Behind DEV so no build
// runs them; a build would still load and parse each entry and what it imports
// (axe-core among them) before dropping the dead branch, so `devOnlyModules`
// in vite.config.ts resolves them to an empty module there.
// The two console lines keep "none installed" and "installed but broken"
// distinguishable for verification tooling that reads the console.
if (import.meta.env.DEV) {
  const devEntries = import.meta.glob('../verify_packages/*/src/dev-entry.ts');
  const entries = Object.entries(devEntries);
  if (entries.length === 0) {
    console.info('[verify-packages] none installed - no dev-time verification will run.');
  } else {
    for (const [entryPath, loadEntry] of entries) {
      loadEntry().catch((error: unknown) => {
        console.error(`[verify-packages] ${entryPath} is installed but failed to load:`, error);
      });
    }
  }
}

/**
 * The schema set `registerScreenDomain` puts on the type system stands on its
 * own.
 *
 * The screen extension type and the chrome action schemas are registered here,
 * not by the app entry, so a host that wires `microfrontends` without
 * `main.tsx`'s language code registration still has to admit the actions the
 * screen domain answers. This file registers the two shared property types the
 * screen domain declaration names, as any host must, and the chrome action
 * schemas, so the refusal below comes from the dangling reference rather than
 * from an unknown action type. It registers nothing else from the app entry's
 * schema block. It runs in its own test process, so the `gtsPlugin` singleton's
 * store holds no language code type: whatever the screen domain does not
 * register itself is missing and the reference dangles. The first assertion
 * below states that premise, so the case cannot pass on a store some other test
 * filled in.
 */
import { describe, expect, it, vi } from 'vitest';
import { createFrontX } from '@gears-frontx/react';
import { microfrontends } from '@gears-frontx/react/mfe';
import type { ActionHandler, DomainContext, ExtensionDomainImplementationFactory } from '@gears-frontx/react/mfe';
import { FRONTX_SCREEN_DOMAIN } from '../../../src/index';
import { gtsPlugin } from '@gears-frontx/gts-plugin';
import { FRONTX_ACTION_MOUNT_EXT } from '@gears-frontx/gts-plugin';
import { languageSchema, themeSchema } from '../../../src/index';

import { CHROME_ACTION_SCHEMAS, CHROME_SET_LANGUAGE } from './chrome-actions';
import { registerScreenDomain } from './screenDomain';

const SET_LANGUAGE_ACTION = {
  type: CHROME_SET_LANGUAGE,
  target: FRONTX_SCREEN_DOMAIN,
} as const;

describe('registerScreenDomain on a type system without main.tsx schema block', () => {
  it('admits set_language with a listed language and refuses an unlisted one', () => {
    gtsPlugin.registerSchema(themeSchema);
    gtsPlugin.registerSchema(languageSchema);
    // Put the chrome action schemas on the type system first, so the
    // set_language type is known and the payload is what gets validated.
    // Nothing has put the language code type there, and the payload's $ref
    // names it, so the refusal has to name that reference rather than an
    // unknown action type.
    for (const schema of CHROME_ACTION_SCHEMAS) {
      gtsPlugin.registerSchema(schema);
    }

    expect(() => gtsPlugin.register({ ...SET_LANGUAGE_ACTION, payload: { language: 'de' } })).toThrow(
      /Could not resolve \$ref 'gts\.frontx\.i18n\.lang\.code\.v1~'/,
    );

    const app = createFrontX()
      .use(microfrontends({ typeSystem: gtsPlugin, mfeHandlers: [] }))
      .build();
    registerScreenDomain(app);

    expect(() => gtsPlugin.register({ ...SET_LANGUAGE_ACTION, payload: { language: 'de' } })).not.toThrow();

    // The payload constraint is enforced, not skipped: the reference resolves
    // to the language code type and its enum refuses a code it does not list.
    expect(() => gtsPlugin.register({ ...SET_LANGUAGE_ACTION, payload: { language: 'xx' } })).toThrow();
  });
});

describe('the screen domain mount handler on a mount that fails', () => {
  /**
   * The registered mount handler, read off the registry's `registerDomain` call with a domain context that hands the handlers out. The registry is a recording fake (`registerScreenDomain` needs only the type system and `registerDomain`), while the mount strategy is the real one whose mounter no runtime ever registered, so the mount fails the way a screen whose files never arrive fails. No second FrontX runtime is built: a runtime builds exactly one app, and the schema case above built this file's one.
   */
  async function mountHandler() {
    const registerDomain = vi.fn();
    registerScreenDomain({
      mfeRegistry: {
        typeSystem: { registerSchema: () => undefined },
        registerDomain,
      },
    } as unknown as Parameters<typeof registerScreenDomain>[0]);
    const [declaration, factory] = registerDomain.mock.calls[0] as [unknown, ExtensionDomainImplementationFactory];
    expect((declaration as { id: string }).id).toBe(FRONTX_SCREEN_DOMAIN);
    const handlers = new Map<string, ActionHandler>();
    factory.build({ mounter: {}, registerHandler: (type: string, handler: ActionHandler) => handlers.set(type, handler) } as unknown as DomainContext);
    const handler = handlers.get(FRONTX_ACTION_MOUNT_EXT);
    if (!handler) throw new Error('the screen domain registered no mount handler');
    return handler;
  }

  it('logs the failed mount once, with the fixed prefix, the screen id and the error, and still fails the action', async () => {
    const handler = await mountHandler();
    const { screenLoadFailure } = await import('./screenLoadFailure');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(handler.handleAction(FRONTX_ACTION_MOUNT_EXT, { subject: 'ext.docs' })).rejects.toThrow(/mounter was never registered/);

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const [prefix, screenId, logged] = errorSpy.mock.calls[0];
    expect(prefix).toBe('[screen] mount failed:');
    expect(screenId).toBe('ext.docs');
    expect((logged as Error).message).toMatch(/mounter was never registered/);
    // The report the container's error state reads is unchanged by the log.
    expect(screenLoadFailure.current()).toEqual({ extensionId: 'ext.docs', history: 'push' });
    screenLoadFailure.clear();
    errorSpy.mockRestore();
  });
});

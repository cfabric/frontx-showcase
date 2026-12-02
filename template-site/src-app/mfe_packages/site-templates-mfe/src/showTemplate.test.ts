import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHOW_TEMPLATE_ACTION } from '@site-shared/navigation/siteScreens';
import { showTemplateHandler } from './showTemplate';

const { replaced, ownSubroute } = vi.hoisted(() => ({ replaced: [] as string[], ownSubroute: { present: true } }));

// routing-tanstack's navigation facade, recording the paths it is moved to; without an own subroute a move throws, as the real facade's does outside a host.
vi.mock('@gears-frontx/routing-tanstack', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@gears-frontx/routing-tanstack')>();
  return {
    ...actual,
    navigation: () => ({
      navigate: () => undefined,
      replace: (path: string) => {
        if (!ownSubroute.present) throw new Error('no own subroute');
        replaced.push(path);
      },
      location: () => ({ pathname: '/', search: '' }),
    }),
  };
});

afterEach(() => {
  replaced.length = 0;
  ownSubroute.present = true;
});

describe('the show_template handler', () => {
  it("replaces the templates screen's own entry with the named template's page", async () => {
    await showTemplateHandler().handleAction(SHOW_TEMPLATE_ACTION, { template: 'template-shell' });
    expect(replaced).toEqual(['/template-shell']);
  });

  it('refuses a payload without a string template by rejecting, and moves nowhere', async () => {
    await expect(showTemplateHandler().handleAction(SHOW_TEMPLATE_ACTION, { guide: 'template-shell' })).rejects.toThrow(/no string template/);
    expect(replaced).toEqual([]);
  });

  it('refuses to act in a runtime without its own subroute, by rejecting', async () => {
    ownSubroute.present = false;
    await expect(showTemplateHandler().handleAction(SHOW_TEMPLATE_ACTION, { template: 'template-shell' })).rejects.toThrow(/no own subroute/);
    expect(replaced).toEqual([]);
  });
});

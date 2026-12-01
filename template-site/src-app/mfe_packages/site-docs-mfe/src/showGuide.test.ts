import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHOW_GUIDE_ACTION } from '@site-shared/navigation/siteScreens';
import { showGuideHandler } from './showGuide';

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

describe('the show_guide handler', () => {
  it("replaces the docs screen's own entry with the named guide's page", async () => {
    await showGuideHandler().handleAction(SHOW_GUIDE_ACTION, { guide: 'first-change' });
    expect(replaced).toEqual(['/first-change']);
  });

  it('refuses a payload without a string guide by rejecting, and moves nowhere', async () => {
    await expect(showGuideHandler().handleAction(SHOW_GUIDE_ACTION, {})).rejects.toThrow(/no string guide/);
    expect(replaced).toEqual([]);
  });

  it('refuses to act in a runtime without its own subroute, by rejecting', async () => {
    ownSubroute.present = false;
    await expect(showGuideHandler().handleAction(SHOW_GUIDE_ACTION, { guide: 'get-started' })).rejects.toThrow(/no own subroute/);
    expect(replaced).toEqual([]);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHOW_COMPONENT_ACTION, ShowComponentHandler } from './showComponent';

const { replaced, refusal } = vi.hoisted(() => ({ replaced: [] as string[], refusal: { error: undefined as Error | undefined } }));

// The facade reaches the runtime's own subroute through the occupant value the host supplies at mount; here it records the paths it is moved to, or refuses as it does in a runtime with no occupant value.
vi.mock('@gears-frontx/routing-tanstack', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@gears-frontx/routing-tanstack')>();
  return {
    ...actual,
    navigation: () => ({
      navigate: () => undefined,
      replace: (path: string) => {
        if (refusal.error) throw refusal.error;
        replaced.push(path);
      },
      location: () => ({ pathname: '/', search: '' }),
    }),
  };
});

afterEach(() => {
  replaced.length = 0;
  refusal.error = undefined;
});

describe('ShowComponentHandler', () => {
  it("replaces the catalogue's own entry with the named component's page", async () => {
    await new ShowComponentHandler().handleAction(SHOW_COMPONENT_ACTION, { component: 'button' });
    expect(replaced).toEqual(['/components/button']);
  });

  it('refuses a payload without a string component by rejecting, and moves nowhere', async () => {
    await expect(new ShowComponentHandler().handleAction(SHOW_COMPONENT_ACTION, { component: 1 })).rejects.toThrow(/no string component/);
    expect(replaced).toEqual([]);
  });

  it('rejects when the runtime has no access to the router', async () => {
    refusal.error = new Error('this extension runtime has no occupant value, so it has no access to the router');
    await expect(new ShowComponentHandler().handleAction(SHOW_COMPONENT_ACTION, { component: 'button' })).rejects.toThrow(/no access to the router/);
    expect(replaced).toEqual([]);
  });
});

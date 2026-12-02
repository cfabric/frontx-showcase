import { defaultGridConfig } from '@gears-frontx/ui-kit';
import { describe, expect, it } from 'vitest';

import { stepAt } from './pages/grid-steps';

/**
 * The page's own step solver: the pick must not depend on the order the kit's
 * config lists steps in, and a width of exactly a step's minWidth must be that
 * step, not the one below it.
 */
describe('stepAt', () => {
  const steps = defaultGridConfig.steps;

  it('picks the step a width sits in', () => {
    expect(stepAt(0, steps)).toBe(steps[0]);
    expect(stepAt(240, steps)).toBe(steps[0]);
    expect(stepAt(600, steps)).toBe(steps[1]);
    expect(stepAt(960, steps)).toBe(steps[2]);
    expect(stepAt(1440, steps)).toBe(steps[3]);
  });

  it('a width of exactly a step minWidth is that step, not the one below it', () => {
    for (const step of steps) {
      expect(stepAt(step.minWidth, steps)).toBe(step);
      if (step.minWidth > 0) expect(stepAt(step.minWidth - 1, steps)).not.toBe(step);
    }
  });

  it('does not depend on the order the config lists steps in', () => {
    const reversed = [...steps].reverse();
    for (const step of steps) {
      expect(stepAt(step.minWidth, reversed)).toBe(step);
      expect(stepAt(step.minWidth - 1, reversed)).toBe(stepAt(step.minWidth - 1, steps));
    }
  });

  it('refuses a config that lists no steps, so a caller does not read undefined as a step', () => {
    expect(() => stepAt(960, [])).toThrow(/no steps/);
  });
});

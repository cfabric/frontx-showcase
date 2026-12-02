import type { GridStep } from '@gears-frontx/ui-kit';

/**
 * The container step a Grid of `width` sits in: the step with the highest
 * threshold the width meets. The order the config lists steps in is not
 * relied on: the candidates are taken widest first, so a width of exactly a
 * step's minWidth is that step and not the one below it. Below every
 * threshold the narrowest step is the answer.
 * @param width - a container width in pixels
 * @param steps - the steps of a grid config, in any order
 * @throws when the config lists no steps: no width has a step then
 */
export function stepAt(width: number, steps: readonly GridStep[]): GridStep {
  if (steps.length === 0) throw new Error('stepAt found no steps: a grid config must list at least one step');
  const widestFirst = [...steps].sort((a, b) => b.minWidth - a.minWidth);
  return widestFirst.find((step) => width >= step.minWidth) ?? widestFirst[widestFirst.length - 1];
}

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extensionScreenSchema } from './shellContract';

/**
 * The site shell's extension_screen schema this mirror copies, relative to
 * this file: demo-mfe/src -> mfe_packages/src-app -> template root -> repo root.
 */
const SITE_SCHEMA_URL = '../../../../../site/src/gts/schemas/extension_screen.v1.json';

describe('demo-mfe shellContract mirror', () => {
  it('keeps the presentation property equal to the site shell extension_screen schema', () => {
    const siteSchema = JSON.parse(readFileSync(new URL(SITE_SCHEMA_URL, import.meta.url), 'utf8')) as {
      properties: { presentation: unknown };
    };
    const mirrorPresentation = (extensionScreenSchema.properties as Record<string, unknown> | undefined)?.presentation;
    expect(mirrorPresentation).toEqual(siteSchema.properties.presentation);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { exampleSourceModule } from '../exampleSourcePlugin';
import { decodeExampleSource } from './exampleSource';

const buttonSource = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'examples/button.tsx'), 'utf8');

/** The default export of a generated module, the way the bundle evaluates it. */
function exportedString(moduleCode: string): string {
  const literal = /^export default (".*");$/.exec(moduleCode)?.[1];
  if (literal === undefined) throw new Error(`not a string module: ${moduleCode.slice(0, 80)}`);
  const value: unknown = JSON.parse(literal);
  if (typeof value !== 'string') throw new Error('the default export is not a string');
  return value;
}

describe('example source transport', () => {
  it('ships the text as one string module with no import-shaped text in it, and reads it back unchanged', () => {
    const chunk = exampleSourceModule(buttonSource);
    expect(buttonSource).toMatch(/from '/);
    expect(chunk).not.toMatch(/from ['"]|import\s*\(/);
    expect(decodeExampleSource(exportedString(chunk))).toBe(buttonSource);
  });

  it('keeps text outside ASCII intact', () => {
    const text = "const label = 'Searching\u2026 \u691c\u7d22 ok';\n";
    expect(decodeExampleSource(exportedString(exampleSourceModule(text)))).toBe(text);
  });
});

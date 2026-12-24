import { readFile } from 'node:fs/promises';

// scripting.executeScript serializes one function without its module scope.
// Include these two fixed helpers at build time for both saved and one-shot actions.
export async function compileEngine() {
  const [engine, direction, context] = await Promise.all(
    ['engine', 'direction', 'context'].map(name =>
      readFile(new URL('./src/' + name + '.js', import.meta.url), 'utf8'))
  );
  const marker = '  // Include paragraph helpers here.';
  if (!engine.includes(marker)) throw new Error('Missing engine insertion point');
  const helpers = [direction, context].join('\n').trimEnd().replace(/^(?=.)/gm, '  ');
  return engine.replace(marker, () => helpers);
}

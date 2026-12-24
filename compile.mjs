import { readFile } from 'node:fs/promises';

// scripting.executeScript serializes one function without its module scope.
// Include the fixed helpers at build time for both saved and one-shot actions.
export async function compileEngine() {
  const [engine, ...modules] = await Promise.all(
    ['engine', 'direction', 'tokens', 'editors', 'context'].map(name =>
      readFile(new URL('./src/' + name + '.js', import.meta.url), 'utf8'))
  );
  const marker = '  // Include paragraph helpers here.';
  if (!engine.includes(marker)) throw new Error('Missing engine insertion point');
  const helpers = modules.join('\n').trimEnd().replace(/^(?=.)/gm, '  ');
  return engine.replace(marker, () => helpers);
}

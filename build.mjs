import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { compileEngine } from './compile.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const base = JSON.parse(await readFile(root + 'src/manifest.json', 'utf8'));
const engine = await compileEngine();
const files = ['startup.js', 'sites.js', 'install.js', 'popup.html', 'popup.css', 'popup.js',
  'i18n.js', ...Object.values(base.icons)];
const targets = {
  chromium: { minimum_chrome_version: '119', background: { service_worker: 'install.js' } },
  firefox: {
    background: { scripts: ['install.js'] },
    browser_specific_settings: {
      gecko: {
        id: 'smart-rtl-preview@codex981.github.io',
        strict_min_version: '142.0',
        data_collection_permissions: { required: ['none'] }
      }
    }
  }
};

for (const [browser, settings] of Object.entries(targets)) {
  const out = root + 'rtl-ltr-switcher-' + browser + '/';
  await mkdir(out, { recursive: true });
  for (const name of files) await copyFile(root + 'src/' + name, out + name);
  await writeFile(out + 'engine.js', engine);
  await copyFile(root + 'LICENSE', out + 'LICENSE');
  const manifest = { ...base, ...settings };
  await writeFile(out + 'manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log('Built ' + browser + ' ' + manifest.version);
}

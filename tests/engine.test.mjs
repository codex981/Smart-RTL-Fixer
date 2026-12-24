import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { compileEngine } from '../compile.mjs';

const compiled = await compileEngine();

const source = name => readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8');
const origin = 'https://chat.example';

function page(initial = null) {
  const hostSheet = {};
  const root = {
    dir: initial,
    getAttribute() { return this.dir; },
    setAttribute(_, value) { this.dir = value; },
    removeAttribute() { this.dir = null; }
  };
  const document = { contentType: 'text/html', documentElement: root, adoptedStyleSheets: [hostSheet] };
  const context = vm.createContext({
    origin, document, URL, CSSStyleSheet: class { replaceSync(css) { this.css = css; } }
  });
  vm.runInContext(compiled, context);
  return { context, document, root, hostSheet, set: mode => context.applyMode(mode, origin) };
}

test('restore absent, empty, RTL, LTR and automatic page directions exactly', () => {
  for (const dir of [null, '', 'rtl', 'ltr', 'auto']) {
    const { set, root, document, hostSheet } = page(dir);
    for (const mode of ['rtl', 'ltr', 'auto']) {
      assert.equal(set(mode), mode);
      assert.equal(root.dir, mode);
    }
    for (const mode of ['smart', 'deep', 'smart']) {
      set(mode);
      assert.equal(root.dir, dir);
      assert.equal(document.adoptedStyleSheets.length, 2);
      assert.equal(document.adoptedStyleSheets[0], hostSheet);
      assert.match(document.adoptedStyleSheets[1].css, /unicode-bidi:plaintext/);
    }
    set('off');
    set('off');
    assert.equal(root.dir, dir);
    assert.equal(document.adoptedStyleSheets.length, 1);
    assert.equal(document.adoptedStyleSheets[0], hostSheet);
  }
});

test('retain changes made independently by the page', () => {
  const { root, set, document } = page();
  set('rtl');
  root.dir = 'auto';
  const added = {};
  document.adoptedStyleSheets.push(added);
  set('ltr');
  set('off');
  assert.equal(root.dir, 'auto');
  assert.equal(document.adoptedStyleSheets[1], added);
});

test('ignore unexpected settings, other origins and non-HTML pages', () => {
  const { context, set, root, document } = page();
  for (const invalid of [null, '__proto__', 'constructor', 'RTL', {}, ['deep']]) {
    assert.equal(set(invalid), null);
  }
  assert.equal(context.applyMode('rtl', 'https://other.example'), null);
  document.contentType = 'application/pdf';
  assert.equal(set('rtl'), null);
  assert.equal(root.dir, null);
  assert.equal(document.adoptedStyleSheets.length, 1);
});

test('the startup read is per-host, can be paused and never overwrites a manual change', async () => {
  const key = 'site:' + origin;
  for (const [active, manual, expected] of [[false, null, null], [true, null, 'rtl'],
      [true, 'ltr', 'ltr'], [true, 'off', null]]) {
    const { context, set, root } = page();
    let resolve;
    const read = new Promise(done => { resolve = done; });
    context.browser = { storage: { local: { get(keys) {
      assert.deepEqual([...keys], [key, 'autoApply']);
      return read;
    } } } };
    const restore = vm.runInContext(source('startup'), context);
    if (manual) set(manual);
    resolve({ [key]: 'rtl', autoApply: active });
    await restore;
    assert.equal(root.dir, expected);
  }
});

test('draft changes require an explicit choice for the current document and a contextual mode', () => {
  for (const [mode, stored, optIn, expected] of [
    ['smart', false, true, true], ['deep', false, true, true], ['rtl', false, true, false],
    ['smart', true, true, false], ['deep', false, false, false], ['smart', false, 'true', false]
  ]) {
    const { context, set } = page();
    context.applyMode(mode, origin, stored, optIn);
    assert.equal(context.__smartRTL.marks, expected);
    set('off');
    assert.equal(context.__smartRTL.marks, false);
  }
});

test('bounded local inspection, no full text extraction, polling, page messages or network calls', () => {
  const content = compiled + source('startup');
  assert.doesNotMatch(content, /innerHTML|innerText|textContent|querySelectorAll|getElementById|setInterval|setTimeout|postMessage/);
  assert.match(content, /observer\.disconnect\(\)/);
  assert.match(content, /substringData\(0, 768 - sample.length\)/);
  for (const name of ['engine', 'context', 'editors', 'direction', 'tokens', 'startup', 'sites', 'popup', 'i18n', 'install']) {
    assert.doesNotMatch(source(name), /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|eval)\b/);
  }
});

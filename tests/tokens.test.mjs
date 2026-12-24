import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = file => readFileSync(new URL('../src/' + file + '.js', import.meta.url), 'utf8');
const match = vm.runInNewContext(source('tokens') + '\ntokenMatcher()');
const classify = vm.runInNewContext(source('direction') + '\nparagraphDirection');
const tokens = line => Array.from(match(line), m => m[0]);

test('technical suffixes stay inside the run without Arabic prefixes or final punctuation', () => {
  assert.deepEqual(tokens('وAMD 395+ (للعمل)، بـC++ وC#.'), ['AMD 395+', 'C++', 'C#']);
  assert.deepEqual(tokens('من 10,000-14,000$ ثم لـ1,500–2,500$.'), ['10,000-14,000$', '1,500–2,500$']);
  assert.deepEqual(tokens('در بازهٔ ۴۵–۵۰٪ یا ۸٫۵–12.75 و ١٠–۲۴۔'), ['۴۵–۵۰٪', '۸٫۵–12.75', '١٠–۲۴']);
});

test('do not split dates, version strings, URLs, phone sequences or composite codes', () => {
  for (const item of ['2026-12-24','١٤٤٧-٠٢-٠٣', 'Qwen3-Coder', 'TX-41-70', 'v3.1.4',
      '+966-555-1212', 'https://example.org/10-20', 'M3 Ultra', '192.168.1.1', 'A/B', '۱۲/۳۱/۱۴۰۴']) {
    assert.deepEqual(tokens(item), [], item);
  }
});

test('the same token detector works repeatedly and caps wrappers per text node', () => {
  for (let i = 0; i < 10; i++) assert.equal(tokens('١–۲ ۲–۳ ۳–4 4–5 5–6').length, 4);
});

test('Arabic conjunctions between product names do not flip the sentence', () => {
  assert.equal(classify('النموذج Qwen3-Coder يعمل مع Kimi وGLM وDeepSeek وMeta.').direction, 'rtl');
  assert.equal(classify('سلام has multiple meanings in English.').direction, 'ltr');
});

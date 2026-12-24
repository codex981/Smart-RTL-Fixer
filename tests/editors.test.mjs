import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const files = ['direction', 'tokens', 'editors'];
const source = files.map(name => readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8')).join('\n');
const plan = vm.runInNewContext(source + '\n(text => draftMarks(text, tokenMatcher()))');
function rewrite(text) {
  for (const [pos, mark] of plan(text).reverse()) text = text.slice(0, pos) + mark + text.slice(pos);
  return text;
}

test('an RTL price gets two separate digit runs, preserving the original order', () => {
  for (const [a,b] of [['10,000','14,000'], ['14,000','10,000'], ['١٠','۲۴'], ['٤٫٥','5.25']]) {
    const raw = 'السعر المقترح من ' + a + ' – ' + b + '$.';
    const fixed = rewrite(raw);
    assert.equal(fixed, 'السعر المقترح من \u2066' + a + '\u2069 – \u2066' + b + '\u2069$.');
    assert.equal(rewrite(fixed), fixed);
  }
});

test('only mixed lines requiring intervention get a directional hint', () => {
  const lines = ['Studio مناسب للعمل في المنزل.', 'English only.', 'در خانه ۱۲–34 نفر هستند.'];
  for (const sep of ['\n', '\u2029']) {
    assert.equal(rewrite(lines.join(sep)), ['\u200f' + lines[0], lines[1], 'در خانه \u2066۱۲\u2069–\u206634\u2069 نفر هستند.'].join(sep));
  }
  assert.equal(rewrite(lines[0]), lines[0]);
});

test('leave user controls, URLs, code, dates, identifiers and simple drafts untouched', () => {
  for (const line of ['السعر \u200f10–20$', 'السعر \u206610–20$\u2069', 'English 20–40$',
      'التاريخ 2026-12-24 رقم TX-41-70', 'مسار https://example.org/10-20', 'كود <b>20–40</b>',
      'للتواصل x@example.org في 10–20 يوم', 'مرحبا بكم.', 'نص بسعة 512GB.']) assert.equal(rewrite(line), line);
});

test('the draft pass has a fixed bound for long paste and dense data', () => {
  const line = 'مثال بالسعر 10–20$ أو 45–60$.\n';
  assert.equal(plan(line.repeat(200)).length, 0);
  assert.equal(plan(line.repeat(50)).length, 64);
  assert.equal(plan('ا'.repeat(769) + ' 10–20$').length, 0);
});

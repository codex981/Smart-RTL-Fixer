import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const classify = vm.runInNewContext(readFileSync(new URL('../src/direction.js', import.meta.url), 'utf8') +
  '\nparagraphDirection');
const base = text => classify(text)?.direction || 'ltr';

test('mixed paragraphs can start with a product, link or foreign quotation', () => {
  for (const example of [
    'Mac Studio بشريحة M3 Ultra هو أحد الخيارات المناسبة لهذا الاستخدام:',
    'DGX Spark — جهاز صغير لتجربة نماذج اللغة محليًا.',
    'USB 4.0 هو منفذ سريع لنقل الملفات والصور.',
    'Model Z מתאים לעבודה שקטה בבית ובמשרד.',
    'Model Z گزینه‌ای برای کارهای روزمره در خانه است.',
    'Model Z گھر میں کام کرنے کے لیے مناسب ہے۔',
    'Model Z بۆ بەکارهێنانی ڕۆژانە لە ماڵەوە گونجاوە.',
    'Laptop 12 — ܫܠܡܐ ܥܠܝܟܘܢ ܢܫܬܡܥ ܡܠܬܐ',
    'CPU 4 ދިވެހި ބަހުން ލިޔެވުނު ލިޔުމެއް',
    'Model 7 ߒߞߏ ߞߊ߲ ߞߎߡߊ ߘߐ',
    'Model 7 𞤀𞤣𞤤𞤢𞤥 𞤀𞤣𞤤𞤢𞤥 𞤀𞤣𞤤𞤢𞤥'
  ]) assert.equal(base(example), 'rtl', example);
  for (const example of ['مرحبا is an Arabic greeting used in many countries.',
    'שלום is often translated as hello or peace.',
    'سلام sözü gündəlik ünsiyyətdə tez-tez işlənir.',
    'سلام के कई अलग अर्थ हो सकते हैं।', 'שלוםという言葉の意味を説明します。',
    'سلام这个词在这里是什么意思？']) assert.equal(base(example), 'ltr', example);
});

test('the first strong character wins for ambiguous text, numbers and short labels', () => {
  assert.equal(base('🔋 512GB — الذاكرة'), 'ltr');
  assert.equal(base('الذاكرة: 512 GB'), 'rtl');
  assert.equal(base('سعر Mac Studio'), 'rtl');
  assert.equal(base('تُستخدم هذه المسارات لتشغيل القطع والمنافذ الإضافية في جهازك مثل:'), 'rtl');
  assert.equal(base('يعني مصطلح Additional Usable PCIe Lanes from Motherboard هو عدد المسارات التي توفرها اللوحة الأم.'), 'rtl');
  assert.equal(base('2026 / ١٢٣ — עברית'), 'rtl');
  for (const text of ['123,456.00$', '١٢٣٤٥', 'Python 3.14', 'こんにちは', '']) assert.equal(classify(text), null);
});

test('a short bold lead needs less evidence but cannot force a direction by itself', () => {
  assert.equal(classify('Pro معالج مميز', true).changed, true);
  assert.equal(classify('Pro معالج', true).changed, false);
});

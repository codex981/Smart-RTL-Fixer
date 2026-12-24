// The oracle is hand-directed native HTML. Never call the production classifier here.
// In RTL prose |...| delimits either one LTR run or two endpoints read from the right.
async function verifyMatrix(mode, seed = 23017) {
  const cases = [], failed = [], byGroup = {};
  const add = (group, text, shape = 'plain', dir = 'rtl', width = 434) =>
    cases.push({ group, text, shape, dir, width });
  const leads = [
    '*Mac Studio* بشريحة *M3 Ultra* هو الخيار الأنسب في هذه الحالة:',
    '*DGX Spark* — رغم أنه جهاز صغير، يعمل بكفاءة عالية.',
    '*Qwen3.8* عبارة عن نموذج لغوي يدعم عدة لغات مختلفة.',
    '*Model 512GB* مناسب للعمل على مشاريع الذكاء الاصطناعي الكبيرة.',
    '*Nova Z* برای پردازش متن فارسی و عربی مناسب است.',
    '*Studio* מתאים לעבודה שקטה בבית ובמשרד.',
    '*AMD Ryzen AI Max+ 395* من الخيارات المناسبة لتشغيل نماذج كبيرة محلياً.'
  ];
  for (const text of leads) for (const shape of ['chat', 'inline', 'legacy', 'stream']) add('lead', text, shape);
  for (const text of [
    '*مرحبا* is a greeting in the Arabic language.',
    '*درود* is the opening word in this Persian message.',
    '*שלום* es un saludo que se usa en varios idiomas.',
    '*العربية* は右から左へと書く言語です。',
    '*سلام* 这个词在这里是什么意思？'
  ]) for (const shape of ['reverse', 'inline']) add('reverse', text, shape, 'ltr');
  for (const token of [
    '$10,000–14,000', '10,000-14,000$', '$1,500–2,500', '€1.250,50–2.800,00', '۱٬۲۳۴٫۵۰–۲٬۳۴۵٫۷۵',
    '۱۲–34', '١٠–۲۴', '9–١٢', '۵۰ – ۷۵٪', '۴۵–۵۰%', '٨٫٥–12.75', '۱۰−۳۰', '۲۰—۳۰',
    '١٠٠٫٠١', '12٫۳۴', '١٢۳4', '۲٬۵۰۰٫۷۵', '۱۲۸GB', '۵۱۲ GB', '۲۰۰W',
    'AMD 395+', 'Max+ 395', 'C++', 'C#', 'A/B', 'USB-C', '819GB/s', 'AMD Ryzen AI Max+ 395',
    '۱۲۸–256GB', '۴٫۵٪', '٤٬٥٠٠$', 'USD ١٢٣٫٤٥', '١٢٨٫۵-256.75', '۲۳:۵۹', '۳٫۱۴', '۱۰٫٥'
  ]) {
    add('token', 'القيمة المقترحة هي |' + token + '|، بحسب الاختبار.');
    add('token', 'در این مثال مقدار (|' + token + '|) نمایش داده می‌شود۔', 'chat', 'rtl', 310);
  }
  for (const text of [
    'أسعار تجريبية لـ|10,000–14,000$| ثم |1,500–2,500$|.',
    'و|AMD 395+| جهاز صغير، يناسب الجميع.',
    'البرمجة بـ|C++| و|C#| شائعة هنا.',
    'الذاكرة |512GB| أسرع من |۱۲۸GB| في هذا المثال.',
    'در مسیر [|۱۰–۲۰|] روی دکمهٔ «بعدی» بزنید.',
    'القيمة (|1,500-۲٬۵۰۰$|)، والتاريخ 2026-12-24.',
    '١) الحاسوب |AMD 395+| مناسب لكافة الأعمال.',
    'العملات |€12–25|، |$30–50|، |۱۵–۴۰٪|.',
    'النموذج Qwen3-Coder يعمل مع Kimi وGLM وDeepSeek وMeta.',
    'هذا نصٌّ عَرَبيٌّ بِالتَّشكيلِ — فعلًا؟ نعم!',
    'كک يی ةۀ ئء ؤ‌و پچژگ، أهلاً بك في خانه.',
    'گچابپ‌يک متنی با نیم‌فاصله، وبالعربية كذلك.',
    'الحرف «ك» يختلف عن «ک»، وكذلك «ي» و«ی».',
    'بپ', 'ژج', 'يكی', 'کیك', 'یك؟', 'پ‌ب.', 'ك۝ی۔',
    'السعر: [((|١٢–۴۵|))]؛ اضغط هنا…',
    'نتيجة عشوائية 😄 (رابط [v3.1]) ← وِحدة.؟',
    '🧑‍💻 اختبار العلامات: {نصّ [مقدار (|۵۰–۷۵|)]}!',
    'قالت: «خواندن فارسی و العربية… OK؟»',
    'هل هذا صحيح؟ نعم؛ بالتأكيد، تمامًا.',
    'درجة الحرارة: |۱۲٫۳۴|°C؛ النتيجة جيدة.',
    'برای نمونه واژهٔ «می‌روم» در متن عربي.',
    'اردو میں آخری لفظ یہاں ہے۔ مثال ختم ہوئی۔',
    'آزمون ۱۲۳ abc بعد از آن (تکمیل شد).',
    'السهم ← من اليمين، والسهم → من اليسار.',
    'المسار r/LocalLLaMA مفيد للمتابعة.',
    'مرحباً بكم في إصدار v2.3.0 وتاريخ 2026-12-24.',
    'المُعرّف TX-41-70 ثابت، وكذلك 192.168.0.1.'
  ]) add('mixed', text, 'chat');
  for (const token of ['10,000-14,000$', '۱۲–34', '١٢٣—۴۵۶', '۲٬۵۰۰–۳٬۰۰۰', 'AMD 395+', 'C++',
      '۵۱۲ GB', '€1.250–2.000', '٣٫٥–4.5', '۲۰–۳۰٪', '٨–۹GB', '۴۵–۵۰%']) {
    add('split', 'قيمة الاختبار: |' + token + '|. هذا نص مختلط.', 'split');
    add('split', 'برای مثال (|' + token + '|) در این بخش آمده است.', 'split', 'rtl', 270);
  }
  // A repeatable sample of punctuation, digit systems, line widths and nesting.
  const pick = list => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return list[Math.floor(seed * list.length / 4294967296)];
  };
  const digits = ['0123456789', '٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹'];
  const number = n => String(n).replace(/\d/g, d => pick(digits)[+d]);
  for (let i = 0; i < 128; i++) {
    const [a,b] = pick([['(',')'], ['«','»'], ['[',']'], ['⟨','⟩'], ['{','}'], ['“','”'], ['(«','»)']]);
    const head = pick(['در این نمونه، شمارهٔ ', 'الكلمة يک وقيمتها ', 'گچ و بپ در نسخهٔ ', 'مقدار به‌روزرسانی ', 'النموذج التجريبي ورقمه ', 'مقدار یہ ہے ']);
    const value = number(101 + i) + pick(['-', '–', '—', ' − ', '–', ' - ']) + number(701 + i);
    const tail = pick(['، تمام.', '؛ تمام؟', '، پایان۔', '… جيد!', '۔', '.','، نسخهٔ Beta.']);
    const text = head + a + '|' + value + pick(['$', '', '٪', '%', '']) + '|' + b + tail;
    add('seeded', text, pick(['plain', 'chat', 'nested', 'legacy', 'inline', 'list']), 'rtl', pick([223, 298, 380, 650]));
  }

  const root = document.createElement('section');
  root.className = 'font-claude-response';
  document.body.append(root);
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  function render(item, reference) {
    const node = document.createElement(item.shape === 'legacy' ? 'div' : item.shape === 'list' ? 'li' : 'p');
    let parent = node;
    node.style.cssText = 'font:16px/26px Arial,sans-serif;margin:0;padding:0;width:' + item.width + 'px';
    if (reference) {
      node.setAttribute('contenteditable', 'false');
      node.dir = item.dir;
      node.style.setProperty('direction', item.dir, 'important');
      node.style.setProperty('text-align', 'start', 'important');
      node.style.setProperty('unicode-bidi', 'isolate', 'important');
    } else {
      if (item.shape === 'chat') node.dir = 'ltr';
      if (item.shape === 'reverse') node.dir = 'rtl';
      if (item.shape === 'legacy') node.setAttribute('align', 'left');
      if (item.shape === 'inline') {
        node.style.setProperty('text-align', 'left', 'important');
        node.style.setProperty('direction', 'ltr', 'important');
        node.style.setProperty('unicode-bidi', 'bidi-override', 'important');
      }
    }
    for (const tag of item.shape === 'nested' ? ['span', 'em', 'span'] : item.shape === 'legacy' ? ['font'] : []) {
      const wrapper = document.createElement(tag);
      parent.append(wrapper);
      parent = wrapper;
    }
    for (const [i, part] of item.text.split('*').entries()) {
      let dst = parent;
      if (i % 2) {
        dst = document.createElement('strong');
        parent.append(dst);
      }
      if (!reference && item.shape !== 'split') dst.append(part.replaceAll('|', ''));
      else for (const [index, value] of part.split('|').entries()) {
        if (index % 2 === 0) dst.append(value);
        else if (!reference) {
          for (const glyph of value) {
            const span = document.createElement('span');
            span.textContent = glyph;
            dst.append(span);
          }
        } else {
          const parts = /\p{Nd} *[-−–—] *\p{Nd}/u.test(value) ? value.split(/( *[-−–—] *)/) : [value];
          for (const [i, text] of parts.entries()) {
            if (i === 1) { dst.append(text); continue; }
            const token = document.createElement('bdi');
            token.dir = 'ltr';
            token.style.setProperty('unicode-bidi', 'isolate-override', 'important');
            const prefix = parts.length === 3 && !i && /^[$€£¥₹]/.test(text) ? text[0] : '';
            const suffix = i === 2 && /[$€£¥₹%٪]$/.test(text) ? text.at(-1) : '';
            token.textContent = text.slice(prefix.length, text.length - suffix.length);
            dst.append(prefix, token, suffix);
          }
        }
      }
    }
    // Joining reference strings removes artificial DOM boundaries at "%" and
    // "$". Firefox reports a different vertical font box before ⟩ when a
    // reference-only text node ends at that symbol. Keep the 1px tolerance.
    if (reference) node.normalize();
    root.append(node);
    return node;
  }
  function points(node) {
    const out = [];
    const bounds = node.getBoundingClientRect();
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const t = walker.currentNode;
      let offset = 0;
      for (const ch of t.data) {
        range.setStart(t, offset);
        offset += ch.length;
        range.setEnd(t, offset);
        const rect = range.getBoundingClientRect();
        out.push(rect.left - bounds.left, rect.top - bounds.top);
      }
    }
    return out;
  }
  try {
    for (let i = 0; i < cases.length; i += 24) {
      const pairs = cases.slice(i, i + 24).map(item => [item, render(item, false), render(item, true)]);
      for (const [item, actual] of pairs) {
        if (item.shape === 'stream') {
          const tail = actual.lastChild;
          const text = tail.data;
          tail.data = ' is streaming';
          await frame();
          tail.data = text;
        }
      }
      for (let j = 0; j < 5; j++) await frame();
      for (const [item, actual, reference] of pairs) {
        const a = points(actual), b = points(reference);
        const stats = byGroup[item.group] ??= { count: 0, failed: 0 };
        stats.count++;
        const mismatch = a.findIndex((value, k) => Math.abs(value - b[k]) > 1);
        if (!a.length || a.length !== b.length || actual.textContent !== item.text.replace(/[|*]/g, '') || mismatch >= 0) {
          stats.failed++;
          failed.push([cases.indexOf(item), item.shape, Math.floor(mismatch / 2), item.text]);
        }
      }
      root.replaceChildren();
    }
    return { mode, count: cases.length, byGroup, failed };
  } finally { root.remove(); }
}

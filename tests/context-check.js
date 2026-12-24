// Synthetic content only. Run in a local HTML document with Smart or Deep enabled.
async function verifyContext(mode) {
  const box = document.createElement('section');
  const cases = [];
  const problems = [];
  const waitForLayout = () => new Promise(resolve => {
    let left = 5;
    const next = () => --left ? requestAnimationFrame(next) : resolve();
    requestAnimationFrame(next);
  });
  function newBlock(tag, lead, tail) {
    const node = document.createElement(tag);
    const strong = document.createElement('strong');
    strong.textContent = lead;
    node.append(strong, document.createTextNode(tail));
    return node;
  }
  function add(name, dir, tag, lead, tail, customize = () => {}, parent = box) {
    const actual = newBlock(tag, lead, tail);
    customize(actual);
    const reference = newBlock(tag, lead, tail);
    reference.dir = dir;
    // Protect the reference from both modes without changing visible layout.
    reference.setAttribute('contenteditable', 'false');
    reference.style.setProperty('direction', dir, 'important');
    reference.style.setProperty('unicode-bidi', 'isolate', 'important');
    reference.style.setProperty('text-align', 'start', 'important');
    for (const node of [actual, reference]) {
      node.style.width = '490px';
      node.style.font = '16px/24px Arial, sans-serif';
      parent.append(node);
    }
    cases.push({name, actual, reference, text: actual.textContent});
    return actual;
  }
  const intro = ' بشريحة M3 Ultra هو أحد الخيارات المناسبة لهذا الاستخدام:';
  const arabic = ' — هذا الجهاز مناسب لأعمال كثيرة في المنزل.';
  try {
    const modern = document.createElement('div');
    modern.className = 'font-claude-response';
    box.append(modern);
    add('leading brand', 'rtl', 'p', 'Mac Studio', intro, el => el.dir = 'auto', modern);
    add('plain heading', 'rtl', 'h3', 'DGX Spark', arabic);
    add('legacy font', 'rtl', 'td', 'Example Pro', arabic, el => {
      el.setAttribute('align', 'left');
      const font = document.createElement('font');
      font.append(...el.childNodes);
      el.append(font);
    });
    add('legacy center', 'rtl', 'center', 'Model 9', arabic);
    add('CSS conflict', 'rtl', 'p', 'Studio', arabic, el => {
      el.style.cssText = 'unicode-bidi:bidi-override!important;direction:ltr!important;text-align:left!important';
    });
    add('RTL list', 'rtl', 'li', 'Studio', arabic);
    add('Hebrew', 'rtl', 'p', 'Model Z', ' מתאים לעבודה שקטה בבית ובמשרד.');
    add('Persian', 'rtl', 'div', 'Model Z', ' گزینه‌ای برای کارهای روزمره در خانه است.');
    add('reverse English', 'ltr', 'p', 'مرحبا', ' is a common greeting in Arabic.');
    add('reverse Spanish', 'ltr', 'p', 'שלום', ' tiene varios significados en español.');
    add('numbers', 'rtl', 'p', 'USB 3.2', ' يدعم نقل البيانات بمعدل 10 Gbps والتوصيل المباشر.');
    add('explicit dir', mode === 'deep' ? 'rtl' : 'ltr', 'p', 'Model Z', arabic, el => el.dir = 'ltr');
    const host = document.createElement('aside');
    const shadow = host.attachShadow({mode: 'open'});
    box.append(host);
    add('open shadow', 'rtl', 'p', 'Studio', arabic, () => {}, shadow);
    const streaming = newBlock('p', 'Studio', ' is ready.');
    const editable = newBlock('div', 'Studio', arabic);
    editable.contentEditable = 'true';
    const code = newBlock('pre', 'Studio', arabic);
    const price = document.createElement('p');
    const raw = 'مثال للنطاق السعري من $10,000–14,000 أو 20–40 في المثال الثاني.';
    price.textContent = raw;
    const untouched = document.createElement('p');
    untouched.textContent = 'التاريخ 2026-12-24 ورقم الجهاز TX-41-70 في السجل.';
    box.append(streaming, editable, code, price, untouched);
    document.body.append(box);
    await waitForLayout();
    const ends = [...price.querySelectorAll('bdi[dir=ltr]')];
    if (price.textContent !== raw || ends.map(el => el.textContent).join('|') !== '10,000|14,000|20|40' ||
        ends[0].getBoundingClientRect().left <= ends[1].getBoundingClientRect().left) problems.push('numeric ranges');
    if (untouched.querySelector('bdi')) problems.push('date or identifier');
    price.firstChild.appendData(' تحديث جديد.');
    await waitForLayout();
    if (price.textContent !== raw + ' تحديث جديد.') problems.push('append to split source');
    price.firstChild.data = 'اكتمل التحديث وأزيل النطاق.';
    streaming.lastChild.data = arabic;
    await waitForLayout();
    if (price.textContent !== 'اكتمل التحديث وأزيل النطاق.') problems.push('stale range after stream');
    if (getComputedStyle(streaming).direction !== 'rtl') problems.push('stream direction');
    streaming.lastChild.data = ' is ready again.';
    await waitForLayout();
    if (streaming.hasAttribute('style')) problems.push('stale inline override');
    if (code.hasAttribute('style') || editable.textContent !== 'Studio' + arabic ||
        editable.firstChild.localName !== 'strong' || getComputedStyle(editable).direction !== 'rtl') {
      problems.push('code and editor integrity');
    }
    function positions(node) {
      const rect = node.getBoundingClientRect();
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const points = [];
      while (walker.nextNode()) {
        const text = walker.currentNode;
        for (let i = 0; i < text.length; i++) {
          range.setStart(text, i);
          range.setEnd(text, i + 1);
          const r = range.getBoundingClientRect();
          points.push(r.left - rect.left, r.top - rect.top);
        }
      }
      return points;
    }
    for (const {name, actual, reference, text} of cases) {
      const expected = positions(reference);
      const real = positions(actual);
      if (actual.textContent !== text || expected.length !== real.length ||
        real.some((v, i) => Math.abs(v - expected[i]) > 1)) problems.push(name);
    }
    return { count: cases.length + 8, failures: problems };
  } finally { box.remove(); }
}

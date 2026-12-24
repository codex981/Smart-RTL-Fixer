// Run only in the local fixture. Compare glyph positions with a native reference
// paragraph, including line breaks, delimiters, and the two sides of a bold run.
async function verifyParagraphs() {
  const samples = [
    ['ar', 'rtl', 'يعني مصطلح ', 'Additional Usable PCIe Lanes from Motherboard', ' هو ',
      'عدد مسارات التوسعة الإضافية التي توفرها شريحة اللوحة الأم (Chipset) وحدها',
      '، بعيداً عن المسارات القادمة مباشرة من المعالج.'],
    ['ar', 'rtl', 'تُستخدم هذه المسارات لتشغيل القطع والمنافذ الإضافية في جهازك مثل:'],
    ['ar', 'rtl', 'تُستخدم هذه المسارات لتشغيل القطع والمنافذ الإضافية في جهازك مثل', ':'],
    ['he', 'rtl', 'המונח ', 'PCIe 5.0', ' מציין ממשק (Chipset) חדש:'],
    ['fa', 'rtl', 'منظور از ', 'PCIe Lanes', ' تعداد مسیرهای ارتباطی است:'],
    ['ur', 'rtl', 'اصطلاح ', 'PCIe Lanes', ' کا مطلب ہے:'],
    ['ckb', 'rtl', 'واتای ', 'PCIe', ' لە زمانی کوردیدا:'],
    ['dv', 'rtl', 'މިއީ ', 'PCIe', ' އެވެ:'],
    ['arc', 'rtl', 'ܫܠܡܐ ', 'PCIe', ' ܥܠܝܟܘܢ:'],
    ['en', 'ltr', 'The phrase ', 'مرحبا بالعالم', ' means “Hello world”:'],
    ['az', 'ltr', 'Söz ', 'سلام', ' belə oxunur:'],
    ['ja', 'ltr', '用語 ', 'שלום', ' の意味：'],
    ['ar', 'rtl', '🔹 2026 — مثال ', 'USB 3.2', ' على أجهزة مثل:']
  ];
  const container = document.createElement('section');
  const rules = new CSSStyleSheet();
  rules.replaceSync('#rtl-lab{font:16px/1.5 Arial,sans-serif;direction:ltr;text-align:left}' +
    '#rtl-lab > div{width:680px;margin:0;padding:0}' +
    '#rtl-lab .isolated span{unicode-bidi:isolate}' +
    '#rtl-lab > .reference{unicode-bidi:isolate!important;text-align:start!important}' +
    '#rtl-lab > .reference span{unicode-bidi:normal!important}');
  container.id = 'rtl-lab';
  document.adoptedStyleSheets.push(rules);
  document.body.append(container);
  const failures = [];
  let count = 0;
  try {
    const cases = [];
    for (const [index, [lang, dir, ...parts]] of samples.entries()) {
      for (const shape of ['plain', 'chunks', 'wrapped', 'isolated']) {
        const pair = [];
        for (const reference of [false, true]) {
          const block = document.createElement('div');
          if (reference) {
            block.dir = dir;
            block.className = 'reference';
          } else if (shape !== 'plain') block.setAttribute('data-sfc-cp', '');
          if (shape === 'isolated') block.classList.add('isolated');
          let parent = block;
          if (shape === 'wrapped') {
            parent = document.createElement('span');
            block.append(parent);
          }
          const nodes = [];
          for (const [i, text] of parts.entries()) {
            let child = parent;
            if (shape === 'chunks' || shape === 'isolated') {
              child = document.createElement('span');
              parent.append(child);
            }
            if (i % 2 && text.length > 1) {
              const bold = document.createElement('strong');
              child.append(bold);
              child = bold;
            }
            const node = document.createTextNode(text);
            child.append(node);
            nodes.push(node);
          }
          container.append(block);
          pair.push({block, nodes});
        }
        cases.push({name: lang + '-' + index + '/' + shape, pair});
      }
    }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const range = document.createRange();
    function positions({block, nodes}) {
      const base = block.getBoundingClientRect();
      const coords = [];
      for (const node of nodes) {
        let start = 0;
        for (const glyph of node.data) {
          range.setStart(node, start);
          start += glyph.length;
          range.setEnd(node, start);
          const r = range.getBoundingClientRect();
          coords.push(r.left - base.left, r.top - base.top);
        }
      }
      return coords;
    }
    for (const {name, pair} of cases) {
      count++;
      const [actual, expected] = pair.map(positions);
      const mismatch = actual.findIndex((v, i) => Math.abs(v - expected[i]) > 1);
      if (mismatch !== -1) failures.push(name + '@' + Math.floor(mismatch / 2));
    }
    return {count, failures};
  } finally {
    container.remove();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== rules);
  }
}

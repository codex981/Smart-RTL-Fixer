// Synthetic composer. Assert the direction of actual glyphs, not just the string.
async function verifyEditors(marks) {
  let count = 0;
  const failures = [];
  function check(ok, name) { count++; if (!ok) failures.push(name); }
  async function settle() {
    for (let i = 0; i < 6; i++) await new Promise(resolve => requestAnimationFrame(resolve));
  }
  function make(tag, parent, value = '') {
    const el = document.createElement(tag);
    if (value) el.append(value);
    parent.append(el);
    return el;
  }
  const root = make('section', document.body);
  root.style.cssText = 'width:760px;font:16px/24px Arial';
  const line = 'Mac Studio بشريحة M3 Ultra هو أحد الخيارات المناسبة لهذا الاستخدام:';
  const price = 'السعر المقترح من 10,000-14,000$ للجهاز.';
  const strip = text => text.replace(/[\u200e\u200f\u2066\u2069]/gu, '');
  const annotated = text => strip(text) !== text;
  const direction = el => getComputedStyle(el).direction;
  const paste = el => el.dispatchEvent(new InputEvent('input', {
    bubbles: true, composed: true, inputType: 'insertFromPaste'
  }));
  function glyph(el, needle) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode, i = node.data.indexOf(needle);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(node, i);
      r.setEnd(node, i + needle.length);
      return r.getBoundingClientRect().left;
    }
    return NaN;
  }
  try {
    const article = make('article', root);
    const answer = make('p', article, price);
    const reverse = make('p', article, 'مثال تنازلي من 14,000-10,000$ فقط.');
    const en = make('p', article, 'Prices range from 10,000-14,000$ for this example.');
    const host = make('div', root);
    host.className = 'ProseMirror';
    host.contentEditable = 'true';
    host.setAttribute('role', 'textbox');
    host.dir = 'ltr';
    const intro = make('p', host);
    const strong = make('strong', intro, 'Mac Studio');
    intro.append(line.slice(10));
    const mixed = make('p', make('li', make('ul', host)), price);
    const textNode = mixed.firstChild;
    const model = make('p', host, 'مثال عربي للنموذج AMD 395+ في هذه الفئة.');
    const english = make('p', host, 'English paragraph.');
    const protectedPart = make('div', host, price);
    protectedPart.contentEditable = 'false';
    const secret = make('input', root);
    secret.type = 'password';
    secret.value = price;
    const otp = make('input', root);
    otp.autocomplete = 'one-time-code';
    otp.value = price;
    const code = make('textarea', make('div', root));
    code.parentElement.className = 'cm-editor';
    code.value = price;
    const nav = make('nav', root);
    const search = make('input', nav);
    search.type = 'search';
    search.value = line;
    const field = make('textarea', root);
    const short = make('textarea', root);
    short.maxLength = price.length;
    short.value = price;
    const plain = make('div', root, 'Studio برای استفاده در خانه مناسب است.');
    plain.setAttribute('contenteditable', 'plaintext-only');
    const shadow = make('div', root).attachShadow({ mode: 'open' });
    const shadowField = make('input', shadow);
    shadowField.value = line;
    const prior = make('textarea', root);
    const long = make('textarea', root);
    long.value = price.repeat(160);
    prior.value = '\u200f' + price;
    const selection = getSelection();
    selection.setBaseAndExtent(textNode, price.indexOf('للجهاز'), textNode, price.indexOf('للجهاز') + 6);
    await settle();
    check(answer.textContent === price && glyph(answer,'10,000') > glyph(answer,'14,000'), 'first on right');
    check(glyph(answer, '$') < glyph(answer, '14,000'), 'currency outside range');
    check(glyph(reverse,'14,000') > glyph(reverse,'10,000'), 'do not sort');
    check(glyph(en,'14,000') > glyph(en,'10,000') && !en.querySelector('bdi'), 'English range');
    check(direction(intro) === 'rtl' && intro.firstChild === strong && intro.textContent === line, 'rich lead');
    check(direction(english) === 'ltr' && !annotated(english.textContent), 'English in rich field');
    check(direction(mixed) === 'rtl' && mixed.firstChild === textNode && !mixed.querySelector('bdi'), 'list without markup');
    check(direction(mixed.parentElement) === 'rtl', 'list marker');
    check(!mixed.hasAttribute('style') && !intro.hasAttribute('style'), 'no rich paragraph attributes');
    check(strip(mixed.textContent) === price && annotated(mixed.textContent) === marks, 'draft value');
    check(selection.toString() === 'للجهاز', 'rich selection');
    selection.removeAllRanges();
    if (marks) {
      check(glyph(mixed, '10,000') > glyph(mixed, '14,000') && glyph(mixed, '$') < glyph(mixed, '14,000'), 'rich range geometry');
      check(glyph(model, '+') > glyph(model, '395'), 'rich suffix geometry');
    }
    check(direction(plain) === 'rtl', 'plaintext-only');
    check(direction(search) === 'rtl' && search.value === line, 'navigation search');
    check(direction(shadowField) === 'rtl', 'shadow search');
    check(protectedPart.textContent === price && !protectedPart.hasAttribute('style'), 'read-only subtree');
    check(prior.value === '\u200f' + price, 'existing bidi controls');
    check(short.value === price, 'maxlength');
    check(long.value === price.repeat(160) && getComputedStyle(long).unicodeBidi === 'plaintext', 'large paste');
    for (const el of [secret, otp, code]) check(el.value === price && !el.hasAttribute('style'), 'protected ' + (el.autocomplete || el.type));
    host.insertBefore(english, intro);
    await settle();
    check(direction(intro) === 'rtl' && direction(english) === 'ltr', 'reordered blocks');
    const lines = line + '\n' + price + '\nEnglish final line.';
    field.value = lines;
    field.setSelectionRange(lines.indexOf('English'), lines.indexOf('English') + 7, 'backward');
    paste(field);
    await settle();
    check(strip(field.value) === lines && annotated(field.value) === marks, 'multiline paste');
    check(field.value.slice(field.selectionStart, field.selectionEnd) === 'English' &&
      field.selectionDirection === 'backward', 'native selection');
    check(getComputedStyle(field).unicodeBidi === 'plaintext', 'per line');
    const once = field.value;
    paste(field);
    await settle();
    check(field.value === once, 'no duplicate marks');
    const empty = make('div', root);
    empty.contentEditable = 'true';
    const live = make('p', empty, 'Sample');
    await settle();
    live.firstChild.data = price;
    paste(empty);
    await settle();
    check(direction(live) === 'rtl' && strip(live.textContent) === price &&
      annotated(live.textContent) === marks, 'paste into existing rich block');
    search.dispatchEvent(new CompositionEvent('compositionstart', {bubbles:true}));
    search.value = 'English now';
    search.dispatchEvent(new InputEvent('input', {bubbles:true, isComposing:true}));
    await settle();
    check(direction(search) === 'rtl', 'IME untouched');
    search.dispatchEvent(new CompositionEvent('compositionend', {bubbles:true}));
    await settle();
    check(direction(search) === 'ltr', 'IME done');
    shadowField.value = 'Another trial';
    paste(shadowField);
    await settle();
    check(direction(shadowField) === 'ltr', 'shadow input');
    return { count, failures };
  } finally { root.remove(); }
}

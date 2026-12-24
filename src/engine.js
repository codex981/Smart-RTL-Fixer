// Also passed as a standalone function to scripting.executeScript. Keep it self-contained.
function applyMode(mode, expectedOrigin, fromStorage = false) {
  if (globalThis.origin !== expectedOrigin || !/^https?:\/\//.test(expectedOrigin) ||
      document.contentType !== 'text/html') return null;

  const previous = globalThis.__smartRTL;
  if (fromStorage && previous) return previous.mode; // a manual action won the startup race
  if (!['rtl', 'ltr', 'auto', 'smart', 'deep', 'off'].includes(mode)) return null;

  const root = document.documentElement;
  if (!root) return null;
  const forced = mode === 'rtl' || mode === 'ltr' || mode === 'auto';

  // Let the browser resolve each paragraph, including text streamed after activation.
  const protectedText = 'pre, code, kbd, samp, .code-block, .monaco-editor, .cm-editor, .CodeMirror, .ace_editor';
  const skip = protectedText + ', bdi, bdo, svg, math, [contenteditable], [role="toolbar"], button, nav, ' +
    'input[type="password"], input[type="email"], input[type="url"], input[type="tel"], select';
  const smart = 'p, li, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, figcaption, caption, td, th, ' +
    'textarea, input[type="text"], input[type="search"], input[name="q"]:not([type]), ' +
    '[role="heading"], [role="paragraph"], [data-message-author-role] .whitespace-pre-wrap, ' +
    '.markdown > div, .prose > div, [data-is-streaming] > div, [data-testid="tweetText"], ' +
    '#search [data-sncf], #search .VwiC3b, #search [role="text"], [data-sfc-cp] > span';
  const extra = ', div, article, main, section, summary, address, label, [role="article"], [role="listitem"]';
  const bidi = ':where(' + smart + (mode === 'deep' ? extra : '') + ')' +
    ':not(:is(' + skip + '), :is(' + skip + ') *)' +
    (mode === 'smart' ? ':not([dir])' : '') +
    '{unicode-bidi:plaintext!important;text-align:start!important}';
  const guard = ':is(' + protectedText + '){direction:ltr!important;text-align:left!important;unicode-bidi:isolate!important}';

  // Only remove a sheet we created. No page IDs, text, markup or inline styles are touched.
  const oldSheet = previous?.sheet;
  let sheet = null;
  if (mode !== 'off') {
    sheet = new CSSStyleSheet();
    sheet.replaceSync((forced ? '' : bidi) + guard);
  }
  if (sheet || oldSheet) {
    const sheets = Array.from(document.adoptedStyleSheets).filter(item => item !== oldSheet);
    if (sheet) sheets.push(sheet);
    document.adoptedStyleSheets = sheets;
  }

  // Preserve an author's dir (including an absent or empty attribute), even across mode changes.
  const current = root.getAttribute('dir');
  const owned = previous?.forced && current === previous.mode;
  const original = owned ? previous.original : current;
  if (forced) root.setAttribute('dir', mode);
  else if (owned) {
    if (original === null) root.removeAttribute('dir');
    else root.setAttribute('dir', original);
  }
  globalThis.__smartRTL = { mode, sheet, original, forced };
  return mode;
}

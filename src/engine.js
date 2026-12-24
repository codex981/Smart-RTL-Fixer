// Also passed as a standalone function to scripting.executeScript. Keep it self-contained.
function applyMode(mode, expectedOrigin, fromStorage = false) {
  if (globalThis.origin !== expectedOrigin || !/^https?:\/\//.test(expectedOrigin) ||
      document.contentType !== 'text/html') return null;

  // Include paragraph helpers here.

  const previous = globalThis.__smartRTL;
  if (fromStorage && previous) return previous.mode; // a manual action won the startup race
  if (!['rtl', 'ltr', 'auto', 'smart', 'deep', 'off'].includes(mode)) return null;

  const root = document.documentElement;
  if (!root) return null;
  const forced = mode === 'rtl' || mode === 'ltr' || mode === 'auto';

  // Let the browser resolve each paragraph, including text streamed after activation.
  const protectedText = 'pre, code, kbd, samp, .code-block, .monaco-editor, .cm-editor, .CodeMirror, .ace_editor';
  const skip = protectedText + ', bdi, bdo, svg, math, [contenteditable], [role="toolbar"], [role="button"], button, nav, ' +
    'input[type="password"], input[type="email"], input[type="url"], input[type="tel"], select';
  // On an inline span, plaintext isolates that fragment from its siblings. Put it
  // on the paragraph instead, including unlabelled divs containing only phrasing content.
  const inline = 'span, strong, b, em, i, mark, small, u, s, del, ins, sup, sub, abbr, cite, time, a, font, big';
  const phrasing = inline + ', br, wbr, bdi, bdo, code, kbd, samp, img, ruby, q';
  const textDiv = 'div:not(:empty):not(:has(> :not(:is(' + phrasing + '))))';
  const paragraphs = 'p, li, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, figcaption, caption, td, th, center, ' +
    'textarea, input[type="text"], input[type="search"], input[name="q"]:not([type]), ' +
    'div:is([role="heading"],[role="paragraph"],[role="text"],[data-sfc-cp],[data-sncf],.VwiC3b,' +
    '[data-testid="tweetText"]), [data-message-author-role] div.whitespace-pre-wrap, ' +
    '.markdown > div, .prose > div, [data-is-streaming] > div';
  const extra = 'div, article, main, section, summary, address, [role="article"], [role="listitem"]';
  const eligible = ':not(:is(' + skip + '), :is(' + skip + ') *)';
  const blocks = ':where(' + paragraphs + ', ' + (mode === 'deep' ? extra : textDiv) + ')' +
    eligible + (mode === 'smart' ? ':not([dir="ltr" i],[dir="rtl" i])' : '');
  const bidi = blocks + '{unicode-bidi:plaintext!important;text-align:start!important}' +
    // Restore continuity if a search result stylesheet isolates ordinary emphasis or spans.
    // Deliberate direction boundaries (dir, bdi, bdo) and code retain their semantics.
    ':where(p,li,td,th,blockquote,[role="paragraph"],.markdown,.prose,.font-claude-response,' +
    '[data-sfc-cp], [data-sncf], #search, [data-hveid]) :where(' + inline + ')' +
    eligible + ':not([dir]){unicode-bidi:normal!important}';
  const guard = ':is(' + protectedText + '){direction:ltr!important;text-align:left!important;unicode-bidi:isolate!important}';

  // Undo only the previous session's formatting. Never rewrite text or markup.
  previous?.dispose?.();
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
  const dispose = (mode === 'smart' || mode === 'deep') && document.createTreeWalker
    ? watchParagraphs(mode, sheet, skip) : null;
  globalThis.__smartRTL = { mode, sheet, original, forced, dispose };
  return mode;
}

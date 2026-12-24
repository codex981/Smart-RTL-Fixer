// Plain-text controls cannot contain HTML isolates. Only opt-in drafts get
// Unicode controls. Never build a new HTML tree, or reverse a character.
function draftMarks(text, findTokens, lead = false) {
  const marks = [];
  if (text.length > 4096 || /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(text)) return marks;
  const lines = text.split(/[\n\u2029]/);
  if (lines.length > 64) return marks;
  let base = 0;
  for (const line of lines) {
    if (line.length <= 768 && !/https?:\/\/|@|[\x60<>]/i.test(line)) {
      const guess = paragraphDirection(line, lead);
      // In plaintext a line that starts with a foreign name needs a strong base.
      if (lines.length > 1 && guess?.changed) {
        marks.push([base, guess.direction === 'rtl' ? '\u200f' : '\u200e']);
      }
      if (guess?.direction === 'rtl') {
        for (const token of displayTokens(findTokens(line))) {
          const start = base + token.index;
          marks.push([start, '\u2066'], [start + token[0].length, '\u2069']);
        }
      }
    }
    if (marks.length >= 64) {
      // End on a balanced isolate even when a line crosses the budget.
      if (marks[63][1] === '\u2066') marks.length = 63;
      else marks.length = 64;
      break;
    }
    base += line.length + 1;
  }
  return marks;
}

// ProseMirror and similar editors may rebuild their document when attributes
// on paragraphs change. Attach one temporary hook to the editor root and put
// child styles in the extension's sheet. Never write into a paragraph's markup.
function editorRules(sheet) {
  const hosts = new Map(), dirty = new Set(), unused = [];
  const hook = 'data-srtl-' + Math.random().toString(36).slice(2);
  let serial = 0;

  function release(host, item) {
    if (host.getAttribute(hook) === item.id) host.removeAttribute(hook);
    hosts.delete(host);
    for (const rule of item.rules.values()) {
      rule.selectorText = ':not(*)';
      unused.push(rule);
    }
  }
  function set(host, block, base, bidi) {
    let item = hosts.get(host);
    if (!item) {
      if (!base) return;
      item = {id: String(++serial), blocks: new Map(), rules: new Map()};
      hosts.set(host, item);
      host.setAttribute(hook, item.id);
    }
    const key = base ? base + ' ' + bidi : undefined;
    if (item.blocks.get(block) === key) return;
    if (key) item.blocks.set(block, key);
    else item.blocks.delete(block);
    dirty.add(host);
  }
  function changed(host) {
    if (hosts.has(host)) dirty.add(host);
  }
  function flush() {
    for (const host of dirty) {
      const item = hosts.get(host);
      if (!item) continue;
      const groups = new Map(), paths = new Map([[host, '[' + hook + '="' + item.id + '"]']]);
      const indexed = new Set();
      function path(el, depth) {
        if (paths.has(el)) return paths.get(el);
        if (!el || depth > 12) return null;
        const parent = path(el.parentElement, depth + 1);
        if (!parent || indexed.has(el.parentElement)) return null;
        indexed.add(el.parentElement);
        // Cache siblings once instead of counting preceding siblings per block.
        let i = 0;
        for (const child of el.parentElement.children) {
          if (++i > 512) break;
          paths.set(child, parent + '>:nth-child(' + i + ')');
        }
        return paths.get(el);
      }
      for (const [block, key] of item.blocks) {
        if (!host.contains(block) || !host.isConnected) { item.blocks.delete(block); continue; }
        const selector = path(block, 0);
        if (!selector) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(selector);
      }
      if (!groups.size) { release(host, item); continue; }
      for (const [key, rule] of item.rules) if (!groups.has(key)) rule.selectorText = ':not(*)';
      for (const [key, selectors] of groups) {
        let rule = item.rules.get(key);
        if (!rule) {
          const [base, bidi] = key.split(' ');
          rule = unused.pop() || sheet.cssRules[sheet.insertRule(':not(*){}', sheet.cssRules.length)];
          rule.style.cssText = 'direction:' + base + '!important;unicode-bidi:' + bidi +
            '!important;text-align:start!important';
          item.rules.set(key, rule);
        }
        rule.selectorText = selectors.join(',');
      }
    }
    dirty.clear();
  }
  function prune() {
    for (const [host, item] of hosts) if (!host.isConnected) release(host, item);
  }
  function dispose() {
    for (const [host, item] of hosts) release(host, item);
  }
  return { set, changed, flush, prune, dispose };
}

function draftEditors(enabled, findTokens, format, pending, subtrees, schedule, protectedText, sheet) {
  const rules = editorRules(sheet);
  const selector = 'input, textarea, [contenteditable], [role="textbox"], [role="searchbox"]';
  const excluded = protectedText + ', [hidden], [inert], [aria-hidden="true"], [aria-disabled="true"], ' +
    '[aria-readonly="true"], [contenteditable="false" i], [role="spinbutton"], [role="combobox"][aria-autocomplete="inline"]';
  const composing = new WeakSet();
  const seen = new WeakSet();
  const pasted = new Set();
  const owned = new Map(); // node => positions and controls only, never draft text
  const events = ['input', 'compositionstart', 'compositionend', 'focusin', 'paste'];
  const native = host => host.matches('input, textarea');
  const isField = el => el.matches(selector);
  function allowed(host) {
    if (host.closest(excluded) || host.matches(':disabled, [readonly], [inputmode="numeric"], [inputmode="decimal"]')) return false;
    if (host.localName === 'input' && !['text', 'search'].includes(host.type)) return false;
    const completion = host.getAttribute('autocomplete');
    if (completion && !/^(on|off)$/i.test(completion)) return false;
    const id = (host.getAttribute('name') || '') + ' ' + host.id;
    return !/pass(word|code)?|secret|token|otp|card|credit|ccnum|cv[cv]|csc|pin\b|auth|login|user.?name|iban|account|ssn/i.test(id);
  }

  function onEdit(event) {
    const target = event.composedPath()[0];
    const host = target.closest?.(selector);
    if (!host || !allowed(host)) return;
    if (event.type === 'compositionstart' || event.isComposing) {
      composing.add(host);
      return;
    }
    if (event.type === 'compositionend') composing.delete(host);
    if (composing.has(host)) return;
    const paste = event.type === 'paste' || event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop';
    if (paste && enabled) pasted.add(host);
    if (native(host)) pending.add(host);
    else if (paste || event.type === 'compositionend') subtrees.add(host);
    else return; // the observer already queues only the affected rich paragraph
    schedule();
  }

  // Work backwards so every offset still refers to the unmodified source.
  // Native selections are offsets in the value. Live DOM Ranges track insertData.
  function edit(node, marks, remove) {
    const field = node.nodeType === 1;
    if (!field) {
      const selection = document.getSelection();
      const advance = !remove && selection?.isCollapsed && selection.anchorNode === node &&
        marks.some(([pos, ch]) => pos === selection.anchorOffset && ch === '\u2069');
      for (let i = marks.length - 1; i >= 0; i--) {
        const [pos, ch] = marks[i];
        if (remove) node.deleteData(pos, 1);
        else node.insertData(pos, ch);
      }
      if (advance && selection.anchorNode === node) selection.collapse(node, selection.anchorOffset + 1);
      return;
    }
    const { selectionStart, selectionEnd, selectionDirection, scrollTop, scrollLeft } = node;
    let value = node.value;
    let start = selectionStart, end = selectionEnd;
    for (let i = marks.length - 1; i >= 0; i--) {
      const [pos, ch] = marks[i];
      value = value.slice(0, pos) + (remove ? '' : ch) + value.slice(pos + Number(remove));
      if (pos < selectionStart || (!remove && pos === selectionStart)) start += remove ? -1 : 1;
      if (pos < selectionEnd) end += remove ? -1 : 1;
    }
    if (selectionStart === selectionEnd) end = start;
    node.setRangeText(value, 0, node.value.length);
    node.setSelectionRange(start, end, selectionDirection);
    node.scrollTop = scrollTop;
    node.scrollLeft = scrollLeft;
    node.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
  }

  function rewrite(host, sample, pieces, lead) {
    const marks = draftMarks(sample, findTokens, lead);
    if (!marks.length) return;
    if (native(host)) {
      if (host.hasAttribute('pattern') || (host.maxLength >= 0 && sample.length + marks.length > host.maxLength)) return;
      owned.set(host, marks.map(([p, c], i) => [p + i, c]));
      edit(host, marks, false);
      return;
    }
    for (const {node, start, end} of pieces) {
      const local = [];
      for (let i = 0; i < marks.length; i++) {
        const [pos, ch] = marks[i];
        if (ch === '\u2066') {
          const stop = marks[++i][0];
          if (pos >= start && stop <= end) local.push([pos - start, ch], [stop - start, '\u2069']);
        } else if (pos >= start && pos < end) local.push([pos - start, ch]);
      }
      if (!local.length || node.parentElement.closest('a, span[dir], bdi, bdo')) continue;
      owned.set(node, local.map(([p, c], i) => [p + i, c]));
      edit(node, local, false);
    }
  }

  function inspect(block, host, collect) {
    if (!allowed(host) || block.closest(excluded)) {
      if (host === block) format(block, null);
      else rules.set(host, block, null);
      return;
    }
    if (composing.has(host)) return;
    const field = native(host);
    const initial = !seen.has(block);
    seen.add(block);
    const canWrite = enabled && (initial || pasted.has(host)) && (field || host.isContentEditable);
    let sample, pieces, lead;
    if (field) {
      if (host.textLength > 4096) {
        format(host, host.dir === 'rtl' ? 'rtl' : 'ltr', 'plaintext');
        return;
      }
      sample = host.value;
    } else {
      ({ sample, pieces, lead } = collect());
    }
    // Rich editors commonly put a paragraph inside each list item. Give the
    // marker its paragraph's direction without reading the paragraph twice.
    if (block.localName === 'li' && !sample.trim()) return;
    const multi = /[\n\u2029]/.test(sample);
    const guess = paragraphDirection(sample.slice(0, 768), lead);
    const base = guess?.direction || (/\p{L}/u.test(sample) ? 'ltr' : null);
    const bidi = multi ? 'plaintext' : 'isolate';
    if (host === block) format(block, base, bidi);
    else {
      rules.set(host, block, base, bidi);
      const item = block.parentElement;
      if (item !== host && item?.localName === 'li' && item.firstElementChild === block) {
        rules.set(host, item, base, 'isolate');
      }
    }
    if (canWrite && (guess || multi) && (field || pieces.length)) rewrite(host, sample, pieces, lead);
  }

  function prune() {
    rules.prune();
    for (const node of owned.keys()) if (!node.isConnected) owned.delete(node);
  }
  function dispose() {
    rules.dispose();
    for (const type of events) document.removeEventListener(type, onEdit, true);
    for (const [node, marks] of owned) {
      const host = node.nodeType === 1 ? node : node.parentElement?.closest(selector);
      if (!host?.isConnected || !allowed(host) || composing.has(host)) continue;
      const value = node.nodeType === 1 ? node.value : node.data;
      // If the editor has replaced or changed controls, ownership is uncertain.
      if (marks.every(([p, ch]) => value[p] === ch)) edit(node, marks, true);
    }
    owned.clear();
  }
  for (const type of events) document.addEventListener(type, onEdit, true);
  return { selector, isField, inspect, prune, dispose, changed: rules.changed, flush: rules.flush,
    settled: () => pasted.clear() };
}

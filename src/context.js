// Local to one isolated extension world and one document. Never retain text samples.
function watchParagraphs(mode, sheet, protectedSelector, protectedNodes, marks) {
  const hidden = ', script, style, noscript, template, option, [hidden], [aria-hidden="true"], [contenteditable="false" i]';
  const skip = protectedSelector + hidden + ', [role="menu"], [role="navigation"]';
  const reject = protectedNodes + hidden;
  const candidate = 'p, li, dt, dd, h1, h2, h3, h4, h5, h6, td, th, caption, blockquote, figcaption, ' +
    'div, center, summary, address, [role="paragraph"], [role="heading"], [role="listitem"]' +
    (mode === 'deep' ? ', article, section, main' : '');
  const inline = 'span, b, strong, i, em, mark, small, u, s, del, ins, sup, sub, abbr, cite, time, a, font, big, q';
  const styles = new Map();
  const shadows = new Set();
  const findTokens = tokenMatcher();
  // Chat renderers may guess dir from the first word of an answer. Correct the
  // visual base in prose, retaining the author's attributes and inline boundaries.
  const answer = '.font-claude-response, [data-is-streaming], [data-message-author-role], ' +
    '[data-message-id], [data-testid="assistant-message"], [data-testid="chat-message"], ' +
    '[role="log"], [data-testid="conversation-turn"]';
  const claude = /(^|\.)claude\.ai$/i.test(location.hostname);
  const ranges = new Map();
  const stable = new Set();
  const fragmentOwners = new WeakMap();
  const groups = new Set();

  function ltrToken() {
    const isolate = document.createElement('bdi');
    isolate.dir = 'ltr';
    // AN digits can reorder around a dash even in a plain LTR isolate. Only
    // tokens accepted by the strict grammar receive this visual override.
    isolate.style.setProperty('unicode-bidi', 'isolate-override', 'important');
    isolate.style.setProperty('direction', 'ltr', 'important');
    return isolate;
  }

  function ungroup(group) {
    groups.delete(group);
    if (group.parentNode) group.replaceWith(...group.childNodes);
  }

  function groupFragments(sample, pieces) {
    // Group only whole, adjacent, passive fragments. Never clone the site's
    // elements, split links, or move a partial formatting subtree.
    for (const match of displayTokens(findTokens(sample))) {
      const start = match.index, end = start + match[0].length;
      const run = pieces.filter(p => p.start >= start && p.end <= end);
      if (!run.length || (run.length === 1 && !match.endpoint) ||
          run[0].start !== start || run.at(-1).end !== end) continue;
      const nodes = run.map(({node}) => {
        const parent = node.parentElement;
        return parent.childNodes.length === 1 && parent.matches('span,b,strong,i,em,font')
          ? parent : node;
      });
      const parent = nodes[0].parentElement;
      if (!parent || parent.closest(skip + ', a, [role=link]') ||
          nodes.some((el, i) => el.parentNode !== parent || (i && nodes[i-1].nextSibling !== el) ||
            el.hasAttribute?.('tabindex') || el.hasAttribute?.('role') ||
            document.getSelection()?.containsNode(el, true))) continue;
      const after = nodes.at(-1).nextSibling;
      const group = ltrToken();
      group.append(...nodes);
      parent.insertBefore(group, after);
      groups.add(group);
    }
  }

  function release(source, previous = null) {
    const item = ranges.get(source);
    if (!item) return;
    item.changes.disconnect();
    ranges.delete(source);
    let next = source.nextSibling;
    const intact = item.parts.every(part => {
      if (next !== part || (part.nodeType === 1 && (part.childNodes.length !== 1 || part.firstChild.nodeType !== 3))) return false;
      next = next.nextSibling;
      return true;
    });
    if (intact && !item.edited) {
      // A renderer may overwrite the original text node or append a new chunk
      // to it. For an append, rejoin the split text before the incoming chunk.
      const tail = item.parts.map(part => part.nodeType === 3 ? part.data : part.firstChild.data).join('');
      if (previous === null) source.appendData(tail);
      else if (previous && source.data.startsWith(previous) && !source.data.startsWith(tail, previous.length)) {
        source.insertData(previous.length, tail);
      }
      for (const part of item.parts) part.remove();
    } else {
      // Do not discard independent edits made to a fragment by the page.
      for (const part of item.parts) {
        if (part.nodeType === 1 && part.parentNode) part.replaceWith(...part.childNodes);
      }
    }
  }

  function isolateRanges(node) {
    if (!node.isConnected || !node.parentElement || node.parentElement.closest(skip + ', a, span[dir], strong[dir]') ||
        node.length > 768 || ranges.has(node) || document.getSelection()?.containsNode(node, true)) return;
    const matches = displayTokens(findTokens(node.data));
    if (!matches.length) return;
    const parts = [];
    for (const match of matches.reverse()) {
      const after = node.splitText(match.index + match[0].length);
      const value = node.splitText(match.index);
      const isolate = ltrToken();
      value.replaceWith(isolate);
      isolate.append(value);
      parts.unshift(isolate, after);
    }
    // Request an old value only for this short, split text node, never a page tree.
    const changes = new MutationObserver(records => release(node, records[0].oldValue));
    changes.observe(node, { characterData: true, characterDataOldValue: true });
    const item = { parts, changes };
    ranges.set(node, item);
    for (const part of parts) {
      fragmentOwners.set(part, item);
      if (part.firstChild) fragmentOwners.set(part.firstChild, item);
    }
  }
  const pending = new Set();
  const subtrees = new Set();
  let frame = 0, walker, initial, prune = false;
  const editors = draftEditors(marks, findTokens, format, pending, subtrees, schedule, protectedNodes, sheet);

  function restore(el) {
    const old = styles.get(el);
    if (!old) return;
    styles.delete(el);
    for (const [key, value, priority, applied] of old.properties) {
      if (el.style.getPropertyValue(key) === applied && el.style.getPropertyPriority(key) === 'important') {
        el.style.setProperty(key, value, priority);
      }
    }
    if (!old.hadStyle && el.getAttribute('style') === '') el.removeAttribute('style');
  }

  function format(el, direction, bidi = 'isolate') {
    const old = styles.get(el);
    if (old?.direction === direction && old.bidi === bidi) return;
    restore(el);
    if (!direction) return;
    const changes = { direction, 'unicode-bidi': bidi, 'text-align': 'start' };
    const properties = [];
    styles.set(el, { direction, bidi, properties, hadStyle: el.hasAttribute('style') });
    for (const [key, value] of Object.entries(changes)) {
      properties.push([key, el.style.getPropertyValue(key), el.style.getPropertyPriority(key), value]);
      el.style.setProperty(key, value, 'important');
    }
  }

  function readParagraph(block) {
    let sample = '', count = 0, lead = false;
    const pieces = [];
    // Walk only inline descendants. A page shell must not inherit a child's language.
    function collect(parent, depth) {
      for (let node = parent.firstChild; node && sample.length < 768 && ++count <= 64; node = node.nextSibling) {
        if (node.nodeType === 3) {
          const fragment = node.substringData(0, 768 - sample.length);
          if (fragment && fragment.length === node.length) {
            pieces.push({node, start: sample.length, end: sample.length + fragment.length});
          }
          sample += fragment;
        } else if (node.nodeType === 1) {
          if (node.localName === 'br') { sample += '\u2029'; continue; }
          if (!node.matches(inline) || node.matches(skip) || node.hasAttribute('dir')) {
            sample += ' ';
            continue;
          }
          if (depth < 10) {
            if ((node.localName === 'strong' || node.localName === 'b') && !sample.trim()) lead = true;
            collect(node, depth + 1);
          }
        }
      }
    }
    collect(block, 0);
    return { sample, lead, pieces };
  }

  function inspect(block) {
    if (!block.isConnected || !block.style) { restore(block); return; }
    if (block.closest(skip)) {
      const host = block.closest(editors.selector);
      if (host) editors.inspect(block, host, () => readParagraph(block));
      else restore(block);
      return;
    }
    const declared = block.getAttribute('dir')?.toLowerCase();
    const fixed = declared === 'rtl' || declared === 'ltr';
    const respect = mode === 'smart' && fixed && !(block.closest(answer) ||
      (claude && block.matches('p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote,[role="paragraph"]')));
    const { sample, lead, pieces } = readParagraph(block);
    // Keep independent lines on native plaintext if their bases disagree.
    let result = paragraphDirection(sample, lead);
    if (sample.includes('\u2029')) {
      const lines = sample.split('\u2029').filter(line => /\p{L}/u.test(line));
      if (lines.some(line => (paragraphDirection(line, lead)?.direction ?? 'ltr') !== result?.direction)) result = null;
    }
    if ((respect ? declared : result?.direction) === 'rtl' &&
        /[+#–—−%٪$€£¥₹٫٬\u0660-\u0669\u06f0-\u06f9-]|(?:USD|EUR|GBP|CAD|AUD) ?\d/u.test(sample)) {
      if (pieces.length > 1) groupFragments(sample, pieces);
      for (const piece of pieces) {
        if (/[+#\p{Nd}]/u.test(sample.slice(piece.start, piece.end))) stable.add(piece.node);
      }
    }
    if (respect) { restore(block); return; }
    const conflict = block.localName === 'li' || block.hasAttribute('align') ||
      block.hasAttribute('dir') || block.style.getPropertyPriority('direction') ||
      block.style.getPropertyPriority('text-align');
    format(block, result && (result.mixed || conflict) ? result.direction : null);
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      const owner = fragmentOwners.get(record.target);
      if (owner && (record.type === 'characterData' || record.removedNodes.length)) owner.edited = true;
      if (record.type === 'characterData') stable.delete(record.target);
      const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const group = groups.size && el?.closest('bdi');
      const block = el?.closest(candidate + ', ' + editors.selector);
      if (group && groups.has(group)) ungroup(group);
      if (block) pending.add(block);
      if (record.type === 'childList') editors.changed(el?.closest(editors.selector));
      if (record.type === 'attributes') {
        subtrees.add(el);
        prune = true;
      }
      for (const node of record.addedNodes) if (node.nodeType === 1) subtrees.add(node);
      if (record.removedNodes.length) prune = true;
    }
    schedule();
  });

  function observe(root) {
    observer.observe(root, { childList: true, characterData: true, subtree: true,
      attributes: true, attributeFilter: ['dir', 'contenteditable', 'hidden', 'aria-hidden', 'type', 'readonly', 'autocomplete'] });
  }
  function removeShadow(root) {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter(s => s !== sheet);
    shadows.delete(root);
  }
  function visit(el) {
    const shadow = el.shadowRoot;
    if (shadow && !shadows.has(shadow)) {
      shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, sheet];
      shadows.add(shadow);
      observe(shadow);
      for (const child of shadow.children) subtrees.add(child);
    }
    if (el.matches(candidate) || editors.isField(el)) inspect(el);
  }
  function take(set) {
    const value = set.values().next().value;
    set.delete(value);
    return value;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(flush);
  }
  function flush() {
    frame = 0;
    const deadline = performance.now() + 5;
    if (prune) {
      prune = false;
      for (const group of groups) if (!group.isConnected || group.parentElement?.closest(skip)) ungroup(group);
      for (const node of ranges.keys()) if (!node.isConnected || node.parentElement?.closest(skip)) release(node);
      editors.prune();
      for (const el of styles.keys()) if (!el.isConnected || el.closest(reject)) restore(el);
      for (const shadow of shadows) if (!shadow.host.isConnected) removeShadow(shadow);
    }
    // One initial traversal, then only changed paragraphs and inserted subtrees.
    for (let i = 0; i < 600; i++) {
      // New replies and edits should not wait behind the initial history scan.
      if (stable.size && i % 8 === 7) isolateRanges(take(stable));
      else if (pending.size) inspect(take(pending));
      else if (walker) {
        const el = walker.nextNode();
        if (el) visit(el);
        else walker = null;
      } else if (subtrees.size) {
        const el = take(subtrees);
        if (el.isConnected && !el.closest(reject)) {
          visit(el);
          if (el.firstElementChild) {
            walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT, {
              acceptNode: node => node.matches(reject) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
            });
            if (el === document.documentElement) {
              initial = walker;
              walker = null;
            }
          }
        }
      } else if (stable.size) isolateRanges(take(stable));
      else if (initial) {
        const el = initial.nextNode();
        if (el) visit(el);
        else initial = null;
      }
      else { editors.flush(); editors.settled(); return; }
      if (i % 16 === 15 && performance.now() >= deadline) break;
    }
    editors.flush();
    schedule();
  }

  observe(document);
  subtrees.add(document.documentElement);
  schedule();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    editors.dispose();
    for (const group of groups) ungroup(group);
    for (const source of ranges.keys()) release(source);
    for (const el of styles.keys()) restore(el);
    for (const shadow of shadows) removeShadow(shadow);
  };
}

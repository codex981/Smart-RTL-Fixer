// Only match complete display tokens. Never force a direction on arbitrary prose.
function tokenMatcher() {
  const gap = '[ \\u00a0\\u202f]?';
  const n = '\\p{Nd}{1,12}(?:[.,٫٬]\\p{Nd}{1,6}){0,4}';
  const money = '(?:[$€£¥₹]|USD|EUR|GBP|CAD|AUD)';
  const unit = '(?:[$€£¥₹%٪]|[KMGT]i?B(?:/s)?|[kmMGT]?Hz|[mkM]?W|[kM]?bps|ms|kg)';
  const left = '(?<![A-Za-z0-9_\\p{Nd}.,٫٬/+−–—-])';
  const right = '(?![A-Za-z0-9_\\p{Nd}/−–—-]|[.,٫٬]\\p{Nd})';
  const prefix = money + gap, suffix = gap + unit;
  const interval = '(?:' + prefix + ')?' + n + gap + '[-–—−]' + gap +
    '(?:' + prefix + ')?' + n + '(?:' + suffix + ')?';
  const quantity = '(?:' + prefix + n + '|' + n + suffix + ')';
  const model = '(?:[A-Za-z]{2,12} )?\\p{Nd}{1,6}\\+|[A-Za-z](?:\\+\\+|#)';
  const pattern = new RegExp(left + '(?:' + interval + '|' + quantity + '|' + model + ')' + right, 'gu');

  return text => {
    const matches = [];
    for (const match of text.matchAll(pattern)) {
      // Plain 128GB already follows native ordering. Do not break a larger model name.
      if (/^[0-9]+[A-Za-z]+(\/s)?$/.test(match[0])) continue;
      matches.push(match);
      if (matches.length === 4) break;
    }
    return matches;
  };
}

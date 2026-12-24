// Context only decides the paragraph base. The browser still orders the glyphs.
// Group letters in the R / AL script ranges from Unicode DerivedBidiClass.
// Excluding punctuation, digits and combining marks avoids counting "512" as prose.
function paragraphDirection(text, emphasizedLead = false) {
  const rtl = /[\u0590-\u08ff\ufb1d-\ufdcf\ufdf0-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
  const letter = /\p{L}/u;
  if (!rtl.test(text)) return null;
  const words = [0, 0], score = [0, 0];
  const longest = [0, 0];
  let first = -1, last = -1, length = 0, runSide = -1, run = 0;
  for (const ch of text) {
    if (!letter.test(ch)) {
      if (!/[\p{M}\u200c\u200d]/u.test(ch)) last = -1;
      continue;
    }
    const side = rtl.test(ch) ? 1 : 0;
    if (first < 0) first = side;
    if (last !== side) {
      if (runSide !== side) { runSide = side; run = 0; }
      longest[side] = Math.max(longest[side], ++run);
      words[side]++;
      score[side] += 2;
      length = 0;
    }
    // Runs in writing systems where words need not have spaces supply evidence too.
    if (++length > 6 && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(ch)) {
      words[side] += 2;
      longest[side] = Math.max(longest[side], run += 2);
      score[side] += 3;
      length = 1;
    }
    // A long brand name should not outweigh a sentence of shorter words.
    if (length <= 6) score[side]++;
    last = side;
  }
  if (!words[1]) return null;
  const other = 1 - first;
  const enough = words[other] >= 3 || (emphasizedLead && words[other] >= 2);
  // A sequence of scattered foreign names separated by Arabic conjunctions is
  // different from an uninterrupted sentence following a foreign introduction.
  const prose = longest[other] >= 3 || words[first] < 3 || emphasizedLead;
  const change = enough && prose && score[other] >= score[first] * (emphasizedLead ? 1.05 : 1.3);
  const side = change ? other : first;
  return { direction: side ? 'rtl' : 'ltr', mixed: words[0] > 0, changed: change };
}

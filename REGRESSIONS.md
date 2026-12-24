# Direction and compatibility regression log

This file records mistakes worth testing again. Test data is illustrative. No account access is needed to run the fixtures.

| Observed | Cause and mitigation | Reproduction |
| --- | --- | --- |
| 1.2.0 could remove a host element or lose an existing page direction. | Cleanup by generic page ID was unsafe. Keep ownership of the stylesheet, restore an earlier value only when the extension still owns the change. | `tests/engine.test.mjs`, fixture IDs and repeated reset |
| An old Firefox archive, duplicated browser sources and the visible auto-apply control disagreed. | Build both manifests from the same sources. Verify the flag on the next navigation and compare packages. | `tests/sites.test.mjs`, storage startup test, save/pause/reload |
| Search snippets split Arabic and bold English into independent runs. A colon could move to the beginning of the line. | Applying plaintext to inline spans isolated parts of the same sentence. Resolve the containing block, keep ordinary emphasis continuous, and respect intentional inline boundaries. | `tests/bidi.js` compares 13 samples in four DOM variants with native references. The user confirmed Google AI Overview worked with 2.1.0. |
| Claude on Brave displayed an Arabic paragraph starting with a Latin name on the left. | Native first-strong direction is insufficient when a brand or quotation opens the sentence. Use a bounded sample and weigh evidence in both directions. Preserve the original first-strong decision when uncertain. Never infer page direction from the popup locale. | `tests/direction.test.mjs` and the leading brand, heading, list and reverse-language cases in `tests/context-check.js`. Reported on an existing conversation. The fix was exercised in a local reconstruction, not the private conversation. |
| A forced alignment or obsolete presentational attribute can defeat CSS alone. | Keep CSS as the baseline. A scoped style override takes precedence for the selected paragraph and retains the old value and priority. Test explicit dir separately in Smart and Deep. | CSS conflict, center, table cell with font and align, open shadow root |
| A numeric interval can show its upper endpoint first in RTL prose. | Isolate each endpoint independently. Keep the separator and shared currency outside. Preserve logical text and rejoin owned fragments on reset. | Range, date, identifier, append and replacement cases. Check geometry and copy in both reading content and editors. |
| Text changes after the first render could leave an obsolete direction. | Batch work for affected blocks and newly added subtrees. Route fields to the field handler. Exclude code, credentials, hidden subtrees and IME composition. Disconnect and undo at mode changes. | Context fixture changes a text node in both directions. Try a long conversation with streaming and navigation. |

## 2.4.0 — editors, range order and load

- The old test used one LTR island for an entire range. It agreed with the implementation even when a reader starting on the right saw the second value first. Check actual glyph positions for ascending, descending and English intervals in `tests/editor-check.js`. The first value must be on the right in RTL, the digits of each endpoint on the left-to-right axis. Check the shared currency sign separately.
- Smart and Deep previously excluded all editing hosts. Both now style eligible fields. Only an explicit per-document switch adds Unicode controls to a draft. Check both states, paste twice, try a backward selection, an active composition, a saved-site reload and a reset. Do not log form data or store a draft for undo. When text nodes or control positions change, do not remove marks of uncertain ownership.
- ProseMirror 1.45.0 rebuilt its paragraphs after inline style writes. A plain contenteditable fixture initially passed, but all ten ProseMirror steps failed. Keep an editor-root hook with stylesheet rules for descendants. Check that the editor model, displayed text, selection and cleanup agree.
- A fresh message once waited behind 5,000 old paragraphs during a mode change. Keep edits, new subtrees and short tokens ahead of the initial history scan. Exercise under load without increasing the fixture's frame allowance.
- In 11 seeded cases Firefox measured the top of a currency or percent glyph three pixels higher beside ⟩. All horizontal coordinates matched. Constructing the reference left an extra text-node boundary at the symbol. Normalize adjacent text nodes on the reference only. Preserve the one-pixel limit, all cases and all real input boundaries.

### Reproduce with a real editor

In a temporary folder outside the packages, bundle a local test page with prosemirror-view 1.45.0, prosemirror-state 1.4.4 and prosemirror-schema-basic 1.2.5. Create an EditorView with EditorState.create({schema}). Focus it and call view.pasteText with four lines. Use one Arabic sentence beginning with a Latin model name, one Arabic sentence with two price intervals, another with AMD 395+, then plain English. Repeat each step in both modes.

1. With automatic draft editing off, check the paragraph directions RTL, RTL, RTL, LTR. No controls should be added.
2. Enable the draft switch. Expect five LRI/PDI pairs, no paragraph attributes and no extra wrappers inside the editable.
3. Turn it off. The original characters and caret position should return.
4. Enable again, clear the model and paste the four lines into the active editor. Compare the model's textBetween with paragraph text joined by newlines. Check the selection at the end of the last paragraph.
5. Reset. The model and DOM should agree with the original input and stylesheet changes should be gone.

Local Windows runs on Brave, Edge and Firefox passed all ten steps. Each mode passed 52 punctuation checks, 21 context checks, 295 mixed-script comparisons, 30 editor checks with draft changes off and 32 with them on. These are 430 checks per mode, including repeated checks of both settings. The extension packages contain no editor libraries. The integration test used synthetic data and real ProseMirror, with a local test grant. The private Claude conversation, system clipboard, custom production plugins and browser store prompts were outside this run.

## 2.3.0 — chat directions, numeric runs and mixed alphabets

The reported Smart/Deep discrepancy on Brave was reproduced with synthetic replies. The old early return on an explicit dir skipped both direction analysis and price protection in Smart. Chat paragraphs may have an automatic LTR hint even when the sentence is Arabic. Smart now checks recognized replies, while ordinary explicit directions remain authoritative. The site attribute stays in place. A second problem affected both modes. The numeric pattern covered only Western digits, and some Arabic-Indic ranges still reversed within a plain LTR isolate. Restrict the visual override to recognized tokens. Preserve author text, intentional bdi/bdo, editors, code, interactive nodes and active selections.

Local Windows runs in Brave, Edge and Firefox passed all three groups in Smart and Deep. The tests use an extension copy granted access only to the local fixture for automation. The private conversation was not accessed.

| Browser checks per mode | Count |
| --- | ---: |
| Original glyph position cases | 52 |
| Streaming, CSS, DOM and language context | 21 |
| Leading names and reverse-language openings | 38 |
| Numeric, price, unit and technical tokens | 72 |
| Arabic/Persian pairs, joiners, punctuation, brackets and mixed prose | 33 |
| Tokens split across adjacent inline nodes | 24 |
| Seeded digit, punctuation, nesting and width combinations | 128 |
| Total | 368 |

The last five groups are in `tests/matrix.js`. Its default seed is 23017. Compare code-point positions and line breaks against explicit, independent reference paragraphs. The first 271 new cases deliberately stress old failure modes. Before the fix, Brave failed 226 of these in Smart and 173 in Deep. The extra 24 split-token cases were added later. These counts do not predict the success rate on arbitrary web pages. The matrix and context tests complement the 21 Node tests. Browser checks also covered mode switching, restoring the original split nodes, leaving a selection unchanged, reload, pause and forget.

## Limits to keep visible

Unicode bidi identifies character runs. Guessing the intended language of a product-first paragraph is a heuristic. Very short mixed lines, equally balanced scripts, text split over many nested blocks, embedded widgets, and heavily modified layouts remain uncertain. Explicit `dir` wins in Smart outside recognized chat responses. Deep can override it on a text block. Native layout still decides how scripts and line breaks render. Closed shadow roots, canvases, PDFs and browser-restricted documents are outside these tests.

Reading-mode numeric protection covers bounded tokens in one text node or a sequence of complete passive fragments. It can miss a range that starts or ends inside a partially formatted node. Avoid widening the grammar to every number, phone or date. A page that continuously replaces nodes may own the final layout. Do not claim universal site or language compatibility based on local fixtures alone.

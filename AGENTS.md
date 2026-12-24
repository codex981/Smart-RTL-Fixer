# Smart RTL Fixer maintenance notes

Read [REGRESSIONS.md](REGRESSIONS.md) before changing text direction, page access, the popup or cleanup. The Arabic findings are in [REVIEW.ar.md](REVIEW.ar.md).

## Source and build

- Work on the current feature branch and keep published releases separate from the preview. The preview has its own Gecko ID.
- Edit `src/`. Run `node build.mjs` from the repository root to generate the two ignored browser directories. The two targets share the direction engine. Never patch generated copies as the only fix.
- `compile.mjs` inserts the fixed helpers in `src/direction.js`, `src/tokens.js`, `src/editors.js` and `src/context.js` inside `applyMode` from `src/engine.js`. The popup passes that function to scripting.executeScript, which cannot use variables outside its body. Saved sites use the same built engine through `startup.js`.
- `src/sites.js` manages permission requests, registrations and local keys. `src/install.js` opens the local language picker on first install. Adding a new UI message requires all nine entries in `src/i18n.js`.

## How to check a direction change

1. Reproduce with a minimal synthetic case. Do not commit screenshots, private chats, access tokens or personal URLs. Identify which text or inline tags establish the paragraph base.
2. Add the case to `tests/direction.test.mjs`, `tests/bidi.js`, `tests/context-check.js`, `tests/tokens.test.mjs`, `tests/editor-check.js`, `tests/editors.test.mjs` or `tests/matrix.js`. Preserve earlier examples. Use real browser geometry for punctuation and bidirectional runs. A textContent assertion alone cannot detect a visually reversed line.
3. Run `node build.mjs`, `node --test` and `node tests/serve.mjs`. Load each generated build in a clean profile. On the local fixture, run the reading checks and the two editor checks in Smart and again in Deep. Test already loaded content, a streamed change, reset, save, reload, pause and forget. Check that code, editing, selection and the original text survive. For editing changes, repeat the ProseMirror steps in REGRESSIONS.md. Record skipped checks.
4. Update the regression log with the symptom, cause, test and evidence. Distinguish live site feedback, local browser tests and unit tests.

## Design constraints

Keep ordinary single-direction paragraphs on the native CSS path. Use local, bounded context when the leading term belongs to another writing system. The UI language is independent of page content. Avoid paragraph-wide overrides on the whole document, per-span isolation and repeated document scans during streams. In Smart preserve explicit direction outside generated replies. In chat replies keep the original HTML dir while correcting conflicting visual styles. Keep code and sensitive fields protected. Editors get presentation changes by default. Only a user-selected, per-document draft switch permits inserting Unicode controls. Never persist that switch. Avoid writing attributes to rich paragraphs. Release observers, styles, owned controls and wrappers on reset. Preserve the optional site-access model and keep page text out of storage, network requests and logs.

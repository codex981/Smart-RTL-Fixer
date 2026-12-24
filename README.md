# Smart RTL Fixer • Preview

Read Arabic, Hebrew, Persian and other right-to-left text alongside left-to-right text. This branch builds two Manifest V3 extensions from one source directory. [Arabic review and test results](REVIEW.ar.md).

## Try it

Use Node.js 22 or newer. No package installation or runtime dependencies are needed.

```sh
node build.mjs
node --test
```

- **Chromium 119+** — Open the browser’s extensions page and enable Developer mode. Choose **Load unpacked** and select `rtl-ltr-switcher-chromium`. Chrome, Edge and Brave use this build.
- **Firefox 142+ desktop** — Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `rtl-ltr-switcher-firefox/manifest.json`. Temporary installations end when Firefox closes.

The build directories are generated and ignored by Git. When using a prebuilt ZIP, extract it and select the directory containing its manifest. Keep this preview in its own directory. A separate Firefox ID avoids replacing the existing add-on. Disable the other copy on a test page if both try to control its direction.

On a fresh install, choose a language in the local welcome tab. If you close it before choosing, the toolbar popup asks again before inspecting the active tab. Your UI language never forces the direction of a page.

## Controls

| Mode | Effect |
| --- | --- |
| Smart Fix | Uses native paragraph direction for reading text, text-like divs and common text/search fields. Respects direct RTL and LTR declarations. Skips navigation, buttons, rich editors and code. |
| Deep Fix | Extends paragraph handling to generic containers and elements with an explicit direction. Try it on stubborn pages. It can change alignment in complex layouts. |
| Right to left / Left to right | Sets the document direction. This can also mirror page layout. |
| Auto direction | Sets the root to HTML `dir="auto"`. Individual paragraphs may still need Smart Fix. |
| Reset site | Restores the previous root direction if the extension still controls it, removes the extension stylesheet and forgets an active saved setting. |

An ordinary selection lasts for the current document. **Save for this site** asks for access to the displayed host and remembers subsequent choices. Turning it off leaves the current appearance until reset or reload. The global **Apply saved modes on load** switch affects future loads. The globe opens language settings and the list of saved sites, where you can remove a rule without revisiting the site. The moon toggles the theme.

## Access and privacy

- [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and [scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting) let the popup check the current mode and apply changes after the user invokes it. There is no permanent all-sites grant at installation.
- [Optional host permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_host_permissions) cover HTTP and HTTPS. Each save requests one scheme and exact hostname, including all ports, without subdomains. A [registered script](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/RegisteredContentScript) runs on matching documents and eligible frames, including when that site is embedded elsewhere. A paused rule still reads its local flag but makes no formatting changes.
- Local storage holds language, theme, the global switch and saved host/mode pairs. No page text, URL paths, queries or browsing logs are saved. No network requests, telemetry, remote code, DOM scans or polling. A background installation listener opens a local language picker on first install. The content script reads the root direction and manages one stylesheet per document. Undo does not delete site elements.
- Manual changes target accessible frames of the same origin. If a browser rejects a request across frames, the top document is retried. Browsers restrict privileged pages, some stores and PDF viewers. Cross-origin frames, new frames after a one-time click, shadow roots, non-HTML documents and site-specific CSS are potential limits. Safari and mobile support have not been verified.

## Mixed text regression tests

Version 2.1.0 applies [CSS paragraph direction](https://www.w3.org/TR/css-writing-modes-3/#unicode-bidi) to the surrounding text block. Isolating every inline fragment breaks the context needed by the [Unicode bidirectional algorithm](https://unicode.org/reports/tr9/). The browser uses the first strong character in each paragraph and resolves punctuation in context. This is independent of the UI language. Explicit inline direction boundaries remain in place.

Run `node tests/serve.mjs`, open the reported local URL, choose Smart Fix and click **Check text order and punctuation**. Repeat with Deep Fix. Expect 52/52 in each mode. The fixture compares glyph positions for 13 samples in four markup variants against explicitly directed references. The test-only code is excluded from both builds.

## Maintenance

Edit `src/`, then build and test again. The automatic and manual paths share `engine.js`. Test in clean profiles before release, including a real permission prompt, a restart with a saved host and the checks in [the fixture](tests/fixture.html). Keep the original store identity and signing process for any future update. Review migration from legacy `siteSettings` separately. This preview neither imports old grants nor upgrades an existing installation.

MIT license. See [LICENSE](LICENSE).

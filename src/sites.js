const api = globalThis.browser ?? chrome;
const storage = api.storage.local;
const modes = ['smart', 'deep', 'rtl', 'ltr', 'auto'];

function siteFor(tab) {
  if (!Number.isInteger(tab?.id) || !tab.url) return null;
  let url;
  try { url = new URL(tab.url); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.hostname.includes('*')) return null;
  // Firefox match patterns do not support ports. Use an exact scheme and host, no subdomains.
  const host = url.protocol + '//' + url.hostname;
  return { tabId: tab.id, origin: url.origin, host, key: 'site:' + host,
    id: 'rtl-' + encodeURIComponent(host), pattern: host + '/*' };
}

async function currentMode(site, details = false) {
  const [top] = await api.scripting.executeScript({
    target: { tabId: site.tabId },
    func: (origin, detailed) => {
      if (globalThis.origin !== origin || document.contentType !== 'text/html') return null;
      const state = globalThis.__smartRTL;
      const mode = state?.mode ?? 'off';
      return detailed ? { mode, marks: state?.marks === true } : mode;
    },
    args: [site.origin, details]
  });
  const mode = details ? top?.result?.mode : top?.result;
  if (mode !== 'off' && !modes.includes(mode)) throw new Error('Unavailable page');
  return top.result;
}

async function changePage(site, mode, marks = false) {
  if (mode !== 'off' && !modes.includes(mode)) throw new Error('Invalid mode');
  const request = { target: { tabId: site.tabId, allFrames: true },
    func: applyMode, args: [mode, site.origin, false, marks] };
  let results;
  try {
    results = await api.scripting.executeScript(request);
  } catch {
    // Chromium may reject an entire allFrames request if a child is inaccessible.
    results = await api.scripting.executeScript({ ...request, target: { tabId: site.tabId } });
  }
  if (!results.some(r => r.frameId === 0 && r.result === mode)) throw new Error('Page changed');
}

async function registered(site) {
  const entries = await api.scripting.getRegisteredContentScripts({ ids: [site.id] });
  return entries.some(entry => entry.id === site.id);
}

function hasAccess(site) {
  return api.permissions.contains({ origins: [site.pattern] });
}

async function forget(site) {
  // Attempt all three cleanup steps even if storage or the scripting API fails.
  try {
    await storage.remove(site.key);
  } finally {
    try {
      if (await registered(site)) await api.scripting.unregisterContentScripts({ ids: [site.id] });
    } finally {
      await api.permissions.remove({ origins: [site.pattern] });
    }
  }
}

async function listSaved() {
  // Read the list only when the user opens settings. Never use raw keys as match patterns.
  const keys = Object.keys(await storage.get(null)).filter(key => key.startsWith('site:'));
  return keys.sort().flatMap(key => {
    const item = siteFor({ id: 0, url: key.slice(5) });
    return item?.key === key ? [item] : [];
  });
}

async function remember(site, mode) {
  if (!modes.includes(mode)) throw new Error('Invalid mode');
  // This must be the first async call in the click handler, particularly on Firefox.
  const allowed = await api.permissions.request({ origins: [site.pattern] });
  if (!allowed) return false;
  try {
    if (await currentMode(site) !== mode) throw new Error('Page changed');
    if (!await registered(site)) {
      await api.scripting.registerContentScripts([{
        id: site.id, matches: [site.pattern], js: ['engine.js', 'startup.js'],
        runAt: 'document_start', allFrames: true, matchOriginAsFallback: true,
        persistAcrossSessions: true
      }]);
    }
    await storage.set({ [site.key]: mode });
    return true;
  } catch (error) {
    await forget(site);
    throw error;
  }
}

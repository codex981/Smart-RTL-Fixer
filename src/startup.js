// Registered only for hosts explicitly saved by the user. No background process.
(async () => {
  const origin = globalThis.origin;
  if (!/^https?:\/\//.test(origin) || document.contentType !== 'text/html') return;
  const url = new URL(origin);
  const key = 'site:' + url.protocol + '//' + url.hostname;
  const storage = (globalThis.browser ?? chrome).storage.local;
  const values = await storage.get([key, 'autoApply']);
  if (values.autoApply === false || !values[key]) return;
  const run = () => applyMode(values[key], origin, true);
  if (document.documentElement) run();
  else document.addEventListener('DOMContentLoaded', run, { once: true });
})().catch(() => console.warn('Smart RTL could not restore this site.'));

// The event page sleeps between lifecycle events. No page access is needed here.
const extension = globalThis.browser ?? chrome;
extension.runtime.onInstalled.addListener(async details => {
  if (details.reason !== 'install') return;
  const { appLang } = await extension.storage.local.get('appLang');
  if (!appLang) {
    await extension.tabs.create({ url: extension.runtime.getURL('popup.html#setup') });
  }
});

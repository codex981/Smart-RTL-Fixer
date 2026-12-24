import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');

function setup({ allow = true, failWrite = false, failFrames = false } = {}) {
  const data = {};
  const registry = new Map();
  const calls = [];
  const api = {
    permissions: {
      async request({ origins }) { calls.push('request ' + origins); return allow; },
      async remove({ origins }) { calls.push('remove ' + origins); return true; }
    },
    storage: { local: {
      async get() { return data; },
      async remove(key) { delete data[key]; },
      async set(values) { if (failWrite) throw new Error('write'); Object.assign(data, values); }
    } },
    scripting: {
      async getRegisteredContentScripts() { return [...registry.values()]; },
      async registerContentScripts([entry]) { registry.set(entry.id, entry); },
      async unregisterContentScripts({ ids }) { ids.forEach(id => registry.delete(id)); },
      async executeScript({ target }) {
        calls.push(target.allFrames ? 'all' : 'top');
        if (target.allFrames && failFrames) throw new Error('restricted child');
        return [{ frameId: 0, result: 'smart' }];
      }
    }
  };
  const ctx = vm.createContext({ browser: api, URL, applyMode() {} });
  vm.runInContext(source('sites.js'), ctx);
  const site = ctx.siteFor({ id: 4, url: 'https://Chat.example:8080/private?q=secret#x' });
  return { ctx, data, registry, site, calls };
}

test('only exact web hosts are eligible and paths, queries and credentials are excluded', () => {
  const { ctx, site } = setup();
  assert.equal(site.origin, 'https://chat.example:8080');
  assert.equal(site.pattern, 'https://chat.example/*');
  assert.equal(site.key, 'site:https://chat.example');
  assert.equal(ctx.siteFor({ id: 1, url: 'https://user:pw@EXAMPLE.org/a' }).pattern, 'https://example.org/*');
  for (const url of ['chrome://settings', 'about:blank', 'file:///a', 'data:,foo', 'invalid', 'http://*.example/', undefined]) {
    assert.equal(ctx.siteFor({ id: 1, url }), null);
  }
});

test('permission denial and invalid modes do not leave site preferences', async () => {
  const { ctx, site, calls, data, registry } = setup({ allow: false });
  await assert.rejects(ctx.remember(site, 'untrusted'));
  assert.equal(await ctx.remember(site, 'smart'), false);
  assert.deepEqual(calls, ['request https://chat.example/*']);
  assert.equal(registry.size, 0);
  assert.deepEqual(data, {});
});

test('registration is scoped, repeatable and reversible', async () => {
  const { ctx, data, registry, site, calls } = setup();
  for (let i = 0; i < 2; i++) assert.equal(await ctx.remember(site, 'smart'), true);
  assert.equal(registry.size, 1);
  assert.deepEqual([...registry.get(site.id).matches], [site.pattern]);
  assert.equal(registry.get(site.id).persistAcrossSessions, true);
  assert.deepEqual(data, { [site.key]: 'smart' });
  await ctx.forget(site);
  assert.equal(registry.size, 0);
  assert.equal(calls.at(-1), 'remove ' + site.pattern);
  assert.deepEqual(data, {});
});

test('site manager accepts only canonical saved hosts and removes one at a time', async () => {
  const { ctx, data, site } = setup();
  for (const value of ['https://*.example', 'https://host/path', 'about:blank', 'https://user@host',
      'https://other.example', site.host]) data['site:' + value] = 'smart';
  const saved = await ctx.listSaved();
  assert.deepEqual(Array.from(saved, item => item.host), [site.host, 'https://other.example']);
  await ctx.forget(saved[0]);
  assert.equal(data[site.key], undefined);
  assert.equal(data['site:https://other.example'], 'smart');
});

test('a storage failure rolls back registration and permission', async () => {
  const { ctx, data, registry, site, calls } = setup({ failWrite: true });
  await assert.rejects(ctx.remember(site, 'smart'), /write/);
  assert.equal(registry.size, 0);
  assert.equal(calls.at(-1), 'remove ' + site.pattern);
  assert.deepEqual(data, {});
});

test('retry the top document if a browser rejects the all-frames request', async () => {
  const { ctx, calls, site } = setup({ failFrames: true });
  await ctx.changePage(site, 'smart');
  assert.deepEqual(calls, ['all', 'top']);
  await assert.rejects(ctx.changePage(site, 'wrong'));
  await assert.rejects(ctx.changePage(site, 'rtl'), /Page changed/);
});

test('runtime has no required host access or static content scripts', () => {
  const manifest = JSON.parse(source('manifest.json'));
  assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'scripting', 'storage']);
  assert.deepEqual(manifest.optional_host_permissions.sort(), ['http://*/*', 'https://*/*']);
  for (const prop of ['host_permissions', 'content_scripts', 'externally_connectable']) {
    assert.equal(prop in manifest, false);
  }
});

test('the language tab opens only for a new installation without a preference', async () => {
  for (const [reason, appLang, count] of [['install', undefined, 1], ['install', 'ar', 0],
      ['update', undefined, 0], ['browser_update', 'en', 0]]) {
    let listener;
    const tabs = [];
    const api = {
      runtime: { onInstalled: { addListener(fn) { listener = fn; } }, getURL: path => 'local/' + path },
      storage: { local: { get: async () => ({ appLang }) } },
      tabs: { create({ url }) { tabs.push(url); } }
    };
    vm.runInNewContext(source('install.js'), { chrome: api });
    await listener({ reason });
    assert.deepEqual(tabs, count ? ['local/popup.html#setup'] : []);
  }
});

test('every popup locale supplies all messages and controls', () => {
  const translations = vm.runInNewContext(source('i18n.js') + '\ntranslations');
  assert.equal(Object.keys(translations).length, 9);
  for (const [lang, strings] of Object.entries(translations)) {
    assert.deepEqual(Object.keys(strings), Object.keys(translations.en));
    assert.ok(Object.values(strings).every(value => value.trim()));
    assert.ok(source('popup.html').includes('value="' + lang + '"'));
  }
});

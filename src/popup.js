'use strict';

const element = id => document.getElementById(id);
const choices = document.querySelectorAll('[data-mode]');
const language = element('lang');
const setupTab = location.hash === '#setup';
const welcome = element('welcome');
const languageList = element('languages');
const message = element('welcome-message');
document.body.classList.toggle('setup', setupTab);
const save = element('save-site');
const auto = element('auto-apply');
const draft = element('draft');
let site = null;
let mode = 'off';
let notice = 'hint';
let busy = false;
let t;

function translate(lang) {
  if (!Object.hasOwn(translations, lang)) lang = 'en';
  t = translations[lang];
  language.value = lang;
  document.documentElement.lang = lang === 'ku' ? 'ckb' : lang;
  document.documentElement.dir = ['ar', 'he', 'fa', 'ur', 'ku', 'dv', 'arc'].includes(lang) ? 'rtl' : 'ltr';
  element('choose-title').textContent = t.selectLang;
  document.querySelector('legend').textContent = t.title;
  for (const button of choices) button.querySelector('span').textContent = t[button.dataset.mode];
  element('save-label').textContent = t.saveSite;
  element('auto-label').textContent = t.autoApply;
  element('draft-label').textContent = t.draft;
  element('draft-note').textContent = t.draftNote;
  document.querySelector('label[for=lang]').textContent = t.selectLang;
  element('saved-label').textContent = t.saved;
  for (const button of element('sites').querySelectorAll('button')) button.textContent = t.forget;
  for (const [id, title] of [['theme', t.theme], ['settings', t.settings]]) {
    element(id).title = title;
    element(id).setAttribute('aria-label', title);
  }
  showNotice(notice);
}

function showNotice(name) {
  notice = name;
  element('status').textContent = t[name];
  element('status').classList.toggle('error', name !== 'hint');
}

function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  element('theme').setAttribute('aria-pressed', String(dark));
}

function render() {
  element('choices').disabled = busy || !site;
  save.disabled = busy || !site || (!save.checked && mode === 'off');
  auto.disabled = busy;
  const contextual = mode === 'smart' || mode === 'deep';
  element('draft-setting').hidden = !contextual;
  draft.disabled = busy || !contextual;
  if (!contextual) draft.checked = false;
  for (const button of choices) {
    button.setAttribute('aria-pressed', String(mode !== 'off' && button.dataset.mode === mode));
  }
}

function showLanguages(selected) {
  welcome.hidden = false;
  if (!languageList.childElementCount) {
    for (const option of language.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = option.textContent;
      button.lang = option.value === 'ku' ? 'ckb' : option.value;
      button.dir = 'auto';
      button.value = option.value;
      button.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        try {
          await storage.set({ appLang: option.value });
          translate(option.value);
          if (setupTab) showLanguages(option.value);
          else await openControls();
        } catch {
          message.textContent = t.error;
          message.hidden = false;
        } finally { busy = false; render(); }
      });
      languageList.append(button);
    }
  }
  for (const button of languageList.children) {
    button.setAttribute('aria-pressed', String(button.value === selected));
  }
  message.hidden = !selected;
  message.textContent = selected ? t.ready : '';
}

async function initialize() {
  const prefs = await storage.get(['appLang', 'appTheme', 'autoApply']);
  const locale = navigator.language.split('-')[0];
  const selected = Object.hasOwn(translations, prefs.appLang) ? prefs.appLang : null;
  translate(selected || (locale === 'ckb' ? 'ku' : locale));
  setTheme(prefs.appTheme ? prefs.appTheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  auto.checked = prefs.autoApply !== false;
  if (setupTab || !selected) {
    showLanguages(selected);
    return;
  }
  await openControls();
}

async function openControls() {
  welcome.hidden = true;
  element('controls').hidden = false;
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const active = siteFor(tab);
  if (active) {
    element('host').textContent = active.host;
    element('host').title = active.host;
    try {
      const [actual, values, enabled, granted] = await Promise.all([
        currentMode(active, true), storage.get(active.key), registered(active), hasAccess(active)
      ]);
      mode = actual.mode;
      draft.checked = actual.marks;
      save.checked = enabled && granted && modes.includes(values[active.key]);
      site = active;
    } catch { /* The browser may protect a store, PDF, or built-in page. */ }
  }
  if (!site) showNotice('blocked');
  render();
}

async function update(operation) {
  if (busy) return;
  busy = true;
  render();
  showNotice('hint');
  try {
    await operation();
  } catch {
    showNotice('error');
  } finally {
    busy = false;
    render();
  }
}

for (const button of choices) {
  button.addEventListener('click', () => update(async () => {
    const next = button.dataset.mode;
    await changePage(site, next, draft.checked);
    mode = next;
    if (mode === 'off' && save.checked) {
      await forget(site);
      save.checked = false;
      await refreshSites();
    } else if (save.checked) {
      await storage.set({ [site.key]: mode });
    }
  }));
}

save.addEventListener('change', () => update(async () => {
  const enable = save.checked;
  try {
    if (enable) {
      save.checked = await remember(site, mode);
      if (!save.checked) showNotice('denied');
    } else {
      await forget(site);
    }
  } catch (error) {
    save.checked = false;
    throw error;
  }
  await refreshSites();
}));

// A draft edit is an explicit choice for this document, never a saved-site default.
draft.addEventListener('change', () => update(async () => {
  try { await changePage(site, mode, draft.checked); }
  catch (error) { draft.checked = !draft.checked; throw error; }
}));

auto.addEventListener('change', () => update(async () => {
  try { await storage.set({ autoApply: auto.checked }); }
  catch (error) { auto.checked = !auto.checked; throw error; }
}));

async function refreshSites() {
  const panel = element('saved');
  panel.hidden = true;
  if (element('language').hidden) return;
  const saved = await listSaved();
  const list = element('sites');
  list.replaceChildren();
  for (const item of saved) {
    const row = document.createElement('li');
    const name = document.createElement('bdi');
    name.dir = 'ltr';
    name.textContent = item.host;
    const remove = document.createElement('button');
    remove.textContent = t.forget;
    remove.addEventListener('click', () => update(async () => {
      await forget(item);
      if (site?.key === item.key) save.checked = false;
      await refreshSites();
    }));
    row.append(name, remove);
    list.append(row);
  }
  panel.hidden = element('language').hidden || !saved.length;
}

element('settings').addEventListener('click', () => {
  const panel = element('language');
  panel.hidden = !panel.hidden;
  element('settings').setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) language.focus();
  refreshSites().catch(() => showNotice('error'));
});

language.addEventListener('change', () => {
  translate(language.value);
  storage.set({ appLang: language.value }).catch(() => showNotice('error'));
});

element('theme').addEventListener('click', () => {
  const dark = !document.documentElement.classList.contains('dark');
  setTheme(dark);
  storage.set({ appTheme: dark ? 'dark' : 'light' }).catch(() => showNotice('error'));
});

translate('en');
initialize().catch(() => {
  if (element('controls').hidden) {
    showLanguages(null);
    message.textContent = t.error;
    message.hidden = false;
  } else showNotice('error');
});

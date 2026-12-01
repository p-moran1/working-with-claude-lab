const fs = require('fs');
const path = require('path');
const { loadApp, readIndexHtml, APP_PATH, HTML_PATH } = require('./setup/loadApp');

const CSS_PATH = path.join(path.dirname(HTML_PATH), 'style.css');
const KEY = 'ops-theme';

function theme() {
  return document.documentElement.getAttribute('data-theme');
}

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
  delete window.matchMedia;
});

describe('AC-1: toggle button', () => {
  test('theme-toggle is a button in the header', async () => {
    const { document } = await loadApp();
    const btn = document.getElementById('theme-toggle');
    expect(btn.tagName).toBe('BUTTON');
    expect(document.getElementById('app-header').contains(btn)).toBe(true);
  });

  test('clicking switches between dark and light', async () => {
    const { document } = await loadApp();
    const btn = document.getElementById('theme-toggle');
    expect(theme()).toBe('dark');
    btn.click();
    expect(theme()).toBe('light');
    btn.click();
    expect(theme()).toBe('dark');
  });

  test('the label names the theme you will get', async () => {
    const { document } = await loadApp();
    const btn = document.getElementById('theme-toggle');
    expect(btn.textContent).toBe('Light theme');
    btn.click();
    expect(btn.textContent).toBe('Dark theme');
  });

  test('toggling does not re-fetch data', async () => {
    const { document, api } = await loadApp();
    const before = api.calls.length;
    document.getElementById('theme-toggle').click();
    expect(api.calls.length).toBe(before);
  });
});

describe('AC-2: CSS variables, no colours in JavaScript', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const withoutVarBlocks = css
    .replace(/:root(\[data-theme="dark"\])?\s*\{[^}]*\}/g, '')
    .replace(/\[data-theme="dark"\]\s*\{[^}]*\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  test('style.css defines a :root block and a dark block', () => {
    expect(css).toMatch(/:root\s*\{/);
    expect(css).toMatch(/\[data-theme="dark"\]/);
  });

  test('no hex colour is used outside the variable blocks', () => {
    expect(withoutVarBlocks).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  test('chart rules use variables', () => {
    for (const sel of ['.bar', '.bar.warn', '.bar-label', '.bar-value']) {
      const re = new RegExp('\\.chart-svg ' + sel.replace(/\./g, '\\.') + '\\s*\\{[^}]*var\\(--');
      expect(css).toMatch(re);
    }
  });

  test('app.js contains no hex colours', () => {
    const src = fs.readFileSync(APP_PATH, 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/);
  });
});

describe('AC-3: persistence', () => {
  test('a click stores the choice', async () => {
    const { document } = await loadApp();
    document.getElementById('theme-toggle').click();
    expect(localStorage.getItem(KEY)).toBe('light');
  });

  test('a stored light choice is restored on load', async () => {
    localStorage.setItem(KEY, 'light');
    await loadApp();
    expect(theme()).toBe('light');
  });

  test('a stored dark choice is restored on load', async () => {
    localStorage.setItem(KEY, 'dark');
    await loadApp();
    expect(theme()).toBe('dark');
  });

  test('an unrecognised stored value falls back to dark', async () => {
    localStorage.setItem(KEY, 'purple');
    await loadApp();
    expect(theme()).toBe('dark');
  });

  test('a throwing localStorage does not break the toggle', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    const { document } = await loadApp();
    expect(theme()).toBe('dark');
    document.getElementById('theme-toggle').click();
    expect(theme()).toBe('light');
  });
});

describe('AC-4: dark by default, OS setting ignored', () => {
  test('empty storage starts dark and offers the light theme', async () => {
    const { document } = await loadApp();
    expect(theme()).toBe('dark');
    expect(document.getElementById('theme-toggle').textContent).toBe('Light theme');
  });

  test('an OS preference for light does not change the default', async () => {
    window.matchMedia = jest.fn((q) => ({ matches: q.includes('light'), media: q, addEventListener() {}, removeEventListener() {} }));
    await loadApp();
    expect(theme()).toBe('dark');
  });

  test('an OS preference for dark gives dark', async () => {
    window.matchMedia = jest.fn((q) => ({ matches: q.includes('dark'), media: q, addEventListener() {}, removeEventListener() {} }));
    await loadApp();
    expect(theme()).toBe('dark');
  });

  test('index.html ships with data-theme="dark" on <html>', () => {
    expect(readIndexHtml()).toMatch(/<html[^>]*\sdata-theme="dark"/);
  });
});

describe('no flash of the wrong theme', () => {
  function headScript() {
    const head = readIndexHtml().match(/<head>([\s\S]*?)<\/head>/)[1];
    const m = head.match(/<script>([\s\S]*?)<\/script>/);
    return m && m[1];
  }

  function runHeadScript() {
    document.documentElement.setAttribute('data-theme', 'dark');
    new Function(headScript())();
  }

  test('index.html has an inline script in <head>', () => {
    expect(headScript()).toBeTruthy();
  });

  test('it applies a stored light choice before app.js runs', () => {
    localStorage.setItem(KEY, 'light');
    runHeadScript();
    expect(theme()).toBe('light');
  });

  test('it leaves dark when nothing or something invalid is stored', () => {
    runHeadScript();
    expect(theme()).toBe('dark');
    localStorage.setItem(KEY, 'purple');
    runHeadScript();
    expect(theme()).toBe('dark');
  });

  test('it does not throw when localStorage is unavailable', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    expect(runHeadScript).not.toThrow();
    expect(theme()).toBe('dark');
  });
});

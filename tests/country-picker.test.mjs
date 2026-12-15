import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/country-picker.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { initCountryPicker } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.className = '';
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.parentElement = null;
    this.hidden = false;
    this.value = '';
    this.textContent = '';
    this.listeners = new Map();
    this.focused = false;
    this.classList = {
      add: (name) => {
        const parts = new Set(this.className.split(/\s+/).filter(Boolean));
        parts.add(name);
        this.className = [...parts].join(' ');
      },
      remove: (name) => {
        this.className = this.className
          .split(/\s+/)
          .filter((p) => p && p !== name)
          .join(' ');
      },
      contains: (name) => this.className.split(/\s+/).includes(name),
    };
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] ?? null;
  }
  addEventListener(type, fn) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  dispatch(type, event = {}) {
    const ev = { target: this, preventDefault() {}, ...event };
    for (const fn of this.listeners.get(type) ?? []) fn(ev);
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }
  insertBefore(node, ref) {
    node.parentElement = this;
    const index = ref ? this.children.indexOf(ref) : -1;
    if (index === -1) this.children.push(node);
    else this.children.splice(index, 0, node);
  }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }
  focus() {
    this.focused = true;
  }
  scrollIntoView() {}
  get nextElementSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return this.parentElement.children[idx + 1] ?? null;
  }
  contains(node) {
    if (node === this) return true;
    return this.children.some((child) => child.contains(node));
  }
  matches(selector) {
    if (selector.startsWith('[')) {
      const key = selector.slice(1, -1);
      if (key.startsWith('data-')) {
        const camel = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        return camel in this.dataset;
      }
      return key in this.attributes;
    }
    if (selector === 'input[name="phone"]') {
      return this.tagName === 'INPUT' && this.attributes.name === 'phone';
    }
    return false;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(selector) {
    const selectors = selector.split(',').map((s) => s.trim());
    const results = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (selectors.some((sel) => child.matches(sel))) results.push(child);
        walk(child);
      }
    };
    walk(this);
    return results;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

function setup() {
  const doc = new FakeElement('document');
  doc.createElement = (tag) => new FakeElement(tag);
  globalThis.document = doc;

  const form = new FakeElement('form');

  const countryPicker = new FakeElement('div');
  countryPicker.dataset.countryPicker = '';
  const countryValue = new FakeElement('input');
  countryValue.dataset.countryValue = '';
  const countryTrigger = new FakeElement('button');
  countryTrigger.dataset.countryTrigger = '';
  countryTrigger.dataset.placeholder = 'Country';
  const countryLabel = new FakeElement('span');
  countryLabel.dataset.countryLabel = '';
  countryLabel.classList.add('is-placeholder');
  countryLabel.textContent = 'Country';
  countryTrigger.append(countryLabel);
  const countryPanel = new FakeElement('div');
  countryPanel.dataset.countryPanel = '';
  countryPanel.hidden = true;
  const countrySearch = new FakeElement('input');
  countrySearch.dataset.countrySearch = '';
  const countryList = new FakeElement('div');
  const makeCountry = (code, value, label, dial, search) => {
    const opt = new FakeElement('button');
    opt.dataset.countryOption = '';
    opt.dataset.code = code;
    opt.dataset.value = value;
    opt.dataset.label = label;
    opt.dataset.dial = dial;
    opt.dataset.search = search;
    opt.setAttribute('aria-selected', 'false');
    opt.textContent = label;
    return opt;
  };
  const optFR = makeCountry('FR', 'France', 'France', '+33', 'france fr');
  const optGB = makeCountry(
    'GB',
    'United Kingdom',
    'United Kingdom',
    '+44',
    'united kingdom gb uk',
  );
  const divider = new FakeElement('div');
  divider.dataset.countryDivider = '';
  const optKH = makeCountry('KH', 'Cambodia', 'Cambodia', '+855', 'cambodia kh');
  const countryEmpty = new FakeElement('p');
  countryEmpty.dataset.countryEmpty = '';
  countryEmpty.hidden = true;
  countryList.append(optFR, optGB, divider, optKH, countryEmpty);
  countryPanel.append(countrySearch, countryList);
  countryPicker.append(countryValue, countryTrigger, countryPanel);

  const dialPicker = new FakeElement('div');
  dialPicker.dataset.dialPicker = '';
  dialPicker.dataset.defaultCode = 'KH';
  dialPicker.dataset.defaultDial = '+855';
  const dialTrigger = new FakeElement('button');
  dialTrigger.dataset.dialTrigger = '';
  const phoneCode = new FakeElement('span');
  phoneCode.dataset.phoneCode = '';
  phoneCode.textContent = '+855';
  dialTrigger.append(phoneCode);
  const dialPanel = new FakeElement('div');
  dialPanel.dataset.dialPanel = '';
  dialPanel.hidden = true;
  const dialSearch = new FakeElement('input');
  dialSearch.dataset.dialSearch = '';
  const dialList = new FakeElement('div');
  dialList.dataset.dialList = '';
  const dialEmpty = new FakeElement('p');
  dialEmpty.dataset.dialEmpty = '';
  dialEmpty.hidden = true;
  dialList.append(dialEmpty);
  dialPanel.append(dialSearch, dialList);
  dialPicker.append(dialTrigger, dialPanel);

  const phoneInput = new FakeElement('input');
  phoneInput.setAttribute('name', 'phone');

  form.append(countryPicker, dialPicker, phoneInput);
  initCountryPicker(countryPicker, form);

  return {
    form,
    countryValue,
    countryLabel,
    countryTrigger,
    countryPanel,
    optFR,
    optGB,
    optKH,
    dialTrigger,
    dialPanel,
    dialSearch,
    dialList,
    phoneCode,
    phoneInput,
  };
}

test('selecting a country automatically updates the phone dial code', () => {
  const s = setup();
  assert.equal(s.phoneCode.textContent, '+855');

  s.countryTrigger.dispatch('click');
  assert.equal(s.countryPanel.hidden, false);
  s.countryPanel.dispatch('click', { target: s.optFR });

  assert.equal(s.countryValue.value, 'France');
  assert.equal(s.phoneCode.textContent, '+33');
  const dialOptions = s.dialList.querySelectorAll('[data-dial-option]');
  assert.equal(
    dialOptions.find((o) => o.dataset.code === 'FR')?.getAttribute('aria-selected'),
    'true',
  );
  assert.equal(
    dialOptions.find((o) => o.dataset.code === 'KH')?.getAttribute('aria-selected'),
    'false',
  );
});

test('the dial-code toggle filters by number or country and updates the prefix independently', () => {
  const s = setup();

  s.countryTrigger.dispatch('click');
  s.countryPanel.dispatch('click', { target: s.optKH });
  assert.equal(s.countryValue.value, 'Cambodia');
  assert.equal(s.phoneCode.textContent, '+855');

  s.dialTrigger.dispatch('click');
  assert.equal(s.dialPanel.hidden, false);

  s.dialSearch.value = '44';
  s.dialSearch.dispatch('input');
  const dialOptions = s.dialList.querySelectorAll('[data-dial-option]');
  const visible = dialOptions.filter((o) => !o.hidden);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].dataset.code, 'GB');

  s.dialPanel.dispatch('click', { target: visible[0] });
  assert.equal(s.phoneCode.textContent, '+44');
  assert.equal(s.dialPanel.hidden, true);
  assert.equal(s.phoneInput.focused, true);
  assert.equal(s.countryValue.value, 'Cambodia');
});

test('resetting the form restores both country placeholder and default +855 dial code', () => {
  const s = setup();
  s.countryTrigger.dispatch('click');
  s.countryPanel.dispatch('click', { target: s.optFR });
  assert.equal(s.phoneCode.textContent, '+33');

  s.form.dispatch('reset');
  assert.equal(s.countryValue.value, '');
  assert.equal(s.countryLabel.textContent, 'Country');
  assert.equal(s.phoneCode.textContent, '+855');
});

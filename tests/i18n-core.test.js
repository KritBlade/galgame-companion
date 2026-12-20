// galgame-companion · i18n core tests — the overlay never rewrites text or an attribute another translator keyed.
import { describe, it, expect } from 'vitest';
import { isTextKeyedByAnotherTranslator, isAttributeKeyedByAnotherTranslator } from '../src/features/i18n/i18n-core.js';

// A stand-in element: attributes and a parent, with closest() answering one bare attribute selector ("[a]")
// the way the DOM does.
function element(attributes = {}, parentElement = null) {
  const node = {
    parentElement,
    getAttribute: (name) => (name in attributes ? attributes[name] : null),
    hasAttribute: (name) => name in attributes,
    closest(selector) {
      const wanted = selector.replace(/^\[|\]$/g, '');
      for (let at = node; at; at = at.parentElement) {
        if (at.hasAttribute(wanted)) return at;
      }
      return null;
    },
  };
  return node;
}

// SillyTavern's chat container: keyed for its empty-chat hint only.
const chat = () => element({ id: 'chat', 'data-i18n': '[data-empty-hint]This chat has no messages.' });

describe('isTextKeyedByAnotherTranslator', () => {
  it('a text key owns the element\'s text and everything inside it', () => {
    const keyed = element({ 'data-i18n': 'Cancel' });
    expect(isTextKeyedByAnotherTranslator(keyed)).toBe(true);
    expect(isTextKeyedByAnotherTranslator(element({ class: 'icon' }, element({}, keyed)))).toBe(true);
  });

  it('an attribute key owns no text: galgame\'s Enter button inside SillyTavern\'s #chat is the overlay\'s', () => {
    const button = element({ class: 'gal-open-btn', title: '进入 Galgame 模式' }, element({ class: 'mes' }, chat()));
    expect(isTextKeyedByAnotherTranslator(button)).toBe(false);
    expect(isTextKeyedByAnotherTranslator(chat())).toBe(false);
  });

  it('data-i18n-title and data-i18n-placeholder own no text', () => {
    expect(isTextKeyedByAnotherTranslator(element({ 'data-i18n-title': 'Show or hide' }))).toBe(false);
    expect(isTextKeyedByAnotherTranslator(element({ 'data-i18n-placeholder': 'Auto' }))).toBe(false);
  });

  it('an attribute-only key above a text key does not hide the text key', () => {
    const keyed = element({ 'data-i18n': 'Settings' }, chat());
    expect(isTextKeyedByAnotherTranslator(element({}, keyed))).toBe(true);
  });

  it('";" joins keys: one text key among attribute keys owns the text', () => {
    expect(isTextKeyedByAnotherTranslator(element({ 'data-i18n': '[title]Close;Close' }))).toBe(true);
    expect(isTextKeyedByAnotherTranslator(element({ 'data-i18n': '[title]Close; [aria-label]Close' }))).toBe(false);
    expect(isTextKeyedByAnotherTranslator(element({ 'data-i18n': '[title]Close;' }))).toBe(false);
  });

  it('a key with a bracket that does not start it is a text key (mvu-helper\'s "The [X] entry")', () => {
    expect(isTextKeyedByAnotherTranslator(element({ 'data-i18n': 'The [MVU_LogicEngine] entry, card → pack:' }))).toBe(true);
  });

  it('galgame\'s own GUI keys nothing, so the overlay translates it', () => {
    expect(isTextKeyedByAnotherTranslator(element({ class: 'gal-x', title: '设置' }, element({ id: 'galgame' })))).toBe(false);
  });

  it('a missing element (a text node with no parent) is not keyed', () => {
    expect(isTextKeyedByAnotherTranslator(null)).toBe(false);
    expect(isTextKeyedByAnotherTranslator({})).toBe(false);
  });
});

describe('isAttributeKeyedByAnotherTranslator', () => {
  it('an attribute key owns only the attribute it names, on its own element', () => {
    const hinted = chat();
    expect(isAttributeKeyedByAnotherTranslator(hinted, 'data-empty-hint')).toBe(true);
    expect(isAttributeKeyedByAnotherTranslator(hinted, 'title')).toBe(false);
    expect(isAttributeKeyedByAnotherTranslator(element({ title: '进入 Galgame 模式' }, hinted), 'title')).toBe(false);
  });

  it('data-i18n-<attribute> owns that attribute', () => {
    const toggle = element({ 'data-i18n-title': 'Show or hide', 'data-i18n-placeholder': 'Auto' });
    expect(isAttributeKeyedByAnotherTranslator(toggle, 'title')).toBe(true);
    expect(isAttributeKeyedByAnotherTranslator(toggle, 'placeholder')).toBe(true);
    expect(isAttributeKeyedByAnotherTranslator(toggle, 'aria-label')).toBe(false);
  });

  it('every attribute of an element whose text another translator keys is that translator\'s', () => {
    const keyed = element({ 'data-i18n': 'Cancel', title: '取消' });
    expect(isAttributeKeyedByAnotherTranslator(keyed, 'title')).toBe(true);
    expect(isAttributeKeyedByAnotherTranslator(element({ title: '取消' }, keyed), 'title')).toBe(true);
  });

  it('a missing element is not keyed', () => {
    expect(isAttributeKeyedByAnotherTranslator(null, 'title')).toBe(false);
  });
});

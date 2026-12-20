// galgame-companion · i18n core — which page text and attributes the overlay may translate. v0.2
// Pure: unit-tested in tests/i18n-core.test.js; the overlay (i18n.js) asks it before every rewrite.
//
// The overlay watches the whole SillyTavern page, because galgame renders its GUI there. Other translators
// share that page, and each of their keys names the one surface it writes:
//   data-i18n="key"                           the element's text: SillyTavern sets its textContent, mvu-helper its
//                                             .text(), so the element and everything inside it is that translator's
//   data-i18n="[title]key"                    only that attribute of that element (SillyTavern; ';' joins keys, so
//                                             "[title]a;b" keys the title AND the text)
//   data-i18n-title, data-i18n-placeholder    only that attribute of that element (mvu-helper and other extensions)
// galgame keys none of its GUI. A surface another translator keyed holds that translator's language, and the overlay
// leaves it alone: rewriting it would put galgame's English over that language (an extension's Chinese 取消 read back
// as "Cancel"). An attribute key keys nothing inside its element: SillyTavern keys #chat for its empty-chat hint
// ("[data-empty-hint]…"), and every message, galgame's Enter button included, sits inside #chat.
//
// Only a key that STARTS with "[attribute]" is an attribute key. Any other key is a text key, including an
// mvu-helper key with a bracket inside it ("The [MVU_LogicEngine] entry, card → pack:").

const ATTRIBUTE_KEY = /^\[(\S+)\](.+)/;

/** The non-empty keys in `element`'s data-i18n, trimmed. */
function i18nKeys(element) {
  const value = element.getAttribute('data-i18n');
  if (value === null) return [];
  return value.split(';').map((key) => key.trim()).filter((key) => key !== '');
}

/** Does `element` itself carry a key for its text? */
function keysItsText(element) {
  return i18nKeys(element).some((key) => !ATTRIBUTE_KEY.test(key));
}

/** Does `element` itself carry a key for attribute `name`? */
function keysItsAttribute(element, name) {
  if (element.hasAttribute(`data-i18n-${name}`)) return true;
  return i18nKeys(element).some((key) => key.match(ATTRIBUTE_KEY)?.[1] === name);
}

/** Is the text in `element` another translator's: does `element`, or an element it sits inside, key its text?
 *  `element` may be null (a text node with no parent). */
export function isTextKeyedByAnotherTranslator(element) {
  if (!element || typeof element.closest !== 'function') return false;
  for (let at = element.closest('[data-i18n]'); at; at = at.parentElement?.closest('[data-i18n]') ?? null) {
    if (keysItsText(at)) return true;
  }
  return false;
}

/** Is attribute `name` of `element` another translator's: does `element` key that attribute, or does its text
 *  belong to another translator? `element` may be null. */
export function isAttributeKeyedByAnotherTranslator(element, name) {
  if (!element || typeof element.closest !== 'function') return false;
  return keysItsAttribute(element, name) || isTextKeyedByAnotherTranslator(element);
}

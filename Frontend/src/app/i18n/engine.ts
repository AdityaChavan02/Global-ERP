import { DICTIONARY, PATTERNS } from "./dictionary";

/**
 * English, Marathi and Hindi. The screens are written in English; this swaps what is shown, from one dictionary, on
 * every page, web and phone alike. Anything not in the dictionary stays in English rather than being guessed. Names,
 * typed text and chat messages are never touched: mark such areas translate="no".
 */
export type Lang = "en" | "mr" | "hi";
export const LANGUAGES: { id: Lang; short: string; name: string }[] = [
  { id: "en", short: "EN", name: "English" },
  { id: "mr", short: "मरा", name: "मराठी" },
  { id: "hi", short: "हिं", name: "हिन्दी" },
];

const SAVED = "clusterhr:lang";
const NOW = "clusterhr:lang-now";
const ATTRIBUTES = ["placeholder", "title", "aria-label"] as const;

const read = (store: () => Storage, key: string): Lang | null => {
  try { const v = store().getItem(key); return v === "mr" || v === "hi" || v === "en" ? v : null; } catch { return null; }
};
let current: Lang = read(() => sessionStorage, NOW) ?? read(() => localStorage, SAVED) ?? "en";
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;
export const savedLang = (): Lang => read(() => localStorage, SAVED) ?? "en";
export const onLang = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** The English source for one string in the chosen language, or null when there is nothing to show instead. */
export function translate(english: string, lang: Lang = current): string | null {
  if (lang === "en") return null;
  const at = lang === "mr" ? 0 : 1;
  const text = english.replace(/\s+/g, " ").trim();
  if (!text) return null;
  const exact = DICTIONARY[text];
  if (exact) return english.replace(english.trim(), exact[at]);
  for (const [pattern, mr, hi] of PATTERNS) {
    const m = pattern.exec(text);
    if (m) return english.replace(english.trim(), (at === 0 ? mr : hi).replace(/\$(\d)/g, (_, i) => DICTIONARY[m[Number(i)]]?.[at] ?? m[Number(i)]));
  }
  return null;
}

// What each piece of text said in English, and what we put there, so React's own changes are recognised.
const texts = new WeakMap<Text, { english: string; shown: string }>();
const attrs = new WeakMap<Element, Map<string, { english: string; shown: string }>>();

const skip = (el: Element | null) => !el || !!el.closest('[translate="no"], script, style, code, textarea, [contenteditable="true"]');

function text(node: Text) {
  if (skip(node.parentElement)) return;
  const value = node.nodeValue ?? "";
  const known = texts.get(node);
  const english = known && value === known.shown ? known.english : value;
  const shown = translate(english) ?? english;
  texts.set(node, { english, shown });
  if (shown !== value) node.nodeValue = shown;
}

function attributes(el: Element) {
  if (el.closest('[translate="no"]')) return;
  for (const name of ATTRIBUTES) {
    const value = el.getAttribute(name);
    if (value === null) continue;
    let map = attrs.get(el);
    if (!map) attrs.set(el, (map = new Map()));
    const known = map.get(name);
    const english = known && value === known.shown ? known.english : value;
    const shown = translate(english) ?? english;
    map.set(name, { english, shown });
    if (shown !== value) el.setAttribute(name, shown);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return text(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  attributes(root as Element);
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = nodes.nextNode(); n; n = nodes.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) text(n as Text);
    else attributes(n as Element);
  }
}

let watcher: MutationObserver | null = null;
function watch() {
  if (watcher) return;
  watcher = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === "childList") c.addedNodes.forEach(walk);
      else if (c.type === "characterData") text(c.target as Text);
      else attributes(c.target as Element);
    }
  });
  watcher.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRIBUTES] });
}

function show() {
  document.documentElement.lang = current;
  walk(document.body);
}

/** Show the app in this language now. `save` keeps it for the next visit too. */
export function setLang(lang: Lang, save = false) {
  current = lang;
  try {
    sessionStorage.setItem(NOW, lang);
    if (save) localStorage.setItem(SAVED, lang);
  } catch { /* private window: lasts until closed */ }
  if (lang !== "en") watch();
  show();
  listeners.forEach((f) => f());
}

export function startLanguage() {
  if (current !== "en") { watch(); show(); }
}

// A very small DOM for testing fried's renderer in Node: just the parts
// fried.js touches (elements, text, children, attributes, listeners, value,
// focus and selection, and style sheets for css()). Not a browser; enough to
// see what fried does. installMiniDom() puts `document` on globalThis and
// returns it; installMiniWindow(url) adds a `window` with an address and
// history, for fried-router. Apps built on fried can use it for their own
// screen tests (Pivot does), so it ships with fried.

class Node {
  constructor(type) { this.nodeType = type; this.parentNode = null; this.childNodes = []; this._listeners = {}; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get firstElementChild() { return this.childNodes.find((c) => c.nodeType === 1) || null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const list = this.parentNode.childNodes;
    return list[list.indexOf(this) + 1] || null;
  }
  get isConnected() {
    let n = this;
    while (n) { if (n === globalThis.document?.body) return true; n = n.parentNode; }
    return false;
  }
  appendChild(c) { return this.insertBefore(c, null); }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode._drop(c);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) this.childNodes.push(c); else this.childNodes.splice(i, 0, c);
    c.parentNode = this;
    return c;
  }
  removeChild(c) { this._drop(c); return c; }
  _drop(c) {
    const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null;
    // A focused element taken out of the page loses focus, quietly, as in a browser.
    for (let n = globalThis.document?.activeElement; n; n = n.parentNode) if (n === c) { globalThis.document.activeElement = null; break; }
  }
  remove() { if (this.parentNode) this.parentNode._drop(this); }
  replaceWith(n) { const p = this.parentNode; if (!p) return; p.insertBefore(n, this); p._drop(this); }
  addEventListener(type, fn) { (this._listeners[type] ??= []).push(fn); }
  dispatch(type, extra = {}) {
    const event = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    for (const fn of this._listeners[type] || []) fn(event);
    return event;
  }
  set textContent(text) { for (const c of [...this.childNodes]) this._drop(c); if (text) this.appendChild(new Text(text)); }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => c.textContent).join(""); }
}

class Text extends Node {
  constructor(text) { super(3); this.nodeValue = String(text); }
}

class Element extends Node {
  constructor(tag, ns) {
    super(1);
    this.tagName = tag.toUpperCase();
    this.namespaceURI = ns || "http://www.w3.org/1999/xhtml";
    this.attributes = new Map();
    this.className = "";
    this.checked = false;
    this._value = "";
    this.selectionStart = 0;
    this.selectionEnd = 0;
    // A <style> fried's css() writes rules into.
    if (this.tagName === "STYLE") this.sheet = { cssRules: [], insertRule(text, i) { this.cssRules.splice(i, 0, text); return i; } };
  }
  // A <select>'s value is its chosen option's, so it can only take one it has
  // (a bare one, with no options, just keeps what it is given); a range holds
  // its value between min and max as they are at that moment.
  get options() { return this.tagName === "SELECT" ? this.childNodes.filter((c) => c.tagName === "OPTION") : undefined; }
  get value() {
    const options = this.options;
    if (!options || !options.length) return this._value;
    return (options.find((o) => o.value === this._value) || options[0]).value;
  }
  set value(v) {
    this._value = String(v);
    if (this.tagName === "INPUT" && this.getAttribute("type") === "range") {
      const min = Number(this.getAttribute("min") ?? 0), max = Number(this.getAttribute("max") ?? 100);
      this._value = String(Math.min(max, Math.max(min, Number(v))));
    }
    this.selectionStart = this.selectionEnd = this._value.length;
  }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  hasAttribute(k) { return this.attributes.has(k); }
  removeAttribute(k) { this.attributes.delete(k); }
  // Focus moves as in a browser: the element losing it gets "blur", the one
  // gaining it "focus" (neither bubbles), so onfocus/onblur handlers run.
  focus() {
    const was = globalThis.document.activeElement;
    if (was === this) return;
    globalThis.document.activeElement = this;
    if (was && was.dispatch) was.dispatch("blur");
    this.dispatch("focus");
  }
  blur() {
    if (globalThis.document.activeElement !== this) return;
    globalThis.document.activeElement = null;
    this.dispatch("blur");
  }
  closest(sel) {
    const tag = sel.split("[")[0].toUpperCase();
    let n = this;
    while (n && n.nodeType === 1) { if (n.tagName === tag && (!sel.includes("[href]") || n.hasAttribute("href"))) return n; n = n.parentNode; }
    return null;
  }
}

export function installMiniDom() {
  const document = {
    activeElement: null,
    createElement: (tag) => new Element(tag),
    createElementNS: (ns, tag) => new Element(tag, ns),
    createTextNode: (text) => new Text(text),
    head: { childNodes: [], appendChild(c) { this.childNodes.push(c); return c; }, prepend(c) { this.childNodes.unshift(c); } },
    documentElement: { style: { setProperty() {} } },
    _listeners: {},
    addEventListener(type, fn) { (this._listeners[type] ??= []).push(fn); },
  };
  document.body = new Element("body");
  globalThis.document = document;
  return document;
}

// A window at `url` with working history: pushState/replaceState move the
// address, back() goes back and fires popstate. Returns the window.
export function installMiniWindow(url = "https://example.test/") {
  const listeners = {};
  const at = (href) => {
    const u = new URL(href, window.location.href || undefined);
    Object.assign(window.location, { href: u.href, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash });
  };
  const stack = [];
  const window = {
    location: { href: "", origin: "", pathname: "/", search: "", hash: "" },
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    history: {
      pushState(_s, _t, href) { stack.push(window.location.href); at(href); },
      replaceState(_s, _t, href) { at(href); },
      back() { const prev = stack.pop(); if (prev) { at(prev); for (const fn of listeners.popstate || []) fn({ type: "popstate" }); } },
    },
    scrollTo() {},
  };
  globalThis.window = window;
  at(url);
  return window;
}

// Every element under `node` (itself included) that `test` accepts, in document order.
export function findAll(node, test) {
  const out = [];
  const walk = (n) => { if (n.nodeType === 1 && test(n)) out.push(n); for (const c of n.childNodes) walk(c); };
  walk(node);
  return out;
}

// Lets queued microtasks (fried's batched redraws) run.
export const settle = () => new Promise((r) => setTimeout(r, 0));

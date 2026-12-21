// A very small DOM for testing fried's renderer in Node: just the parts
// fried.js touches (elements, text, children, attributes, listeners, value,
// focus and selection). Not a browser; enough to see what fried does.
// installMiniDom() puts `document` on globalThis and returns it.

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
  _drop(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; }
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
  }
  get value() { return this._value; }
  set value(v) { this._value = String(v); this.selectionStart = this.selectionEnd = this._value.length; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  hasAttribute(k) { return this.attributes.has(k); }
  removeAttribute(k) { this.attributes.delete(k); }
  focus() { globalThis.document.activeElement = this; }
  blur() { if (globalThis.document.activeElement === this) globalThis.document.activeElement = null; }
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
    head: { appendChild() {} },
    documentElement: { style: { setProperty() {} } },
    _listeners: {},
    addEventListener(type, fn) { (this._listeners[type] ??= []).push(fn); },
  };
  document.body = new Element("body");
  globalThis.document = document;
  return document;
}

// Lets queued microtasks (fried's batched redraws) run.
export const settle = () => new Promise((r) => setTimeout(r, 0));

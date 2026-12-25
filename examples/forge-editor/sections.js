// The section library of the Forge editor's demo shop: a made-up miniatures
// shop, Lantern Oak. Each section is a type with settings and, where it
// takes them, blocks; its render function builds plain HTML with `html`,
// which escapes every value. Its CSS goes into a page only when the page
// uses the section. Every picture here is drawn in code (SVG), so the demo
// needs nothing from anywhere else.
import { defineSection, html, safeImage } from "../../addons/fried-forge.js";

// ------------------------------------------------------------ pictures

const svg = (body, bg) => "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${bg}"/>${body}</svg>`);

/** Sample pictures to pick from: a few minis and a workbench, drawn flat. */
export const SAMPLE_PICTURES = [
  { id: "knight", name: "Knight", src: svg(`<ellipse cx="200" cy="262" rx="90" ry="16" fill="#3b2f25"/><rect x="150" y="226" width="100" height="34" rx="6" fill="#5a4636"/><path d="M200 70l36 34v52l22 70h-116l22-70v-52z" fill="#c9b48a"/><circle cx="200" cy="74" r="26" fill="#8c7a58"/><rect x="186" y="66" width="28" height="6" fill="#2a2119"/><path d="M262 110l14-60 8 2-12 62z" fill="#d9d2c0"/>`, "#2b3a3f") },
  { id: "dragon", name: "Dragon", src: svg(`<ellipse cx="200" cy="262" rx="120" ry="16" fill="#2a1b14"/><path d="M90 250c20-60 70-90 110-90s70-40 60-80c40 20 50 70 20 110 30 0 50 30 40 60z" fill="#7a3b22"/><path d="M200 160l-80-90 40 90zM230 150l60-100-10 100z" fill="#b4441f"/><circle cx="262" cy="98" r="6" fill="#f2c14e"/>`, "#e9ddc6") },
  { id: "rook", name: "Rook", src: svg(`<ellipse cx="200" cy="262" rx="80" ry="14" fill="#3a3a3a"/><path d="M150 250h100l-12-30h-76zM166 220l8-110h52l8 110z" fill="#cfc6b4"/><path d="M156 110h88v-34h-18v14h-14v-14h-24v14h-14v-14h-18z" fill="#e6dfd0"/>`, "#3e4b3a") },
  { id: "bench", name: "Workbench", src: svg(`<rect y="200" width="400" height="100" fill="#6b4a2f"/><rect x="40" y="150" width="60" height="50" rx="4" fill="#d8cfbd"/><rect x="120" y="120" width="14" height="80" fill="#b4441f"/><rect x="146" y="132" width="14" height="68" fill="#2f6e8c"/><rect x="172" y="140" width="14" height="60" fill="#c9a227"/><circle cx="290" cy="160" r="40" fill="#cfd8dc" opacity=".8"/><path d="M290 160l60-90" stroke="#8a8a8a" stroke-width="6"/>`, "#efe6d4") },
];
const pic = (id) => SAMPLE_PICTURES.find((p) => p.id === id).src;

// -------------------------------------------------------------- snippets

/** Small pieces of HTML more than one section uses. */
export const SNIPPETS = {
  button: ({ label, href, style = "solid" }) => (label ? html`<a class="lo-btn lo-btn-${style}" href="${href || "#"}">${label}</a>` : ""),
  picture: ({ src, alt = "", ratio = "4 / 3", first = false }) => {
    const s = safeImage(src);
    return s
      ? html`<img class="lo-pic" src="${s}" alt="${alt}" style="aspect-ratio:${ratio}"${first ? "" : html` loading="lazy"`}>`
      : html`<div class="lo-pic lo-pic-empty" style="aspect-ratio:${ratio}" ></div>`;
  },
  price: ({ amount }) => (amount ? html`<span class="lo-price">${amount}</span>` : ""),
};

const colour = (id, label, def, on) => ({ id, type: "colour", label, default: def, on }); // `on`: the colour it is read on
const text = (id, label, def = "") => ({ id, type: "text", label, default: def });
const area = (id, label, def = "") => ({ id, type: "textarea", label, default: def });
const link = (id, label, def = "") => ({ id, type: "url", label, default: def });
const picture = (id, label, def = "") => ({ id, type: "image", label, default: def });
const head = (label) => ({ type: "header", label });
const choice = (id, label, def, options) => ({ id, type: "select", label, default: def, options: options.map(([value, l]) => ({ value, label: l })) });

const alt = { ...text("alt", "What the picture shows"), info: "A few words for people who can't see it. Leave empty when it is only decoration." };

// The first heading on a page is its title (h1), the others come under it (h2). An empty one isn't there.
const titled = (x) => String(x.settings.heading ?? x.settings.title ?? "").trim();
const heading = (words, ctx) => {
  if (!words.trim()) return "";
  const tag = ctx.page.sections.find((x) => !x.hidden && titled(x))?.id === ctx.section.id ? "h1" : "h2";
  return html`<${tag} class="lo-title">${words}</${tag}>`;
};
// The links of a menu; the one to the page it is on says so.
const links = (label, ctx) => (ctx.blocks.length ? html`<nav aria-label="${label}">${ctx.blocks.map((b) => {
  const to = b.settings.url || ctx.href("/");
  return html`<a${b.attrs} href="${to}"${to === ctx.href(`/${ctx.page.slug}`) ? html` aria-current="page"` : ""}>${b.settings.label}</a>`;
})}</nav>` : "");

// Paragraphs from a textarea: a blank line starts a new one.
const paras = (t) => String(t).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => html`<p>${p}</p>`);

// ------------------------------------------------------------- sections

export const SECTIONS = [
  defineSection({
    type: "announcement", shared: true, name: "Announcement bar", description: "One line across the top: a sale, shipping, news.",
    settings: [text("message", "Message", "Free shipping on orders over R800"), { ...link("link", "Link"), info: "Leave empty for no link." }, head("Colours"), colour("bg", "Background", "#241810"), colour("fg", "Text", "#f6f2ea", "bg")],
    css: ".forge-announcement{font-size:.85rem;text-align:center}.forge-announcement .lo-ann{padding:8px 12px}.forge-announcement a{color:inherit}",
    render: (s) => html`<div class="lo-ann" style="background:${s.bg};color:${s.fg}">${s.link ? html`<a href="${s.link}">${s.message}</a>` : s.message}</div>`,
  }),
  defineSection({
    type: "header", shared: true, name: "Header", description: "The shop's name or logo and the menu.",
    settings: [{ ...text("shop", "Shop name"), info: "Leave empty to use the site's name." }, { ...picture("logo", "Logo"), info: "Shown beside the name. A short, wide picture works best." }, { id: "sticky", type: "checkbox", label: "Stay at the top when scrolling", default: false }],
    blocks: { max: 6, types: { link: { name: "Menu link", settings: [text("label", "Label", "Shop"), link("url", "Link", "/")] } } },
    preset: { blocks: [{ type: "link", settings: { label: "Shop", url: "/" } }, { type: "link", settings: { label: "Our story", url: "/our-story/" } }, { type: "link", settings: { label: "FAQ", url: "/faq/" } }] },
    css: `.forge-header{background:var(--colour-background);border-bottom:1px solid color-mix(in srgb,var(--colour-text) 15%,transparent)}
.forge-header .lo-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding-top:12px;padding-bottom:12px}
.forge-header .lo-shop{font-family:var(--font-heading);font-size:1.3rem;font-weight:700;color:var(--colour-text);text-decoration:none;display:flex;align-items:center;gap:8px;min-height:40px;min-width:0;overflow-wrap:anywhere}
.forge-header .lo-shop img{height:32px;width:auto}
.forge-header:has(.lo-sticky){position:sticky;top:0;z-index:5}
.forge-header nav{display:flex;flex-wrap:wrap;gap:0 16px}
.forge-header nav a{color:var(--colour-text);text-decoration:none;padding:9px 0}
.forge-header nav a:hover{color:var(--colour-accent)}
.forge-header nav a[aria-current]{text-decoration:underline;text-underline-offset:5px}`,
    render: (s, ctx) => html`<div class="forge-wrap lo-head${s.sticky ? " lo-sticky" : ""}"><a class="lo-shop" href="${ctx.href("/")}">${s.logo ? html`<img src="${s.logo}" alt="">` : ""}${s.shop || ctx.site.name}</a>${links("Main", ctx)}</div>`,
  }),
  defineSection({
    type: "hero", name: "Hero banner", description: "A big heading, a line or two and a button, with a picture.",
    settings: [
      head("Words"),
      text("eyebrow", "Small line above", "Hand-painted in Cape Town"), text("heading", "Heading", "Miniatures with a story"),
      { ...area("text", "Text", "Resin minis for your table, printed to order and painted by hand if you like."), info: "A blank line starts a new paragraph." },
      head("Picture"),
      picture("image", "Picture", pic("knight")), alt,
      choice("layout", "Layout", "split", [["split", "Picture beside text"], ["cover", "Picture behind text"]]),
      head("Button"),
      { ...text("button", "Button label", "Shop the range"), info: "Leave empty for no button." }, link("link", "Button link", "/"),
      head("Look"),
      choice("align", "Text position", "left", [["left", "Left"], ["centre", "Centre"]]),
      colour("bg", "Background", "#241810"), colour("fg", "Text colour", "#f6f2ea", "bg"),
    ],
    css: `.forge-hero .lo-hero{position:relative;overflow:hidden}
.forge-hero .lo-hero-in{display:grid;gap:20px;padding-top:clamp(28px,7vw,72px);padding-bottom:clamp(28px,7vw,72px);align-items:center}
.forge-hero .lo-eyebrow{text-transform:uppercase;letter-spacing:.12em;font-size:.75rem;opacity:.8;margin:0 0 8px}
.forge-hero .lo-title{font-size:clamp(1.8rem,6vw,3.4rem)}
.forge-hero .lo-centre{text-align:center;justify-items:center}
.forge-hero .lo-pic{border-radius:var(--radius);width:100%;object-fit:cover}
.forge-hero .lo-cover-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.35}
.forge-hero .lo-cover .lo-hero-in{position:relative}
@media(min-width:760px){.forge-hero .lo-split .lo-hero-in{grid-template-columns:1.1fr 1fr}}`,
    render: (s, ctx) => {
      const words = html`<div>${s.eyebrow ? html`<p class="lo-eyebrow">${s.eyebrow}</p>` : ""}${heading(s.heading, ctx)}${paras(s.text)}${ctx.snippet("button", { label: s.button, href: s.link })}</div>`;
      return s.layout === "cover"
        ? html`<div class="lo-hero lo-cover" style="background:${s.bg};color:${s.fg}">${s.image ? html`<img class="lo-cover-img" src="${s.image}" alt="${s.alt}">` : ""}<div class="forge-wrap lo-hero-in ${s.align === "centre" ? "lo-centre" : ""}">${words}</div></div>`
        : html`<div class="lo-hero lo-split" style="background:${s.bg};color:${s.fg}"><div class="forge-wrap lo-hero-in ${s.align === "centre" ? "lo-centre" : ""}">${words}${s.image ? ctx.snippet("picture", { src: s.image, alt: s.alt, first: true }) : ""}</div></div>`;
    },
  }),
  defineSection({
    type: "products", name: "Product grid", description: "Cards with a picture, a name and a price. Add a card for each product.",
    settings: [text("title", "Heading", "New on the shelf"), area("intro", "Text"), { ...choice("columns", "Columns on a computer", "3", [["2", "2"], ["3", "3"], ["4", "4"]]), info: "Phones show as many as fit." }, head("Button under the cards"), text("button", "Button label", "See everything"), link("link", "Button link", "/")],
    blocks: { max: 12, types: { product: { name: "Product", settings: [picture("image", "Picture"), text("name", "Name", "A new mini"), text("price", "Price", "R120"), { ...text("badge", "Badge"), info: "A word on the corner, like New or Sale. Leave empty for none." }, { ...link("link", "Link"), info: "Where to buy it: a page, an e-mail address or another site." }] } } },
    preset: { blocks: [
      { type: "product", settings: { image: pic("knight"), name: "Oathsworn knight", price: "R140", badge: "New" } },
      { type: "product", settings: { image: pic("dragon"), name: "Ember drake", price: "R420" } },
      { type: "product", settings: { image: pic("rook"), name: "Watchtower rook", price: "R95" } },
    ] },
    css: `.forge-products{padding:clamp(28px,6vw,64px) 0}
.forge-products .lo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:14px;margin:18px 0}
@media(min-width:760px){.forge-products .lo-cols-2{grid-template-columns:repeat(2,1fr)}.forge-products .lo-cols-3{grid-template-columns:repeat(3,1fr)}.forge-products .lo-cols-4{grid-template-columns:repeat(4,1fr)}}
.forge-products .lo-card{background:var(--colour-surface);border-radius:var(--radius);overflow:hidden;color:inherit;text-decoration:none;position:relative;display:block}
.forge-products .lo-card .lo-pic{width:100%;object-fit:cover}
.forge-products .lo-card-body{padding:10px 12px 12px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
.forge-products .lo-badge{position:absolute;top:8px;left:8px;background:var(--colour-accent);color:var(--colour-background);font-size:.72rem;padding:2px 8px;border-radius:99px}
.forge-products .lo-price{font-weight:700}`,
    render: (s, ctx) => html`<div class="forge-wrap">${heading(s.title, ctx)}${paras(s.intro)}<div class="lo-grid lo-cols-${s.columns}">${ctx.blocks.map((b) => html`<${b.settings.link ? "a" : "div"}${b.attrs} class="lo-card"${b.settings.link ? html` href="${b.settings.link}"` : ""}>${b.settings.badge ? html`<span class="lo-badge">${b.settings.badge}</span>` : ""}${ctx.snippet("picture", { src: b.settings.image, alt: b.settings.name, ratio: "1 / 1" })}<span class="lo-card-body"><span>${b.settings.name}</span>${ctx.snippet("price", { amount: b.settings.price })}</span></${b.settings.link ? "a" : "div"}>`)}</div>${ctx.snippet("button", { label: s.button, href: s.link, style: "line" })}</div>`,
  }),
  defineSection({
    type: "image-text", name: "Picture with text", description: "A picture beside a heading and some text.",
    settings: [picture("image", "Picture", pic("bench")), alt, text("heading", "Heading", "Printed, cleaned, primed"), area("text", "Text", "Every mini is printed in tough resin, washed, cured and checked by hand before it leaves the bench.\n\nWant it painted? Pick a painting tier at checkout."), text("button", "Button label"), link("link", "Button link"), choice("side", "Picture on the", "left", [["left", "Left"], ["right", "Right"]])],
    css: `.forge-image-text{padding:clamp(28px,6vw,64px) 0}
.forge-image-text .lo-it{display:grid;gap:20px;align-items:center}
.forge-image-text .lo-pic{border-radius:var(--radius);width:100%;object-fit:cover}
@media(min-width:760px){.forge-image-text .lo-it{grid-template-columns:1fr 1fr}.forge-image-text .lo-right>:first-child{order:2}}`,
    render: (s, ctx) => html`<div class="forge-wrap lo-it ${s.side === "right" ? "lo-right" : ""}">${ctx.snippet("picture", { src: s.image, alt: s.alt })}<div>${heading(s.heading, ctx)}${paras(s.text)}${ctx.snippet("button", { label: s.button, href: s.link })}</div></div>`,
  }),
  defineSection({
    type: "text", name: "Text", description: "A heading and paragraphs.",
    settings: [text("heading", "Heading", "A heading"), area("text", "Text", "Your own words go here."), choice("align", "Text position", "left", [["left", "Left"], ["centre", "Centre"]]), choice("width", "Width", "narrow", [["narrow", "Narrow"], ["wide", "Wide"]])],
    css: ".forge-text{padding:clamp(24px,5vw,56px) 0}.forge-text .lo-narrow{max-width:68ch}.forge-text .lo-centre{text-align:center;margin-left:auto;margin-right:auto}",
    render: (s, ctx) => html`<div class="forge-wrap"><div class="${s.width === "narrow" ? "lo-narrow" : ""} ${s.align === "centre" ? "lo-centre" : ""}">${heading(s.heading, ctx)}${paras(s.text)}</div></div>`,
  }),
  defineSection({
    type: "faq", name: "Questions and answers", description: "Questions that open to show their answers.",
    settings: [text("heading", "Heading", "Questions")],
    blocks: { max: 20, types: { item: { name: "Question", settings: [text("q", "Question", "A question"), area("a", "Answer", "Its answer.")] } } },
    preset: { blocks: [
      { type: "item", settings: { q: "How long does printing take?", a: "Most orders leave the bench within a week." } },
      { type: "item", settings: { q: "Can I get a mini painted?", a: "Yes. Pick a painting tier on the product page." } },
    ] },
    css: `.forge-faq{padding:clamp(24px,5vw,56px) 0}
.forge-faq details{border-top:1px solid color-mix(in srgb,var(--colour-text) 18%,transparent)}
.forge-faq summary{cursor:pointer;font-weight:600;padding:12px 0}
.forge-faq details p{margin:0 0 12px}`,
    render: (s, ctx) => html`<div class="forge-wrap" style="max-width:min(var(--page-width),760px)">${heading(s.heading, ctx)}${ctx.blocks.map((b) => html`<details${b.attrs}><summary>${b.settings.q}</summary>${paras(b.settings.a)}</details>`)}</div>`,
  }),
  defineSection({
    type: "banner", name: "Call to action", description: "A coloured band that asks the visitor to do one thing.",
    settings: [text("heading", "Heading", "Got a model in mind?"), area("text", "Text", "Send us an STL and we'll quote printing and painting."), head("Button"), text("button", "Button label", "Get a quote"), link("link", "Button link", "mailto:hello@example.com"), head("Colours"), colour("bg", "Background", "#b4441f"), colour("fg", "Text colour", "#fffaf2", "bg")],
    css: ".forge-banner .lo-banner{padding:clamp(28px,6vw,64px) 0;text-align:center}",
    render: (s, ctx) => html`<div class="lo-banner" style="background:${s.bg};color:${s.fg}"><div class="forge-wrap">${heading(s.heading, ctx)}${paras(s.text)}${ctx.snippet("button", { label: s.button, href: s.link, style: "line" })}</div></div>`,
  }),
  defineSection({
    type: "footer", shared: true, name: "Footer", description: "Links and small print at the bottom.",
    settings: [{ ...text("note", "Small print"), info: "Leave empty to use the site's name." }, head("Colours"), colour("bg", "Background", "#241810"), colour("fg", "Text", "#e6dcc4", "bg")],
    blocks: { max: 8, types: { link: { name: "Link", settings: [text("label", "Label", "Contact"), link("url", "Link", "/")] } } },
    preset: { blocks: [{ type: "link", settings: { label: "Our story", url: "/our-story/" } }, { type: "link", settings: { label: "FAQ", url: "/faq/" } }] },
    css: ".forge-footer .lo-foot{padding:28px 0;font-size:.9rem}.forge-footer nav{display:flex;flex-wrap:wrap;gap:0 16px;margin-bottom:12px}.forge-footer a{color:inherit;padding:9px 0}",
    render: (s, ctx) => html`<div class="lo-foot" style="background:${s.bg};color:${s.fg}"><div class="forge-wrap">${links("Footer", ctx)}<p>${s.note || ctx.site.name}</p></div></div>`,
  }),
];

/** The shop's theme: its colours, fonts, page width and how round the corners are. */
const FONTS = [
  { value: "system", label: "Clean sans", css: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" },
  { value: "serif", label: "Book serif", css: "Georgia,'Times New Roman',serif" },
  { value: "slab", label: "Slab", css: "Rockwell,'Roboto Slab','Courier New',serif" },
  { value: "mono", label: "Typewriter", css: "'Courier Prime','Courier New',monospace" },
];
export const THEME = [
  head("Colours"),
  colour("colour_text", "Text", "#241810", ["colour_background", "colour_surface"]),
  colour("colour_background", "Background", "#f6f2ea"),
  colour("colour_surface", "Cards", "#ebe3d3"),
  { ...colour("colour_accent", "Accent", "#b4441f", "colour_background"), info: "Buttons, links and badges." },
  head("Type"),
  { id: "font_body", type: "select", label: "Body font", default: "system", options: FONTS },
  { id: "font_heading", type: "select", label: "Heading font", default: "serif", options: FONTS },
  head("Layout"),
  { id: "page_width", type: "range", label: "Page width", min: 720, max: 1440, step: 20, default: 1120, unit: "px" },
  { id: "radius", type: "range", label: "Corner roundness", min: 0, max: 24, step: 2, default: 8, unit: "px" },
];

/** CSS for every page of the shop, besides each section's own. */
export const SITE_CSS = `.lo-btn{display:inline-block;padding:11px 20px;border-radius:var(--radius);text-decoration:none;font-weight:600;border:2px solid var(--colour-accent)}
h1.lo-title{font-size:clamp(1.7rem,5vw,2.4rem)}
.lo-btn-solid{background:var(--colour-accent);color:var(--colour-background)}
.lo-btn-line{color:inherit;border-color:currentColor}
.lo-pic-empty{background:repeating-linear-gradient(45deg,color-mix(in srgb,var(--colour-text) 8%,transparent) 0 10px,transparent 10px 20px);border-radius:var(--radius)}`;

/** The demo site the editor starts with when nothing is saved. */
export function demoSite(forge) {
  const header = { type: "header", settings: { shop: "Lantern Oak" } };
  const footer = { type: "footer", settings: { note: "Lantern Oak Miniatures · Printed in South Africa" } };
  const story = { type: "text", settings: { heading: "About the shop", text: "Lantern Oak started as two friends printing minis for their own games." } };
  return forge.newSite({
    name: "Lantern Oak Miniatures",
    pages: [
      { title: "Home", slug: "", description: "Resin miniatures printed to order in Cape Town, and painted by hand if you like.", sections: ["announcement", header, "hero", "products", "image-text", "banner", footer] },
      { title: "Our story", slug: "our-story", description: "Two friends, a resin printer and a paint desk.", sections: ["header", story, "image-text", "footer"] },
      { title: "FAQ", slug: "faq", description: "How long printing takes, and how to get a mini painted.", sections: ["header", "faq", "footer"] },
    ],
  });
}

/** A site with next to nothing in it, for making your own: one page with a header and a footer. */
export function emptySite(forge) {
  return forge.newSite({ name: "My shop", pages: [{ title: "Home", slug: "", sections: [{ type: "header", blocks: [] }, { type: "footer", blocks: [] }] }] });
}

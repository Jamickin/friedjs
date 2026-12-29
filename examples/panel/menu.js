// The menu that a player sees: plain HTML, as a game's own settings are. Its sliders change what lies behind it, so it fades while one
// is moved, all but that slider (addons/fried-peek.js). The hour, its words and its buttons are addons/fried-day.js.
import { createPeek } from "../../addons/fried-peek.js";
import { dayControl } from "../../addons/fried-day.js";

/** `opened()` is asked first, and may say no; `shut()` is told. */
export function createMenu(app, menu, opener, { opened = () => true, shut = () => {} } = {}) {
  const make = (tag, words = "", more = {}) => Object.assign(document.createElement(tag), { textContent: words, ...more }), peek = createPeek(menu), fresh = [];
  function slider(c) {
    const row = make("div", "", { className: "row" }), head = make("div"), value = make("b"), input = make("input", "", { type: "range", min: c.min, max: c.max, step: c.step }), show = () => { input.value = c.get(); value.textContent = c.say(c.get()); input.setAttribute("aria-valuetext", value.textContent); };
    input.setAttribute("aria-label", c.slider); input.addEventListener("input", () => { c.set(+input.value); show(); }); head.append(make("span", c.slider), value); row.append(head, input);
    if (c.stops) { const foot = make("div"); for (const [v, words] of c.stops) { const b = make("button", words, { type: "button" }); b.addEventListener("click", () => { c.set(v); show(); peek.glance(row); }); foot.append(b); } row.append(foot); }
    peek.watch(input, row); fresh.push(show); show(); return row;
  }
  const back = make("button", "Back to the road", { type: "button", className: "back" });
  menu.append(make("h1", "The road"), slider(dayControl({ get: () => app.hour, set: (h) => { app.hour = h; } })), slider({ slider: "Movement", min: 0, max: 1, step: 0.05, stops: [[0, "8-bit"], [0.5, "half"], [1, "smooth"]], get: () => app.smooth.value, set: (v) => { app.smooth.value = v; }, say: (v) => (v <= 0 ? "8-bit" : v >= 1 ? "smooth" : `${Math.round(v * 100)}%`) }),
    slider({ slider: "How far you see", min: 200, max: 4000, step: 100, get: () => app.scene.reach, set: (v) => { app.scene.reach = v; }, say: (v) => (v < 1000 ? `${v} m` : `${v / 1000} km`) }),
    make("p", "Hold a slider and the menu makes way for the road. Let go, and it is back."), back);
  opener.addEventListener("click", () => { if (!opened()) return; for (const f of fresh) f(); menu.hidden = false; }); back.addEventListener("click", () => { peek.end(); menu.hidden = true; app.keep(); shut(); });
  return peek;
}

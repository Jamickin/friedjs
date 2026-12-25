// Compiled by tests/types.test.js with tsc --strict: a small app written the
// way a TypeScript consumer (Pivot) uses fried, so the type files can't
// drift into something that doesn't type-check.
import { action, createRoot, css, effect, island, state, store, ui, type VNode } from "../../types/fried.js";
import { currentRoute, href, matchRoute, navigate, routeByPath } from "../../types/fried-router.js";

const draft = state("");
const notes = store({ list: [] as string[] });
const add = action("add", (text: string) => { notes.list = [...notes.list, text]; });
const cls = css({ row: "display:flex", "row:hover": "opacity:.8" });

function list(): VNode {
  return ui("ul", { class: cls.row }, notes.list.map((n, i) => ui("li", { key: i }, [n])));
}
function page(): VNode {
  return ui("main", {}, [
    ui("input", { value: draft.value, oninput: (e: Event) => { draft.value = (e.target as HTMLInputElement).value; } }),
    ui("button", { onclick: () => add(draft.value) }, ["Add"]),
    island("list", list),
    ui("a", { href: href("/day/2026-12-21") }, ["Day"]),
  ]);
}
routeByPath({ base: "/f" });
const root = createRoot(page, document.body);
const stop = effect(() => { void currentRoute.value; });
const m = matchRoute({ "/day/:date": ({ params }) => ui("p", {}, [params.date]) }, "/day/2026-12-21");
if (m) navigate(m.path, { replace: true });
stop();
root.destroy();

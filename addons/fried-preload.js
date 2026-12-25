import { state } from "../fried.js";

/**
 * fried-preload.js — load every part of an app before (or while) it opens.
 *
 * An app split into parts that load on first use (`import()` per screen)
 * opens fast but makes the first tap on each part wait. preload() fetches
 * all of them now, a few at a time, and keeps a reactive count you can draw
 * as a loading screen or a thin bar:
 *
 *   const load = preload([() => import("./board.js"), () => import("./money.js")]);
 *   ui("progress", { max: load.progress.value.total, value: load.progress.value.loaded });
 *   await load.done;
 *
 * A loader that fails is tried again (`retries`, default 1); if it still
 * fails it is counted in `failed` and the rest go on, so one missing part
 * never stops the app from opening. `done` resolves either way, with the
 * results in the loaders' order (undefined for a failed one).
 */
/**
 * @param {Iterable<() => Promise<any>>} loaders
 * @param {{ concurrency?: number, retries?: number, onProgress?: (p: { loaded: number, failed: number, total: number }) => void }} [options]
 */
export function preload(loaders, { concurrency = 4, retries = 1, onProgress = undefined } = {}) {
  const list = Array.from(loaders || []);
  const progress = state({ loaded: 0, failed: 0, total: list.length });
  const results = list.map(() => undefined);
  let next = 0;

  const bump = (field) => {
    const p = progress.value;
    progress.value = { ...p, [field]: p[field] + 1 };
    if (onProgress) { try { onProgress(progress.value); } catch (err) { console.error(err); } }
  };

  const attempt = async (i) => {
    // Only the loader is inside the try: an error from onProgress is the
    // app's own, not a part that failed to load, so it must not run the
    // loader again or count the part twice.
    let field = "";
    for (let tries = 0; !field; tries++) {
      try {
        results[i] = await list[i]();
        field = "loaded";
      } catch (err) {
        if (tries >= retries) {
          field = "failed";
          const how = typeof list[i] === "function" ? "" : " It isn't a function: write () => import(\"./part.js\"), not import(\"./part.js\").";
          console.error(`fried-preload: part ${i + 1} of ${list.length} didn't load.${how}`, err);
        }
      }
    }
    bump(field);
  };

  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      await attempt(i);
    }
  };

  const lanes = Math.max(1, Math.min(Math.floor(concurrency) || 1, list.length));
  const done = list.length
    ? Promise.all(Array.from({ length: lanes }, worker)).then(() => results)
    : Promise.resolve(results);
  return { progress, done };
}

/**
 * How far a preload has got, 0 to 1 (failed parts count as finished, so the
 * bar always reaches the end). An empty list is already finished.
 */
export function preloadFraction(p) {
  if (!p || !p.total) return 1;
  return Math.min(1, (p.loaded + p.failed) / p.total);
}

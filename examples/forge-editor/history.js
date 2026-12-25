// Undo and Redo for a value that is replaced, never changed (the site). Each
// edit is a step of its own; only typing (or dragging a slider) in one field
// without a pause counts as one step.

/** opts: { limit, gap, now }: steps kept, the pause in ms that ends a run of typing, the clock. */
export function createHistory({ limit = 60, gap = 1200, now = () => Date.now() } = {}) {
  let past = [], future = [], run = { key: null, at: 0 };
  const move = (from, to, current) => {
    if (!from.length) return undefined;
    to.push(current);
    run = { key: null, at: 0 };
    return from.pop();
  };
  return {
    /** Before an edit: `old` is the value it replaces, `typing` the field being typed in (null for anything else). */
    record(old, typing = null) {
      const at = now();
      if (typing === null || typing !== run.key || at - run.at > gap) { past.push(old); if (past.length > limit) past.shift(); }
      run = { key: typing, at };
      future = [];
    },
    /** The value before `current`, or undefined when there is none. */
    undo: (current) => move(past, future, current),
    redo: (current) => move(future, past, current),
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}

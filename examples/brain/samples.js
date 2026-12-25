// A small brain to start from: FriedJS's own history as its changelog tells
// it, and a made-up garden shed. Times are fixed, so the page looks the same
// wherever it is opened.
export function sampleBrain() {
  const projects = [
    { id: "friedjs", name: "friedjs", aliases: ["fried", "fried.js"], paths: ["GitHub/friedjs"], ts: "2026-12-14T08:00:00.000Z", updated: "2026-12-14T08:00:00.000Z" },
    { id: "garden-shed", name: "Garden shed", aliases: ["shed"], paths: [], ts: "2026-12-05T08:00:00.000Z", updated: "2026-12-05T08:00:00.000Z" },
  ];
  const e = (id, type, project, ts, title, body = "", tags = [], status) => ({
    id, type, project, title, body, tags, source: "sample", ts, updated: ts, ...(status && { status }),
  });
  const entries = [
    e("s-sample01", "session", "friedjs", "2026-12-20T09:10:00.000Z", "fried-mesh: STL models drawn in characters (0.25.0)",
      "readStl, writeStl, meshInfo, orbitCamera and createMeshRenderer. examples/mesh-viewer turns a model a step at a time.", ["mesh", "3d"]),
    e("s-sample02", "session", "friedjs", "2026-12-22T07:40:00.000Z", "fried-cycle: see-through entries and palette pictures (0.26.0)",
      "A null palette entry is see-through. readIndexedPng reads a palette PNG; ditherToPalette stipples any picture into a palette.", ["cycle", "colour"]),
    e("h-sample01", "handoff", "friedjs", "2026-12-22T08:30:00.000Z", "main is 0.26.0, drafts open",
      "## State\n\n- main is 0.26.0: 301 tests, build, typecheck and stress pass.\n- Merged lately: colour cycling (0.24.0), fried-mesh (0.25.0), see-through colours and palette pictures (0.26.0).\n\n## Next\n\n- The baseline in evolution/baseline.md was recorded on Node 24; append 1,000 reads about 30% slow on Node 26.\n- Sprite scaling in the renderer waits for a second project that needs it.", ["state"]),
    e("t-sample01", "task", "friedjs", "2026-11-24T06:22:00.000Z", "Re-record the speed baseline under Node 26",
      "stress 'append 1,000' reads about 2.9 ms on untouched main, against 2.2 ms recorded on Node 24.", ["speed"], "open"),
    e("t-sample02", "task", "friedjs", "2026-12-14T10:00:00.000Z", "Sprite scaling in the grid renderer",
      "Waits for a second project that needs it.", ["grid"], "open"),
    e("t-sample03", "task", "friedjs", "2026-11-24T06:20:00.000Z", "fried-db: add put (update does nothing when the id is absent)",
      "Done in 0.20.0.", ["db"], "done"),
    e("d-sample01", "decision", "friedjs", "2026-11-25T11:35:00.000Z", "document.fonts.ready is not enough to know glyphs are in the right font",
      "It resolves before a face that loads on first use has been asked for. createGridRenderer listens for loadingdone itself.", ["grid", "fonts"]),
    e("d-sample02", "decision", "friedjs", "2026-12-21T10:00:00.000Z", "Colour cycling stays stepped, never blended",
      "Palette ranges step a set number of times a second, so the picture keeps the look of old pixel art.", ["cycle"]),
    e("d-sample03", "decision", "friedjs", "2026-09-27T19:30:00.000Z", "A brain's source of truth is a file on disk, not IndexedDB",
      "A session can read a file; it can't read a browser's IndexedDB. The page keeps a copy for quick offline reads.", ["brain", "db"]),
    e("n-sample01", "note", "friedjs", "2026-11-24T21:13:00.000Z", "Tests need no screen: fried-probe sends mouse events as a browser does", "", ["testing"]),
    e("s-sample03", "session", "garden-shed", "2026-12-05T09:00:00.000Z", "Cut the roof boards", "Six boards at 1.2 m. Two had knots, kept for the floor.", ["roof", "wood"]),
    e("d-sample04", "decision", "garden-shed", "2026-12-05T10:00:00.000Z", "Galvanised screws only", "Plain ones rusted through in a year on the old shed.", ["screws"]),
    e("t-sample04", "task", "garden-shed", "2026-12-05T10:30:00.000Z", "Buy roofing felt, 2 rolls", "", ["roof"], "open"),
    e("h-sample02", "handoff", "garden-shed", "2026-12-06T16:00:00.000Z", "Roof boards on, felt next",
      "Boards are screwed down. Felt and the drip edge are next; the door waits until the frame is square.", ["roof"]),
  ];
  return { projects, entries };
}

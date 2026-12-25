// A picture picked on a phone, made fit for a website: at most 1600 px on its
// long side, as JPEG. A small picture stays as it is, so a PNG logo keeps its
// see-through parts and its sharp edges.

export const LONG_SIDE = 1600;
const AS_IS = { "image/png": 1_000_000, "image/webp": 700_000, "image/gif": 1_500_000, "image/jpeg": 700_000 }; // bytes
const MOST = 2_000_000; // characters of a data: address

/** `width` x `height` made to fit in `max` on the long side, never bigger than it was. */
export function fitSize(width, height, max = LONG_SIDE) {
  const k = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

// What a browser does with a file: read it as it is, open it as a picture, draw it smaller.
const browser = {
  read: (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("The browser couldn't read that file."));
    r.readAsDataURL(file);
  }),
  open: (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => resolve({ image: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This browser can't open that picture. Try a JPEG or PNG.")); };
    img.src = url;
  }),
  // The browser turns a phone photo the right way up as it draws it.
  draw: (image, width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const c = canvas.getContext("2d");
    if (!c) throw new Error("This browser can't make that picture smaller. Pick one under 1 MB.");
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, width, height);
    return {
      seeThrough() { const d = c.getImageData(0, 0, width, height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; },
      save: (type, quality) => canvas.toDataURL(type, quality),
    };
  },
};

/**
 * Gets a picked file ready: { src, width, height, was: { width, height }, shrunk }.
 * Throws an Error with a message to show when it can't be used.
 * @param {File} file
 */
export async function preparePicture(file, env = browser) {
  if (!/^image\//.test(file.type || "image/")) throw new Error("That file isn't a picture.");
  const pic = await env.open(file);
  try {
    const was = { width: pic.width, height: pic.height };
    if (!was.width || !was.height) throw new Error("This browser can't open that picture. Try a JPEG or PNG.");
    if (Math.max(was.width, was.height) <= LONG_SIDE && file.size <= (AS_IS[file.type] ?? 0)) return { src: await env.read(file), ...was, was, shrunk: false };
    // Only a PNG, WebP or GIF can have see-through parts. Those stay PNG, smaller until they fit.
    for (const max of [LONG_SIDE, 1200, 800, 500]) {
      const size = fitSize(was.width, was.height, max);
      const drawn = env.draw(pic.image, size.width, size.height);
      const src = file.type !== "image/jpeg" && drawn.seeThrough() ? drawn.save("image/png") : drawn.save("image/jpeg", 0.82);
      if (/^data:image\/(png|jpeg);base64,./.test(src) && src.length <= MOST) return { src, ...size, was, shrunk: true };
    }
    throw new Error("That picture stays too big for a web page, even made smaller. Pick another one.");
  } finally { pic.close?.(); }
}

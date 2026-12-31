// The heavy part. It runs beside the page, so the page stays quick.
import { World } from "./world.js";
import { layout } from "./place.js";
import { swap } from "./swap.js";
import { draw } from "./preview.js";
import { zip, unzip } from "./zip.js";
import { readNbt, writeNbt } from "./nbt.js";
import { inflate, deflate } from "./region.js";
import { creditsFor } from "./credits.js";

const REPO = "https://raw.githubusercontent.com/william-wei-zhu/opencities";
let files, place, info, title;
const shapes = new Map(), bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
const fresh = () => new World(new Map([...files].map(([path, blob]) => [path, () => bytesOf(blob)])));

/** A building's own file, at the very commit that the list was made from. */
function shapeOf(b, data) {
  const path = `places/${data.places[b.p].id}/${b.k === "m" ? "models" : "buildings"}/${b.f}.json`;
  if (!shapes.has(path)) shapes.set(path, (async () => {
    for (let go = 0; ; go++) {
      try {
        const answer = await fetch(`${REPO}/${data.commit}/${path.split("/").map(encodeURIComponent).join("/")}`);
        if (answer.ok) return await answer.json();
        if (answer.status === 404 || go > 1) throw new Error(`GitHub answered ${answer.status}.`);
      } catch (e) { if (go > 1 || /404/.test(e.message)) { shapes.delete(path); throw new Error("This building couldn't be loaded from GitHub. Check your internet connection, and try again."); } }
      await new Promise((r) => setTimeout(r, 800 * (go + 1)));
    }
  })());
  return shapes.get(path);
}

async function open({ list, name }) {
  // A zip holds a world too.
  if (list.length === 1 && /\.zip$/i.test(list[0][0])) { name = list[0][0].replace(/\.zip$/i, ""); list = await unzip(list[0][1]); }
  const at = list.map(([path]) => path), marks = at.filter((p) => /(^|\/)level\.dat$/.test(p)).sort((a, b) => a.split("/").length - b.split("/").length);
  if (!marks.length) {
    if (at.some((p) => /(^|\/)(map_meta\.txt|map\.sqlite)$/.test(p))) throw new Error("This is a Luanti world. Only worlds for Minecraft Java Edition work here.");
    if (at.some((p) => /\.mcworld$/i.test(p))) throw new Error("This is a world for Bedrock Edition. In Arnis, choose Java Edition and make the world again.");
    throw new Error("There is no Minecraft world in this folder. Choose the folder that has a file named level.dat in it.");
  }
  if (marks.length > 1 && marks[1].split("/").length === marks[0].split("/").length) throw new Error("There is more than one world in this folder. Open it, and choose the folder of one world.");
  const root = marks[0].slice(0, -"level.dat".length);
  if (at.some((p) => p.startsWith(`${root}db/`) && /\.ldb$/.test(p))) throw new Error("This is a world for Bedrock Edition. In Arnis, choose Java Edition and make the world again.");
  files = new Map(list.filter(([path]) => path.startsWith(root)).map(([path, blob]) => [path.slice(root.length), blob]));
  if (!files.has("metadata.json")) throw new Error("This world doesn't say where on Earth it is. Only worlds made by Arnis have that note, in a file named metadata.json.");
  let meta;
  try { meta = JSON.parse(await files.get("metadata.json").text()); } catch { throw new Error("The file metadata.json in this world is damaged."); }
  if (![...files.keys()].some((p) => /(^|\/)region\/r\.-?\d+\.-?\d+\.mca$/.test(p))) throw new Error("This world has no land in it. Only worlds for Minecraft Java Edition work here.");
  place = layout(meta);
  title = root.split("/").filter(Boolean).pop() ?? name ?? "World";
  try { title = (await level()).data.get("LevelName").v || title; } catch { /* The folder's name will do. */ }
  info = { title, south: place.south, north: place.north, west: place.west, east: place.east, scale: place.scale };
  return info;
}
async function level() {
  const root = readNbt(await inflate(await bytesOf(files.get("level.dat")), "gzip"));
  return { root, data: root.v.get("Data").v };
}

/** Pictures of one building before and after, from the same spot. */
async function look({ building, data, width, tall, turn }) {
  const shape = await shapeOf(building, data), before = fresh(), after = fresh(), done = await swap(after, place, building, shape);
  if (done.why) return { why: done.why };
  const pad = 6, [x0, z0, x1, z1] = done.box, box = [x0 + pad, z0 + pad, x1 - pad, z1 - pad];
  await before.load(...box);
  let top = done.top;
  for (let z = box[1]; z <= box[3]; z++) for (let x = box[0]; x <= box[2]; x++) if (done.area(x, z) === 2) for (let y = Math.min(before.chunk(x, z)?.high ?? 0, done.ground + 400); y > top; y--) if (before.get(x, y, z)) { top = y; break; }
  const { area } = done, high = [done.ground - 1, top];
  return { ...trim(draw(before, box, high, width, tall, turn, area), draw(after, box, high, width, tall, turn, area)), spot: done.spot };
}
/** Cuts the same empty edges off both pictures. */
function trim(before, after) {
  const { width: w, height: h } = before;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const { data } of [before, after]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0) return { before, after };
  const cut = ({ data }) => { const width = x1 - x0 + 1, height = y1 - y0 + 1, out = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) out.set(data.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * width * 4); return { width, height, data: out }; };
  return { before: cut(before), after: cut(after) };
}

/** Makes the new world, with every chosen building in it. */
async function make({ buildings, data, page }, tell) {
  const world = fresh(), done = [], left = [];
  for (const [i, b] of buildings.entries()) {
    tell(`Building ${i + 1} of ${buildings.length}: ${b.n}`, (i / buildings.length) * 0.7);
    try {
      const shape = await shapeOf(b, data), result = await swap(world, place, b, shape);
      if (result.why) left.push([b, result.why]);
      else { await world.dropEntities(...result.box, result.gone); done.push([{ ...b, s: shape.source }, result]); }
    } catch (e) { left.push([b, e.message]); }
  }
  if (!done.length) throw new Error(left[0]?.[1] ?? "Nothing was changed.");
  tell("Packing the new world", 0.7);
  const changes = await world.changes(), name = `${title.replace(/ \(swapped\)$/, "")} (swapped)`, folder = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/, "") || "World (swapped)";
  try { const { root, data: d } = await level(); d.set("LevelName", { t: 8, v: name }); changes.set("level.dat", await deflate(writeNbt(root), "gzip")); } catch { /* It keeps its old name. */ }
  changes.set("CREDITS.txt", new TextEncoder().encode(creditsFor(done, data, page, files.has("CREDITS.txt") ? await files.get("CREDITS.txt").text() : "")));
  const all = [...files].filter(([p]) => p !== "session.lock" && !changes.has(p)).concat([...changes]).map(([p, body]) => [`${folder}/${p}`, body]);
  const file = await zip(all, new Date(), (part) => tell("Packing the new world", 0.7 + part * 0.3));
  return { file, name: `${folder}.zip`, folder, done: done.map(([b, r]) => ({ n: b.n, spot: r.spot })), left: left.map(([b, why]) => ({ n: b.n, why })) };
}

export const jobs = { open, look, make };

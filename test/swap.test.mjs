import { test } from "node:test";
import assert from "node:assert/strict";
import { openAsBlob, readFileSync, existsSync } from "node:fs";
import { jobs } from "../src/work.js";
import { World, block, nameOf } from "../src/world.js";
import { readNbt, writeNbt } from "../src/nbt.js";
import { Region, inflate } from "../src/region.js";
import { layout } from "../src/place.js";
import { blockFor, lookOf } from "../src/blocks.js";
import { unzip, zip } from "../src/zip.js";

const at = (path) => new URL(`../${path}`, import.meta.url);
const data = JSON.parse(readFileSync(at("data/buildings.json"), "utf8")), church = data.buildings.find((b) => b.f === "st-botolph-s-church"), shape = readFileSync(at("test/st-botolph-s-church.json"));
// No internet in the tests: the church's file is here.
let asked = [];
globalThis.fetch = async (url) => { asked.push(url); return url.endsWith("/st-botolph-s-church.json") ? new Response(shape) : new Response("", { status: 404 }); };
const example = await openAsBlob(at("example/cambridge.zip")), world = async (list) => new World(new Map(list.map(([path, blob]) => [path.slice(path.indexOf("/") + 1), async () => new Uint8Array(await blob.arrayBuffer())])));
const open = () => jobs.open({ list: [["cambridge.zip", example]] });

test("a new world has the new building, and everything else stays", async () => {
  const info = await open();
  assert.equal(info.title, "Cambridge example");
  const got = await jobs.make({ buildings: [church], data, page: "https://example.org" }, () => {});
  assert.deepEqual(got.left, []);
  assert.match(asked[0], new RegExp(`/${data.commit}/places/gb/cambridge/models/`));
  const list = await unzip(got.file), old = await unzip(example), a = await world(old), b = await world(list);
  assert.ok(list.every(([path]) => path.startsWith("Cambridge example (swapped)/")));
  await a.load(0, 0, 408, 388); await b.load(0, 0, 408, 388);
  let changed = 0, far = 0;
  for (let z = 0; z < 389; z++) for (let x = 0; x < 409; x++) for (let y = -64; y < 60; y++) if (a.get(x, y, z) !== b.get(x, y, z)) { changed++; if (Math.hypot(x - 317, z - 190) > 45) far++; }
  assert.ok(changed > 3000, `${changed} blocks changed`);
  assert.equal(far, 0);
  // The tower: Arnis drew a low roof there, and the real one is 19 meters tall.
  const tops = (w) => { let top = -64; for (let z = 170; z < 212; z++) for (let x = 295; x < 340; x++) for (let y = top; y < 60; y++) if (/mushroom_stem|calcite/.test(nameOf(w.get(x, y, z)))) top = y; return top; };
  assert.ok(tops(b) + 48 >= 17, `the tower is ${tops(b) + 48} blocks tall`);
});

test("pieces of the world that nobody changed are copied to the byte", async () => {
  await open();
  const got = await jobs.make({ buildings: [church], data, page: "" }, () => {}), list = new Map((await unzip(got.file)).map(([p, b]) => [p.slice(p.indexOf("/") + 1), b])), old = new Map((await unzip(example)).map(([p, b]) => [p.slice(p.indexOf("/") + 1), b]));
  assert.deepEqual([...old.keys()].filter((p) => !list.has(p)), []);
  const bytes = async (m, p) => new Uint8Array(await m.get(p).arrayBuffer()), a = new Region(await bytes(old, "region/r.0.0.mca")), b = new Region(await bytes(list, "region/r.0.0.mca"));
  let same = 0, other = 0;
  for (let i = 0; i < 1024; i++) { assert.equal(a.has(i), b.has(i)); if (a.has(i)) Buffer.compare(a.raw(i).body, b.raw(i).body) ? other++ : same++; }
  assert.ok(other > 5 && other < 40 && same > 500, `${same} the same, ${other} changed`);
  for (const p of old.keys()) if (p.startsWith("data/")) assert.equal(Buffer.compare(await bytes(old, p), await bytes(list, p)), 0);
  assert.match(await list.get("CREDITS.txt").text(), /St Botolph's Church\n {2}Made by: jasoncartwright[\s\S]*ODbL/);
  assert.match(await list.get("CREDITS.txt").text(), /ESA WorldCover/, "the example's own credits stay");
  assert.equal(readNbt(await inflate(await bytes(list, "level.dat"), "gzip")).v.get("Data").v.get("LevelName").v, "Cambridge example (swapped)");
});

test("worlds that Minecraft 26.1 or later moved into new folders work too", async () => {
  const moved = (await unzip(example)).map(([p, b]) => [p.replace("/region/", "/dimensions/minecraft/overworld/region/"), b]);
  await jobs.open({ list: moved });
  const got = await jobs.make({ buildings: [church], data, page: "" }, () => {}), paths = (await unzip(got.file)).map(([p]) => p);
  assert.ok(paths.some((p) => p.endsWith("dimensions/minecraft/overworld/region/r.0.0.mca")) && !paths.some((p) => /\)\/region\//.test(p)));
});

test("the pictures show a difference", async () => {
  await open();
  for (const turn of [0, 1, 2, 3]) {
    const { before, after } = await jobs.look({ building: church, data, width: 200, tall: 200, turn });
    assert.equal(before.data.length, before.width * before.height * 4);
    assert.ok(Buffer.compare(Buffer.from(before.data), Buffer.from(after.data)) !== 0);
  }
});

test("what can't work says why", async () => {
  const f = (text = "") => new Blob([text]), says = (list, why) => assert.rejects(jobs.open({ list }), why);
  await says([["a/photo.jpg", f()]], /no Minecraft world/);
  await says([["w/level.dat", f()], ["w/db/000003.ldb", f()]], /Bedrock/);
  await says([["w.mcworld", f()]], /Bedrock/);
  await says([["w/map_meta.txt", f()]], /Luanti/);
  await says([["saves/a/level.dat", f()], ["saves/b/level.dat", f()]], /more than one world/);
  await says([["w/level.dat", f()], ["w/region/r.0.0.mca", f()]], /made by Arnis/);
  await says([["w/level.dat", f()], ["w/metadata.json", f("{")]], /damaged/);
  await open();
  const edge = data.buildings.find((b) => b.f === "peterhouse");
  await assert.rejects(jobs.make({ buildings: [edge], data, page: "" }, () => {}), /couldn't be loaded/);
});

test("spots on Earth land on the same block as in Arnis", () => {
  const meta = { minMcX: 0, maxMcX: 408, minMcZ: 0, maxMcZ: 388, minGeoLat: 52.2008, maxGeoLat: 52.2043, minGeoLon: 0.1135, maxGeoLon: 0.1195, projection: "local", scale: 1 };
  const [x0, z0] = layout(meta).to(52.2043, 0.1135), [x1, z1] = layout(meta).to(52.2008, 0.1195);
  assert.deepEqual([x0, z0].map(Math.round), [0, 0]); assert.deepEqual([x1, z1].map(Math.round), [408, 389]);
  // A turn keeps distances.
  const turned = layout({ ...meta, rotation: 30 }), [ax, az] = turned.to(52.2043, 0.1135), [bx, bz] = turned.to(52.2008, 0.1195);
  assert.ok(Math.abs(Math.hypot(ax - bx, az - bz) - Math.hypot(408, 389)) < 0.01);
  assert.throws(() => layout({}), /where on Earth/);
});

test("gray stays gray, and brick stays brick", () => {
  assert.match(blockFor("#808080", "wall"), /stone|andesite|gray/); assert.match(blockFor("#96604a", "wall"), /brick|terracotta/); assert.match(blockFor("#eceae4", "wall"), /quartz|calcite|white/);
  assert.equal(lookOf("minecraft:air"), null);
  assert.equal(block("minecraft:cave_air"), 0);
});

test("NBT and zip files come back as they were", async () => {
  const region = new Region(new Uint8Array(await (await unzip(example)).find(([p]) => p.endsWith("region/r.0.0.mca"))[1].arrayBuffer()));
  for (let i = 0; i < 1024; i += 97) if (region.has(i)) { const bytes = await region.read(i); assert.equal(Buffer.compare(writeNbt(readNbt(bytes)), bytes), 0); }
  const files = [["a/é.txt", new TextEncoder().encode("one")], ["a/b/two.bin", new Uint8Array(70000).fill(7)]], back = await unzip(await zip(files));
  assert.deepEqual(back.map(([p]) => p), files.map(([p]) => p));
  for (const [i, [, b]] of back.entries()) assert.equal(Buffer.compare(new Uint8Array(await b.arrayBuffer()), files[i][1]), 0);
});

test("every building in the list has what the page needs", () => {
  assert.ok(data.buildings.length > 8000);
  for (const b of data.buildings) assert.ok(data.places[b.p] && b.f && b.id && b.n && b.l && b.a.length === 2 && /^[mb]$/.test(b.k), JSON.stringify(b).slice(0, 200));
  assert.match(data.commit, /^[0-9a-f]{40}$/);
});

test("the page is one file, and up to date with src", () => {
  assert.ok(existsSync(at("landmark-swap.html")));
  const page = readFileSync(at("landmark-swap.html"), "utf8");
  assert.ok(!/<script[^>]+src=|<link[^>]+stylesheet/.test(page));
  assert.ok(page.includes(data.commit) && page.includes(readFileSync(at("src/swap.js"), "utf8").match(/export async function swap[\s\S]{0,400}/)[0].replace("export ", "")));
});

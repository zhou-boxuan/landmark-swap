// Lists every building that OpenCities contributors shaped, in data/buildings.json.
// Usage: node scripts/make-index.mjs PATH_TO_OPENCITIES [COMMIT]
import { execFileSync, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [repo, ref = "origin/main"] = process.argv.slice(2);
if (!repo) throw new Error("Say where your copy of OpenCities is: node scripts/make-index.mjs ../opencities");
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 1 << 29 });
const commit = git("rev-parse", `${ref}^{commit}`).trim();
const files = git("ls-tree", "-r", "--name-only", commit, "places").split("\n");

// One long-running git reads thousands of files quickly.
const cat = spawn("git", ["-C", repo, "cat-file", "--batch"], { stdio: ["pipe", "pipe", "inherit"] });
const waiting = [];
let held = [], size = 0, need = -1;
cat.stdout.on("data", (chunk) => {
  held.push(chunk); size += chunk.length;
  for (;;) {
    if (need < 0) {
      const all = held.length > 1 ? Buffer.concat(held) : held[0] ?? Buffer.alloc(0), end = all.indexOf(10);
      held = [all];
      if (end < 0) return;
      need = Number(all.toString("utf8", 0, end).split(" ")[2]);
      held = [all.subarray(end + 1)]; size = held[0].length;
      if (Number.isNaN(need)) throw new Error("git doesn't have this file");
    }
    if (size < need + 1) return;
    const all = Buffer.concat(held);
    waiting.shift()(JSON.parse(all.toString("utf8", 0, need)));
    held = [all.subarray(need + 1)]; size = held[0].length; need = -1;
  }
});
const read = (path) => new Promise((done) => { waiting.push(done); cat.stdin.write(`${commit}:${path}\n`); });

const PER_DEGREE = 111320, five = (v) => Math.round(v * 1e6) / 1e6;
const byPlace = new Map();
for (const path of files) {
  const [, country, place, kind, name] = path.split("/");
  if (!name?.endsWith(".json") || (kind !== "models" && kind !== "buildings")) continue;
  const key = `${country}/${place}`;
  if (!byPlace.has(key)) byPlace.set(key, []);
  byPlace.get(key).push([kind, name.slice(0, -5), path]);
}

const places = [], buildings = [], skipped = {};
const skip = (why) => { skipped[why] = (skipped[why] ?? 0) + 1; };
for (const [key, list] of byPlace) {
  const [place, scene] = await Promise.all([read(`places/${key}/place.json`), read(`places/${key}/scene.json`)]);
  const [lat0, lon0] = place.center, wide = PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  // The map's outlines, in half meters from the center. Sections count too, where a building has no outline of its own.
  const outlines = new Map();
  for (const [id, , ...ring] of scene.buildings) if (id) outlines.set(id, [...(outlines.get(id) ?? []), ring]);
  const own = new Set(outlines.keys());
  for (const p of scene.parts ?? []) if (p[9] && !own.has(p[9])) outlines.set(p[9], [...(outlines.get(p[9]) ?? []), p.slice(10)]);
  const ringsOf = (ids) => ids.flatMap((id) => outlines.get(id) ?? []).slice(0, 40).map((r) => {
    const out = []; let a = 0, b = 0;
    for (let i = 0; i < r.length; i += 2) {
      const lat = Math.round((lat0 + r[i + 1] / 2 / PER_DEGREE) * 1e6), lon = Math.round((lon0 + r[i] / 2 / wide) * 1e6);
      out.push(lat - a, lon - b); a = lat; b = lon;
    }
    return out;
  });
  const at = places.push({ id: key, name: place.name, sources: (place.sources ?? []).map(({ name, license, url }) => [name, license, url]) }) - 1;
  const here = [];
  for (const [kind, id, path] of list) {
    const d = await read(path);
    if (kind === "models") {
      if (d.road || d.land) { skip("bridges and ground"); continue; }
      if (!d.at || !d.corners?.length) { skip("without a shape"); continue; }
      let e = 0, u = 0, n = 0, reach = 0, top = 0, foot = Infinity;
      for (let i = 0; i < d.corners.length; i += 3) { e += d.corners[i]; u += d.corners[i + 1]; n += d.corners[i + 2]; reach = Math.max(reach, Math.hypot(e, n) / 10); top = Math.max(top, u / 10); foot = Math.min(foot, u / 10); }
      // Swapping only works for what stands on the ground.
      if (foot > 2) { skip("not on the ground"); continue; }
      if (top < 4 || /tunnel|viaduct|cable car|\bgrounds\b|neon sign/i.test(d.name ?? "")) { skip("flat, or not a building"); continue; }
      const triangles = d.faces.reduce((all, f) => all + (f.length - 2) / 3, 0), ids = [...new Set([d.building, ...(d.replaces ?? [])].filter(Boolean))];
      here.push({ p: at, k: "m", f: id, id: d.building ?? id, n: d.name ?? id, by: d.by ?? "", l: d.license ?? "", a: [five(d.at[0]), five(d.at[1])], r: Math.ceil(reach), h: Math.round(top), d: triangles, o: d.partly ? [] : ringsOf(ids), partly: d.partly });
    } else {
      if (!d.sections?.length) { skip("height only"); continue; }
      const all = d.sections.flatMap((s) => s.outline), lats = all.map((q) => q[0]), lons = all.map((q) => q[1]);
      const lat = (Math.min(...lats) + Math.max(...lats)) / 2, lon = (Math.min(...lons) + Math.max(...lons)) / 2, w = PER_DEGREE * Math.cos((lat * Math.PI) / 180);
      const reach = Math.max(...all.map(([a, b]) => Math.hypot((a - lat) * PER_DEGREE, (b - lon) * w)));
      here.push({ p: at, k: "b", f: id, id: d.id, n: d.name ?? id, by: d.by ?? "", l: "ODbL-1.0", a: [five(lat), five(lon)], r: Math.ceil(reach), h: Math.round(Math.max(...d.sections.map((s) => s.top))), d: d.sections.length, o: ringsOf([d.id]) });
    }
  }
  // A 3D model stands in for the sections of the same building.
  const modeled = new Set(here.filter((b) => b.k === "m").map((b) => b.id));
  buildings.push(...here.filter((b) => b.k === "m" || !modeled.has(b.id)));
}
cat.stdin.end();

// Some buildings have no outline in OpenCities' own files. OpenStreetMap has them: one request for all.
const without = buildings.filter((b) => !b.o.length && /^[wr]\d+$/.test(b.id) && !b.partly), ids = (t) => [...new Set(without.filter((b) => b.id[0] === t).map((b) => b.id.slice(1)))].join(",");
if (without.length) {
  const query = `[out:json][timeout:170];(way(id:${ids("w") || 0});rel(id:${ids("r") || 0}););out geom;`;
  const answer = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: query }), headers: { "User-Agent": "landmark-swap index maker" } });
  if (!answer.ok) throw new Error(`OpenStreetMap's Overpass server answered ${answer.status}. Try again later.`);
  const found = new Map();
  for (const e of (await answer.json()).elements) {
    const lines = (e.type === "way" ? [e.geometry] : e.members.filter((m) => m.type === "way" && m.role !== "inner" && m.role !== "part").map((m) => m.geometry)).filter(Boolean).map((g) => g.map((p) => [p.lat, p.lon])), rings = [], same = (a, b) => a[0] === b[0] && a[1] === b[1];
    // A relation's outline can come in pieces, in any order and direction.
    while (lines.length) {
      const ring = [...lines.shift()];
      while (!same(ring[0], ring.at(-1))) {
        const i = lines.findIndex((l) => same(l[0], ring.at(-1)) || same(l.at(-1), ring.at(-1)));
        if (i < 0) break;
        const [next] = lines.splice(i, 1);
        ring.push(...(same(next[0], ring.at(-1)) ? next : [...next].reverse()).slice(1));
      }
      if (ring.length > 3) rings.push(ring.slice(0, -1));
    }
    found.set(e.type[0] + e.id, rings.map((ring) => { let a = 0, b = 0; return ring.flatMap(([lat, lon]) => { const y = Math.round(lat * 1e6), x = Math.round(lon * 1e6), d = [y - a, x - b]; a = y; b = x; return d; }); }));
  }
  let got = 0;
  for (const b of without) if (found.get(b.id)?.length) { b.o = found.get(b.id); got++; }
  console.log(`${got} of ${without.length} missing outlines came from OpenStreetMap.`);
}
for (const b of buildings) delete b.partly;

const out = fileURLToPath(new URL("../data/buildings.json", import.meta.url));
const text = `{"from":"william-wei-zhu/opencities","commit":"${commit}","made":"${new Date().toISOString().slice(0, 10)}",\n"places":${JSON.stringify(places)},\n"buildings":[\n${buildings.map((b) => JSON.stringify(b)).join(",\n")}\n]}\n`;
writeFileSync(out, text);
console.log(`${buildings.length} buildings in ${places.length} places, ${(text.length / 1e6).toFixed(1)} MB. Left out:`, skipped);

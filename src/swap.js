// Takes one building out of a world and puts another in its place.
import { block, nameOf } from "./world.js";
import { blockFor, cutOf } from "./blocks.js";
import { meshOf, spotOf } from "./shapes.js";

const mc = (name) => block(`minecraft:${name}`);
const AIR = 0, LIGHT = mc("light[level=15,waterlogged=false]");
const memo = (test) => { const seen = []; return (b) => (seen[b] ??= test(nameOf(b).slice(10).replace(/\[.*/, "")) ? 1 : 2) === 1; };
const isEarth = memo((n) => /^(stone|dirt|coarse_dirt|sand|red_sand|sandstone|red_sandstone|gravel|deepslate|clay|mud|packed_mud|snow_block|packed_ice|terracotta|basalt|tuff|granite|andesite|diorite|calcite|.*_ore)$/.test(n));
const NONE = -9999, isBedrock = memo((n) => n === "bedrock");
const isWater = memo((n) => n === "water");
const isTree = memo((n) => /leaves|_log$|_wood$|^(vine|moss_carpet|azalea|mangrove_roots)$/.test(n));
const isLoose = memo((n) => /^(short_grass|tall_grass|grass|fern|large_fern|snow|rail|.*_rail|.*sign|.*torch|.*flower.*|.*_tulip|poppy|dandelion|.*carpet|.*banner|light)$/.test(n));

const isOpen = (b) => !b || isLoose(b) || isWater(b);

/** The ground's own block in every column, below any building. Arnis lays each surface on two or more blocks of stone or dirt, with nothing under them, or fills everything down to the bottom. */
function groundOf(world, a0, b0, W, D, low, high) {
  const ground = new Int16Array(W * D).fill(NONE), floor = new Int16Array(W * D).fill(NONE);
  for (let k = 0; k < W * D; k++) {
    const x = a0 + (k % W), z = b0 + Math.floor(k / W);
    let y = low;
    while (y <= high && (!world.get(x, y, z) || isBedrock(world.get(x, y, z)))) y++;
    if (y > high - 3) continue;
    if (world.get(x, y - 1, z) && world.get(x, y + 8, z) && world.get(x, y + 5, z)) {
      // Filled down to the bottom: the ground is the highest block with earth under it.
      floor[k] = low;
      let t = high;
      while (t > y && (isOpen(world.get(x, t, z)) || !isEarth(world.get(x, t - 1, z)) || !isEarth(world.get(x, t - 2, z)))) t--;
      while (isWater(world.get(x, t + 1, z))) t++;
      ground[k] = t;
      continue;
    }
    y += 2; floor[k] = y;
    while (y < high && isEarth(world.get(x, y, z)) && isEarth(world.get(x, y - 1, z)) && !isOpen(world.get(x, y + 1, z))) y++;
    while (isWater(world.get(x, y + 1, z))) y++;
    ground[k] = y;
  }
  // A stone wall looks like ground that goes on upward. The ground next to it says where it really ends.
  for (let round = 0; round < 6; round++) {
    const old = ground.slice();
    for (let k = 0; k < W * D; k++) {
      if (old[k] === NONE) continue;
      let least = old[k];
      for (const q of [k % W ? k - 1 : k, k % W < W - 1 ? k + 1 : k, k - W, k + W]) if (old[q] > NONE) least = Math.min(least, old[q]);
      if (old[k] > least + 1) ground[k] = Math.min(old[k], Math.max(floor[k], least));
    }
  }
  // Over a tunnel there is ground twice. The upper one goes on from the ground next to it.
  const next = [...ground.keys()];
  for (let i = 0; i < next.length && i < W * D * 6; i++) {
    const k = next[i], g = ground[k];
    if (g === NONE) continue;
    for (const q of [k % W ? k - 1 : k, k % W < W - 1 ? k + 1 : k, k - W, k + W]) {
      if (!(ground[q] > NONE) || ground[q] > g - 5) continue;
      const x = a0 + (q % W), z = b0 + Math.floor(q / W), crust = (y) => world.get(x, y, z) && isEarth(world.get(x, y - 1, z)) && isEarth(world.get(x, y - 2, z)) && [3, 4, 5].some((d) => !world.get(x, y - d, z));
      for (const y of [g, g - 1, g + 1]) if (crust(y)) { ground[q] = y; next.push(q); break; }
    }
  }
  return ground;
}

/** Marks every block column that an outline covers or touches. `ring` is [x, z] points. */
function fill(ring, mark) {
  let low = Infinity, high = -Infinity;
  for (const [, z] of ring) { low = Math.min(low, z); high = Math.max(high, z); }
  for (let z = Math.floor(low); z <= high; z++) {
    const cuts = [];
    ring.forEach(([ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length], c = z + 0.5; if (az > c !== bz > c) cuts.push(ax + ((c - az) / (bz - az)) * (bx - ax)); });
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.round(cuts[i]); x < cuts[i + 1] - 0.5 + 1e-6; x++) mark(x, z);
  }
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(bx - ax, bz - az) * 3) || 1;
    for (let k = 0; k <= n; k++) mark(Math.floor(ax + ((bx - ax) * k) / n), Math.floor(az + ((bz - az) * k) / n));
  });
}

/** The new building as blocks. Heights count from 0, the first block above the ground. */
export function blocksOf(entry, file, layout) {
  const mesh = meshOf(file, entry.a), spot = spotOf(entry.a), { scale } = layout, n = mesh.points.length / 3;
  const P = new Float64Array(mesh.points.length);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = 0;
  for (let i = 0; i < n; i++) {
    const [x, z] = layout.to(...spot(mesh.points[i * 3], mesh.points[i * 3 + 2])), y = mesh.points[i * 3 + 1] * scale;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); top = Math.max(top, y);
  }
  // One spare block on every side, so the outside goes all the way around.
  x0 = Math.floor(x0) - 2; z0 = Math.floor(z0) - 2;
  const w = Math.floor(x1) + 3 - x0, d = Math.floor(z1) + 3 - z0, h = Math.floor(top) + 3;
  if (w * d * h > 90e6) throw new Error("It is too large for this tool.");

  // Samples lie a quarter of a block apart, or wider on a huge building. Each adds its share of a wall to the block it falls in.
  let size = 0;
  const side = (i, k) => P[i + 3 + k] - P[i + k], other = (i, k) => P[i + 6 + k] - P[i + k];
  const cross = (i) => [side(i, 1) * other(i, 2) - side(i, 2) * other(i, 1), side(i, 2) * other(i, 0) - side(i, 0) * other(i, 2), side(i, 0) * other(i, 1) - side(i, 1) * other(i, 0)];
  for (let t = 0; t < n / 3; t++) size += Math.hypot(...cross(t * 9)) / 2;
  const step = Math.max(0.22, Math.sqrt(size / 5e6)), index = new Int32Array(w * d * h);
  let count = 0, room = 1 << 16;
  let area = new Float32Array(room), vote = new Int32Array(room), lead = new Float32Array(room), nx = new Float32Array(room), ny = new Float32Array(room), nz = new Float32Array(room), level = new Float32Array(room), cell = new Int32Array(room);
  const grow = () => { room *= 2; const g = (a) => { const b = new a.constructor(room); b.set(a); return b; }; area = g(area); vote = g(vote); lead = g(lead); nx = g(nx); ny = g(ny); nz = g(nz); level = g(level); cell = g(cell); };
  for (let t = 0; t < n / 3; t++) {
    const i = t * 9, c = cross(i), l = Math.hypot(...c);
    if (l < 1e-7) continue;
    // In Minecraft north is -z, so the outside is on the other side of the corners' order.
    const ux = -c[0] / l, uy = -c[1] / l, uz = -c[2] / l, la = Math.hypot(side(i, 0), side(i, 1), side(i, 2)), lb = Math.hypot(other(i, 0), other(i, 1), other(i, 2)), paint = mesh.paint[t];
    const na = Math.max(1, Math.ceil(la / step)), nb = Math.max(1, Math.ceil(lb / step));
    for (let a = 0; a < na; a++) {
      const s = (a + 0.5) / na, wide = Math.max(1, Math.round(nb * (1 - s))), one = (l * ((1 - a / na) ** 2 - (1 - (a + 1) / na) ** 2)) / 2 / wide;
      for (let b = 0; b < wide; b++) {
        const r = ((b + 0.5) / wide) * (1 - s), px = P[i] + side(i, 0) * s + other(i, 0) * r, py = P[i + 1] + side(i, 1) * s + other(i, 1) * r, pz = P[i + 2] + side(i, 2) * s + other(i, 2) * r;
        // A wall belongs to the block just inside it.
        const x = Math.floor(px - ux * 0.35) - x0, y = Math.floor(py - uy * 0.35), z = Math.floor(pz - uz * 0.35) - z0;
        if (y < 0 || y >= h) continue;
        const at = x + w * (z + d * y);
        let v = index[at];
        if (!v) { if (++count >= room) grow(); v = index[at] = count; cell[v] = at; vote[v] = paint; }
        area[v] += one; nx[v] += ux * one; ny[v] += uy * one; nz[v] += uz * one; level[v] += (py - y) * one;
        if (vote[v] === paint) lead[v] += one; else if ((lead[v] -= one) < 0) { vote[v] = paint; lead[v] = -lead[v]; }
      }
    }
  }

  // A block stands where enough of the surface runs through it. Thin things, such as masts, need less when nothing else is near.
  const on = new Uint8Array(count + 1), thin = [];
  for (let v = 1; v <= count; v++) { if (area[v] >= 0.34) on[v] = 1; else if (area[v] >= 0.09) thin.push(v); }
  const sides = [1, -1, w, -w, w * d, -w * d];
  thin.sort((a, b) => area[b] - area[a]);
  for (const v of thin) { let near = 0; for (const s of sides) near += on[index[cell[v] + s] ?? 0] ?? 0; if (near < 2) on[v] = 1; }

  const out = new Int32Array(w * d * h), solid = (at) => out[at] !== 0;
  for (let v = 1; v <= count; v++) if (on[v]) out[cell[v]] = -v;
  for (let v = 1; v <= count; v++) {
    if (!on[v]) continue;
    const at = cell[v], y = Math.floor(at / (w * d)), z = Math.floor((at - y * w * d) / w), x = at % w, { color, kind } = mesh.paints[vote[v]];
    const long = Math.hypot(nx[v], ny[v], nz[v]) || 1, up = ny[v] / long, flat = Math.hypot(nx[v], nz[v]) / long, wall = Math.abs(up) < 0.4, along = Math.abs(nx[v]) > Math.abs(nz[v]) ? z + z0 : x + x0, floor = y % 4;
    let name;
    if (kind === "glass" && wall) name = blockFor(color, "glass");
    else if (wall && ((kind === "windows" && (floor === 1 || floor === 2) && ((along % 3) + 3) % 3 === 1) || (kind === "bands" && (floor === 1 || floor === 2)))) name = "gray_stained_glass";
    else {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), green = g > r * 1.04 && g > b * 1.25 && color.length === 7;
      const sloped = up > 0.4 && flat > 0.25;
      if (green && up > 0.8 && y <= 1) name = y ? blockFor(color, "plant") : "grass_block";
      else name = blockFor(color, kind === "stone" || kind === "flood" ? "stone" : kind === "roof" || sloped ? "roof" : "wall");
      const cut = cutOf(name), free = !solid(at + w * d), low = level[v] / area[v];
      if (cut && free && sloped) {
        // Stairs climb toward the high side of a roof. A gentle slope gets slabs.
        if (flat > 0.5) name = `${cut}_stairs[facing=${Math.abs(nx[v]) > Math.abs(nz[v]) ? (nx[v] > 0 ? "west" : "east") : nz[v] > 0 ? "north" : "south"},half=bottom,shape=straight,waterlogged=false]`;
        else if (low < 0.5) name = `${cut}_slab[type=bottom,waterlogged=false]`;
      }
    }
    out[at] = mc(name);
  }

  // What is inside: everything that air from around the building can't reach.
  const open = new Uint8Array(w * d * h), stack = [];
  const visit = (at) => { if (!open[at] && !out[at]) { open[at] = 1; stack.push(at); } };
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (y === h - 1 || !x || !z || x === w - 1 || z === d - 1) visit(x + w * (z + d * y));
  while (stack.length) {
    const at = stack.pop(), y = Math.floor(at / (w * d)), z = Math.floor((at - y * w * d) / w), x = at % w;
    if (x) visit(at - 1); if (x < w - 1) visit(at + 1); if (z) visit(at - w); if (z < d - 1) visit(at + w); if (y) visit(at - w * d); if (y < h - 1) visit(at + w * d);
  }
  let glass = 0, all = 0;
  for (let v = 1; v <= count; v++) if (on[v]) { all++; if (/glass/.test(nameOf(out[cell[v]]))) glass++; }
  const storeys = glass > all * 0.12, floor = mc("smooth_stone"), stands = new Uint8Array(w * d);
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const at = x + w * (z + d * y);
    if (out[at] || !open[at]) { if (y < 2) stands[x + w * z] = 1; }
    if (out[at] || open[at]) continue;
    // Floors that show through the windows, and light, so the rooms glow at night and stay free of monsters.
    out[at] = storeys && y && y % 4 === 0 ? floor : (x + z * 3) % 7 === 0 && y % 4 === 2 ? LIGHT : -1;
  }
  // Rooms and passages that are open to the outside lie under the building too, but not what is only under its eaves.
  const roofed = new Uint8Array(w * d);
  for (let i = 0; i < w * d; i++) for (let y = 2; y < h && !roofed[i]; y++) if (out[i + w * d * y] > 0) roofed[i] = 1;
  for (let z = 1; z < d - 1; z++) for (let x = 1; x < w - 1; x++) { const i = x + w * z; if (!stands[i] && roofed[i] && roofed[i - 1] && roofed[i + 1] && roofed[i - w] && roofed[i + w]) stands[i] = 2; }
  return { x0, z0, w, d, h, out, stands, count: all };
}

/** Swaps one building. An answer with `why` says why it can't, and then nothing changed. */
export async function swap(world, layout, entry, file) {
  // Far too tall is quick to see, and slow to build.
  const [cx, cz] = layout.to(...entry.a).map(Math.floor);
  await world.load(cx, cz, cx, cz);
  const middle = world.chunk(cx, cz);
  if (!middle) return { why: "It reaches past the edge of this world." };
  if (entry.h * layout.scale > middle.high - middle.low) return { why: `It is ${Math.round(entry.h * layout.scale)} blocks tall, which is too much for this world.` };
  const next = blocksOf(entry, file, layout), { x0, z0, w, d, h, out, stands } = next;
  const M = 11, X0 = x0 - M, Z0 = z0 - M;
  let a0 = X0, b0 = Z0, a1 = x0 + w + M, b1 = z0 + d + M;
  const rings = (entry.o ?? []).map((r) => { const ring = []; let lat = 0, lon = 0; for (let i = 0; i < r.length; i += 2) { lat += r[i]; lon += r[i + 1]; ring.push(layout.to(lat / 1e6, lon / 1e6)); } return ring; });
  for (const r of rings) for (const [x, z] of r) { a0 = Math.min(a0, Math.floor(x) - M); a1 = Math.max(a1, Math.ceil(x) + M); b0 = Math.min(b0, Math.floor(z) - M); b1 = Math.max(b1, Math.ceil(z) + M); }
  await world.load(a0, b0, a1, b1);
  const W = a1 - a0 + 1, D = b1 - b0 + 1, key = (x, z) => x - a0 + W * (z - b0), inBox = (x, z) => x >= a0 && x <= a1 && z >= b0 && z <= b1;

  // The building must lie in the world as a whole.
  let missing = 0, total = 0;
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (stands[x + w * z]) { total++; const c = world.chunk(x + x0, z + z0), [m0, m1, m2, m3] = layout.box; if (!c || x + x0 < m0 || x + x0 > m2 || z + z0 < m1 || z + z0 > m3) missing++; }
  if (!total || missing > total * 0.02) return { why: "It reaches past the edge of this world." };

  const some = world.chunk(x0 + (w >> 1), z0 + (d >> 1)) ?? [...world.chunks.values()].find(Boolean), high = some.high, low = some.low;
  // 1: the old building's outline. 2: under the new one. 4: under its roof only.
  const plan = new Uint8Array(W * D), ground = groundOf(world, a0, b0, W, D, low, high);
  for (const r of rings) fill(r, (x, z) => { if (inBox(x, z)) plan[key(x, z)] |= 1; });
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (stands[x + w * z] && inBox(x + x0, z + z0)) plan[key(x + x0, z + z0)] |= stands[x + w * z] === 1 ? 2 : 4;
  const around = [];
  for (let z = b0 + 1; z < b1; z++) for (let x = a0 + 1; x < a1; x++) { const k = key(x, z); if (plan[k] && ground[k] > NONE && (!plan[k - 1] || !plan[k + 1] || !plan[k - W] || !plan[k + W])) around.push(ground[k]); }
  if (!around.length) return { why: "The ground here can't be read." };
  around.sort((a, b) => a - b);
  const G = around[around.length >> 1], tall = G + h - 2;
  if (tall > high) return { why: `It is ${tall - high} blocks too tall for this world.` };

  // What lies on the ground nearby, for courtyards and for land that the old building no longer covers.
  const seen = new Map();
  for (let z = b0; z <= b1; z++) for (let x = a0; x <= a1; x++) { const k = key(x, z); if (plan[k] || ground[k] === NONE) continue; const b = world.get(x, ground[k], z), above = world.get(x, ground[k] + 1, z); if (!isWater(b) && (!above || isLoose(above))) seen.set(b, (seen.get(b) ?? 0) + 1); }
  const paving = [...seen].filter(([b]) => !/stairs|slab|white_concrete|yellow_concrete|leaves|fence|wall/.test(nameOf(b))).sort((a, b) => b[1] - a[1])[0]?.[0] ?? mc("stone_bricks");

  const cleared = new Uint8Array(W * D), built = (x, y, z) => { const b = world.get(x, y, z); return b && !isTree(b) && !isWater(b) && !isLoose(b); };
  const topOf = (x, z) => { const g = ground[key(x, z)]; if (g === NONE) return 0; let y = Math.min(high, g + 400); while (y > g && !built(x, y, z)) y--; return y - g; };
  const clear = (x, z) => { const k = key(x, z), g = ground[k]; cleared[k] = 1; for (let y = (g === NONE ? G : g) + 1; y <= high; y++) if (world.get(x, y, z)) world.set(x, y, z, AIR); };
  const heights = new Int16Array(W * D);
  for (let z = b0; z <= b1; z++) for (let x = a0; x <= a1; x++) heights[key(x, z)] = topOf(x, z);
  const next8 = (k, f) => { const x = k % W, z = Math.floor(k / W); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && x + dx >= 0 && x + dx < W && z + dz >= 0 && z + dz < D) f(k + dx + dz * W); };
  // Towers, buttresses and porches of the old building can stand outside its outline. What touches it and ends within a few blocks was a part of it. What goes on is a neighbor.
  {
    const near = new Uint8Array(W * D);
    let ring = [...plan.keys()].filter((k) => plan[k]);
    for (let far = 1; far <= 8; far++) { const more = []; for (const k of ring) next8(k, (q) => { if (!plan[q] && !near[q]) { near[q] = far; more.push(q); } }); ring = more; }
    // First whatever stands by itself, then what is at least twice as tall as anything it leans on: a tower next to a garden wall.
    for (const least of [2, 6, 12, 24, 48]) {
      const been = new Uint8Array(W * D), low = least > 2 ? least / 2 : 1;
      for (let k = 0; k < W * D; k++) {
        if (near[k] !== 1 || been[k] || cleared[k] || heights[k] < least) continue;
        const part = [k]; let ends = true;
        been[k] = 1;
        for (let i = 0; i < part.length; i++) {
          if (!near[part[i]] || near[part[i]] > 7) { ends = false; continue; }
          next8(part[i], (q) => { if (plan[q] || been[q] || cleared[q]) return; if (heights[q] >= least) { been[q] = 1; part.push(q); } else if (heights[q] > low) ends = false; });
        }
        if (ends) for (const q of part) clear((q % W) + a0, Math.floor(q / W) + b0);
      }
    }
  }
  // The other way around, a neighbor's roof can reach a little way over this outline. It goes on at the same height, and ends before the building does.
  const kept = new Uint8Array(W * D);
  {
    const deep = new Uint8Array(W * D), been = new Uint8Array(W * D);
    let ring = [...plan.keys()].filter((k) => !plan[k]);
    for (let far = 1; far <= 5; far++) { const more = []; for (const k of ring) next8(k, (q) => { if (plan[q] && !deep[q]) { deep[q] = far; more.push(q); } }); ring = more; }
    for (let k = 0; k < W * D; k++) {
      if (plan[k] || cleared[k] || heights[k] < 5) continue;
      const part = [k]; let ends = true;
      for (let i = 0; i < part.length; i++) next8(part[i], (q) => {
        if (!plan[q] || been[q]) return;
        const step = Math.abs(heights[q] - heights[part[i]]);
        // A small step up or down is this building's own parapet.
        if (step > 1 || plan[q] !== 1) { if (step < 4 && plan[part[i]]) ends = false; return; }
        been[q] = 1; part.push(q); if (!deep[q] || deep[q] > 4) ends = false;
      });
      if (ends) for (const q of part) if (plan[q]) kept[q] = 1;
    }
  }
  for (let z = b0; z <= b1; z++) for (let x = a0; x <= a1; x++) if (plan[key(x, z)] && !kept[key(x, z)]) clear(x, z);
  // Next to a neighbor, walls and eaves can still stand up to two blocks outside the outline. A neighbor's own wall goes on behind them.
  let edge = [...plan.keys()].filter((k) => plan[k] && !kept[k]);
  for (let ring = 0; ring < 2; ring++) {
    const more = [];
    for (const k of edge) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (k % W) + a0 + dx, z = Math.floor(k / W) + b0 + dz, q = key(x, z);
      if (!inBox(x + dx * 2, z + dz * 2) || !inBox(x, z) || cleared[q] || heights[q] < 2 || heights[q] > heights[k] + 3) continue;
      if (Math.min(heights[key(x + dx, z + dz)], heights[key(x + dx * 2, z + dz * 2)]) >= 2) continue;
      let same = false;
      next8(q, (n) => { if (kept[n] && Math.abs(heights[n] - heights[q]) <= 1) same = true; });
      if (same) { kept[q] = 1; continue; }
      clear(x, z); more.push(q);
    }
    edge = more;
  }

  // Set the ground right, then the building.
  const below = mc("stone");
  let base = null;
  { const votes = new Map(); for (let i = 0; i < w * d; i++) if (out[i] > 0 && out[i] !== LIGHT) votes.set(out[i], (votes.get(out[i]) ?? 0) + 1); base = [...votes].filter(([b]) => !/glass|stairs|slab|leaves|grass|moss/.test(nameOf(b))).sort((a, b) => b[1] - a[1])[0]?.[0] ?? mc("stone_bricks"); }
  for (let z = b0; z <= b1; z++) for (let x = a0; x <= a1; x++) {
    const k = key(x, z), g = ground[k];
    if (!cleared[k]) continue;
    if (plan[k] & 2) {
      for (let y = G + 1; y <= (g === NONE ? G : g); y++) world.set(x, y, z, AIR);
      if (g !== NONE && g < G) for (let y = g; y < G; y++) world.set(x, y, z, base);
      if (world.get(x, G - 1, z) === AIR) world.set(x, G - 1, z, below);
      world.set(x, G, z, base);
    } else if (g !== NONE && !isWater(world.get(x, g, z)) && plan[k] & 5) world.set(x, g, z, paving);
  }
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const b = out[x + w * (z + d * y)];
    if (b) world.set(x + x0, G + 1 + y, z + z0, b < 0 ? AIR : b);
  }
  const gone = (x, y, z) => { if (!inBox(x, z)) return false; const k = key(x, z); if (y > (ground[k] === NONE ? G : ground[k]) && cleared[k]) return true; const i = x - x0 + w * (z - z0 + d * (y - G - 1)); return x >= x0 && x < x0 + w && z >= z0 && z < z0 + d && y > G && y <= G + h && out[i] !== 0; };
  world.dropBlockEntities(gone);
  // A free spot in front of it, for people who want to go and look.
  let spot = [x0 + (w >> 1), tall + 1, z0 + (d >> 1)];
  for (let z = z0 + d - 2; z <= b1; z++) { const g = ground[key(spot[0], z)]; if (!(plan[key(spot[0], z)] & 2) && g > NONE && !isWater(world.get(spot[0], g, z)) && [1, 2, 3].every((up) => !world.get(spot[0], g + up, z))) { spot = [spot[0], g + 1, Math.min(z + 3, b1)]; break; } }
  // For the pictures: 2 where something was built or taken away, 1 on the ground next to it.
  const area = (x, z) => { if (!inBox(x, z)) return 0; if (cleared[key(x, z)]) return 2; for (let q = Math.max(b0, z - 4); q <= Math.min(b1, z + 4); q++) for (let p = Math.max(a0, x - 4); p <= Math.min(a1, x + 4); p++) if (cleared[key(p, q)]) return 1; return 0; };
  return { spot, area, box: [a0, b0, a1, b1], ground: G, top: tall, blocks: next.count, gone };
}

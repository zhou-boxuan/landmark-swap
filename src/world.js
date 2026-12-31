// A Minecraft Java world, read piece by piece. `files` maps paths inside the world's folder to functions that give their bytes.
import { readNbt, writeNbt } from "./nbt.js";
import { Region, deflate, inflate } from "./region.js";

// Every kind of block gets a number. 0 is air.
const names = ["minecraft:air"], numbers = new Map([[names[0], 0]]);
export const block = (name) => { let n = numbers.get(name); if (n === undefined) { n = names.push(name) - 1; numbers.set(name, n); } return n; };
export const nameOf = (n) => names[n];
for (const other of ["minecraft:cave_air", "minecraft:void_air"]) numbers.set(other, 0);

const nameFrom = (state) => {
  const props = state.get("Properties")?.v, name = state.get("Name").v;
  return props?.size ? `${name}[${[...props].map(([k, { v }]) => `${k}=${v}`).sort().join(",")}]` : name;
};
const stateFrom = (full) => {
  const [, name, props] = /^([^[]+)(?:\[(.*)\])?$/.exec(full), out = new Map([["Name", { t: 8, v: name }]]);
  if (props) out.set("Properties", { t: 10, v: new Map(props.split(",").map((p) => { const [k, v] = p.split("="); return [k, { t: 8, v }]; })) });
  return out;
};
const bitsFor = (n) => Math.max(4, 32 - Math.clz32(n - 1));

class Chunk {
  constructor(root) {
    this.root = root;
    this.dirty = false;
    this.sections = new Map();
    for (const s of root.v.get("sections")?.v.items ?? []) this.sections.set(s.get("Y").v, { nbt: s, blocks: null });
    const ys = [...this.sections.keys()];
    this.low = Math.min(...ys, root.v.get("yPos")?.v ?? 0) * 16;
    this.high = Math.max(...ys) * 16 + 15;
  }
  open(y) {
    const s = this.sections.get(y);
    if (!s) return null;
    if (s.blocks) return s.blocks;
    const states = s.nbt.get("block_states")?.v, out = new Uint32Array(4096);
    if (states) {
      const palette = states.get("palette").v.items.map((p) => block(nameFrom(p))), data = states.get("data")?.v;
      if (!data) out.fill(palette[0]);
      else {
        // Numbers never run over from one 64-bit word into the next.
        const bits = bitsFor(palette.length), per = Math.floor(64 / bits), mask = 2 ** bits - 1, view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        for (let i = 0; i < 4096; i++) {
          const word = Math.floor(i / per) * 8, at = (i % per) * bits, low = view.getUint32(word + 4), high = view.getUint32(word);
          out[i] = palette[(at >= 32 ? high >>> (at - 32) : at + bits <= 32 ? low >>> at : (low >>> at) | (high << (32 - at))) & mask];
        }
      }
    }
    return (s.blocks = out);
  }
  close() {
    for (const s of this.sections.values()) {
      if (!s.blocks || !s.touched) continue;
      const palette = [], place = new Map();
      for (const b of s.blocks) if (!place.has(b)) place.set(b, palette.push(b) - 1);
      const states = new Map([["palette", { t: 9, v: { of: 10, items: palette.map((b) => stateFrom(nameOf(b))) } }]]);
      if (palette.length > 1) {
        const bits = bitsFor(palette.length), per = Math.floor(64 / bits), data = new Uint8Array(Math.ceil(4096 / per) * 8), view = new DataView(data.buffer);
        for (let i = 0; i < 4096; i++) {
          const n = place.get(s.blocks[i]), word = Math.floor(i / per) * 8, at = (i % per) * bits;
          if (at < 32) view.setUint32(word + 4, view.getUint32(word + 4) | (n << at));
          if (at + bits > 32) view.setUint32(word, view.getUint32(word) | (at >= 32 ? n << (at - 32) : n >>> (32 - at)));
        }
        states.set("data", { t: 12, v: data });
      }
      s.nbt.set("block_states", { t: 10, v: states });
      // Minecraft works the light out again.
      s.nbt.delete("BlockLight"); s.nbt.delete("SkyLight");
    }
    const v = this.root.v;
    v.delete("Heightmaps");
    v.set("isLightOn", { t: 1, v: 0 });
    return writeNbt(this.root);
  }
}

export class World {
  constructor(files) {
    this.files = files;
    // Minecraft 26.1 moved the overworld into a folder of its own.
    const moved = "dimensions/minecraft/overworld/";
    this.root = [...files.keys()].some((path) => path.startsWith(`${moved}region/`)) ? moved : "";
    this.regions = new Map();
    this.chunks = new Map();
  }
  async region(rx, rz, folder = "region") {
    const path = `${this.root}${folder}/r.${rx}.${rz}.mca`;
    if (!this.regions.has(path)) {
      const get = this.files.get(path), bytes = get && (await get());
      this.regions.set(path, bytes?.length ? new Region(bytes) : null);
    }
    return this.regions.get(path);
  }
  /** Loads every chunk under a rectangle, so `get` and `set` work there. */
  async load(x0, z0, x1, z1) {
    const jobs = [];
    for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) {
      const key = `${cx},${cz}`;
      if (this.chunks.has(key)) continue;
      this.chunks.set(key, null);
      jobs.push((async () => {
        const region = await this.region(cx >> 5, cz >> 5), i = (cx & 31) + (cz & 31) * 32;
        if (region?.has(i)) this.chunks.set(key, new Chunk(readNbt(await region.read(i))));
      })());
    }
    await Promise.all(jobs);
  }
  chunk(x, z) {
    const cx = x >> 4, cz = z >> 4;
    if (this.last && this.lastX === cx && this.lastZ === cz) return this.last;
    this.last = this.chunks.get(`${cx},${cz}`) ?? null; this.lastX = cx; this.lastZ = cz;
    return this.last;
  }
  get(x, y, z) {
    const s = this.chunk(x, z)?.open(y >> 4);
    return s ? s[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)] : 0;
  }
  set(x, y, z, b) {
    const chunk = this.chunk(x, z), s = chunk?.open(y >> 4);
    if (!s) return false;
    const i = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
    if (s[i] === b) return true;
    s[i] = b; chunk.sections.get(y >> 4).touched = true; chunk.dirty = true;
    return true;
  }
  /** Forgets chests, signs and the like where `gone(x, y, z)` says that their block was replaced. */
  dropBlockEntities(gone) {
    for (const chunk of this.chunks.values()) {
      const list = chunk?.dirty && chunk.root.v.get("block_entities")?.v;
      if (list) list.items = list.items.filter((e) => !gone(e.get("x").v, e.get("y").v, e.get("z").v));
    }
  }
  /** The same for pictures, stands and animals, which have files of their own. */
  async dropEntities(x0, z0, x1, z1, gone) {
    for (let rz = z0 >> 9; rz <= z1 >> 9; rz++) for (let rx = x0 >> 9; rx <= x1 >> 9; rx++) {
      const region = await this.region(rx, rz, "entities");
      if (!region) continue;
      for (let i = 0; i < 1024; i++) {
        const cx = rx * 32 + (i & 31), cz = rz * 32 + (i >> 5);
        if (!region.has(i) || cx < x0 >> 4 || cx > x1 >> 4 || cz < z0 >> 4 || cz > z1 >> 4) continue;
        const root = readNbt(region.changed.has(i) ? await inflateChanged(region, i) : await region.read(i)), list = root.v.get("Entities")?.v;
        if (!list) continue;
        const kept = list.items.filter((e) => { const [x, y, z] = e.get("Pos").v.items.map(Math.floor); return !gone(x, y, z); });
        if (kept.length === list.items.length) continue;
        list.items = kept;
        region.replace(i, await deflate(writeNbt(root)));
      }
    }
  }
  /** The files that changed, as bytes. */
  async changes() {
    const jobs = [];
    for (const [key, chunk] of this.chunks) {
      if (!chunk?.dirty) continue;
      const [cx, cz] = key.split(",").map(Number);
      jobs.push((async () => (await this.region(cx >> 5, cz >> 5)).replace((cx & 31) + (cz & 31) * 32, await deflate(chunk.close())))());
    }
    await Promise.all(jobs);
    return new Map([...this.regions].filter(([, r]) => r?.changed.size).map(([path, r]) => [path, r.write()]));
  }
}
const inflateChanged = (region, i) => inflate(region.changed.get(i), "deflate");

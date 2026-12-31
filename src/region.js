// Minecraft's region files: 32 by 32 chunks, each packed on its own. Chunks nobody changes are copied as they are.
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export const inflate = (bytes, kind) => through(bytes, new DecompressionStream(kind));
export const deflate = (bytes, kind = "deflate") => through(bytes, new CompressionStream(kind));

export class Region {
  constructor(bytes) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.changed = new Map();
  }
  has(i) { return this.bytes.length >= 8192 && this.view.getUint32(i * 4) > 0; }
  raw(i) {
    const at = (this.view.getUint32(i * 4) >>> 8) * 4096, n = this.view.getUint32(at);
    return { kind: this.bytes[at + 4], body: this.bytes.subarray(at + 5, at + 4 + n) };
  }
  async read(i) {
    const { kind, body } = this.raw(i);
    if (kind === 2) return inflate(body, "deflate");
    if (kind === 1) return inflate(body, "gzip");
    if (kind === 3) return body;
    throw new Error("This world is packed in a way that this tool can't read. Open it once in Minecraft with the usual settings, and try again.");
  }
  /** `packed` is a chunk after `deflate`. */
  replace(i, packed) { this.changed.set(i, packed); }
  write() {
    const chunks = [];
    let sector = 2;
    for (let i = 0; i < 1024; i++) {
      const next = this.changed.has(i) ? { kind: 2, body: this.changed.get(i) } : this.has(i) ? this.raw(i) : null;
      if (!next) continue;
      const sectors = Math.ceil((next.body.length + 5) / 4096);
      if (sectors > 255) throw new Error("One piece of the new world is too detailed for Minecraft. Choose fewer buildings close together.");
      chunks.push({ i, ...next, sector, sectors });
      sector += sectors;
    }
    const out = new Uint8Array(sector * 4096), view = new DataView(out.buffer);
    for (const c of chunks) {
      view.setUint32(c.i * 4, (c.sector << 8) | c.sectors);
      view.setUint32(4096 + c.i * 4, this.view.getUint32(4096 + c.i * 4));
      view.setUint32(c.sector * 4096, c.body.length + 1);
      out[c.sector * 4096 + 4] = c.kind;
      out.set(c.body, c.sector * 4096 + 5);
    }
    return out;
  }
}

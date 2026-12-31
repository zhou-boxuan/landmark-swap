// Zip files: reads the usual kinds, and writes without packing, because the files of a world are packed already.
const TABLE = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crcOn = (crc, bytes) => { for (let i = 0; i < bytes.length; i++) crc = TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8); return crc; };
const LIMIT = 0xfffffff0;

/** `files` is a list of [path, Blob or bytes]. The parts of the zip point at the files, so even a large world needs little memory. */
export async function zip(files, when = new Date(), progress = () => {}) {
  const parts = [], list = [], text = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), day = (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  let at = 0, done = 0;
  for (const [path, body] of files) {
    const blob = body instanceof Blob ? body : new Blob([body]), name = text.encode(path);
    let crc = ~0;
    // Eight megabytes at a time.
    for (let i = 0; i < blob.size; i += 1 << 23) crc = crcOn(crc, new Uint8Array(await blob.slice(i, i + (1 << 23)).arrayBuffer()));
    crc = ~crc >>> 0;
    if (at + blob.size > LIMIT) throw new Error("This world is larger than 4 GB, which is too much for one zip file.");
    const head = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [8, 0, 2], [10, time, 2], [12, day, 2], [14, crc, 4], [18, blob.size, 4], [22, blob.size, 4], [26, name.length, 2]].forEach(([o, v, n]) => (n === 4 ? head.setUint32(o, v, true) : head.setUint16(o, v, true)));
    const entry = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [12, time, 2], [14, day, 2], [16, crc, 4], [20, blob.size, 4], [24, blob.size, 4], [28, name.length, 2], [42, at, 4]].forEach(([o, v, n]) => (n === 4 ? entry.setUint32(o, v, true) : entry.setUint16(o, v, true)));
    parts.push(head, name, blob); list.push(entry, name);
    at += 30 + name.length + blob.size;
    progress(++done / files.length);
  }
  const size = list.reduce((a, b) => a + b.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  if (files.length > 65000 || at + size > LIMIT) throw new Error("This world is larger than 4 GB, which is too much for one zip file.");
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...list, end], { type: "application/zip" });
}

/** Lists a zip's files as [path, Blob]. */
export async function unzip(blob) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("This zip file can't be read.");
  const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
  if (start === 0xffffffff || count === 0xffff) throw new Error("This zip file is too large. Unzip it, and choose the folder.");
  const list = new DataView(await blob.slice(start, start + size).arrayBuffer()), text = new TextDecoder(), out = [];
  for (let i = 0, p = 0; i < count; i++) {
    const kind = list.getUint16(p + 10, true), packed = list.getUint32(p + 20, true), n = list.getUint16(p + 28, true), at = list.getUint32(p + 42, true);
    const path = text.decode(new Uint8Array(list.buffer, p + 46, n));
    p += 46 + n + list.getUint16(p + 30, true) + list.getUint16(p + 32, true);
    if (path.endsWith("/")) continue;
    const head = new DataView(await blob.slice(at, at + 30).arrayBuffer()), from = at + 30 + head.getUint16(26, true) + head.getUint16(28, true), body = blob.slice(from, from + packed);
    if (kind !== 0 && kind !== 8) throw new Error("This zip file is packed in an unusual way. Unzip it, and choose the folder.");
    out.push([path, kind ? await new Response(body.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob() : body]);
  }
  return out;
}

// Minecraft's NBT format. Values keep their type, so a chunk is written back exactly as it was read, apart from what we change.
// A compound is a Map of names to { t, v }. A list is { of, items }. Number arrays stay raw bytes until someone needs them.
const utf8in = new TextDecoder(), utf8out = new TextEncoder();
const WIDTH = { 7: 1, 11: 4, 12: 8 };

export function readNbt(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 0;
  const text = () => { const n = view.getUint16(p); p += 2; const s = utf8in.decode(bytes.subarray(p, p + n)); p += n; return s; };
  const read = (t) => {
    switch (t) {
      case 1: return view.getInt8(p++);
      case 2: p += 2; return view.getInt16(p - 2);
      case 3: p += 4; return view.getInt32(p - 4);
      case 4: p += 8; return view.getBigInt64(p - 8);
      case 5: p += 4; return view.getFloat32(p - 4);
      case 6: p += 8; return view.getFloat64(p - 8);
      case 7: case 11: case 12: { const n = view.getInt32(p) * WIDTH[t]; p += 4 + n; return bytes.subarray(p - n, p); }
      case 8: return text();
      case 9: { const of = bytes[p++], n = view.getInt32(p), items = []; p += 4; for (let i = 0; i < n; i++) items.push(read(of)); return { of, items }; }
      case 10: { const out = new Map(); for (;;) { const k = bytes[p++]; if (!k) return out; const name = text(); out.set(name, { t: k, v: read(k) }); } }
    }
    throw new Error("This world file is damaged, or newer than this tool knows.");
  };
  const t = bytes[p++], name = text();
  return { name, t, v: read(t) };
}

export function writeNbt({ name, t, v }) {
  let out = new Uint8Array(1 << 16), view = new DataView(out.buffer), p = 0;
  const room = (n) => { if (p + n <= out.length) return; const bigger = new Uint8Array(Math.max(out.length * 2, p + n)); bigger.set(out); out = bigger; view = new DataView(out.buffer); };
  const text = (s) => { const b = utf8out.encode(s); room(b.length + 2); view.setUint16(p, b.length); out.set(b, p + 2); p += b.length + 2; };
  const write = (t, v) => {
    room(8);
    switch (t) {
      case 1: view.setInt8(p, v); p += 1; return;
      case 2: view.setInt16(p, v); p += 2; return;
      case 3: view.setInt32(p, v); p += 4; return;
      case 4: view.setBigInt64(p, v); p += 8; return;
      case 5: view.setFloat32(p, v); p += 4; return;
      case 6: view.setFloat64(p, v); p += 8; return;
      case 7: case 11: case 12: room(v.length + 4); view.setInt32(p, v.length / WIDTH[t]); out.set(v, p + 4); p += v.length + 4; return;
      case 8: return text(v);
      case 9: out[p++] = v.of; view.setInt32(p, v.items.length); p += 4; for (const i of v.items) write(v.of, i); return;
      case 10: for (const [name, i] of v) { room(1); out[p++] = i.t; text(name); write(i.t, i.v); } room(1); out[p++] = 0;
    }
  };
  out[p++] = t; text(name); write(t, v);
  return out.slice(0, p);
}

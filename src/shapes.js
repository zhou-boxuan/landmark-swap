// Turns a building from OpenCities into triangles. Meters east, up and north of its own spot, like the files themselves.
const PER_DEGREE = 111320;
const area = (r) => r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0) / 2;

/** Cuts a simple outline into triangles. */
function triangles(ring) {
  const left = ring.map((_, i) => i), out = [], side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = ring.length * ring.length; left.length > 3 && guard > 0; guard--) {
    let cut = -1;
    for (let i = 0; i < left.length && cut < 0; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]].map((k) => ring[k]);
      if (side(a, b, c) <= 1e-9) continue;
      if (!left.some((k) => { const p = ring[k]; return p !== a && p !== b && p !== c && side(a, b, p) >= 0 && side(b, c, p) >= 0 && side(c, a, p) >= 0; })) cut = i;
    }
    // An outline that crosses itself has no clean ear. Any corner will do then.
    if (cut < 0) cut = 0;
    out.push([left[(cut + left.length - 1) % left.length], left[cut], left[(cut + 1) % left.length]]);
    left.splice(cut, 1);
  }
  if (left.length === 3) out.push([...left]);
  return out;
}
/** The part of an outline where `f` isn't negative. */
function half(ring, f) {
  const out = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], p = f(a), q = f(b);
    if (p >= 0) out.push(a);
    if (p * q < 0) { const t = p / (p - q); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}

class Mesh {
  points = []; paint = []; paints = []; known = new Map();
  color(hex, kind) {
    const key = `${hex} ${kind}`;
    if (!this.known.has(key)) this.known.set(key, this.paints.push({ color: hex, kind }) - 1);
    return this.known.get(key);
  }
  add(a, b, c, paint) { this.points.push(...a, ...b, ...c); this.paint.push(paint); }
}

function fromSections(sections, [lat0, lon0]) {
  const mesh = new Mesh(), wide = PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  const whole = Math.max(...sections.map((s) => s.top));
  for (const s of sections) {
    let ring = s.outline.map(([lat, lon]) => [(lon - lon0) * wide, (lat - lat0) * PER_DEGREE]);
    if (area(ring) < 0) ring.reverse();
    const base = s.base ?? 0, roof = s.roof ?? "flat", rise = roof === "flat" ? 0 : Math.min(s.roofHeight ?? 0, s.top - base), eaves = s.top - rise;
    let long = 0, along = [1, 0];
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > long) { long = l; along = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } });
    const likely = whole > 90 && !s.wall ? "glass" : eaves - base > 4.5 && long > 5 ? "windows" : "plain";
    const kind = { separate: "windows", glass: "glass", bands: "bands", none: "plain", lit: "plain" }[s.windows] ?? likely;
    const wall = mesh.color(s.wall ?? (kind === "glass" ? "#7f97a8" : "#cdc3b1"), kind), top = mesh.color(s.roofColor ?? (rise ? "#8a6a58" : s.wall ?? "#9b9892"), "roof");
    const span = ([x, y]) => { const at = ring.map((p) => p[0] * x + p[1] * y); return [Math.min(...at), Math.max(...at)]; };

    // How high the roof is over a spot, and where it folds.
    let up = () => s.top, fold = null;
    if (roof === "slope" && rise) {
      const t = ((s.slopeToward ?? 0) * Math.PI) / 180, down = [Math.sin(t), Math.cos(t)], [a, b] = span(down);
      up = (p) => eaves + rise * (1 - (p[0] * down[0] + p[1] * down[1] - a) / (b - a || 1));
    } else if (roof === "gable" && rise) {
      const side = [-along[1], along[0]], [a, b] = span(along), [c, d] = span(side), longer = b - a >= d - c, over = longer === (s.ridge !== "short") ? side : along, [low, high] = over === side ? [c, d] : [a, b], mid = (low + high) / 2;
      fold = (p) => p[0] * over[0] + p[1] * over[1] - mid;
      up = (p) => eaves + rise * (1 - Math.abs(fold(p)) / ((high - low) / 2 || 1));
    }
    const domed = (roof === "pointed" || roof === "dome") && rise;
    const at = (p, h) => [p[0], h, p[1]];
    const walls = ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length], p = fold?.(a), q = fold?.(b);
      if (!fold || p * q >= 0) return [[a, b]];
      const t = p / (p - q), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      return [[a, m], [m, b]];
    });
    for (const [a, b] of walls) {
      const ha = domed ? eaves : up(a), hb = domed ? eaves : up(b);
      mesh.add(at(a, base), at(b, base), at(b, hb), wall); mesh.add(at(a, base), at(b, hb), at(a, ha), wall);
    }
    if (domed) {
      const c = [ring.reduce((t, p) => t + p[0], 0) / ring.length, ring.reduce((t, p) => t + p[1], 0) / ring.length], steps = roof === "dome" ? 8 : 1;
      const layer = (k) => { const turn = (k / steps) * (Math.PI / 2), shrink = roof === "dome" ? Math.cos(turn) : 1 - k; return [ring.map((p) => [c[0] + (p[0] - c[0]) * shrink, c[1] + (p[1] - c[1]) * shrink]), eaves + rise * (roof === "dome" ? Math.sin(turn) : k)]; };
      for (let k = 0; k < steps; k++) {
        const [low, y0] = layer(k), [high, y1] = layer(k + 1);
        low.forEach((a, i) => { const j = (i + 1) % low.length; mesh.add(at(a, y0), at(low[j], y0), at(high[j], y1), top); if (k < steps - 1) mesh.add(at(a, y0), at(high[j], y1), at(high[i], y1), top); });
      }
    } else for (const piece of fold ? [half(ring, fold), half(ring, (p) => -fold(p))] : [ring]) if (piece.length > 2) for (const [i, j, k] of triangles(piece)) mesh.add(at(piece[i], up(piece[i])), at(piece[j], up(piece[j])), at(piece[k], up(piece[k])), top);
    if (base > 0) { const under = mesh.color(s.wall ?? "#cdc3b1", "plain"); for (const [i, j, k] of triangles(ring)) mesh.add(at(ring[i], base), at(ring[k], base), at(ring[j], base), under); }
  }
  return mesh;
}

function fromModel({ corners, faces }) {
  const mesh = new Mesh(), at = [];
  let e = 0, u = 0, n = 0;
  // Whole decimeters, each corner written as the difference from the one before.
  for (let i = 0; i < corners.length; i += 3) at.push([(e += corners[i]) / 10, (u += corners[i + 1]) / 10, (n += corners[i + 2]) / 10]);
  for (const [color, kind, ...list] of faces) {
    const paint = mesh.color(color, kind);
    for (let i = 0; i < list.length; i += 3) mesh.add(at[list[i]], at[list[i + 1]], at[list[i + 2]], paint);
  }
  return mesh;
}

/** `file` is a building's own file. The mesh's points run e, up, n for each corner. */
export const meshOf = (file, at) => (file.faces ? fromModel(file) : fromSections(file.sections, at));
/** Where a point of the mesh lies on Earth. */
export const spotOf = ([lat, lon]) => { const wide = PER_DEGREE * Math.cos((lat * Math.PI) / 180); return (e, n) => [lat + n / PER_DEGREE, lon + e / wide]; };

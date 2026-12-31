// Draws a piece of a world from above and one side, block by block. No textures: every block has one color.
import { nameOf } from "./world.js";
import { lookOf } from "./blocks.js";

/** `turn` is 0 to 3 for the corner that people look from. `area(x, z)` says what to show of a column: 2 all, 1 only the ground and what is low, 0 nothing. Returns { width, height, data } with RGBA pixels. */
export function draw(world, [x0, z0, x1, z1], [low, high], width, tallest, turn = 0, area = () => 2) {
  const W = x1 - x0 + 1, D = z1 - z0 + 1, H = high - low + 1, [A, B] = turn % 2 ? [D, W] : [W, D];
  // A block is 2 wide and 1 deep on the picture, and `up` high.
  const s = Math.min(width / (A + B), tallest / ((A + B) / 2 + H * 1.15)), up = s * 1.15, height = Math.max(1, Math.ceil(((A + B) / 2) * s + H * up)), left = (width - (A + B) * s) / 2;
  const data = new Uint8ClampedArray(width * height * 4);
  const cell = (a, b) => (turn === 0 ? [x0 + a, z0 + b] : turn === 1 ? [x0 + b, z1 - a] : turn === 2 ? [x1 - a, z1 - b] : [x1 - b, z0 + a]);
  const tops = new Int16Array(A * B);
  for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) tops[a + A * b] = [low - 1, low + 3, high][area(...cell(a, b))];
  const look = (a, y, b) => { if (a >= A || b >= B || a < 0 || b < 0 || y > tops[a + A * b]) return null; const [x, z] = cell(a, b), n = world.get(x, y, z); return n ? lookOf(nameOf(n)) : null; };
  const span = (px, y0, y1, [r, g, b], alpha) => {
    if (px < 0 || px >= width) return;
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(height, Math.max(Math.round(y0) + 1, Math.round(y1))); y++) {
      const i = (y * width + px) * 4, old = data[i + 3] ? 1 - alpha : 0, one = old ? alpha : 1;
      data[i] = r * one + data[i] * old; data[i + 1] = g * one + data[i + 1] * old; data[i + 2] = b * one + data[i + 2] * old; data[i + 3] = 255;
    }
  };
  const box = (a, b, y, [p0, p1, q0, q1, r0, r1], rgb, alpha, faces) => {
    // Corners of the box on the picture. `a` runs down to the right, `b` down to the left.
    const X = (p, q) => left + (B + a + p - b - q) * s, Y = (p, q, r) => ((a + p + b + q) / 2) * s + (H - (y - low) - r) * up;
    const tint = (k) => rgb.map((v) => v * k);
    const l = X(p0, q1), m = X(p1, q1), r = X(p1, q0), t = X(p0, q0);
    for (let px = Math.round(l); px < Math.max(Math.round(l) + 1, Math.round(r)); px++) {
      const c = Math.min(r, Math.max(l, px + 0.5));
      // The lower edge of the top runs along the two visible sides.
      const under = c < m ? Y(p0 + ((c - l) / (m - l || 1)) * (p1 - p0), q1, r1) : Y(p1, q1 - ((c - m) / (r - m || 1)) * (q1 - q0), r1);
      const over = c < t ? Y(p0, q1 - ((c - l) / (t - l || 1)) * (q1 - q0), r1) : Y(p0 + ((c - t) / (r - t || 1)) * (p1 - p0), q0, r1);
      if (faces & 1) span(px, over, under, tint(1.04), alpha);
      if (c < m ? faces & 2 : faces & 4) span(px, under, under + (r1 - r0) * up, tint(c < m ? 0.84 : 0.66), alpha);
    }
  };
  for (let sum = 0; sum <= A + B - 2; sum++) for (let a = Math.max(0, sum - B + 1); a <= Math.min(A - 1, sum); a++) for (let y = low; y <= high; y++) {
    const b = sum - a, me = look(a, y, b);
    if (!me) continue;
    const hides = (o) => o && o.shape === "full" && (!o.clear || me.clear), t = hides(look(a, y + 1, b)), f = hides(look(a, y, b + 1)), g = hides(look(a + 1, y, b));
    if (t && f && g) continue;
    const faces = me.shape === "full" ? (t ? 0 : 1) | (f ? 0 : 2) | (g ? 0 : 4) : 7, alpha = me.clear ? 0.55 : 1;
    if (me.shape === "low") box(a, b, y, [0, 1, 0, 1, 0, 0.5], me.rgb, alpha, faces);
    else if (me.shape === "top") box(a, b, y, [0, 1, 0, 1, 0.5, 1], me.rgb, alpha, faces);
    else if (me.shape === "thin") box(a, b, y, [0.3, 0.7, 0.3, 0.7, 0, 1], me.rgb, alpha, faces);
    else if (me.shape === "stairs") {
      const top = me.half === "top";
      box(a, b, y, [0, 1, 0, 1, top ? 0.5 : 0, top ? 1 : 0.5], me.rgb, alpha, faces);
      if (!top) {
        const [dx, dz] = { east: [1, 0], west: [-1, 0], south: [0, 1], north: [0, -1] }[me.facing] ?? [0, 1];
        const [p, q] = turn === 0 ? [dx, dz] : turn === 1 ? [-dz, dx] : turn === 2 ? [-dx, -dz] : [dz, -dx];
        box(a, b, y, [p > 0 ? 0.5 : 0, p < 0 ? 0.5 : 1, q > 0 ? 0.5 : 0, q < 0 ? 0.5 : 1, 0.5, 1], me.rgb, alpha, faces);
      }
    } else box(a, b, y, [0, 1, 0, 1, 0, 1], me.rgb, alpha, faces);
  }
  return { width, height, data };
}

// Where a spot on Earth lies in a world made by Arnis. The world's own metadata.json says how it was laid out.
// The arithmetic follows Arnis (Apache-2.0, https://github.com/louis-e/arnis), so both agree to the block.
const R = 6371000, rad = Math.PI / 180;
const arc = (h) => 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
const northing = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));

export function layout(meta) {
  const { minMcX, maxMcX, minMcZ, maxMcZ, minGeoLat: s, maxGeoLat: n, minGeoLon: w, maxGeoLon: e, scale = 1, rotation = 0, projection = "local" } = meta;
  if (![minMcX, maxMcX, minMcZ, maxMcZ, s, n, w, e].every(Number.isFinite) || n <= s || e <= w) throw new Error("This world doesn't say where on Earth it is. Only worlds made by Arnis 2.4 or later do.");
  let flat, middle;
  if (projection === "web_mercator") {
    // A world that grew keeps its first origin, which isn't in the file, so this goes by its edges.
    const top = northing(n), tall = top - northing(s);
    flat = (lat, lon) => [minMcX + ((lon - w) / (e - w)) * (maxMcX - minMcX + 1), minMcZ + ((top - northing(lat)) / tall) * (maxMcZ - minMcZ + 1)];
    middle = [(minMcX + maxMcX) / 2, (minMcZ + maxMcZ) / 2];
  } else {
    const across = Math.cos(((s + n) / 2) * rad) ** 2 * Math.sin(((e - w) * rad) / 2) ** 2, up = Math.sin(((n - s) * rad) / 2) ** 2;
    const wide = Math.floor(arc(across)) * scale, tall = Math.floor(arc(up)) * scale;
    flat = (lat, lon) => [((lon - w) / (e - w)) * wide, (1 - (lat - s) / (n - s)) * tall];
    middle = [Math.floor(wide - 1) / 2, Math.floor(tall - 1) / 2];
  }
  // A turned world is turned about its middle, clockwise on the map, from the center of one block to the center of another.
  const c = Math.cos(-rotation * rad), t = Math.sin(-rotation * rad), [cx, cz] = middle;
  const turn = ([x, z]) => { const dx = x - 0.5 - cx, dz = z - 0.5 - cz; return [dx * c + dz * t + cx + 0.5, -dx * t + dz * c + cz + 0.5]; };
  const to = rotation ? (lat, lon) => turn(flat(lat, lon)) : flat;
  return { to, scale, inside: (lat, lon) => lat > s && lat < n && lon > w && lon < e, box: [minMcX, minMcZ, maxMcX, maxMcZ], south: s, north: n, west: w, east: e };
}

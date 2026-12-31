// Who made what. This goes into every new world, and says what must stay with it when someone shares it.
export const LICENSES = { "ODbL-1.0": "https://opendatacommons.org/licenses/odbl/1-0/", MIT: "https://opensource.org/license/mit", "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/", "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/" };
export const MAP = "OpenCities (https://opencities.dev), © OpenStreetMap contributors (https://www.openstreetmap.org/copyright), data under the ODbL (https://opendatacommons.org/licenses/odbl/1-0/)";
export const pageOf = (b, data) => `https://github.com/william-wei-zhu/opencities/blob/${data.commit}/places/${data.places[b.p].id}/${b.k === "m" ? "models" : "buildings"}/${encodeURIComponent(b.f)}.json`;

export function creditsFor(done, data, page, old = "") {
  const lines = ["CREDITS", "Please keep this file with the world when you share it.", "", `Buildings swapped with Landmark Swap (${page}).`, `Buildings: ${MAP}.`, "Changed by Landmark Swap: every shape was turned into blocks.", `More about the data: https://github.com/william-wei-zhu/opencities/blob/${data.commit}/DATA-LICENSE.md`, "", "The world itself was made with Arnis (https://github.com/louis-e/arnis) from OpenStreetMap and other open data.", "Its sources are listed in Arnis under \"License and Credits\".", "", "SWAPPED BUILDINGS"];
  for (const [b, r] of done) {
    lines.push("", b.n, `  Made by: ${b.by ? `${b.by} (https://github.com/${b.by})` : "OpenCities contributors"}`, `  License: ${b.l}${LICENSES[b.l] ? ` (${LICENSES[b.l]})` : ""}`);
    if (b.s) lines.push(`  Source: ${b.s}`);
    lines.push(`  File: ${pageOf(b, data)}`);
    if (r.spot) lines.push(`  In the world: x ${r.spot[0]}, y ${r.spot[1]}, z ${r.spot[2]}`);
  }
  const places = [...new Set(done.map(([b]) => b.p))].map((p) => data.places[p]).filter((p) => p.sources.length);
  if (places.length) { lines.push("", "MAP DATA OF THESE PLACES"); for (const p of places) { lines.push("", p.name); for (const [name, license, url] of p.sources) lines.push(`  ${[name, license, url].filter(Boolean).join(", ")}`); } }
  if (done.some(([b]) => b.l === "MIT")) lines.push("", "MIT LICENSE", "For the buildings above that name it. Copyright (c) 2026 William Zhu and OpenCities contributors, and the makers named above.", "", MIT);
  lines.push("", "NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.", "");
  return (old ? `${old.trimEnd()}\n\n----------------------------------------\n\n` : "") + lines.join("\n");
}
const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

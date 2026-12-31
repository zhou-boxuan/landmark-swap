// Draws the pictures on the page and in the README, from the example world. Usage: node scripts/pictures.mjs
import { openAsBlob, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { jobs } from "../src/work.js";
import { png } from "../test/png.mjs";
const at = (path) => new URL(`../${path}`, import.meta.url);
const data = JSON.parse(readFileSync(at("data/buildings.json"), "utf8"));
await jobs.open({ list: [["cambridge.zip", await openAsBlob(at("example/cambridge.zip"))]] });
mkdirSync(at("pictures"), { recursive: true });
for (const [file, name, turn] of [["st-botolph-s-church", "st-botolphs", 1], ["queens-college", "queens", 2], ["corpus-christi-college", "corpus-christi", 2]]) {
  const got = await jobs.look({ building: data.buildings.find((b) => b.f === file), data, width: 760, tall: 640, turn });
  if (got.why) throw new Error(got.why);
  writeFileSync(at(`pictures/${name}-arnis.png`), png(got.before)); writeFileSync(at(`pictures/${name}-swapped.png`), png(got.after));
  console.log(name, got.spot.join(" "));
}

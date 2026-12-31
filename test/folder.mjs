import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
/** A world on this computer, as the page would see it. */
export function folder(root) {
  const files = new Map(), walk = (at) => { for (const f of readdirSync(at)) { const p = join(at, f); if (statSync(p).isDirectory()) walk(p); else files.set(relative(root, p).split(sep).join("/"), () => new Uint8Array(readFileSync(p))); } };
  walk(root);
  return files;
}

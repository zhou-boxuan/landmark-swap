// Puts everything into one file, landmark-swap.html, that opens with a double click.
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), picture = (path) => `data:image/png;base64,${readFileSync(new URL(`../${path}`, import.meta.url)).toString("base64")}`;

// The modules, one after the other, each in a function of its own.
const order = [], names = new Map();
function add(file) {
  if (names.has(file)) return names.get(file);
  const text = read(`src/${file}`), name = `$${file.replace(/\W/g, "_")}`;
  names.set(file, name);
  const body = text.replace(/^import \{([^}]*)\} from "\.\/([^"]+)";$/gm, (_, what, from) => `const {${what.replace(/ as /g, ": ")}} = ${add(from)};`), out = [...body.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
  if (/^import /m.test(body)) throw new Error(`${file} has an import that this script doesn't know`);
  order.push(`const ${name} = (() => {\n${body.replace(/^export /gm, "")}\nreturn { ${out.join(", ")} };\n})();`);
  return name;
}
add("app.js");
const code = `"use strict";\n${order.join("\n")}`.replace(/<\/script/gi, "<\\/script"), data = JSON.stringify(JSON.parse(read("data/buildings.json"))).replace(/</g, "\\u003c");
const page = read("src/page.html").replace("BEFORE", () => picture("pictures/st-botolphs-arnis.png")).replace("AFTER", () => picture("pictures/st-botolphs-swapped.png")).replace(">DATA<", () => `>${data}<`).replace(">CODE<", () => `>${code}<`);
writeFileSync(new URL("../landmark-swap.html", import.meta.url), page);
console.log(`landmark-swap.html, ${(page.length / 1e6).toFixed(1)} MB`);

// The page. The heavy work happens in work.js, in a worker of its own where the browser allows one.
import { jobs } from "./work.js";
import { LICENSES, pageOf } from "./credits.js";

const HOME = "https://github.com/zhou-boxuan/landmark-swap", EXAMPLE = "https://raw.githubusercontent.com/zhou-boxuan/landmark-swap/main/example/cambridge.zip";

function serve() {
  let last = Promise.resolve();
  onmessage = ({ data: { id, job, ask } }) => {
    last = last.then(async () => {
      try {
        const answer = await jobs[job](ask, (text, part) => postMessage({ id, text, part }));
        postMessage({ id, answer }, [answer?.before?.data.buffer, answer?.after?.data.buffer].filter(Boolean));
      } catch (e) { postMessage({ id, error: e?.message || String(e) }); }
    });
  };
}

function start(source) {
  const $ = (id) => document.getElementById(id), make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
  const link = (href, text) => make("a", { href, target: "_blank", rel: "noopener", textContent: text });
  const data = JSON.parse($("buildings").textContent);
  $("count").textContent = data.buildings.length.toLocaleString("en"); $("places").textContent = data.places.length.toLocaleString("en");

  // Asking the worker, or doing it here when a browser doesn't allow workers in a page opened from a file.
  let worker = null, next = 0;
  const waiting = new Map();
  const answer = ({ id, text, part, answer, error }) => { const w = waiting.get(id); if (!w) return; if (text) return w.tell?.(text, part); waiting.delete(id); if (error) w.no(new Error(error)); else w.yes(answer); };
  try { worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" }))); worker.onmessage = (e) => answer(e.data); worker.onerror = (e) => { e.preventDefault(); for (const [, w] of waiting) w.no(new Error("Something went wrong in this browser. Reload the page, and try again. If it happens again, try another browser.")); waiting.clear(); }; } catch { worker = null; }
  const ask = (job, ask, tell) => worker ? new Promise((yes, no) => { waiting.set(++next, { yes, no, tell }); worker.postMessage({ id: next, job, ask }); }) : jobs[job](ask, tell);

  if (typeof DecompressionStream === "undefined") { $("note").textContent = "This browser is too old for this page. Update it, or use another one."; $("note").className = "bad"; $("note").hidden = false; }
  const say = (text, kind = "") => { $("note").textContent = text; $("note").className = kind; $("note").hidden = !text; };
  const chosen = new Map();
  let cards = [], round = 0, busy = false, making = false;

  // Step 1: the world.
  async function open(list, name) {
    if (making) return;
    const mine = ++round;
    chosen.clear(); cards = []; $("list").replaceChildren(); $("cannotlist").replaceChildren(); $("cannot").hidden = true; $("found").hidden = $("done").hidden = true; bar();
    say("Reading the world…");
    try {
      const world = await ask("open", { list, name });
      if (mine !== round) return;
      // What likely reaches past the edge comes last.
      const past = (b) => { const up = (b.r * 0.7) / 111320, side = up / Math.cos((b.a[0] * Math.PI) / 180); return b.a[0] - up < world.south || b.a[0] + up > world.north || b.a[1] - side < world.west || b.a[1] + side > world.east; };
      const here = data.buildings.filter((b) => b.a[0] > world.south && b.a[0] < world.north && b.a[1] > world.west && b.a[1] < world.east).sort((a, b) => past(a) - past(b) || (b.k === "m") - (a.k === "m") || b.d - a.d);
      const middle = `${((world.south + world.north) / 2).toFixed(5)}, ${((world.west + world.east) / 2).toFixed(5)}`;
      if (!here.length) { say(`“${world.title}” is a fine world, but nobody has shaped a building there in OpenCities yet (around ${middle}).`, "bad"); $("add").hidden = false; return; }
      say(""); $("add").hidden = false;
      $("title").textContent = `${here.length.toLocaleString("en")} ${here.length === 1 ? "building" : "buildings"} in “${world.title}”`;
      $("find").value = ""; $("find").hidden = here.length < 9;
      $("found").hidden = false;
      cards = here.map(card); $("list").replaceChildren(...cards.map((c) => c.box));
      for (const c of cards) watch.observe(c.box);
      $("found").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { if (mine === round) say(e.message, "bad"); }
  }

  // Step 2: the buildings, each with a picture of what stands there now and one of what would.
  function card(b) {
    const c = { b, turn: 0, state: "new", seen: false }, name = b.n && b.n !== "Unnamed building" ? b.n : "Building without a name";
    const picture = (label) => { const canvas = make("canvas", { width: 10, height: 8 }); canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `${name}, ${label.toLowerCase()}`); return [canvas, make("figure", {}, canvas, make("figcaption", { textContent: label }))]; };
    const [before, f1] = picture("Now"), [after, f2] = picture("From OpenCities");
    c.wait = make("p", { className: "wait", textContent: "The pictures come when you scroll here." });
    c.pick = make("input", { type: "checkbox" }); c.word = make("span", { textContent: "Swap it" });
    c.around = make("button", { type: "button", className: "quiet", textContent: "Look from another side", hidden: true });
    c.pictures = make("div", { className: "pictures", hidden: true }, f1, f2);
    const by = make("p", { className: "by" }, b.by ? "Made by " : "Made by OpenCities contributors");
    if (b.by) by.append(link(`https://github.com/${encodeURIComponent(b.by)}`, b.by));
    by.append(" · ", LICENSES[b.l] ? link(LICENSES[b.l], b.l) : b.l || "", " · ", link(pageOf(b, data), "source"));
    c.box = make("article", {}, make("h3", { textContent: name }), by, c.pictures, c.wait, make("div", { className: "row" }, make("label", { className: "pick" }, c.pick, c.word), c.around));
    c.box.card = c; c.before = before; c.after = after; c.name = name;
    c.pick.onchange = () => { if (c.pick.checked) chosen.set(b, c); else chosen.delete(b); c.box.classList.toggle("chosen", c.pick.checked); c.word.textContent = c.pick.checked ? "It will be swapped" : "Swap it"; bar(); };
    c.around.onclick = () => { c.turn = (c.turn + 1) % 4; c.state = "new"; c.around.disabled = true; work(); };
    return c;
  }
  const watch = new IntersectionObserver((all) => { for (const e of all) e.target.card.seen = e.isIntersecting; work(); }, { rootMargin: "300px" });
  // One picture at a time, and only for what's on the screen.
  async function work() {
    if (busy || making) return;
    const c = cards.find((x) => x.seen && x.state === "new");
    if (!c) return;
    const mine = round;
    busy = true; c.state = "busy"; if (c.pictures.hidden) c.wait.textContent = "Building it…";
    try {
      const wide = Math.min(1000, Math.round(560 * Math.min(2, devicePixelRatio || 1))), got = await ask("look", { building: c.b, data: { commit: data.commit, places: { [c.b.p]: { id: data.places[c.b.p].id } } }, width: wide, tall: wide, turn: c.turn });
      if (mine === round) {
        if (got.why) {
          c.state = "no"; c.pick.checked = false; c.pick.onchange(); c.box.remove(); watch.unobserve(c.box); c.seen = false;
          $("cannotlist").append(make("li", { textContent: `${c.name}. ${got.why}` })); $("cannot").hidden = false;
          const n = $("cannotlist").children.length; $("cannotcount").textContent = `${n} ${n === 1 ? "building" : "buildings"} can’t be swapped here`;
        }
        else {
          for (const [canvas, p] of [[c.before, got.before], [c.after, got.after]]) { canvas.width = p.width; canvas.height = p.height; canvas.getContext("2d").putImageData(new ImageData(p.data, p.width, p.height), 0, 0); }
          c.state = "done"; c.wait.hidden = true; c.pictures.hidden = c.around.hidden = false; c.around.disabled = false;
        }
      }
    } catch (e) {
      c.state = "failed"; c.wait.hidden = false; c.around.disabled = false;
      c.wait.replaceChildren(`${e.message} `, make("button", { type: "button", className: "quiet", textContent: "Try again", onclick: () => { c.state = "new"; work(); } }));
    }
    busy = false; work();
  }
  $("find").oninput = () => { const q = $("find").value.trim().toLowerCase(); for (const c of cards) c.box.hidden = !!q && !`${c.name} ${c.b.by}`.toLowerCase().includes(q); };

  // Step 3: the new world.
  function bar() {
    const n = chosen.size;
    $("bar").hidden = !n && !making;
    $("chosen").textContent = making ? "" : `${n} ${n === 1 ? "building" : "buildings"} chosen`;
    $("make").disabled = making; $("make").textContent = making ? "Working…" : "Make my new world";
  }
  $("make").onclick = async () => {
    if (making || !chosen.size) return;
    making = true; bar(); $("progress").hidden = false; $("progress").value = 0; $("done").hidden = true;
    try {
      // Large ones first, so a chapel inside a college comes on top.
      const buildings = [...chosen.keys()].sort((a, b) => b.r - a.r), got = await ask("make", { buildings, data, page: HOME }, (text, part) => { $("chosen").textContent = text; $("progress").value = part; });
      const save = make("a", { href: URL.createObjectURL(got.file), download: got.name, className: "button", textContent: `Save ${got.name}` });
      const tp = make("ul");
      for (const { n, spot } of got.done) tp.append(make("li", {}, n, " ", make("code", { textContent: `/tp @s ${spot.join(" ")}` })));
      $("result").replaceChildren(save, make("ol", {}, make("li", { textContent: "Unzip the file." }), make("li", {}, "Move the folder ", make("b", { textContent: got.folder }), " into your saves folder, next to your other worlds."), make("li", {}, "Start Minecraft and open ", make("b", { textContent: got.folder }), ". Your first world is still there, unchanged.")), make("p", { textContent: "To go straight to a building, type this in the chat (cheats must be on):" }), tp);
      if (got.left.length) $("result").append(make("p", { className: "bad", textContent: "Not swapped:" }), make("ul", {}, ...got.left.map(({ n, why }) => make("li", { textContent: `${n}. ${why}` }))));
      $("result").append(make("p", { textContent: "The file CREDITS.txt in the world names everyone whose buildings you used. Keep it with the world when you share it." }));
      $("done").hidden = false; save.click(); $("done").scrollIntoView({ behavior: "smooth" });
      say("");
    } catch (e) { say(e.message, "bad"); $("note").scrollIntoView({ behavior: "smooth", block: "center" }); }
    making = false; $("progress").hidden = true; bar(); work();
  };

  // Ways to give a world: choose its folder, choose a zip, drop either, or take the example.
  $("folder").onchange = (e) => { const list = [...e.target.files].map((f) => [f.webkitRelativePath || f.name, f]); e.target.value = ""; if (list.length) open(list); };
  $("zip").onchange = (e) => { const [f] = e.target.files; e.target.value = ""; if (f) open([[f.name, f]]); };
  $("choose").onclick = () => $("folder").click(); $("choosezip").onclick = () => $("zip").click();
  $("example").onclick = async () => {
    say("Loading the example world…");
    try { const got = await fetch(EXAMPLE); if (!got.ok) throw 0; await open([["Cambridge example.zip", await got.blob()]]); } catch { say("The example couldn't be loaded. Check your internet connection, and try again.", "bad"); }
  };
  const walk = async (entry, path, out) => {
    if (entry.isFile) out.push([path + entry.name, await new Promise((yes, no) => entry.file(yes, no))]);
    else { const reader = entry.createReader(); for (;;) { const some = await new Promise((yes, no) => reader.readEntries(yes, no)); if (!some.length) break; for (const e of some) await walk(e, `${path}${entry.name}/`, out); } }
  };
  addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
  addEventListener("drop", async (e) => {
    e.preventDefault(); $("drop").classList.remove("over");
    const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), out = [];
    if (!entries.length) return;
    say("Reading the world…");
    try { for (const entry of entries) await walk(entry, "", out); await open(out); } catch { say("This folder couldn't be read. Use the button instead.", "bad"); }
  });
  for (const b of document.querySelectorAll("[data-copy]")) b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; } catch { b.textContent = "Select the text to copy it"; } setTimeout(() => { b.textContent = "Copy"; }, 1500); };
}

if (typeof document === "undefined") serve();
else start(document.currentScript.textContent);

// Which block looks most like a color. The numbers are approximate averages, written down for this tool. Nothing comes from Minecraft's files.
const SOLID = {
  white_concrete: [207, 213, 214], light_gray_concrete: [125, 125, 115], gray_concrete: [55, 58, 62], black_concrete: [8, 10, 15], brown_concrete: [96, 60, 32], red_concrete: [142, 33, 33],
  orange_concrete: [224, 97, 1], yellow_concrete: [241, 175, 21], green_concrete: [73, 91, 36], lime_concrete: [94, 169, 24], cyan_concrete: [21, 119, 136], light_blue_concrete: [36, 137, 199], blue_concrete: [45, 47, 143], purple_concrete: [100, 32, 156], pink_concrete: [214, 101, 143], magenta_concrete: [169, 48, 159],
  terracotta: [152, 94, 68], white_terracotta: [210, 178, 161], orange_terracotta: [162, 84, 38], yellow_terracotta: [186, 133, 35], light_gray_terracotta: [135, 107, 98], gray_terracotta: [58, 42, 36], brown_terracotta: [77, 51, 36], red_terracotta: [143, 61, 47], pink_terracotta: [162, 78, 79], light_blue_terracotta: [113, 109, 138], cyan_terracotta: [87, 91, 91], green_terracotta: [76, 83, 42], lime_terracotta: [104, 118, 53], blue_terracotta: [74, 60, 91],
  quartz_block: [236, 230, 223], smooth_quartz: [236, 230, 223], calcite: [223, 224, 221], bone_block: [229, 226, 208], mushroom_stem: [203, 196, 185],
  smooth_stone: [158, 158, 158], stone: [126, 126, 126], stone_bricks: [122, 122, 122], andesite: [136, 136, 137], polished_andesite: [132, 135, 134], diorite: [189, 188, 189], polished_diorite: [193, 193, 195], granite: [149, 103, 86], polished_granite: [154, 107, 89], cobblestone: [128, 127, 128], tuff: [108, 109, 103],
  sandstone: [216, 203, 156], cut_sandstone: [218, 206, 160], smooth_sandstone: [224, 214, 170], red_sandstone: [187, 99, 29], smooth_red_sandstone: [181, 98, 31],
  bricks: [151, 98, 83], mud_bricks: [137, 104, 79], packed_mud: [142, 107, 80], dripstone_block: [134, 108, 93],
  deepslate_tiles: [55, 55, 55], deepslate_bricks: [71, 71, 71], polished_deepslate: [72, 73, 73], cobbled_deepslate: [77, 77, 81], polished_blackstone: [53, 49, 57], polished_blackstone_bricks: [48, 43, 50], blackstone: [42, 36, 41], nether_bricks: [44, 22, 26], red_nether_bricks: [70, 7, 9],
  prismarine_bricks: [99, 172, 158], dark_prismarine: [52, 92, 76], waxed_oxidized_cut_copper: [80, 154, 126], waxed_weathered_cut_copper: [109, 145, 108], waxed_exposed_cut_copper: [155, 122, 101], waxed_cut_copper: [191, 107, 81],
  gold_block: [246, 208, 62], birch_planks: [192, 175, 121], oak_planks: [162, 131, 79], spruce_planks: [115, 85, 49], dark_oak_planks: [67, 43, 20], acacia_planks: [168, 90, 50],
};
const GLASS = { glass: [205, 222, 228], light_blue_stained_glass: [102, 153, 216], light_gray_stained_glass: [153, 153, 153], cyan_stained_glass: [76, 127, 153], gray_stained_glass: [76, 76, 76], blue_stained_glass: [51, 76, 178], black_stained_glass: [25, 25, 25], brown_stained_glass: [102, 76, 51], green_stained_glass: [102, 127, 51] };
const PLANTS = { moss_block: [89, 110, 45], green_terracotta: SOLID.green_terracotta, "oak_leaves[persistent=true]": [72, 110, 40] };
// Blocks that also come as stairs and slabs, for roofs. Some drop a letter in the name.
const CUT = { quartz_block: "quartz", smooth_quartz: "smooth_quartz", stone: "stone", stone_bricks: "stone_brick", andesite: "andesite", polished_andesite: "polished_andesite", diorite: "diorite", polished_diorite: "polished_diorite", granite: "granite", polished_granite: "polished_granite", cobblestone: "cobblestone", sandstone: "sandstone", smooth_sandstone: "smooth_sandstone", red_sandstone: "red_sandstone", smooth_red_sandstone: "smooth_red_sandstone", bricks: "brick", mud_bricks: "mud_brick", deepslate_tiles: "deepslate_tile", deepslate_bricks: "deepslate_brick", polished_deepslate: "polished_deepslate", cobbled_deepslate: "cobbled_deepslate", polished_blackstone: "polished_blackstone", polished_blackstone_bricks: "polished_blackstone_brick", blackstone: "blackstone", nether_bricks: "nether_brick", red_nether_bricks: "red_nether_brick", prismarine_bricks: "prismarine_brick", dark_prismarine: "dark_prismarine", waxed_oxidized_cut_copper: "waxed_oxidized_cut_copper", waxed_weathered_cut_copper: "waxed_weathered_cut_copper", waxed_exposed_cut_copper: "waxed_exposed_cut_copper", waxed_cut_copper: "waxed_cut_copper", birch_planks: "birch", oak_planks: "oak", spruce_planks: "spruce", dark_oak_planks: "dark_oak", acacia_planks: "acacia" };
export const cutOf = (name) => CUT[name];

const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** A color as people see it: how light it is, and how red and yellow. */
function lab([r, g, b]) {
  [r, g, b] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const ready = (list) => Object.entries(list).map(([name, rgb]) => ({ name, lab: lab(rgb) }));
const solid = ready(SOLID), glass = ready(GLASS), plants = ready(PLANTS);
// What a material may look like. Wood and gold only stand in for their own colors, and a pattern costs a little.
const PLAIN = /concrete|terracotta|quartz|calcite|smooth_stone|smooth_sandstone|polished_(andesite|diorite|deepslate)|stone_bricks|^bricks|mud_bricks|cut_sandstone|deepslate_tiles|mushroom_stem|copper|prismarine/;
const STONE = /quartz|calcite|stone|andesite|diorite|granite|deepslate|sandstone|bricks|bone|mud/;
const penalty = (name, use) => (use === "stone" ? (STONE.test(name) ? 0 : 0.035) : PLAIN.test(name) ? 0 : 0.03) + (use === "roof" && !CUT[name] ? 0.045 : 0) + (/planks|gold/.test(name) ? 0.02 : 0) + (/^diorite|^andesite|^granite|cobble|bone|^stone$/.test(name) ? 0.012 : 0) + (/^(white|pink|light_gray|blue|light_blue)_terracotta/.test(name) ? 0.02 : 0);
const rgbOf = (hex) => { const h = hex.replace("#", ""), f = h.length === 3 ? [...h].map((c) => c + c).join("") : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const known = new Map();
/** The block for a color. `use` is wall, stone, roof, glass or plant. */
export function blockFor(hex, use) {
  const key = `${hex} ${use}`;
  if (!known.has(key)) {
    const [l, a, b] = lab(rgbOf(hex)), vivid = Math.hypot(a, b), list = use === "glass" ? glass : use === "plant" ? plants : solid;
    let best = list[0].name, low = Infinity;
    // Hue matters more than lightness, and too vivid is worse than too pale: a gray wall must not turn brown or pink.
    for (const c of list) { const d = Math.hypot(l - c.lab[0], (a - c.lab[1]) * 2.2, (b - c.lab[2]) * 1.8) + Math.max(0, Math.hypot(c.lab[1], c.lab[2]) - vivid) * 1.6 + (list === solid ? penalty(c.name, use) : 0); if (d < low) { low = d; best = c.name; } }
    known.set(key, best);
  }
  return known.get(key);
}

// For the pictures: roughly what any block looks like from afar.
const EXTRA = { end_stone_bricks: [218, 224, 162], end_stone: [219, 222, 158], grass_block: [110, 150, 70], dirt: [134, 96, 67], coarse_dirt: [119, 85, 59], podzol: [91, 63, 24], gravel: [131, 127, 126], sand: [219, 207, 163], water: [60, 100, 190], bedrock: [85, 85, 85], snow: [249, 254, 254], snow_block: [249, 254, 254], iron: [216, 216, 216], chiseled_quartz_block: [231, 226, 218], moss: [89, 110, 45], farmland: [100, 70, 45], dirt_path: [148, 121, 65], glowstone: [171, 131, 84], sea_lantern: [172, 199, 190], redstone_lamp: [95, 54, 30], chiseled_stone_bricks: [119, 118, 119], cracked_stone_bricks: [118, 117, 118], mossy_stone_bricks: [115, 121, 105], purpur: [169, 125, 169], prismarine: [99, 156, 151], cut_copper: [191, 107, 81], oxidized_copper: [82, 162, 132], tuff_bricks: [98, 103, 95], polished_tuff: [98, 104, 100], resin_bricks: [205, 88, 26], mud: [60, 57, 61], clay: [160, 166, 179], basalt: [80, 81, 86], smooth_basalt: [72, 72, 78], ladder: [140, 110, 65], jungle: [160, 115, 80], cherry: [226, 178, 172], bamboo: [193, 173, 80], crimson: [101, 48, 70], warped: [43, 104, 99], mangrove: [117, 54, 48], pale_oak: [227, 217, 216] };
const DYE = { white: [234, 236, 237], light_gray: [142, 142, 135], gray: [63, 68, 72], black: [21, 21, 26], brown: [114, 72, 41], red: [161, 39, 35], orange: [241, 118, 20], yellow: [249, 198, 40], lime: [112, 185, 26], green: [85, 110, 28], cyan: [21, 138, 145], light_blue: [58, 175, 217], blue: [53, 57, 157], purple: [122, 42, 173], magenta: [190, 69, 180], pink: [238, 141, 172] };
const byCut = Object.fromEntries(Object.entries(CUT).map(([full, cut]) => [cut, SOLID[full]])), looks = new Map();
/** { rgb, clear, shape } of a full block name, or null for what doesn't show. */
export function lookOf(full) {
  if (looks.has(full)) return looks.get(full);
  const name = full.replace("minecraft:", "").replace(/\[.*/, ""), props = /\[(.*)\]/.exec(full)?.[1] ?? "", bare = name.replace(/^(waxed|infested|chiseled|mossy|cracked)_/, "").replace(/_(stairs|slab|wall|fence_gate|fence|planks|block|pillar|trapdoor|door|button|pressure_plate|wool|carpet|concrete_powder|bars|log|wood)$/, "");
  const dye = Object.keys(DYE).sort((a, b) => b.length - a.length).find((d) => name.startsWith(`${d}_`));
  let look = null;
  if (/(^|_)(air|light|barrier|structure_void)$/.test(name)) look = null;
  else if (/^(short_grass|tall_grass|fern|large_fern|.*_tulip|poppy|dandelion|.*sign|.*torch|.*button|.*banner|rail|.*_rail|.*pressure_plate|flower_pot|.*coral.*|vine|tripwire.*|redstone_wire|string|.*carpet|cornflower|.*orchid|allium|.*bluet|.*daisy|.*bush|.*_petals|seagrass|kelp.*|lever|chain|end_rod|.*lantern|.*candle)$/.test(name) && name !== "sea_lantern") look = null;
  else {
    const clear = /glass|ice$|iron_bars/.test(name), leaves = /leaves|azalea|bush/.test(name);
    const rgb = leaves ? (name.startsWith("cherry") ? [229, 172, 194] : [70, 105, 40]) : GLASS[name.replace("_pane", "")] ?? SOLID[name] ?? EXTRA[name] ?? byCut[name.replace(/_(stairs|slab|wall|fence)$/, "")] ?? SOLID[bare] ?? SOLID[`${bare}s`] ?? SOLID[`${bare}_block`] ?? SOLID[`${bare}_planks`] ?? EXTRA[bare] ?? (dye && DYE[dye]) ?? [150, 145, 140];
    const shape = name.endsWith("_slab") ? (/type=double/.test(props) ? "full" : /type=top/.test(props) ? "top" : "low") : name.endsWith("_stairs") ? "stairs" : /wall$|fence|pane$|bars$|door$/.test(name) ? "thin" : "full";
    look = { rgb, clear, shape, facing: /facing=(\w+)/.exec(props)?.[1], half: /half=(\w+)/.exec(props)?.[1] };
  }
  looks.set(full, look);
  return look;
}

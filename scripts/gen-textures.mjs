// Generates original 16x16 pixel-art block textures into /public/textures.
// Run: node scripts/gen-textures.mjs   (deterministic — same seed, same art)
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "textures");
mkdirSync(OUT, { recursive: true });

/* ---------- tiny PNG encoder ---------- */
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let i = 0; i < w * 4; i++) raw[y * (w * 4 + 1) + 1 + i] = rgba[y * w * 4 + i];
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------- helpers ---------- */
const TEX_CACHE = {};
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

class Tex {
  constructor(seed, size = 16) {
    this.s = size;
    this.d = new Uint8Array(size * size * 4);
    this.r = rng(seed);
  }
  set(x, y, [r, g, b], a = 255) {
    if (x < 0 || y < 0 || x >= this.s || y >= this.s) return;
    const i = (y * this.s + x) * 4;
    this.d[i] = clamp(r); this.d[i + 1] = clamp(g); this.d[i + 2] = clamp(b); this.d[i + 3] = a;
  }
  get(x, y) {
    const i = (y * this.s + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  // fill from a palette, choosing shades randomly with weights
  noise(palette, weights) {
    const w = weights ?? palette.map(() => 1);
    const total = w.reduce((a, b) => a + b, 0);
    for (let y = 0; y < this.s; y++)
      for (let x = 0; x < this.s; x++) {
        let p = this.r() * total, k = 0;
        while (p > w[k]) p -= w[k++];
        this.set(x, y, hex(palette[k]));
      }
    return this;
  }
  blob(cx, cy, n, palette) {
    let x = cx, y = cy;
    for (let i = 0; i < n; i++) {
      this.set(x, y, hex(palette[Math.floor(this.r() * palette.length)]));
      const d = Math.floor(this.r() * 4);
      x += d === 0 ? 1 : d === 1 ? -1 : 0;
      y += d === 2 ? 1 : d === 3 ? -1 : 0;
    }
    return this;
  }
  save(name) {
    TEX_CACHE[name] = this.d;
    writeFileSync(join(OUT, `${name}.png`), png(this.s, this.s, this.d));
  }
}

/* ---------- natural texture tools ----------
   Minecraft-style textures aren't random per-pixel noise: they're soft clusters of 4–6 shades,
   sprinkled with single-pixel speckles, and they tile seamlessly. These helpers do exactly that. */
function valueNoise(r, grid) {
  const g = Array.from({ length: grid * grid }, () => r());
  const at = (i, j) => g[(((j % grid) + grid) % grid) * grid + (((i % grid) + grid) % grid)];
  const s = (v) => v * v * (3 - 2 * v);
  return (x, y) => {
    const fx = (x / 16) * grid, fy = (y / 16) * grid;
    const i = Math.floor(fx), j = Math.floor(fy), tx = s(fx - i), ty = s(fy - j);
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty;
  };
}
function fbm(r, grids = [4, 8, 16], weights = [0.5, 0.32, 0.18]) {
  const ns = grids.map((g) => valueNoise(r, g));
  return (x, y) => ns.reduce((a, n, k) => a + n(x, y) * weights[k], 0);
}
const stretch = (v, lo = 0.28, hi = 0.72) => Math.min(0.999, Math.max(0, (v - lo) / (hi - lo)));
const pick = (pal, v) => pal[Math.min(pal.length - 1, Math.floor(v * pal.length))];

/** tileable Voronoi: returns fn(x,y) → { id, edge } where edge≈distance to the nearest border */
function voronoi(r, n) {
  const pts = Array.from({ length: n }, () => [r() * 16, r() * 16]);
  return (x, y) => {
    let d1 = 1e9, d2 = 1e9, id = 0;
    pts.forEach(([px, py], k) => {
      for (let ox = -16; ox <= 16; ox += 16)
        for (let oy = -16; oy <= 16; oy += 16) {
          const d = Math.hypot(x + 0.5 - (px + ox), y + 0.5 - (py + oy));
          if (d < d1) {
            d2 = d1;
            d1 = d;
            id = k;
          } else if (d < d2) d2 = d;
        }
    });
    return { id, edge: d2 - d1 };
  };
}

/** clustered rock/soil: soft patches of shades + single-pixel speckles */
function natural(tex, pal, { lo = 0.3, hi = 0.7, grids, weights, speckLight = [], speckDark = [], light = 0.04, dark = 0.04 } = {}) {
  const n = fbm(tex.r, grids, weights);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      let c = pick(pal, stretch(n(x, y), lo, hi));
      const q = tex.r();
      if (speckLight.length && q < light) c = speckLight[Math.floor(tex.r() * speckLight.length)];
      else if (speckDark.length && q > 1 - dark) c = speckDark[Math.floor(tex.r() * speckDark.length)];
      tex.set(x, y, hex(c));
    }
  return tex;
}

/** pebbles / cobbles: Voronoi cells with dark mortar and a lit top-left rim */
function cells(tex, n, pal, mortar, rim = 0.12) {
  const v = voronoi(tex.r, n);
  const shade = Array.from({ length: n }, () => pal[Math.floor(tex.r() * pal.length)]);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const c = v(x, y);
      if (c.edge < 1.05) tex.set(x, y, hex(mortar));
      else {
        const up = v(x, (y + 15) % 16), left = v((x + 15) % 16, y);
        const lit = up.edge < 1.05 || left.edge < 1.05;
        tex.set(x, y, hex(shade[c.id]).map((k) => k * (lit ? 1 + rim : 1)));
      }
    }
  return tex;
}

/** shaded ore clusters on a host texture (dark edge, body, bright highlight) */
const ORE_SHAPES = [
  [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[2, 0], [1, 1], [2, 1], [0, 2], [1, 2]],
];
function ore(tex, [body, dark, hi], spots = [[2, 2], [9, 1], [4, 9], [11, 9], [7, 5]]) {
  spots.forEach(([sx, sy], k) => {
    const shape = ORE_SHAPES[(k + Math.floor(tex.r() * 5)) % ORE_SHAPES.length];
    const set = new Set(shape.map(([a, b]) => `${a},${b}`));
    shape.forEach(([a, b]) => {
      const edge = !set.has(`${a + 1},${b}`) || !set.has(`${a},${b + 1}`);
      const top = !set.has(`${a},${b - 1}`) && !set.has(`${a - 1},${b}`);
      tex.set((sx + a) % 16, (sy + b) % 16, hex(top ? hi : edge ? dark : body));
    });
  });
  return tex;
}

/** bark: vertical grooves that wander a little, with lit ridges */
function bark(tex, pal, groove, ridge) {
  const cols = Array.from({ length: 16 }, () => tex.r());
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const drift = Math.floor(Math.sin((y + x * 3) * 0.7) * 0.8);
      const v = cols[(x + drift + 16) % 16];
      let c = pick(pal, v);
      if (v < 0.18) c = groove;
      else if (v > 0.9 && tex.r() < 0.6) c = ridge;
      tex.set(x, y, hex(c));
    }
  return tex;
}

/** soil with a grassy/snowy cap that drips down unevenly */
function capped(tex, soilPal, capPal, capDark, opts) {
  natural(tex, soilPal, opts);
  const cap = fbm(tex.r, [4, 8], [0.6, 0.4]);
  for (let x = 0; x < 16; x++) {
    let depth = 3 + (tex.r() < 0.45 ? 1 : 0);
    if (tex.r() < 0.28) depth += 1 + Math.floor(tex.r() * 2); // drips
    for (let y = 0; y < depth; y++) tex.set(x, y, hex(y === depth - 1 ? capDark : pick(capPal, stretch(cap(x, y)))));
  }
  return tex;
}

/* ---------- palettes ---------- */
const STONE = ["#666666", "#717171", "#7a7a7a", "#838383", "#8c8c8c", "#969696"];
const DIRT = ["#5a3d27", "#694731", "#785238", "#865d40", "#93694a", "#a27855"];
const GRASS = ["#4a8526", "#56952e", "#61a337", "#6db040", "#79bd4b"];
const DEEP = ["#2d2d33", "#36363c", "#3f3f46", "#48484f", "#525259"];
const SNOW = ["#e3eaf3", "#ecf1f7", "#f4f7fb", "#ffffff"];

let seed = 1337;
const t = () => new Tex(seed++);
const stone = () => natural(t(), STONE, { speckLight: ["#a1a1a1"], speckDark: ["#5c5c5c"], light: 0.035, dark: 0.03 });
const deepslate = () => {
  // layered: rows shift shade, like stacked sediment
  const tx = t();
  const n = fbm(tx.r, [4, 8], [0.55, 0.45]);
  const row = Array.from({ length: 16 }, () => tx.r());
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const v = stretch(row[y] * 0.55 + n(x, y) * 0.45, 0.25, 0.75);
      tx.set(x, y, hex(row[y] < 0.12 && tx.r() < 0.7 ? "#26262b" : pick(DEEP, v)));
    }
  return tx;
};

/* terrain */
natural(t(), GRASS, { speckLight: ["#86c958"], speckDark: ["#3f7520"], light: 0.05, dark: 0.05 }).save("grass_top");
capped(t(), DIRT, GRASS, "#3f7520", { speckLight: ["#b08a63"], speckDark: ["#4a3220"], light: 0.06, dark: 0.04 }).save("grass_side");
natural(t(), DIRT, { speckLight: ["#b08a63", "#a88560"], speckDark: ["#4a3220"], light: 0.07, dark: 0.04 }).save("dirt");
stone().save("stone");
deepslate().save("deepslate");
natural(t(), ["#d1bf8a", "#d8c793", "#dfcf9d", "#e6d7a8"], { speckDark: ["#c2ad76"], dark: 0.06, lo: 0.32, hi: 0.68 }).save("sand");
cells(t(), 15, ["#6b6461", "#7e7672", "#8f8783", "#5d5754", "#9c948f"], "#46403d").save("gravel");
natural(t(), ["#1b1b1d", "#2c2c2f", "#3d3d41", "#515155", "#6a6a6e"], { lo: 0.25, hi: 0.75, grids: [4, 8], weights: [0.5, 0.5], speckLight: ["#86868a"], light: 0.05 }).save("bedrock");
{
  // obsidian: near-black violet with diagonal glassy streaks
  const o = natural(t(), ["#0e0a15", "#140f1e", "#1a1427", "#211931"], { lo: 0.3, hi: 0.7 });
  for (let k = 0; k < 5; k++) {
    const sx = Math.floor(o.r() * 16), sy = Math.floor(o.r() * 16), len = 2 + Math.floor(o.r() * 3);
    for (let i = 0; i < len; i++) o.set((sx + i) % 16, (sy + i) % 16, hex(i === 0 ? "#6a5a9a" : "#3b2c5e"));
  }
  o.save("obsidian");
}
cells(t(), 9, ["#6e6e6e", "#7b7b7b", "#888888", "#959595"], "#4a4a4a", 0.16).save("cobble");
/* stone variants that make a layer feel geological */
natural(t(), ["#7a7a7a", "#838383", "#8c8c8c", "#959595"], { speckLight: ["#adadad"], speckDark: ["#676767"], light: 0.1, dark: 0.08 }).save("andesite");
natural(t(), ["#bcbcbc", "#c7c7c7", "#d2d2d2", "#dddddd"], { speckDark: ["#8a8a8a", "#9b9b9b"], dark: 0.12, speckLight: ["#f0f0f0"], light: 0.05 }).save("diorite");
natural(t(), ["#93664f", "#a0715a", "#ad7d66", "#9a6b55"], { speckLight: ["#c9998a"], speckDark: ["#6c4a3c"], light: 0.08, dark: 0.08 }).save("granite");
natural(t(), ["#5a5b55", "#64655e", "#6e6f67", "#787970"], { speckLight: ["#8e8f84"], speckDark: ["#4b4c46"], light: 0.08, dark: 0.08 }).save("tuff");
{
  const c = natural(t(), DIRT, { speckDark: ["#4a3220"], dark: 0.04 });
  for (let i = 0; i < 18; i++) c.set(Math.floor(c.r() * 16), Math.floor(c.r() * 16), hex(["#5e5650", "#7a716a", "#8b827a"][i % 3]));
  c.save("coarse_dirt");
}
natural(t(), ["#949dad", "#9ca5b5", "#a3acbc", "#abb3c2"], { lo: 0.35, hi: 0.65 }).save("clay");

/* lava + water (single frames — animated via UV offset in 3D, CSS in DOM) */
natural(t(), ["#c2360a", "#dc4d0e", "#f06a14", "#ff8a22", "#ffad3a", "#ffd15e"], { lo: 0.28, hi: 0.72, grids: [4, 8], weights: [0.6, 0.4] }).save("lava");
natural(t(), ["#2a58b2", "#3164c2", "#3a70d2", "#4580e2"], { lo: 0.3, hi: 0.7 }).save("water");

/* oak log */
bark(t(), ["#4f3a22", "#5b4329", "#664c2f", "#6f5434"], "#3a2a17", "#82643d").save("log_side");
{
  const top = t();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      const ring = Math.floor(d + Math.sin(x * 1.3 + y) * 0.3) % 2 === 0;
      top.set(x, y, d > 6.5 ? hex("#5b4329") : ring ? hex("#a3834f") : hex("#b8975f"));
    }
  top.save("log_top");
}

/* leaves with alpha holes (fancy graphics) */
{
  const l = t();
  const n = fbm(l.r, [8, 16], [0.45, 0.55]);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const v = stretch(n(x, y), 0.25, 0.75);
      // scattered gaps, a little more likely in the darker hollows
      const hole = l.r() < (v < 0.3 ? 0.3 : 0.08);
      l.set(x, y, hex(pick(["#2c6a1e", "#367a24", "#41892b", "#4d9933", "#5aa83c"], v)), hole ? 0 : 255);
    }
  l.save("leaves");
}

/* planks: four boards with seams, staggered joints and wood grain */
{
  const p = t();
  const boards = ["#a27a48", "#9a7243", "#ac824e", "#a57c4a"];
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const b = Math.floor(y / 4);
      const joint = (b % 2 === 0 ? 3 : 11) === x;
      let c = boards[b];
      if (y % 4 === 3) c = "#6b4b2a";
      else if (joint) c = "#7a5631";
      else if ((x * 7 + y * 3 + b * 5) % 11 === 0) c = "#8d6539";
      p.set(x, y, hex(c));
    }
  p.save("planks");
}

/* ores — shaded clusters on stone, and the same on deepslate */
const ORES = {
  coal_ore: ["#2e2e2e", "#1a1a1a", "#4a4a4a"],
  iron_ore: ["#d8af93", "#a8806a", "#ecd2bf"],
  gold_ore: ["#f6d23a", "#c79a1e", "#fff3a0"],
  diamond_ore: ["#4fdcd4", "#239c99", "#b8fff9"],
  emerald_ore: ["#36d06a", "#17913f", "#a5f7bf"],
  redstone_ore: ["#e2261e", "#94110b", "#ff7a6a"],
  lapis_ore: ["#2b53d2", "#18338a", "#7fa0ff"],
  amethyst_ore: ["#a874ea", "#6e43b0", "#e3c8ff"],
  copper_ore: ["#e2875c", "#a5532f", "#6fd1ab"],
};
for (const [name, gem] of Object.entries(ORES)) {
  ore(stone(), gem).save(name);
  ore(deepslate(), gem).save(`deep_${name}`);
}

/* redstone lamp: a framed lantern of cells, dark when unpowered, warm when lit */
cells(t(), 7, ["#5a2a1c", "#4a2216", "#6a3320", "#3f1c12"], "#2a120b", 0.12).save("redstone_lamp");
cells(t(), 7, ["#ffcf6a", "#f2b04a", "#ffe29a", "#e89a3a"], "#a85a1c", 0.18).save("redstone_lamp_on");

/* chest wood: horizontal boards with grain; frames, rim and latch are drawn in CSS */
{
  const w = t();
  const boards = [["#a8743a", "#9a6632", "#b5803f"], ["#9a6632", "#8a5a2a", "#a46e36"], ["#ad7a3d", "#9f6b35", "#ba8644"], ["#94612f", "#865628", "#a06a33"]];
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const row = Math.floor(y / 4);
      const pal = boards[row];
      const seam = y % 4 === 3;
      const grain = w.r() < 0.18 ? 1 : w.r() < 0.1 ? 2 : 0;
      w.set(x, y, hex(seam ? "#6a4220" : pal[grain]));
    }
  // knots
  w.set(4, 1, hex("#6a4220")); w.set(11, 6, hex("#6a4220")); w.set(7, 13, hex("#6a4220"));
  w.save("chest_wood");
  natural(t(), ["#1f1208", "#26160a", "#2d1a0c", "#34200f"], { lo: 0.3, hi: 0.7 }).save("chest_inside");
}

/* camera block (Hobby): a dark body, a glass lens on the front, a shutter button on top */
{
  const body = () => natural(t(), ["#2a2a2e", "#303035", "#36363c", "#3c3c42"], { lo: 0.32, hi: 0.68, speckLight: ["#4a4a52"], light: 0.05 });
  body().save("camera_body");
  const f = body();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 8.5);
      if (d < 5.6) f.set(x, y, hex(d > 4.4 ? "#9a9aa4" : d > 3.4 ? "#1a1a22" : "#26306a"));
    }
  f.set(6, 7, hex("#c9d6ff")); f.set(7, 7, hex("#8aa0ff")); f.set(6, 8, hex("#8aa0ff"));
  for (let x = 1; x < 4; x++) f.set(x, 2, hex("#d9d9e0"));
  f.save("camera_side");
  const top = body();
  for (let x = 2; x < 14; x++) top.set(x, 7, hex("#4a4a52"));
  for (const [x, y] of [[11, 3], [12, 3], [11, 4], [12, 4]]) top.set(x, y, hex("#d94a3a"));
  top.save("camera_top");
}

/* glowstone-ish lamp block */
cells(t(), 8, ["#f2c55e", "#e3ac45", "#ffdf8a", "#d69a38"], "#9a6a24", 0.2).save("glow");

/* bookshelf (publications) */
{
  const b = t();
  const books = ["#a83232", "#3250a8", "#3e8a3a", "#c9a23a", "#7a3aa8", "#2f8f8f"];
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const shelf = y === 0 || y === 7 || y === 8 || y === 15;
      if (shelf) b.set(x, y, hex(["#b48a55", "#a98050"][x % 2]));
      else b.set(x, y, hex(books[Math.floor(x / 2) % books.length]).map((v) => v - (x % 2) * 25 - (y > 8 ? 10 : 0)));
    }
  b.save("bookshelf");
}

/* character skin pieces — an original “builder” character */
{
  const S = new Tex(9001, 8);
  // face
  const skin = ["#d9a066", "#cf955c", "#e0aa72"];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) S.set(x, y, hex(skin[Math.floor(S.r() * 3)]));
  // hair fringe (dark teal-black, swept)
  for (let x = 0; x < 8; x++) S.set(x, 0, hex("#1e2a2f"));
  for (let x = 0; x < 8; x++) if (x < 5 || x === 7) S.set(x, 1, hex("#243338"));
  // eyes: white + dark iris
  S.set(1, 4, hex("#ffffff")); S.set(2, 4, hex("#2a1b5c"));
  S.set(5, 4, hex("#2a1b5c")); S.set(6, 4, hex("#ffffff"));
  // brows
  S.set(1, 3, hex("#1e2a2f")); S.set(2, 3, hex("#1e2a2f"));
  S.set(5, 3, hex("#1e2a2f")); S.set(6, 3, hex("#1e2a2f"));
  // nose + smile
  S.set(3, 5, hex("#b97d48")); S.set(4, 5, hex("#b97d48"));
  S.set(2, 6, hex("#7a3b2a")); S.set(3, 6, hex("#8f4a34")); S.set(4, 6, hex("#8f4a34")); S.set(5, 6, hex("#7a3b2a"));
  S.save("char_face");

  const H = new Tex(9002, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) H.set(x, y, hex(["#1e2a2f", "#243338", "#18222a"][Math.floor(H.r() * 3)]));
  H.save("char_hair");

  const side = new Tex(9003, 8);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) side.set(x, y, y < 3 || x > 5 ? hex(["#1e2a2f", "#243338"][Math.floor(side.r() * 2)]) : hex(skin[Math.floor(side.r() * 3)]));
  side.set(3, 4, hex("#c0864e"));
  side.save("char_head_side");

  // hoodie: deep violet with drawstrings + small pixel logo
  const B = new Tex(9004, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) B.set(x, y, hex(["#5b3fd1", "#5238c2", "#6448da"][Math.floor(B.r() * 3)]));
  B.set(3, 0, hex("#2e2170")); B.set(4, 0, hex("#2e2170"));
  B.set(3, 1, hex("#e8e8e8")); B.set(4, 1, hex("#e8e8e8")); B.set(3, 2, hex("#e8e8e8")); B.set(4, 2, hex("#e8e8e8"));
  // </> glyph
  B.set(2, 4, hex("#8ff0ff")); B.set(1, 5, hex("#8ff0ff")); B.set(2, 6, hex("#8ff0ff"));
  B.set(4, 4, hex("#8ff0ff")); B.set(4, 5, hex("#8ff0ff")); B.set(3, 6, hex("#8ff0ff"));
  B.set(5, 4, hex("#8ff0ff")); B.set(6, 5, hex("#8ff0ff")); B.set(5, 6, hex("#8ff0ff"));
  for (let x = 0; x < 8; x++) B.set(x, 7, hex("#3f2a9c"));
  B.save("char_hoodie");

  const P = new Tex(9005, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) P.set(x, y, y > 5 ? hex("#e8e8e8") : hex(["#2a3550", "#253048", "#303c5a"][Math.floor(P.r() * 3)]));
  P.save("char_pants");
}

/* ───────── biome blocks ───────── */
natural(t(), SNOW, { lo: 0.35, hi: 0.65, speckDark: ["#d4dfec"], dark: 0.05 }).save("snow");
capped(t(), DIRT, SNOW, "#c9d6e6", { speckLight: ["#b08a63"], speckDark: ["#4a3220"], light: 0.06, dark: 0.04 }).save("snow_side");
{
  const i = t().noise(["#9cc8f5", "#8bbdf0", "#aed3f8", "#7fb2ea"], [4, 3, 2, 1]);
  for (let k = 0; k < 4; k++) {
    const y0 = Math.floor(i.r() * 16);
    for (let x = 0; x < 16; x++) if ((x + k) % 3 !== 0) i.set(x, (y0 + Math.floor(x / 3)) % 16, hex("#d8ecff"));
  }
  i.save("ice");
}
{
  const s = t();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const band = y % 5 === 0;
      s.set(x, y, band ? hex("#c9b27a") : hex(["#e0cf98", "#d8c58c", "#e6d6a2"][Math.floor(s.r() * 3)]));
    }
  s.save("sandstone");
}
{
  const c = t();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const edge = x === 0 || x === 15;
      const rib = x % 4 === 1;
      c.set(x, y, edge ? hex("#1f5a20") : rib ? hex("#2f8a2c") : hex(["#3e9c37", "#46a63f", "#378f31"][Math.floor(c.r() * 3)]));
      if (rib && y % 4 === 2) c.set(x, y, hex("#e8e3b0"));
    }
  c.save("cactus_side");
  const ct = t();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      ct.set(x, y, d > 6.5 ? hex("#1f5a20") : d > 4 ? hex("#3e9c37") : hex("#5cb84f"));
    }
  ct.save("cactus_top");
}
{
  bark(t(), ["#3d2918", "#45301c", "#4e3720", "#563d24"], "#2a1c10", "#6a4c2e").save("spruce_log");
  const l = t();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const hole = l.r() < 0.12;
      const snowy = y < 4 && l.r() < 0.7;
      l.set(x, y, snowy ? hex(SNOW[Math.floor(l.r() * 4)]) : hex(["#2d5a3a", "#264f32", "#356644", "#1f4429"][Math.floor(l.r() * 4)]), hole ? 0 : 255);
    }
  l.save("spruce_leaves");
}
{
  bark(t(), ["#341b2a", "#3d2131", "#462839", "#4f2e40"], "#25121d", "#64405a").save("cherry_log");
  const l = t();
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const hole = l.r() < 0.12;
      l.set(x, y, hex(["#f6b8d6", "#ec9fc5", "#ffd0e6", "#e389b6"][Math.floor(l.r() * 4)]), hole ? 0 : 255);
    }
  l.save("cherry_leaves");
}

/* ───────── mob skins (original designs) ───────── */
function fur(seed, pal, w = [4, 3, 2, 1]) {
  return new Tex(seed, 8).noise(pal, w.slice(0, pal.length));
}
function face(seed, base, draw) {
  const f = fur(seed, base);
  draw(f);
  return f;
}
const px = (f, pts, c) => pts.forEach(([x, y]) => f.set(x, y, hex(c)));

fur(501, ["#f0a3a8", "#e8959b", "#f5b1b5", "#df8b91"]).save("mob_pig");
face(502, ["#f0a3a8", "#e8959b", "#f5b1b5"], (f) => {
  px(f, [[1, 2], [6, 2]], "#ffffff");
  px(f, [[2, 2], [5, 2]], "#1d1d1d");
}).save("mob_pig_face");

fur(503, ["#f2f2f2", "#e6e6e6", "#ffffff", "#d9d9d9"]).save("mob_wool");
face(504, ["#d8c6b0", "#ccb9a2", "#e0cfba"], (f) => {
  px(f, [[1, 3], [6, 3]], "#ffffff");
  px(f, [[2, 3], [5, 3]], "#1d1d1d");
  px(f, [[3, 5], [4, 5]], "#b38f8f");
  px(f, [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [0, 1], [7, 1]], "#f2f2f2");
}).save("mob_sheep_face");

{
  const c = fur(505, ["#5a3b22", "#4e321c", "#64432a"]);
  [[1, 1], [2, 1], [1, 2], [5, 4], [6, 4], [6, 5], [5, 5], [2, 6], [3, 6]].forEach(([x, y]) => c.set(x, y, hex("#f1f1f1")));
  c.save("mob_cow");
  face(506, ["#5a3b22", "#4e321c"], (f) => {
    px(f, [[1, 2], [6, 2]], "#ffffff");
    px(f, [[2, 2], [5, 2]], "#111111");
    px(f, [[2, 5], [3, 5], [4, 5], [5, 5], [2, 6], [3, 6], [4, 6], [5, 6]], "#e6b8a8");
    px(f, [[3, 0], [4, 0], [3, 1], [4, 1]], "#f1f1f1");
  }).save("mob_cow_face");
}

fur(507, ["#fafafa", "#eeeeee", "#ffffff"]).save("mob_chicken");
face(508, ["#fafafa", "#eeeeee"], (f) => {
  px(f, [[1, 2], [6, 2]], "#111111");
  px(f, [[2, 4], [3, 4], [4, 4], [5, 4], [3, 5], [4, 5]], "#f0b53a");
  px(f, [[3, 6], [4, 6], [3, 7], [4, 7]], "#d8322a");
}).save("mob_chicken_face");

fur(509, ["#e0762c", "#d46a22", "#ea8236", "#c85f1c"]).save("mob_fox");
face(510, ["#e0762c", "#d46a22"], (f) => {
  px(f, [[1, 3], [6, 3]], "#1a1a1a");
  px(f, [[0, 5], [1, 5], [2, 5], [5, 5], [6, 5], [7, 5], [0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6], [7, 6], [2, 7], [3, 7], [4, 7], [5, 7]], "#f4efe6");
  px(f, [[3, 5], [4, 5]], "#1a1a1a");
}).save("mob_fox_face");

fur(511, ["#d7d7d7", "#c9c9c9", "#e3e3e3", "#bdbdbd"]).save("mob_wolf");
face(512, ["#d7d7d7", "#c9c9c9"], (f) => {
  px(f, [[1, 3], [6, 3]], "#1a1a1a");
  px(f, [[2, 5], [3, 5], [4, 5], [5, 5], [2, 6], [5, 6]], "#a8a8a8");
  px(f, [[3, 6], [4, 6]], "#1a1a1a");
}).save("mob_wolf_face");

{
  const c = fur(513, ["#e8a64a", "#dd9a3c", "#f0b35a"]);
  for (let y = 0; y < 8; y += 2) for (let x = 0; x < 8; x++) if ((x + y) % 3 === 0) c.set(x, y, hex("#b9742a"));
  c.save("mob_cat");
  face(514, ["#e8a64a", "#dd9a3c"], (f) => {
    px(f, [[1, 3], [6, 3]], "#5fd35a");
    px(f, [[2, 3], [5, 3]], "#1a1a1a");
    px(f, [[3, 5], [4, 5]], "#f08aa0");
    px(f, [[0, 0], [7, 0]], "#b9742a");
  }).save("mob_cat_face");
}

fur(515, ["#b58a5e", "#a67c52", "#c29a6e"]).save("mob_rabbit");
face(516, ["#b58a5e", "#a67c52"], (f) => {
  px(f, [[1, 3], [6, 3]], "#1a1a1a");
  px(f, [[3, 5], [4, 5]], "#f0a0b0");
  px(f, [[3, 6], [4, 6]], "#ffffff");
}).save("mob_rabbit_face");

{
  const b = new Tex(517, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) b.set(x, y, hex(Math.floor(x / 2) % 2 === 0 ? "#f2c230" : "#2a2016"));
  b.save("mob_bee");
  face(518, ["#f2c230", "#e8b628"], (f) => {
    px(f, [[1, 3], [2, 3], [5, 3], [6, 3], [1, 4], [2, 4], [5, 4], [6, 4]], "#1a1a1a");
    px(f, [[1, 3], [5, 3]], "#ffffff");
  }).save("mob_bee_face");
}

{
  const s = new Tex(519, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s.set(x, y, hex(["#7fd66a", "#72cc5e", "#8be076"][Math.floor(s.r() * 3)]), 215);
  px(s, [[1, 2], [2, 2], [5, 2], [6, 2], [1, 3], [6, 3]], "#1f4a1a");
  px(s, [[3, 5], [4, 5]], "#1f4a1a");
  s.save("mob_slime");
  const m = new Tex(520, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) m.set(x, y, hex(y % 3 === 0 ? "#ffb02e" : ["#4a1c10", "#3a160c", "#5a2412"][Math.floor(m.r() * 3)]));
  px(m, [[1, 2], [2, 2], [5, 2], [6, 2]], "#ffd84a");
  m.save("mob_magma");
}

fur(521, ["#3b2a22", "#33241d", "#45322a"]).save("mob_bat");
face(522, ["#3b2a22", "#33241d"], (f) => px(f, [[2, 3], [5, 3]], "#ff4040")).save("mob_bat_face");

fur(523, ["#d8322a", "#c92b24", "#e23c33"]).save("mob_parrot");
face(524, ["#d8322a", "#c92b24"], (f) => {
  px(f, [[1, 3], [6, 3]], "#ffffff");
  px(f, [[2, 3], [5, 3]], "#111111");
  px(f, [[3, 5], [4, 5], [3, 6], [4, 6]], "#3a3a3a");
}).save("mob_parrot_face");

/* the scholar: a librarian NPC with round glasses and a teal robe */
face(525, ["#c98d5e", "#bd8254", "#d29868"], (f) => {
  for (let x = 0; x < 8; x++) f.set(x, 0, hex("#e8e3d6"));
  px(f, [[0, 1], [7, 1]], "#e8e3d6");
  px(f, [[1, 3], [2, 3], [5, 3], [6, 3], [3, 3], [4, 3]], "#4a3420");
  px(f, [[1, 4], [6, 4]], "#ffffff");
  px(f, [[2, 4], [5, 4]], "#1d3d6b");
  px(f, [[3, 6], [4, 6]], "#8f4a34");
  px(f, [[2, 7], [3, 7], [4, 7], [5, 7]], "#e8e3d6");
}).save("mob_scholar_face");
{
  const r = new Tex(526, 8).noise(["#1f7a78", "#1b6e6c", "#248684"]);
  for (let y = 0; y < 8; y++) r.set(3, y, hex("#d9b44a"));
  r.save("mob_scholar_robe");
}

/* a heart icon for affection particles */
{
  const h = new Tex(527, 8);
  for (let i = 0; i < 64 * 4; i++) h.d[i] = 0;
  const rows = ["........", ".XX.XX..", "XxXXXXX.", "XXXXXXX.", ".XXXXX..", "..XXX...", "...X....", "........"];
  rows.forEach((r, y) => [...r].forEach((c, x) => c !== "." && h.set(x, y, hex(c === "x" ? "#ffb3b3" : "#e8323a"))));
  h.save("heart");
}

/* ───────── the big four: creeper, ender dragon, warden, wither (original takes) ───────── */
fur(601, ["#4fae3c", "#3f9a32", "#62bf4c", "#2f7f26"]).save("mob_creeper");
face(602, ["#4fae3c", "#3f9a32", "#62bf4c"], (f) => {
  // two hollow eyes and a drooping frown
  px(f, [[1, 2], [2, 2], [1, 3], [2, 3], [5, 2], [6, 2], [5, 3], [6, 3]], "#101410");
  px(f, [[3, 4], [4, 4], [3, 5], [4, 5], [2, 5], [5, 5], [2, 6], [5, 6]], "#101410");
}).save("mob_creeper_face");
{
  // the charge: bright diagonal bands on a clear background, scrolled while the creeper is charged
  const c = new Tex(603, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 8 < 2) c.set(x, y, hex((x + y) % 8 === 0 ? "#9be7ff" : "#4fb8ff"), 230);
  c.save("mob_charge");
}
fur(611, ["#16131c", "#1d1924", "#120f17", "#26202f"]).save("mob_dragon");
face(612, ["#16131c", "#1d1924"], (f) => px(f, [[1, 3], [2, 3], [5, 3], [6, 3]], "#c86bff")).save("mob_dragon_face");
fur(621, ["#0f2c33", "#0b2328", "#14373f", "#082025"]).save("mob_warden");
face(622, ["#0f2c33", "#0b2328"], (f) => {
  // no eyes, just a wide jaw
  px(f, [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [6, 5]], "#041014");
  px(f, [[2, 6], [5, 6]], "#cfe9e6");
}).save("mob_warden_face");
fur(631, ["#262626", "#1d1d1d", "#2f2f2f", "#171717"]).save("mob_wither");
face(632, ["#3a3a3a", "#323232", "#424242"], (f) => {
  px(f, [[1, 2], [2, 2], [5, 2], [6, 2], [1, 3], [2, 3], [5, 3], [6, 3]], "#050505");
  px(f, [[2, 5], [3, 5], [4, 5], [5, 5]], "#0c0c0c");
  px(f, [[2, 6], [4, 6]], "#9a9a9a");
}).save("mob_wither_face");
natural(t(), ["#06141b", "#0a1d26", "#0d2531", "#041016"], { speckLight: ["#1fc7c7", "#3be0d0"], light: 0.05 }).save("sculk");
natural(t(), ["#4a3627", "#3d2c20", "#56402f", "#2e2018"], { speckDark: ["#1f140c"], dark: 0.1 }).save("soul_sand");

console.log("textures written to", OUT);

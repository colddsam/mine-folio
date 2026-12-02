"use client";

import { useEffect, useRef } from "react";

/**
 * MINEFOLIO in the style of a block-game title: chunky capitals drawn on a pixel grid (our own
 * letterforms), a cobblestone face that is lighter toward the top with bevelled edges, a deep dark
 * extrusion that drops below the letters and leans in toward the middle as if seen through a
 * camera, and a black outline around the whole shape. Drawn once onto a canvas.
 */

// 7 rows each; # = a filled pixel
const GLYPHS: Record<string, string[]> = {
  M: ["##....##", "###..###", "########", "##.##.##", "##....##", "##....##", "##....##"],
  I: ["####", ".##.", ".##.", ".##.", ".##.", ".##.", "####"],
  N: ["##...##", "###..##", "####.##", "##.####", "##..###", "##...##", "##...##"],
  E: ["######", "##....", "##....", "#####.", "##....", "##....", "######"],
  F: ["######", "##....", "##....", "#####.", "##....", "##....", "##...."],
  O: [".#####.", "##...##", "##...##", "##...##", "##...##", "##...##", ".#####."],
  L: ["##....", "##....", "##....", "##....", "##....", "##....", "######"],
};
const WORD = "MINEFOLIO";
const ROWS = 7;
const SUB = 4; // texture pixels across one letter pixel
const P = 4; // canvas pixels per texture pixel (drawn large, shown smaller, so it stays sharp)
const DEPTH = 9; // extrusion depth, in texture pixels
const LEAN = 0.0045; // how strongly the extrusion leans toward the middle, per layer
const PAD = 8; // room around the letters for the lean and the outline, in texture pixels

// the word as one grid of cells
const CELLS = (() => {
  const rows: boolean[][] = Array.from({ length: ROWS }, () => []);
  [...WORD].forEach((ch, i) => {
    const g = GLYPHS[ch];
    for (let r = 0; r < ROWS; r++) {
      if (i) rows[r].push(false); // one empty column between letters
      for (const c of g[r]) rows[r].push(c === "#");
    }
  });
  return rows;
})();
const COLS = CELLS[0].length;
const TW = COLS * SUB,
  TH = ROWS * SUB;
export const LOGO_W = (TW + PAD * 2) * P;
export const LOGO_H = (TH + DEPTH + PAD * 2) * P;

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function draw(ctx: CanvasRenderingContext2D) {
  const on = (c: number, r: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS && CELLS[r][c];
  const r1 = rng(1337);
  const shape = document.createElement("canvas");
  shape.width = LOGO_W;
  shape.height = LOGO_H;
  const s = shape.getContext("2d");
  if (!s) return;
  const X = (tx: number) => (tx + PAD) * P,
    Y = (ty: number) => (ty + PAD) * P;

  // 1. the extrusion: every letter pixel stamped again and again, a step lower each time and
  //    leaning toward the middle, darkest at the back
  for (let k = DEPTH; k >= 1; k--) {
    const shade = Math.round(78 - (k / DEPTH) * 40);
    s.fillStyle = `rgb(${shade},${shade},${shade})`;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        if (!on(c, r)) continue;
        const dx = (TW / 2 - (c + 0.5) * SUB) * k * LEAN;
        s.fillRect(Math.round(X(c * SUB + dx)), Y(r * SUB + k), SUB * P, SUB * P);
      }
  }
  // texture on the extrusion: darker and lighter specks, only where it is drawn
  s.globalCompositeOperation = "source-atop";
  for (let ty = 0; ty < TH + DEPTH + PAD * 2; ty++)
    for (let tx = 0; tx < TW + PAD * 2; tx++) {
      const n = r1();
      if (n < 0.18) s.fillStyle = "rgba(0,0,0,0.22)";
      else if (n > 0.9) s.fillStyle = "rgba(255,255,255,0.07)";
      else continue;
      s.fillRect(tx * P, ty * P, P, P);
    }
  s.globalCompositeOperation = "source-over";

  // 2. the faces: cobblestone (rounded stones of different greys with dark cracks between them),
  //    lighter toward the top, each letter pixel bevelled where it meets air
  const stones: { x: number; y: number; v: number }[] = [];
  for (let gy = -2; gy < TH + 2; gy += 5) for (let gx = -2; gx < TW + 2; gx += 5) stones.push({ x: gx + r1() * 5, y: gy + r1() * 5, v: 112 + r1() * 52 });
  const cobble = (tx: number, ty: number) => {
    let d1 = 1e9,
      d2 = 1e9,
      v = 128;
    for (const st of stones) {
      const dx = st.x - tx - 0.5,
        dy = st.y - ty - 0.5;
      if (dx > 8 || dx < -8 || dy > 8 || dy < -8) continue;
      const d = Math.hypot(dx, dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        v = st.v;
      } else if (d < d2) d2 = d;
    }
    return d2 - d1 < 0.85 ? 74 : v; // close to two stones at once: the crack between them
  };
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (!on(c, r)) continue;
      for (let sy = 0; sy < SUB; sy++)
        for (let sx = 0; sx < SUB; sx++) {
          const ty = r * SUB + sy;
          let v = cobble(c * SUB + sx, ty) + (r1() - 0.5) * 14 + (1 - ty / TH) * 36 - 16;
          if (sy === 0 && !on(c, r - 1)) v = 222;
          else if (sy === SUB - 1 && !on(c, r + 1)) v = Math.min(v, 84);
          if (sx === 0 && !on(c - 1, r)) v += 22;
          if (sx === SUB - 1 && !on(c + 1, r)) v -= 26;
          v = Math.max(40, Math.min(235, Math.round(v)));
          s.fillStyle = `rgb(${v},${v},${v})`;
          s.fillRect(X(c * SUB + sx), Y(ty), P, P);
        }
    }

  // 3. a black outline one texture pixel wide around everything
  const mask = document.createElement("canvas");
  mask.width = LOGO_W;
  mask.height = LOGO_H;
  const m = mask.getContext("2d");
  if (!m) return;
  m.drawImage(shape, 0, 0);
  m.globalCompositeOperation = "source-in";
  m.fillStyle = "#000";
  m.fillRect(0, 0, LOGO_W, LOGO_H);
  ctx.clearRect(0, 0, LOGO_W, LOGO_H);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(mask, dx * P, dy * P);
  ctx.drawImage(shape, 0, 0);
}

export function TitleLogo({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) draw(ctx);
  }, []);
  return <canvas ref={ref} width={LOGO_W} height={LOGO_H} aria-hidden className={`block h-auto ${className}`} />;
}

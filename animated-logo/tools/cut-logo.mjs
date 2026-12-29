/*
 * Cuts the AddaLove logo PNG into transparent layers. Optional: the finished
 * layers are already in ../assets. Only needed if the logo itself changes.
 *
 *   npm install sharp
 *   node cut-logo.mjs ../assets/addalove-logo-original.png ../assets
 *
 * Visible pixels keep their original colours. Only hidden areas are filled in:
 * behind the dots, and where the pink character covers the blue one.
 */
import path from 'node:path';
import sharp from 'sharp';

const [, , source, outDir] = process.argv;
const N = 1600;                                   // working size (source is 2000)
const FRAME = { x: 0.153, y: 0.118, size: 0.74 };   // square part of the picture used on the page
const { data: rgb } = await sharp(source).flatten({ background: '#000' }).toColourspace('srgb').removeAlpha().resize(N, N).raw().toBuffer({ resolveWithObject: true });
const total = N * N;
const bright = new Uint8Array(total);
for (let i = 0; i < total; i++) bright[i] = Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);

const neighbours = (i) => [i - 1, i + 1, i - N, i + N].filter((j) => j >= 0 && j < total);
const grow = (mask, steps, value = 1) => {
  let current = mask;
  for (let s = 0; s < steps; s++) {
    const next = current.slice();
    for (let i = N; i < total - N; i++) if (current[i] !== value && (current[i - 1] === value || current[i + 1] === value || current[i - N] === value || current[i + N] === value)) next[i] = value;
    current = next;
  }
  return current;
};
const shrink = (mask, steps) => grow(mask, steps, 0);
const parts = (mask, smallest) => {
  const seen = new Uint8Array(total), found = [];
  for (let start = 0; start < total; start++) {
    if (!mask[start] || seen[start]) continue;
    const list = [start]; seen[start] = 1;
    for (let k = 0; k < list.length; k++) for (const j of neighbours(list[k])) if (mask[j] && !seen[j]) { seen[j] = 1; list.push(j); }
    if (list.length < smallest) continue;
    let x0 = N, x1 = 0, y0 = N, y1 = 0;
    for (const i of list) { const x = i % N, y = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const own = new Uint8Array(total); for (const i of list) own[i] = 1;
    found.push({ mask: own, area: list.length, x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
  }
  return found;
};

/* Paints outwards from the known pixels, then smooths the painted area. */
const extend = (known, wanted, smooth) => {
  const px = Float32Array.from(rgb), done = known.slice(), filled = [];
  let edge = [];
  for (let i = N; i < total - N; i++) if (!done[i] && wanted[i] && neighbours(i).some((j) => done[j])) edge.push(i);
  while (edge.length) {
    const colours = edge.map((i) => {
      const near = [i - 1, i + 1, i - N, i + N, i - N - 1, i - N + 1, i + N - 1, i + N + 1].filter((j) => done[j]);
      return [0, 1, 2].map((c) => near.reduce((sum, j) => sum + px[j * 3 + c], 0) / near.length);
    });
    edge.forEach((i, k) => { for (let c = 0; c < 3; c++) px[i * 3 + c] = colours[k][c]; done[i] = 1; filled.push(i); });
    const next = new Set();
    for (const i of edge) for (const j of neighbours(i)) if (!done[j] && wanted[j]) next.add(j);
    edge = [...next];
  }
  for (let round = 0; round < smooth; round++) for (const i of filled) for (let c = 0; c < 3; c++) {
    const near = neighbours(i).filter((j) => done[j]);
    px[i * 3 + c] = near.reduce((sum, j) => sum + px[j * 3 + c], 0) / near.length;
  }
  return px;
};

const layout = {};
async function save(name, mask, known, smooth = 0) {
  const px = extend(known, grow(mask, 5), smooth);
  const soft = await sharp(Buffer.from(mask.map((v) => v * 255)), { raw: { width: N, height: N, channels: 1 } }).blur(1.9).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < total; i++) soft[i] = Math.max(0, Math.min(255, (soft[i] - 127) * 3 + 127)); // smooth, crisp edge
  let x0 = N, x1 = 0, y0 = N, y1 = 0;
  const rgba = Buffer.alloc(total * 4);
  for (let i = 0; i < total; i++) {
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.max(0, Math.min(255, Math.round(px[i * 3 + c])));
    rgba[i * 4 + 3] = soft[i];
    if (soft[i]) { const x = i % N, y = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const box = { left: x0 - 2, top: y0 - 2, width: x1 - x0 + 5, height: y1 - y0 + 5 };
  const info = await sharp(rgba, { raw: { width: N, height: N, channels: 4 } }).extract(box).webp({ quality: 94, alphaQuality: 100, effort: 6 }).toFile(path.join(outDir, `${name}.webp`));
  const pct = (v, o) => +(((v / N - o) / FRAME.size) * 100).toFixed(3);
  layout[name] = { x: pct(box.left, FRAME.x), y: pct(box.top, FRAME.y), w: +((box.width / N / FRAME.size) * 100).toFixed(3), h: +((box.height / N / FRAME.size) * 100).toFixed(3), px: `${info.width}x${info.height}`, kb: Math.round(info.size / 1024) };
}

/* 1. Find the separate shapes */
const lit = Uint8Array.from(bright, (v) => (v > 62 ? 1 : 0));
const shapes = parts(lit, 1500);
const closed = shrink(grow(lit, 4), 4);
const bodyShape = parts(closed, 1500).sort((a, b) => b.area - a.area)[0];
const outside = parts(Uint8Array.from(bodyShape.mask, (v) => 1 - v), 1).sort((a, b) => b.area - a.area)[0].mask;
const body = Uint8Array.from(outside, (v) => 1 - v);
const dots = parts(Uint8Array.from(body, (v, i) => (v && bright[i] < 62 ? 1 : 0)), 900).filter((d) => Math.abs((d.x1 - d.x0) - (d.y1 - d.y0)) < 8 && d.area > 0.7 * (d.x1 - d.x0) * (d.y1 - d.y0)).sort((a, b) => a.cx - b.cx);
const free = shapes.filter((s) => !body[s.mask.indexOf(1)]).sort((a, b) => a.cx - b.cx);

/* 2. Split the heart into its two characters */
const dotMask = new Uint8Array(total);
for (const d of dots) for (let i = 0; i < total; i++) if (d.mask[i]) dotMask[i] = 1;
const dotZone = grow(dotMask, 13);
const isPink = Uint8Array.from(body, (v, i) => (v && lit[i] && !dotZone[i] && rgb[i * 3] > rgb[i * 3 + 2] * 1.05 ? 1 : 0));
const pinkMain = parts(shrink(grow(isPink, 3), 3), 5000).sort((a, b) => b.area - a.area)[0].mask;
const hull = parts(Uint8Array.from(pinkMain, (v) => 1 - v), 1).sort((a, b) => b.area - a.area)[0].mask; // fills the dot holes
const pink = Uint8Array.from(grow(Uint8Array.from(hull, (v) => 1 - v), 1), (v, i) => v & body[i]);
const blueSeen = Uint8Array.from(body, (v, i) => (v && !pink[i] ? 1 : 0));
const under = grow(blueSeen, 60);
const deep = shrink(body, 16);
const blue = Uint8Array.from(blueSeen, (v, i) => (v || (under[i] && pink[i] && deep[i]) ? 1 : 0));

/* 3. Save every layer */
const dark = grow(Uint8Array.from(body, (v, i) => (v && !lit[i] ? 1 : 0)), 3);
await save('body-pink', pink, Uint8Array.from(shrink(pink, 2), (v, i) => (v && !dotZone[i] ? 1 : 0)), 420);
await save('body-blue', blue, Uint8Array.from(shrink(blueSeen, 3), (v, i) => (v && !dotZone[i] && !dark[i] ? 1 : 0)), 420);
for (const s of free) {
  const i = (Math.round(s.cy) * N + Math.round(s.cx));
  const wide = s.x1 - s.x0;
  const name = s.y1 < 0.36 * N && wide < 0.14 * N ? (s.cx < 0.48 * N ? 'star-gold' : s.cx < 0.55 * N ? 'star-blue' : s.cx > 0.63 * N ? 'head-blue' : 'star-pink')
    : wide < 0.2 * N ? 'head-pink' : s.cx < N / 2 ? 'arc-pink' : 'arc-blue';
  await save(name, s.mask, shrink(s.mask, 2));
}

/* 4. Soft glow picture, and the heart outline used to keep light inside it */
const cut = { left: Math.round(FRAME.x * N), top: Math.round(FRAME.y * N), width: Math.round(FRAME.size * N), height: Math.round(FRAME.size * N) };
const all = Buffer.alloc(total * 4);
const every = Uint8Array.from(body); for (const s of free) for (let i = 0; i < total; i++) if (s.mask[i]) every[i] = 1;
const flat = extend(shrink(every, 2), every, 0);
for (let i = 0; i < total; i++) { for (let c = 0; c < 3; c++) all[i * 4 + c] = every[i] ? (dotZone[i] ? [255, 40, 150][c] : flat[i * 3 + c]) : 0; all[i * 4 + 3] = every[i] * 255; }
const framed = await sharp(all, { raw: { width: N, height: N, channels: 4 } }).extract(cut).resize(300, 300).png().toBuffer();
await sharp(framed).extend({ top: 60, bottom: 60, left: 60, right: 60, background: '#0000' }).blur(15).webp({ quality: 80, alphaQuality: 80 }).toFile(path.join(outDir, 'glow.webp'));
const alpha = Buffer.alloc(total * 4); for (let i = 0; i < total; i++) alpha[i * 4 + 3] = body[i] * 255;
const heart = await sharp(alpha, { raw: { width: N, height: N, channels: 4 } }).extract(cut).resize(360, 360).webp({ quality: 40, alphaQuality: 90 }).toBuffer();
layout.dots = dots.map((d) => ({ x: +(((d.cx / N - FRAME.x) / FRAME.size) * 100).toFixed(3), y: +(((d.cy / N - FRAME.y) / FRAME.size) * 100).toFixed(3), w: +(((d.x1 - d.x0 + 1) / N / FRAME.size) * 100).toFixed(3), h: +(((d.y1 - d.y0 + 1) / N / FRAME.size) * 100).toFixed(3) }));
console.log(JSON.stringify(layout, null, 1).replace(/\n\s{2,}/g, ' '));
console.log('HEART-MASK data:image/webp;base64,' + heart.toString('base64'));

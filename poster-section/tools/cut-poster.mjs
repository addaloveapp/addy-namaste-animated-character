/*
 * Cuts the AddaLove poster into transparent layers. Optional: the finished
 * files are already in ../assets. You only need this if the poster changes.
 *
 *   npm install sharp onnxruntime-node
 *   node cut-poster.mjs poster.png isnet-general-use.onnx
 *
 * People: only the background is removed. Their pixels are copied unchanged.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import ort from 'onnxruntime-node';

const [, , poster, model] = process.argv;
const out = (name) => path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', name);
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

const crop = async (box, scale = 1) => {
  const [left, top, width, height] = box;
  const { data } = await sharp(poster).removeAlpha().extract({ left, top, width, height })
    .resize(width * scale, height * scale, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  return { data, w: width * scale, h: height * scale, box, scale };
};
// Draws SVG shapes (in poster coordinates) and returns them as a 0..1 mask.
const mask = async ({ w, h, box }, shapes, blur = 0) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box.join(' ')}"><rect x="0" y="0" width="1024" height="1536"/><g fill="#fff" stroke="none">${shapes}</g></svg>`;
  let s = sharp(Buffer.from(svg)).removeAlpha().extractChannel(0);
  if (blur) s = s.blur(blur);
  return Float32Array.from(await s.raw().toBuffer(), (v) => v / 255);
};
const save = async (name, { data, w, h }, alpha, trim = false) => {
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = data[i * 3 + c];
    rgba[i * 4 + 3] = Math.round(clamp(alpha[i]) * 255);
  }
  let s = sharp(rgba, { raw: { width: w, height: h, channels: 4 } });
  if (trim) s = s.trim({ background: '#00000000', threshold: 1 });
  const info = await s.webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(out(name));
  console.log(name, info.width, 'x', info.height, Math.round(info.size / 1024) + ' KB', info.trimOffsetLeft ?? '', info.trimOffsetTop ?? '');
};
// Fills hidden pixels smoothly from their surroundings.
const heal = (img, hidden, inside) => {
  const { w, h } = img;
  const px = Float32Array.from(img.data);
  const todo = [];
  for (let i = 0; i < w * h; i++) if (hidden[i] > 0.02 && inside[i] > 0.5) todo.push(i);
  const known = (i) => inside[i] > 0.5;
  for (let round = 0; round < 1800; round++) {
    for (const i of todo) {
      const near = [i - 1, i + 1, i - w, i + w].filter(known);
      for (let c = 0; c < 3; c++) {
        const mean = near.reduce((sum, j) => sum + px[j * 3 + c], 0) / near.length;
        px[i * 3 + c] += (mean - px[i * 3 + c]) * 1.7;
      }
    }
  }
  return { ...img, data: Buffer.from(Uint8Array.from(px, (v) => clamp(Math.round(v), 0, 255))) };
};

/* ---- people ---- */
const session = await ort.InferenceSession.create(model);
async function person(name, box, keep, solid = '') {
  const img = await crop(box);
  const N = 1024;
  const small = await sharp(img.data, { raw: { width: img.w, height: img.h, channels: 3 } }).resize(N, N, { fit: 'fill' }).raw().toBuffer();
  const input = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) input[c * N * N + i] = small[i * 3 + c] / 255 - 0.5;
  const result = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, N, N]) }))[session.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N * N; i++) { lo = Math.min(lo, result[i]); hi = Math.max(hi, result[i]); }
  const grey = Buffer.from(Uint8Array.from({ length: N * N }, (_, i) => 255 * clamp((result[i] - lo) / (hi - lo))));
  const sized = await sharp(grey, { raw: { width: N, height: N, channels: 1 } }).resize(img.w, img.h, { fit: 'fill' }).extractChannel(0).raw().toBuffer();
  const allowed = await mask(img, keep, 2);
  // `solid` marks clothing the automatic cut-out would make see-through
  const body = await mask(img, solid, 0.5);
  await save(name, img, Float32Array.from(sized, (v, i) => Math.max(body[i], clamp((v / 255 - 0.12) / 0.8) * allowed[i])));
}
await person('man.webp', [0, 790, 530, 554], '<path d="M0,780H376V1114L401,1123 421,1134 441,1144 456,1153 465,1162 468,1172 477,1195 486,1225 496,1258 517,1345H0Z"/>');
await person('woman.webp', [552, 826, 472, 518], '<path d="M676,820H1030V1350H565V1290L594,1180 604,1148 632,1120 640,1095 676,1090Z"/>',
  '<path d="M690,1112L665,1110C650,1112 640,1118 632,1124C622,1130 614,1138 608,1146C602,1155 598,1172 594,1186C590,1205 585,1230 579,1250C574,1270 570,1300 567,1320L565,1350H1030L1022,1292C1019,1275 1019,1262 1017,1248C1013,1222 1009,1205 1005,1190C1001,1178 995,1167 985,1157C975,1147 962,1141 945,1135L927,1125V1150H690Z"/>');

/* ---- logo: the dark background becomes transparency ---- */
{
  const img = await crop([352, 60, 378, 98], 2);
  const alpha = new Float32Array(img.w * img.h);
  const data = Buffer.from(img.data);
  for (let i = 0; i < alpha.length; i++) {
    const rgb = [0, 1, 2].map((c) => img.data[i * 3 + c]);
    const a = clamp((Math.max(rgb[0], rgb[2] - 14) - 14) / 105);
    alpha[i] = a;
    [4, 2, 20].forEach((dark, c) => { data[i * 3 + c] = clamp(a > 0.03 ? (rgb[c] - dark * (1 - a)) / a : rgb[c], 0, 255); });
  }
  await save('logo.webp', { ...img, data }, alpha);
}

/* ---- emojis, 148 x 148 poster pixels each, saved at double size ---- */
const S = 148;
const face = (cx, r) => `<circle cx="${cx}" cy="652.6" r="${r}"/>`;
{ // Happy: face without eyes, and the eyes on their own
  const img = await crop([140, 579, S, S], 2);
  const inside = await mask(img, face(214.2, 67.6));
  const eyes = await mask(img, '<rect x="171" y="622" width="37" height="29" rx="9"/><rect x="220" y="622" width="37" height="29" rx="9"/>');
  await save('emoji-happy.webp', heal(img, eyes, inside), inside);
  const dark = Float32Array.from(eyes, (m, i) => m * clamp((150 - (img.data[i * 3] * 0.5 + img.data[i * 3 + 1] * 0.5)) / 80));
  await save('emoji-happy-eyes.webp', { ...img, data: Buffer.from(img.data.map((v, i) => Math.min(v, [92, 44, 12][i % 3]))) }, dark);
}
{ // Sad: face without tears, and both tears
  const img = await crop([337, 579, S, S], 2);
  const inside = await mask(img, face(410.8, 67.8));
  const L = 'M372.6,655.5C369.5,666 355.4,676 355.4,686C355.4,694 361,699.3 368.8,699.3C377,699.3 381.8,693 381.4,685C381,675 374.8,666 372.6,655.5Z';
  const R = 'M448.6,652C447,660 440,669 440,677C440.2,685 445,689.6 451,689.6C458,689.6 462.8,684.5 462.4,677C462,667 452,659.5 448.6,652Z';
  const tears = await mask(img, `<g stroke="#fff" stroke-width="9" stroke-linejoin="round"><path d="${L}"/><path d="${R}"/></g>`);
  const eyes = await mask(img, '<ellipse cx="434.8" cy="647.3" rx="11" ry="13.6"/>');
  await save('emoji-sad.webp', heal(img, tears.map((v, i) => (eyes[i] > 0.1 ? 0 : v)), inside), inside);
  await save('tear-left.webp', img, await mask(img, `<path d="${L}"/>`));
  await save('tear-right.webp', img, await mask(img, `<path d="${R}"/>`));
}
{ // Chill: the glasses reach a little past the face
  const img = await crop([537, 579, S, S], 2);
  await save('emoji-chill.webp', img, await mask(img, `${face(610.8, 67)}<path d="M547,622.5Q547,620 550,620H672Q675,620 675,622.5L674.5,629 668,636H554L547.6,629Z"/>`));
}
{ // Loved: face, and both heart eyes
  const img = await crop([730, 579, S, S], 2);
  const heart = 'M777.5,660C765,657 744.2,642 741.6,627C740.4,616 748,610 756,610.2C763,610.4 767.5,613.6 769.3,618C771,611.2 776.5,607.4 783.5,607.4C792,607.8 796.8,615 796,625C795,638 785,652 780,659C779,660.4 778.5,660.3 777.5,660Z';
  await save('emoji-loved.webp', img, await mask(img, face(803.9, 66.7)));
  await save('heart-eye-left.webp', img, await mask(img, `<path d="${heart}"/>`));
  await save('heart-eye-right.webp', img, await mask(img, `<path transform="matrix(-1 0 0 1 1607 0)" d="${heart}"/>`));
}

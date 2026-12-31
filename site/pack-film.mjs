// Turns the clips of one act into what the landing page plays: node site/pack-film.mjs <act> <middle> <best> <clip...>
// <middle> is the part of the width a phone needs, <best> the second (of all clips together) that stands for the act as a still picture.
// Needs ffmpeg. The clips themselves are not in the repository.
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

const [act, middle, best, ...clips] = process.argv.slice(2);
const out = new URL('../docs/film/', import.meta.url).pathname;
const [perSecond, quality] = [12, 64];
const run = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], {maxBuffer: 2 ** 30});
const inputs = clips.flatMap(clip => ['-i', clip]);
// The first frame of a clip repeats the last frame of the one before it.
const joined = clips.map((_, i) => `[${i}:v]${i ? 'trim=start_frame=1,' : ''}setpts=PTS-STARTPTS[c${i}];`).join('') + clips.map((_, i) => `[c${i}]`).join('') + `concat=n=${clips.length}:v=1,fps=${perSecond}`;
const work = mkdtempSync(path.join(tmpdir(), 'film-'));
mkdirSync(out, {recursive: true});

// The colour of the wall above and of the floor below, for screens that are taller than the picture.
const [wide, high] = [32, 36];
const raw = run(...inputs, '-filter_complex', `${joined},scale=${wide}:${high}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
const row = (frame, y) => {
  const sum = [0, 0, 0];
  for (let x = wide / 4; x < wide * 3 / 4; x++) for (let i = 0; i < 3; i++) sum[i] += raw[((frame * high + y) * wide + x) * 3 + i];
  return '#' + sum.map(value => Math.round(value / (wide / 2)).toString(16).padStart(2, '0')).join('');
};

// 0, the last, then halves of what is left: a rough film first, the frames between later.
function coarseToFine(count) {
  const order = [];
  for (let step = 2 ** Math.ceil(Math.log2(count)); step >= 1; step /= 2) for (let i = 0; i < count; i += step) if (!order.includes(i)) order.push(i);
  return order;
}

for (const [size, part, height] of [['large', 1, 900], ['small', Number(middle), 720]]) {
  const folder = path.join(work, size);
  mkdirSync(folder);
  const width = Math.round(1920 * part * height / 1080 / 2) * 2;
  run(...inputs, '-filter_complex', `${joined},crop=iw*${part}:ih,scale=${width}:${height}:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', path.join(folder, '%04d.webp'));
  const frames = readdirSync(folder).sort().map(name => readFileSync(path.join(folder, name)));
  const order = coarseToFine(frames.length);
  const index = Buffer.from(JSON.stringify({width, height, part, order, sizes: order.map(i => frames[i].length), edges: frames.map((_, i) => [row(i, 0), row(i, high - 1)])}));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(index.length);
  writeFileSync(path.join(out, `${act}-${size}.bin`), Buffer.concat([length, index, ...order.map(i => frames[i])]));
  if (size === 'large') {
    writeFileSync(path.join(out, `${act}-first.webp`), frames[0]);
    writeFileSync(path.join(out, `${act}-best.webp`), frames[Math.min(frames.length - 1, Math.round(best * perSecond))]);
  }
  console.log(act, size, `${frames.length} frames`, `${width}x${height}`, `${Math.round(frames.reduce((sum, frame) => sum + frame.length, 0) / 1024)} KB`);
}
rmSync(work, {recursive: true});

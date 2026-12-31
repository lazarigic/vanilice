// Turns the clips of one act into what the landing page plays: node site/pack-film.mjs <act> <middle> <best> <clip...>
// <middle> is the part of the width a phone needs, <best> the second (of all clips together) that stands for the act as a still picture.
// Needs ffmpeg, and clips in 4K: what is drawn on a sharp screen is made smaller, never larger. They are not in the repository.
import {execFile, execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {availableParallelism, tmpdir} from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';

const [act, middle, best, ...clips] = process.argv.slice(2);
const out = new URL('../docs/film/', import.meta.url).pathname;
const [perSecond, quality] = [12, 25];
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

// The middle for a phone is 1280 wide: about as many pixels as its screen has.
for (const [size, part, height] of [['large', 1, 1440], ['small', Number(middle), Math.round(1280 / Number(middle) * 9 / 16 / 2) * 2]]) {
  const folder = path.join(work, size);
  mkdirSync(folder);
  const width = Math.round(16 / 9 * part * height / 2) * 2;
  run(...inputs, '-filter_complex', `${joined},crop=iw*${part}:ih,scale=${width}:${height}:flags=lanczos`, '-compression_level', '1', path.join(folder, '%04d.png'));
  const names = readdirSync(folder).sort().map(name => path.join(folder, name));
  const queue = [...names];
  await Promise.all(Array.from({length: availableParallelism()}, async () => {
    for (let name; (name = queue.shift());) await promisify(execFile)('ffmpeg', ['-v', 'error', '-y', '-i', name, '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', String(quality), '-cpu-used', '6', '-threads', '1', '-pix_fmt', 'yuv420p', name.replace('.png', '.avif')]);
  }));
  const frames = names.map(name => readFileSync(name.replace('.png', '.avif')));
  const order = coarseToFine(frames.length);
  const index = Buffer.from(JSON.stringify({width, height, part, order, sizes: order.map(i => frames[i].length), edges: frames.map((_, i) => [row(i, 0), row(i, high - 1)])}));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(index.length);
  writeFileSync(path.join(out, `${act}-${size}.bin`), Buffer.concat([length, index, ...order.map(i => frames[i])]));
  if (size === 'large') for (const [name, i] of [['first', 0], ['best', Math.min(frames.length - 1, Math.round(best * perSecond))]]) {
    run('-i', names[i], '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', path.join(out, `${act}-${name}.webp`));
  }
  console.log(act, size, `${frames.length} frames`, `${width}x${height}`, `${Math.round(frames.reduce((sum, frame) => sum + frame.length, 0) / 1024)} KB`);
}
rmSync(work, {recursive: true});

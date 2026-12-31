// The film on the landing page. Each act is a pinned stage, and the scroll chooses the frame.
// The frames of an act come in one file: the length of a JSON index, the index, then AVIF pictures.
// They are ordered from coarse to fine, so after the first few the whole act can already be played.
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ease = value => value * value * (3 - 2 * value);
// How many pictures stay decoded on each side of the one on the screen. One takes 7 to 15 MB of memory.
const near = 4;

class Act {
  constructor(node, wake) {
    this.node = node;
    this.wake = wake;
    this.stage = node.querySelector('.stage');
    this.frame = node.querySelector('.frame');
    this.canvas = node.querySelector('canvas');
    this.play = node.dataset.play.split(' ').map(Number);
    this.beats = [...node.querySelectorAll('.beat')].map(beat => ({beat, at: beat.dataset.at.split(' ').map(Number)}));
    this.shown = null;
    this.decoding = 0;
    this.reset();
    // A link in a text that is not on the screen yet: go where it is.
    node.addEventListener('focusin', event => {
      const found = this.beats.find(({beat}) => beat.contains(event.target));
      if (!found || !document.documentElement.classList.contains('film') || this.visible(found.at, this.progress()) > .5) return;
      const [from, to] = found.at;
      scrollTo({top: scrollY + node.getBoundingClientRect().top + (from + to) / 2 * (node.offsetHeight - innerHeight), behavior: 'instant'});
    });
  }

  reset() {
    this.abort?.abort();
    this.free();
    this.canvas.hidden = true;
    [this.blobs, this.drawn, this.failed, this.index, this.size] = [[], -1, 0, null, null];
  }

  // The canvas keeps what it shows.
  free() {
    if (this.pictures?.size === 0) return;
    for (const picture of this.pictures?.values() ?? []) picture?.close();
    this.pictures = new Map();
  }

  // A phone sees only the middle of the picture, so it gets only the middle, at a size that fits it.
  wants() {
    const middle = this.node.dataset.film === 'wait' || this.node.dataset.film === 'law' ? .86 : .5;
    return innerWidth / this.frame.offsetWidth <= middle ? 'small' : 'large';
  }

  async load() {
    const size = this.wants();
    if (this.size === size) return;
    this.reset();
    this.size = size;
    const abort = this.abort = new AbortController();
    try {
      const response = await fetch(`film/${this.node.dataset.film}-${size}.bin`, {signal: abort.signal});
      if (!response.ok) throw new Error(`${response.status}`);
      const reader = response.body.getReader();
      let [rest, next] = [new Uint8Array(0), 0];
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        const joined = new Uint8Array(rest.length + value.length);
        joined.set(rest);
        joined.set(value, rest.length);
        rest = joined;
        if (!this.index) {
          if (rest.length < 4) continue;
          const length = new DataView(rest.buffer).getUint32(0, true);
          if (rest.length < 4 + length) continue;
          this.index = JSON.parse(new TextDecoder().decode(rest.subarray(4, 4 + length)));
          rest = rest.slice(4 + length);
        }
        let at = 0;
        for (; next < this.index.order.length && rest.length - at >= this.index.sizes[next]; next++) {
          this.blobs[this.index.order[next]] = new Blob([rest.subarray(at, at + this.index.sizes[next])], {type: 'image/avif'});
          at += this.index.sizes[next];
        }
        if (at) {
          rest = rest.slice(at);
          this.wake();
        }
      }
    } catch (error) {
      // Without the frames the first picture stays, and every word can still be read.
      // It asks again after a while, not with every picture the screen draws.
      if (!abort.signal.aborted) setTimeout(() => {
        if (this.abort !== abort) return;
        this.size = null;
        this.wake();
      }, 5000);
    }
  }

  progress() {
    const {top, height} = this.node.getBoundingClientRect();
    return -top / Math.max(1, height - innerHeight);
  }

  visible([from, to], at) {
    const ramp = .05;
    return ease(Math.min(from <= 0 ? 1 : clamp((at - from) / ramp + .5), to >= 1 ? 1 : clamp((to - at) / ramp + .5)));
  }

  // The nearest frame that has arrived.
  closest(frame, has) {
    for (let step = 0; step < this.index.order.length; step++) for (const at of [frame - step, frame + step]) if (has(at)) return at;
    return -1;
  }

  // A few at a time, so that a fast scroll does not leave a queue of pictures that nobody sees any more.
  decode(frame) {
    if (this.pictures.has(frame) || !this.blobs[frame] || this.decoding >= 4) return;
    this.decoding++;
    const {pictures} = this;
    pictures.set(frame, null);
    createImageBitmap(this.blobs[frame]).finally(() => {this.decoding--}).then(picture => {
      this.wake();
      if (pictures !== this.pictures || !pictures.has(frame)) return picture.close();
      pictures.set(frame, picture);
    }, () => {
      // Not again: the browser cannot read this picture. When it can read none, the rest is not needed either.
      if (pictures !== this.pictures) return;
      pictures.delete(frame);
      delete this.blobs[frame];
      if (this.drawn < 0 && ++this.failed >= 3) {
        this.abort.abort();
        this.blobs = [];
      }
    });
  }

  draw(at) {
    if (!this.index) return;
    const [from, to] = this.play;
    const frame = Math.round(clamp((at - from) / (to - from)) * (this.index.order.length - 1));
    const wanted = this.closest(frame, i => this.blobs[i]);
    this.decode(wanted);
    for (let step = 1; step <= near; step++) for (const i of [frame + step, frame - step]) this.decode(i);
    for (const [i, picture] of this.pictures) if (Math.abs(i - frame) > near + 1 && i !== this.drawn && i !== wanted) {
      picture?.close();
      this.pictures.delete(i);
    }
    const ready = this.closest(frame, i => this.pictures.get(i));
    if (ready < 0 || ready === this.drawn) return;
    // Only now, because a new size empties the canvas.
    if (this.canvas.width !== this.index.width || this.canvas.height !== this.index.height) {
      Object.assign(this.canvas, {width: this.index.width, height: this.index.height});
      this.canvas.style.width = this.index.part * 100 + '%';
    }
    this.canvas.getContext('2d', {alpha: false}).drawImage(this.pictures.get(ready), 0, 0);
    this.canvas.hidden = false;
    this.drawn = ready;
    const [top, bottom] = this.index.edges[ready];
    this.stage.style.setProperty('--wall', top);
    this.stage.style.setProperty('--floor', bottom);
  }

  // Back to a still picture with all the words under it.
  stop() {
    this.reset();
    this.stage.removeAttribute('style');
    for (const {beat} of this.beats) {
      beat.removeAttribute('style');
      beat.classList.remove('away');
    }
  }

  // Returns true while it still moves.
  tick(elapsed) {
    const now = this.progress();
    const reach = innerHeight / Math.max(1, this.node.offsetHeight - innerHeight);
    if (now < -reach * 2.5 || now > 1 + reach * 2.5) {
      this.free();
      return false;
    }
    this.load();
    const goal = clamp(now);
    // The picture runs a little behind the wheel, so that its steps cannot be felt.
    if (this.shown === null || now < -reach || now > 1 + reach) this.shown = goal;
    this.shown += (goal - this.shown) * (1 - Math.exp(-elapsed / 90));
    if (Math.abs(goal - this.shown) < .0004) this.shown = goal;
    this.draw(this.shown);
    this.stage.style.setProperty('--at', this.shown.toFixed(4));
    for (const {beat, at} of this.beats) {
      const seen = this.visible(at, this.shown);
      beat.style.opacity = seen;
      beat.style.setProperty('--off', (1 - seen) * (this.shown < (at[0] + at[1]) / 2 ? 1 : -1));
      beat.classList.toggle('away', seen < .5);
    }
    return this.shown !== goal;
  }
}

// Powdered sugar in the air of the film. It falls slowly, follows the scroll and moves away from the pointer.
function sugar(canvas) {
  const context = canvas.getContext('2d');
  const grains = Array.from({length: 80}, () => ({x: Math.random(), y: Math.random(), size: .8 + Math.random() ** 3 * 3.4, phase: Math.random() * 7, push: 0}));
  const pointer = {x: -1e3, y: -1e3};
  addEventListener('pointermove', event => Object.assign(pointer, {x: event.clientX, y: event.clientY}), {passive: true});
  let before = scrollY;
  const fit = () => {
    const sharp = Math.min(2, devicePixelRatio);
    [canvas.width, canvas.height] = [innerWidth * sharp, innerHeight * sharp];
    context.scale(sharp, sharp);
    context.fillStyle = '#fff';
  };
  addEventListener('resize', fit);
  fit();
  return elapsed => {
    const [wide, high, moved] = [innerWidth, innerHeight, clamp(scrollY - before, -120, 120)];
    before = scrollY;
    context.clearRect(0, 0, wide, high);
    const count = Math.min(grains.length, Math.round(wide / 14));
    for (const grain of grains.slice(0, count)) {
      grain.phase += elapsed / 1400;
      grain.y += (elapsed * .012 * (.5 + grain.size / 3) - moved * .12 * grain.size / 3) / high;
      const [x, y] = [grain.x * wide + Math.sin(grain.phase) * 14 + grain.push, grain.y * high];
      const [dx, dy] = [x - pointer.x, y - pointer.y];
      const close = Math.hypot(dx, dy);
      grain.push = (grain.push + (close < 110 ? Math.sign(dx || 1) * (110 - close) * .06 : 0)) * .96;
      if (grain.y > 1.02) Object.assign(grain, {y: -.02, x: Math.random()});
      if (grain.y < -.03) grain.y = 1.01;
      context.globalAlpha = .35 + grain.size / 7;
      context.beginPath();
      context.arc(x, y, grain.size, 0, 7);
      context.fill();
    }
  };
}

// Splits a text into pieces that can move one by one. A screen reader still gets it whole.
function split(node, pieces, between = '') {
  const [whole, parts] = [document.createElement('span'), document.createElement('span')];
  whole.className = 'whole';
  whole.textContent = node.textContent;
  parts.setAttribute('aria-hidden', 'true');
  pieces.forEach((piece, i) => {
    const part = document.createElement('span');
    part.className = 'part';
    part.style.setProperty('--i', i);
    part.textContent = piece;
    parts.append(part, between);
  });
  node.replaceChildren(whole, parts);
}

export function film() {
  const root = document.documentElement;
  if (!window.createImageBitmap) root.classList.remove('film');
  if (!root.classList.contains('film')) return;
  for (const brand of document.querySelectorAll('.brand')) split(brand, [...brand.textContent.trim()]);
  let [frame, last] = [0, 0];
  const wake = () => {if (root.classList.contains('film')) frame ||= requestAnimationFrame(tick)};
  const acts = [...document.querySelectorAll('.act')].map(node => new Act(node, wake));
  const grains = document.createElement('canvas');
  grains.className = 'sugar';
  grains.setAttribute('aria-hidden', 'true');
  document.body.append(grains);
  const snow = sugar(grains);
  const nav = document.querySelector('nav');
  const cookie = document.querySelector('#cookie');
  let [turn, up] = [scrollY, true];
  // Less motion can be asked for while the page is open, and a window can become too low for the film. The same is asked in the head of the page.
  const [less, fits] = [matchMedia('(prefers-reduced-motion: reduce)'), matchMedia('(min-height: 440px), (min-width: 560px) and (min-height: 300px)')];
  for (const query of [less, fits]) query.addEventListener('change', () => {
    if (!less.matches && fits.matches || !root.classList.contains('film')) return;
    root.classList.remove('film');
    cancelAnimationFrame(frame);
    for (const act of acts) act.stop();
    grains.remove();
    nav.classList.remove('aside');
  });

  function tick(now) {
    frame = 0;
    const elapsed = Math.min(64, now - last || 16);
    last = now;
    let moves = false;
    for (const act of acts) moves = act.tick(elapsed) || moves;
    const airy = acts.some(({node}) => {const {top, bottom} = node.getBoundingClientRect(); return bottom > 0 && top < innerHeight});
    grains.hidden = !airy;
    if (airy) snow(elapsed);
    // The two halves of the real demo close over the jam as they come in.
    const {top} = cookie.getBoundingClientRect();
    cookie.style.setProperty('--open', (1 - ease(clamp((innerHeight * .95 - top) / (innerHeight * .7)))).toFixed(3));
    root.style.setProperty('--read', (scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4));
    // The menu steps aside on the way down and comes back on the way up.
    if (Math.abs(scrollY - turn) > 24) [up, turn] = [scrollY < turn, scrollY];
    nav.classList.toggle('aside', !up && scrollY > innerHeight * .5 && !nav.contains(document.activeElement));
    if (moves || airy) wake();
  }
  addEventListener('scroll', wake, {passive: true});
  addEventListener('resize', wake);
  document.addEventListener('visibilitychange', wake);
  wake();

  // What comes into view arrives once.
  const watch = new IntersectionObserver(entries => {
    for (const {isIntersecting, target} of entries) if (isIntersecting) {
      target.classList.add('here');
      watch.unobserve(target);
    }
  }, {rootMargin: '0px 0px -12% 0px'});
  for (const title of document.querySelectorAll('main > section:not(.act) h2')) split(title, title.textContent.trim().split(/\s+/), ' ');
  for (const node of document.querySelectorAll('main > section:not(.act) h2, .points li, .facts, .watch li, figure, .settings, .limits li, footer .brand')) {
    node.classList.add('comes');
    watch.observe(node);
  }
}

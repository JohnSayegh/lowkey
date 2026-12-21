import { Component } from '@theme/component';

/**
 * @typedef {{stage: HTMLCanvasElement, still: HTMLImageElement, toggle: HTMLButtonElement}} WalkRefs
 * @extends Component<WalkRefs>
 */
class LowkeyGigiWalk extends Component {
  requiredRefs = ['stage', 'still', 'toggle'];

  /** @type {ReturnType<typeof createWalk>} */
  #walk;

  connectedCallback() {
    super.connectedCallback();
    this.#mount();
  }

  updatedCallback() {
    super.updatedCallback();
    this.#mount();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#walk?.destroy();
    this.#walk = undefined;
  }

  #mount() {
    this.#walk?.destroy();
    this.#walk = createWalk(this, this.refs);
  }

  /** Toggle the walk without resetting the current step. */
  toggleWalk() {
    this.#walk?.toggle();
  }
}

/**
 * Animate a single figure from the 3000 × 1321 illustration. Each section owns its
 * drawing context and animation loop, including after a theme editor refresh.
 * @param {HTMLElement} band
 * @param {WalkRefs} refs
 */
function createWalk(band, { stage: canvas, still, toggle }) {
  const context = canvas.getContext('2d');
  const url = band.dataset.art || '';
  still.hidden = false;
  canvas.hidden = toggle.hidden = true;
  if (!context || !url) return;
  const ctx = context;
  const listeners = new AbortController();
  const { signal } = listeners;
  const art = new Image();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const width = 720,
    height = 1100,
    step = 248,
    secondsPerStep = 0.36;
  let ready = false,
    visible = false,
    paused = false;
  const start = 300;
  let frame = 0,
    distance = start,
    scale = 1,
    travel = 0;
  /** @type {number | undefined} */
  let last;
  /** @type {HTMLCanvasElement | undefined} */
  let body;
  /** @type {[HTMLCanvasElement, HTMLCanvasElement]} */
  let thighs;
  /** @type {[HTMLCanvasElement, HTMLCanvasElement]} */
  let boots;

  // Only resample the high-resolution illustration when the banner changes
  // size. During each step we rotate five small, already scaled pieces.
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} [outW]
   * @param {number} [outH]
   */
  function piece(x, y, w, h, outW = w, outH = h) {
    const part = document.createElement('canvas');
    part.width = Math.ceil((outW * canvas.width) / width);
    part.height = Math.ceil((outH * canvas.height) / height);
    const brush = part.getContext('2d');
    if (!brush) return part;
    brush.imageSmoothingQuality = 'high';
    brush.drawImage(art, x, y, w, h, 0, 0, part.width, part.height);
    return part;
  }

  function resize() {
    if (!ready || !band.clientHeight || !band.clientWidth) return;
    const previous = travel;
    scale = (band.clientHeight * 0.82) / height;
    travel = band.clientWidth / scale;
    if (previous && (visible || paused)) distance *= travel / previous;
    const resolution = Math.min(1, scale * window.devicePixelRatio * 2);
    const pixels = Math.round(height * resolution);
    if (!body || canvas.height !== pixels) {
      canvas.width = Math.round(width * resolution);
      canvas.height = pixels;
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      body = piece(1570, 132, 454, 731);
      thighs = [piece(1708, 863, 40, 92, 40, 119), piece(1822, 863, 40, 92, 40, 119)];
      boots = [piece(1694, 965, 97, 176), piece(1807, 956, 100, 185, 100, 176)];
    }
    draw();
  }

  // The planted foot moves back at exactly the rate the body moves forward.
  // On the return stroke the heel lifts, then swings past the supporting knee.
  /**
   * @param {boolean} left
   * @param {number} phase
   * @param {number} hip
   */
  function leg(left, phase, hip) {
    const swing = phase >= 1;
    const t = phase % 1;
    const smooth = t * t * (3 - 2 * t);
    const x = step * (swing ? 2 * smooth - t - 0.5 : 0.5 - t);
    const y = hip - (swing ? 62 * Math.sin(Math.PI * t) ** 2 : 0);
    const thigh = 108,
      shin = 133;
    const length = Math.hypot(x, y);
    const bend = Math.acos(Math.min(1, (thigh ** 2 + length ** 2 - shin ** 2) / (2 * thigh * length)));
    const angle = Math.atan2(x, y) + bend;
    const kneeX = thigh * Math.sin(angle),
      kneeY = thigh * Math.cos(angle);
    ctx.save();
    ctx.translate(left ? -57 : 55, 0);
    ctx.save();
    ctx.rotate(-angle);
    ctx.drawImage(thighs[left ? 0 : 1], -20, -4, 40, thigh + 11);
    ctx.restore();
    ctx.translate(kneeX, kneeY);
    ctx.rotate(-Math.atan2(x - kneeX, y - kneeY));
    ctx.drawImage(boots[left ? 0 : 1], -35, -4, left ? 97 : 100, 176);
    ctx.restore();
  }

  function draw() {
    if (!body) return;
    const phase = (((distance / step) % 2) + 2) % 2;
    const hip = Math.sqrt(241 ** 2 - (step * (0.5 - (phase % 1))) ** 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'multiply';
    ctx.save();
    ctx.translate(width / 2, 1046 - hip - 40);
    leg(true, phase, hip);
    leg(false, (phase + 1) % 2, hip);
    ctx.rotate(0.019 * Math.sin(Math.PI * phase));
    ctx.drawImage(body, -215, -728, 454, 731);
    ctx.restore();
    canvas.style.transform = 'translate3d(' + (distance - width / 2) * scale + 'px,0,0)';
  }

  /** @param {number} now */
  function tick(now) {
    if (last !== undefined) distance += ((now - last) * step) / (secondsPerStep * 1000);
    last = now;
    if (distance > travel + width / 2) distance = ((distance + width / 2) % (travel + width)) - width / 2;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    last = undefined;
    const animated = !!body && !reduced.matches;
    still.hidden = animated;
    canvas.hidden = toggle.hidden = !animated;
    if (!animated) return;
    draw();
    if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function syncButton() {
    toggle.classList.toggle('is-paused', paused);
    toggle.setAttribute('aria-label', (paused ? toggle.dataset.play : toggle.dataset.pause) || '');
  }

  function refresh() {
    if (!signal.aborted && visible && !reduced.matches && !art.src) art.src = url;
    update();
  }

  const visibility = new IntersectionObserver(([entry]) => {
    if (signal.aborted || !entry) return;
    visible = entry.isIntersecting;
    if (!visible && !paused) distance = start;
    refresh();
  });
  const size = new ResizeObserver(() => {
    if (signal.aborted) return;
    resize();
    update();
  });

  art.addEventListener(
    'load',
    () => {
      ready = true;
      resize();
      update();
    },
    { signal },
  );
  reduced.addEventListener('change', refresh, { signal });
  document.addEventListener('visibilitychange', update, { signal });
  syncButton();
  size.observe(band);
  visibility.observe(band);

  return {
    toggle() {
      paused = !paused;
      syncButton();
      update();
    },
    destroy() {
      listeners.abort();
      visibility.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
      art.removeAttribute('src');
    },
  };
}

if (!customElements.get('lowkey-gigi-walk')) {
  customElements.define('lowkey-gigi-walk', LowkeyGigiWalk);
}

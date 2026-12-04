// HauntBlock · the flashcard tour: one card per feature, each with a tiny animated demo · arsii
// The deck lives in #tour (index.html). Only the card takes pointer events (see style.css), so the picture,
// the freeze button and the top bar stay usable. No colour is written here: the demos are styled in style.css
// with the palette variables, and the SVG only carries shapes and timing.

const SEEN_KEY = 'hauntblock.tour.seen';
const NICE_MS = 900; // how long the "Nice" beat shows before the deck moves on by itself
const T = 2.8; // seconds: one loop of every demo
const T_STILL = T * 0.64; // the moment a still frame is shown for people who asked for less motion

// ---------- demos: 64 x 64 inline SVG, drawn with SMIL (path drawing, a finger that follows it) ----------
const svg = (inner) =>
  `<svg class="demo" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${inner}</svg>`;

const FADE = `<animate attributeName="opacity" values="1;1;0" keyTimes="0;0.84;1" dur="${T}s" repeatCount="indefinite"/>`;

/** a gold stroke that draws itself along `d`, holds, then fades */
const ink = (d) =>
  `<path class="d-ink" d="${d}" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="0">` +
  `<animate attributeName="stroke-dashoffset" values="1.04;1.04;0;0" keyTimes="0;0.03;0.62;1" dur="${T}s" repeatCount="indefinite"/>` +
  `${FADE}</path>`;

/** a fingertip that travels along `d` in step with ink(d) */
const finger = (d) =>
  `<circle class="d-finger" r="3">` +
  `<animateMotion dur="${T}s" repeatCount="indefinite" path="${d}" keyPoints="0;0;1;1" keyTimes="0;0.03;0.62;1" calcMode="linear"/>` +
  `${FADE}</circle>`;

/** a little Gloomling: a rounded square with two hollow eyes; opacity follows `values` at `times` */
const ghost = (x, y, values, times) =>
  `<g class="d-ghost" opacity="0">` +
  `<rect x="${x}" y="${y}" width="12" height="12" rx="3.5"/>` +
  `<path d="M${x + 3.6} ${y + 4.6}v2.4M${x + 8.4} ${y + 4.6}v2.4"/>` +
  `<animate attributeName="opacity" values="${values}" keyTimes="${times}" dur="${T}s" repeatCount="indefinite"/>` +
  `</g>`;

const CIRCLE = 'M32 14A18 18 0 1 1 32 50A18 18 0 1 1 32 14';
const ZIGZAG = 'M40 6L20 32L44 32L24 58';
const EIGHT = 'M32 32C42 18 58 18 58 32C58 46 42 46 32 32C22 18 6 18 6 32C6 46 22 46 32 32';
const SWIRL = 'M10 46C22 20 34 58 54 18';

const HAND =
  'M5.5 8.5V3.2a1 1 0 0 1 2 0V7.5M7.5 7V2.2a1 1 0 0 1 2 0V7.5M9.5 7.5V3.2a1 1 0 0 1 2 0V8.5M11.5 8V5.7a1 1 0 0 1 2 0v4.1a4.7 4.7 0 0 1-4.7 4.7H8a4 4 0 0 1-3.3-1.8L2.6 9.6a1 1 0 0 1 1.6-1.2l1.3 1.4';

const DEMOS = {
  // a finger drags through smoke
  stir: svg(
    `<g class="d-smoke"><circle cx="20" cy="38" r="9"/><circle cx="36" cy="30" r="11"/><circle cx="48" cy="42" r="8"/></g>` +
      ink(SWIRL) + finger(SWIRL),
  ),
  // a circle, then a Gloomling appears in it
  summon: svg(ink(CIRCLE) + finger(CIRCLE) + ghost(26, 26, '0;0;1;1;0', '0;0.55;0.65;0.9;1')),
  // a held fingertip: a ring grows around it, then a flame wakes up above
  candle: svg(
    `<circle class="d-ring" cx="32" cy="44" r="14"/>` +
      `<path class="d-flame" d="M32 12c3 4.5 5 6.5 5 10a5 5 0 0 1-10 0c0-3.5 2-5.5 5-10z"/>` +
      `<circle class="d-finger" cx="32" cy="44" r="4"/>`,
  ),
  // a swipe arrow, and a Gloomling flung along it
  fling: svg(
    `<path class="d-arrow" d="M16 44L52 14M45.2 15.4L52 14l-2.6 6.5" opacity="0">` +
      `<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.2;0.3;0.8;1" dur="${T}s" repeatCount="indefinite"/></path>` +
      `<g class="d-ghost">` +
      `<rect x="-6" y="-6" width="12" height="12" rx="3.5"/><path d="M-2.4 -1.4v2.4M2.4 -1.4v2.4"/>` +
      `<animateMotion dur="${T}s" repeatCount="indefinite" path="M16 44L52 14" keyPoints="0;0;1;1" keyTimes="0;0.2;0.6;1" calcMode="spline" keySplines="0 0 1 1;0.2 0.8 0.2 1;0 0 1 1"/>` +
      `<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;0.6;0.72;0.94;1" dur="${T}s" repeatCount="indefinite"/>` +
      `</g>`,
  ),
  // a zigzag, and the Gloomling goes
  banish: svg(ink(ZIGZAG) + finger(ZIGZAG) + ghost(44, 42, '0;1;1;0;0', '0;0.04;0.64;0.76;1')),
  // a figure eight
  moth: svg(ink(EIGHT) + finger(EIGHT)),
  // wind strokes
  blow: svg(
    `<g class="d-wind"><path d="M8 22h28a8 8 0 1 0-8-8" pathLength="1"/><path d="M8 34h42a9 9 0 1 1-9 9" pathLength="1"/><path d="M8 46h20" pathLength="1"/></g>`,
  ),
  // a phone that tilts, with smoke inside rising
  tilt: svg(
    `<g class="d-phone"><rect x="22" y="10" width="20" height="40" rx="4"/><path d="M29 45h6"/>` +
      `<circle class="d-wisp w1" cx="28" cy="40" r="3"/><circle class="d-wisp w2" cx="35" cy="42" r="2.4"/><circle class="d-wisp w3" cx="31" cy="36" r="2"/></g>` +
      `<path d="M9 36a24 24 0 0 0 7 14"/><path d="M55 36a24 24 0 0 1-7 14"/>`,
  ),
  // the clown: face outline, diamond eyes, arched brows, a wide grin that draws itself, a tiny tilted hat
  clown: svg(
    `<ellipse cx="32" cy="35" rx="16" ry="20"/>` +
      `<path class="d-eye" d="M22 28l3-4 3 4-3 4zM36 28l3-4 3 4-3 4z"/>` +
      `<path d="M20 20q5-5 9-1M35 19q4-4 9 1"/>` +
      `<circle class="d-nose" cx="32" cy="35" r="1.8"/>` +
      `<path class="d-grin" d="M19 41q13 14 26 0" pathLength="1"/>` +
      `<path d="M35 16l5-11 8 12z"/>`,
  ),
  // an open hand, waving, shooing
  hands: svg(
    `<g class="d-hand"><g transform="translate(5 5) scale(3.4)"><path d="${HAND}" vector-effect="non-scaling-stroke"/></g></g>` +
      `<path class="d-shoo" d="M52 20a10 10 0 0 1 0 14M57 15a16 16 0 0 1 0 24"/>`,
  ),
  // the gold shutter button, pressed, with a halo
  freeze: svg(
    `<circle class="d-halo" cx="32" cy="32" r="22"/><circle class="d-shell" cx="32" cy="32" r="18"/><circle class="d-core" cx="32" cy="32" r="12"/>`,
  ),
  // drag to look: a room frame with a near layer that slides against the far one
  look: svg(
    `<rect class="d-back" x="12" y="10" width="40" height="28" rx="3"/><rect class="d-front" x="22" y="17" width="20" height="14" rx="2"/>` +
      `<path d="M14 52h36M19 48l-5 4 5 4M45 48l5 4-5 4"/><circle class="d-finger d-drag" cx="32" cy="52" r="3"/>`,
  ),
  // a camera that flashes
  save: svg(
    `<path d="M24 22l3-6h10l3 6"/><rect x="10" y="22" width="44" height="30" rx="5"/><circle cx="32" cy="37" r="9"/>` +
      `<circle class="d-flash" cx="32" cy="37" r="9"/><circle class="d-rec" cx="47" cy="29" r="1.8"/>`,
  ),
};

/** @typedef {{ id: string, title: string, text: string, demo: string, where: 'lens'|'dio', needs?: 'camera'|'touch' }} TourCard */

/** @type {TourCard[]} one feature per card, in play order */
export const CARDS = [
  { id: 'stir', title: 'Stir the smoke', text: 'Drag a finger through the smoke. Watch it swirl.', demo: DEMOS.stir, where: 'lens' },
  { id: 'summon', title: 'Summon a Gloomling', text: 'Draw a circle. A Gloomling floats out where you drew it.', demo: DEMOS.summon, where: 'lens' },
  { id: 'candle', title: 'Light a candle', text: 'Hold one finger still. A little candle wakes up.', demo: DEMOS.candle, where: 'lens' },
  { id: 'fling', title: 'Throw a Gloomling', text: 'Grab a Gloomling and throw it. Off it goes, back home.', demo: DEMOS.fling, where: 'lens' },
  { id: 'banish', title: 'Send them home', text: 'Draw a zigzag. Gold lightning sends them all home.', demo: DEMOS.banish, where: 'lens' },
  { id: 'moth', title: 'Call the moth', text: 'Draw a figure eight. The Lanternmoth flies to you.', demo: DEMOS.moth, where: 'lens' },
  { id: 'blow', title: 'Blow on it', text: 'Tap the wind icon, then blow on the screen.', demo: DEMOS.blow, where: 'lens' },
  { id: 'tilt', title: 'Tilt to pour', text: 'Tilt your phone and watch the smoke pour.', demo: DEMOS.tilt, where: 'lens', needs: 'touch' },
  { id: 'clown', title: 'Become the clown', text: 'Open your room. The clown copies every move you make.', demo: DEMOS.clown, where: 'lens', needs: 'camera' },
  { id: 'hands', title: 'Use your hands', text: 'Tap the hand icon. Point for a candle, open palm to shoo.', demo: DEMOS.hands, where: 'lens', needs: 'camera' },
  { id: 'freeze', title: 'Freeze into 3D', text: 'Tap the gold button. Your room turns into 3D.', demo: DEMOS.freeze, where: 'lens' },
  { id: 'look', title: 'Look around', text: 'Drag or tilt to look around inside your 3D room.', demo: DEMOS.look, where: 'dio' },
  { id: 'save', title: 'Save or record', text: 'Save a still, or record 5 seconds to share.', demo: DEMOS.save, where: 'dio' },
];

// cards that only work in the lens: shown with a note while the 3D room is open
const LENS_ONLY = new Set(['summon', 'banish', 'moth', 'clown', 'hands', 'freeze']);

const ICON_CHECK =
  '<svg class="tour-check" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const ICON_TICK =
  '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="20"/><path class="tk" d="M22 33l7 7 14-16" pathLength="1"/></svg>';

const reducedMotion = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

function button(cls, label, parent, onClick) {
  const b = el('button', `tour-btn ${cls}`, parent, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export class Tour {
  /**
   * @param {HTMLElement} root the element the deck lives in (#tour)
   * @param {{ cards?: TourCard[], onShow?: (card: TourCard) => void, onEnd?: () => void,
   *   hasCamera?: () => boolean, hasTouch?: () => boolean }} [opts]
   *   hasCamera / hasTouch are optional. Without them the deck reads the page: a live camera is when the hands
   *   button (#btn-hands) is on screen, touch is a coarse pointer.
   */
  constructor(root, { cards = CARDS, onShow, onEnd, hasCamera, hasTouch } = {}) {
    this.root = root;
    this.cards = cards;
    this._onShow = onShow;
    this._onEnd = onEnd;
    this._hasCamera = hasCamera;
    this._hasTouch = hasTouch;
    this._on = false;
    this._i = 0;
    this._nice = false;
    this._timer = 0;
    this._done = new Set();
    this._keyHandler = (e) => this._onKey(e);
    this._build();
    root.hidden = true;
  }

  get on() {
    return this._on;
  }

  /** the card on screen, or null while the deck is closed */
  get card() {
    return this._on ? this.cards[this._i] || null : null;
  }

  /** true once the deck was finished or skipped on this device */
  static seen() {
    try {
      return localStorage.getItem(SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  static _remember() {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: the deck just shows again next time */
    }
  }

  start(from = 0) {
    const n = this.cards.length;
    if (!n) return;
    const i = Math.max(0, Math.min(n - 1, Math.floor(Number(from)) || 0));
    if (!this._on) {
      this._on = true;
      this.root.hidden = false;
      this.root.classList.add('on');
      document.addEventListener('keydown', this._keyHandler);
    }
    this._show(i);
  }

  next() {
    if (!this._on) return;
    if (this._i >= this.cards.length - 1) this._finish();
    else this._show(this._i + 1);
  }

  back() {
    if (this._on && this._i > 0) this._show(this._i - 1);
  }

  /** close the deck. Skip, Done and Escape also remember it; a plain end() (the "?" button, leaving a screen) does not */
  end() {
    if (!this._on) return;
    this._on = false;
    this._nice = false;
    clearTimeout(this._timer);
    document.removeEventListener('keydown', this._keyHandler);
    this.root.classList.remove('on');
    this.root.hidden = true;
    try {
      this._onEnd?.();
    } catch (e) {
      console.warn('[hauntblock] tour onEnd', e);
    }
  }

  /** the player just did card `id`: tick it, and if it is the card on screen show "Nice", then move on */
  done(id) {
    const k = this.cards.findIndex((c) => c.id === id);
    if (k < 0) return;
    this._done.add(id);
    if (!this._on) return;
    this._paintDots();
    if (k !== this._i) return;
    this.$card.classList.add('is-done');
    if (this._nice) return;
    this._nice = true;
    this.$card.classList.add('nice');
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      if (this._on && this._nice && this._i === k) this.next();
    }, NICE_MS);
  }

  // ---------- internals ----------

  _finish() {
    Tour._remember();
    this.end();
  }

  _onKey(e) {
    if (!this._on || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.back();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this._finish();
    }
  }

  _build() {
    const root = this.root;
    root.textContent = '';
    const card = el('div', 'tour-card', root);
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'How to play');
    this.$card = card;

    const demo = el('div', 'tour-demo', card);
    this.$art = el('div', 'tour-demo-art', demo);
    el('div', 'tour-tick', demo).innerHTML = ICON_TICK;

    const main = el('div', 'tour-main', card);
    main.setAttribute('aria-live', 'polite');
    const title = el('h3', 'tour-title', main);
    this.$titleText = el('span', '', title);
    title.insertAdjacentHTML('beforeend', ICON_CHECK);
    this.$text = el('p', 'tour-text', main);
    this.$note = el('p', 'tour-note', main);
    this.$nice = el('p', 'tour-nicetext', main, 'Nice');

    this.$skip = button('skip', 'Skip', card, () => this._finish());
    this.$skip.setAttribute('aria-label', 'Skip the tour');

    const foot = el('div', 'tour-foot', card);
    this.$back = button('back', 'Back', foot, () => this.back());
    const dots = el('div', 'tour-dots', foot);
    dots.setAttribute('aria-hidden', 'true');
    this.$dots = this.cards.map(() => el('i', 'tour-dot', dots));
    this.$count = el('span', 'tour-count', foot);
    this.$count.setAttribute('aria-hidden', 'true');
    this.$next = button('next', 'Next', foot, () => this.next());
  }

  /** why this card cannot be tried right now, or '' */
  _note(c) {
    const touch = this._hasTouch
      ? this._hasTouch()
      : (() => {
          try {
            return matchMedia('(any-pointer: coarse)').matches;
          } catch {
            return false;
          }
        })();
    if (c.needs === 'touch' && !touch) return 'On a phone';
    // the lens shows #btn-hands only while a live camera is on, and it keeps that state in the 3D room
    const cam = this._hasCamera ? this._hasCamera() : !!document.getElementById('btn-hands') && !document.getElementById('btn-hands').hidden;
    if (c.needs === 'camera' && !cam) return 'Open my room first';
    const dioEl = document.getElementById('hud-dio');
    const inDio = !!dioEl && !dioEl.hidden;
    if (c.where === 'dio' && !inDio) return 'Freeze first';
    if (c.where === 'lens' && inDio && LENS_ONLY.has(c.id)) return 'Back in the lens';
    return '';
  }

  _paintDots() {
    this.$dots.forEach((d, k) => {
      d.classList.toggle('cur', k === this._i);
      d.classList.toggle('done', this._done.has(this.cards[k].id));
    });
  }

  _show(i) {
    clearTimeout(this._timer);
    this._nice = false;
    this._i = i;
    const c = this.cards[i];
    const n = this.cards.length;
    const card = this.$card;
    card.classList.remove('nice');
    card.classList.toggle('is-done', this._done.has(c.id));
    card.setAttribute('aria-label', `How to play, card ${i + 1} of ${n}`);
    this.$titleText.textContent = c.title;
    this.$text.textContent = c.text;
    const note = this._note(c);
    this.$note.textContent = note;
    this.$note.hidden = !note;
    this.$count.textContent = `${i + 1} / ${n}`;
    this.$back.disabled = i === 0;
    this.$next.textContent = i === n - 1 ? 'Done' : 'Next';
    this.$art.innerHTML = c.demo;
    if (reducedMotion()) {
      // a still frame at the moment the gesture is complete
      const s = this.$art.querySelector('svg');
      try {
        s?.pauseAnimations?.();
        s?.setCurrentTime?.(T_STILL);
      } catch {
        /* the demo simply keeps its first frame */
      }
    }
    this._paintDots();
    card.classList.remove('swap');
    void card.offsetWidth; // restart the little fade
    card.classList.add('swap');
    if (this._onShow) {
      try {
        this._onShow(c);
      } catch (e) {
        console.warn('[hauntblock] tour onShow', e);
      }
    }
  }
}

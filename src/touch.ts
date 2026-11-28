import { TOP, TOUCH, WIDTH } from './config';

type Circle = { x: number; y: number; r: number };
type Layout = { stick: Circle; grab: Circle; rect: DOMRect };

/** Gap (CSS px) kept between the controls and the screen edges. */
const MARGIN = 8;

/**
 * The touch controls, drawn as page elements so they can sit in the bars beside the game on wide phones. Touches are
 * read from the whole page, because Phaser only hears touches that start on its canvas.
 *   Left thumb: a floating stick. A touch anywhere on the left of the screen centres it there, and the gunship flies
 *   the way the thumb then moves.
 *   Right thumb: GRAB. A touch anywhere on the right holds it; a tap does the usual thing, and holding then sliding
 *   the thumb points the wheel, as dragging the mouse does.
 * The top bar's speaker and II belong to the HUD, so touches there are left alone. The cannon fires by itself on
 * touch (the battle scene aims it).
 */
class TouchControls {
  private stickHeld: { id: number; ox: number; oy: number; x: number; y: number } | undefined;
  private grabHeld: { id: number; x: number; y: number } | undefined;
  /** GRAB pressed since the last read, so a tap shorter than a frame still counts. */
  private tapped = false;
  private els: { ring: HTMLDivElement; knob: HTMLDivElement; grab: HTMLDivElement } | undefined;
  private shown = false;
  private touched = false;
  private readonly coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  constructor() {
    window.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => {
      if (this.stickHeld?.id === e.pointerId) Object.assign(this.stickHeld, { x: e.clientX, y: e.clientY });
      if (this.grabHeld?.id === e.pointerId) Object.assign(this.grabHeld, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => {
      if (this.stickHeld?.id === e.pointerId) this.stickHeld = undefined;
      if (this.grabHeld?.id === e.pointerId) this.grabHeld = undefined;
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  /** On while flying (not on the title, paused, once an operation is decided, or in attract mode). */
  show(on: boolean) {
    if (on === this.shown) return;
    this.shown = on;
    if (!on) {
      this.stickHeld = undefined;
      this.grabHeld = undefined;
      this.tapped = false;
    }
    this.render();
  }

  /** Drawn and listening: on a touch screen (or once the screen has been touched) while flying. */
  get visible() {
    return this.shown && (this.coarse || this.touched);
  }

  /** The thumb's offset from where it landed, -1..1 on each axis, clamped to the rim; undefined with no thumb down. */
  stick(): { x: number; y: number } | undefined {
    const h = this.stickHeld;
    if (!h) return undefined;
    const r = this.layout().stick.r;
    let x = (h.x - h.ox) / r;
    let y = (h.y - h.oy) / r;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return len < TOUCH.deadzone ? { x: 0, y: 0 } : { x, y };
  }

  /** GRAB is held: where the thumb is, in canvas px (for pointing the wheel); undefined if not held. */
  grab(canvasWidth: number): { x: number; y: number } | undefined {
    const g = this.grabHeld;
    if (!g) return undefined;
    const rect = this.layout().rect, k = canvasWidth / rect.width;
    return { x: (g.x - rect.left) * k, y: (g.y - rect.top) * k };
  }

  /** GRAB went down since the last call. */
  took() {
    const had = this.tapped;
    this.tapped = false;
    return had;
  }

  /** Redraws the controls. Call once per frame. */
  render() {
    if (!this.visible) {
      if (this.els) for (const el of [this.els.ring, this.els.grab]) el.style.display = 'none';
      return;
    }
    const els = (this.els ??= this.build());
    const l = this.layout(), h = this.stickHeld, v = this.stick(), s = l.stick;
    // Held, the ring sits where the thumb landed; otherwise at home in the corner.
    const cx = h ? h.ox : s.x, cy = h ? h.oy : s.y;
    Object.assign(els.ring.style, {
      display: 'block', left: `${cx - s.r}px`, top: `${cy - s.r}px`, width: `${s.r * 2}px`, height: `${s.r * 2}px`,
      background: 'rgba(238, 240, 230, 0.08)', border: `2px solid rgba(238, 240, 230, ${h ? 0.7 : 0.35})`,
    });
    const k = s.r * 0.4;
    Object.assign(els.knob.style, {
      width: `${k * 2}px`, height: `${k * 2}px`, background: `rgba(238, 240, 230, ${h ? 0.6 : 0.25})`,
      transform: `translate(${s.r - k - 2 + (v?.x ?? 0) * s.r}px, ${s.r - k - 2 + (v?.y ?? 0) * s.r}px)`,
    });
    const g = l.grab, down = !!this.grabHeld;
    // Held: filled and outlined bold (never colour alone).
    Object.assign(els.grab.style, {
      display: 'flex', left: `${g.x - g.r}px`, top: `${g.y - g.r}px`, width: `${g.r * 2}px`, height: `${g.r * 2}px`,
      fontSize: `${Math.max(11, Math.round(g.r * 0.36))}px`, color: down ? '#161d1a' : '#eef0e6',
      background: `rgba(232, 195, 90, ${down ? 0.85 : 0.12})`, border: `${down ? 4 : 2}px solid rgba(232, 195, 90, ${down ? 1 : 0.6})`,
    });
  }

  /** Where each control is, in CSS px. Exposed for the tests. */
  layout(): Layout {
    const canvas = document.querySelector('#game canvas');
    const rect = canvas?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const k = rect.width / WIDTH, W = window.innerWidth, H = window.innerHeight;
    const gutter = Math.max(0, Math.min(rect.left, W - rect.right));
    // At least thumb-sized, whatever the scale.
    const sr = Math.max(TOUCH.stick * k, 40), gr = Math.max(TOUCH.grab * k, 36);
    // Centred in the bars beside the game where they're wide enough, otherwise tucked into the bottom corners.
    const stick = { x: Math.max(gutter / 2, sr + MARGIN), y: H - sr - MARGIN * 2, r: sr };
    const grab = { x: W - Math.max(gutter / 2, gr + MARGIN), y: H - gr - MARGIN * 3, r: gr };
    return { stick, grab, rect };
  }

  private down(e: PointerEvent) {
    if (e.pointerType !== 'touch' || !this.shown) return;
    this.touched = true;
    const l = this.layout(), k = l.rect.width / WIDTH, W = window.innerWidth;
    // The top bar, and the speaker and II's tap targets that hang below it, belong to the HUD.
    if (e.clientY < l.rect.top + TOP * k || (e.clientX > l.rect.right - TOUCH.buttons * k && e.clientY < l.rect.top + TOUCH.buttonsH * k)) return;
    if (!this.stickHeld && e.clientX < W * TOUCH.side) {
      // Keep the ring on screen.
      const r = l.stick.r;
      const ox = Math.max(r, Math.min(W - r, e.clientX)), oy = Math.max(r, Math.min(window.innerHeight - r, e.clientY));
      this.stickHeld = { id: e.pointerId, ox, oy, x: e.clientX, y: e.clientY };
      return;
    }
    if (!this.grabHeld && e.clientX > W * (1 - TOUCH.side)) {
      this.grabHeld = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.tapped = true;
    }
  }

  private build() {
    const ring = document.createElement('div'), knob = document.createElement('div');
    Object.assign(ring.style, { position: 'fixed', borderRadius: '50%', pointerEvents: 'none', zIndex: '5', boxSizing: 'border-box' });
    Object.assign(knob.style, { position: 'absolute', left: '0', top: '0', borderRadius: '50%' });
    ring.append(knob);
    ring.dataset.touch = 'stick';
    const grab = document.createElement('div');
    grab.textContent = 'GRAB';
    grab.dataset.touch = 'grab';
    Object.assign(grab.style, {
      position: 'fixed', borderRadius: '50%', pointerEvents: 'none', zIndex: '5', boxSizing: 'border-box',
      alignItems: 'center', justifyContent: 'center', fontFamily: '"Pixelify Sans", monospace', fontWeight: '700',
    });
    document.body.append(ring, grab);
    return { ring, knob, grab };
  }
}

export const touchControls = new TouchControls();

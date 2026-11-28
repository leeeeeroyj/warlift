import Phaser from 'phaser';
import { touchControls } from './touch';

export type Device = 'kbm' | 'pad' | 'touch';

export interface ControlState {
  /** Flight, each axis -1..1: x left/right, y up (-) or down (+). */
  move: { x: number; y: number };
  /** Held. */
  fire: boolean;
  /** Held: a tap and a hold do different things. */
  grab: boolean;
  /** Edge: GRAB went down since the last read, however short the press. */
  grabPressed: boolean;
  /** GRAB is held on the right mouse button or the touch GRAB: dragging the mouse or the thumb points the wheel. */
  grabMouse: boolean;
  /** The mouse (or the thumb on the touch GRAB), in canvas px. */
  cursor: { x: number; y: number };
  /** Where the mouse is aiming while it fires, in canvas px; null otherwise. */
  pointer: { x: number; y: number } | null;
  /** The controller's right stick, if pushed: aims and fires. */
  stick: { x: number; y: number } | null;
  /** Edges: true only on the frame they're pressed. */
  confirm: boolean;
  back: boolean;
  mute: boolean;
  /** P on the keyboard, Start on a controller (Start also confirms, for menus). */
  pause: boolean;
  /**
   * A menu step since the last read: -1 for up or left, 1 for down or right, from a key or a D-pad press (latched, so
   * a tap shorter than a frame still steps). 0 otherwise; the stick is read from `move`.
   */
  nav: number;
  device: Device;
}

const DEADZONE = 0.2;
const TRIGGER_THRESHOLD = 0.3;
// Standard gamepad mapping (Xbox layout).
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
const TRACKED = Object.values(BTN);

type KeyName = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'A' | 'D' | 'W' | 'S' | 'SPACE' | 'Z' | 'J' | 'X' | 'K' | 'SHIFT';

/**
 * One input layer. Keyboard: arrows or WASD fly, Z/Space/J fire, X/K/Shift grab, M sound, P pause, Enter start,
 * Esc back. Mouse: left fires at the pointer, right grabs. Controller: left stick or D-pad flies, A/RT fire, the
 * right stick aims and fires, B/X/RB grab, Y sound,
 * Start pause (and confirm), Back returns. The last device used decides the hints. Construct one per scene.
 */
export class Controls {
  /** Phones and tablets start in touch mode, so the hints are right before the first touch. */
  device: Device = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'kbm';
  private prevButtons = new Set<number>();
  private readonly keys: Record<KeyName, Phaser.Input.Keyboard.Key>;
  /**
   * Keys pressed since the last read. Phaser forgets a press once the key is up again, so a tap shorter than a frame
   * (easy on a slow device) would be lost; these are kept until the next frame reads them.
   */
  private presses = new Set<string>();
  /** A right click since the last read (a click can be shorter than a frame too). */
  private rightClick = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.keys = scene.input.keyboard!.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,Z,J,X,K,SHIFT') as Controls['keys'];
    const key = (e: KeyboardEvent) => {
      if (!e.repeat) this.presses.add(e.code);
    };
    const point = (p: Phaser.Input.Pointer) => {
      this.device = p.wasTouch ? 'touch' : 'kbm';
      if (!p.wasTouch && p.rightButtonDown()) this.rightClick = true;
    };
    scene.input.keyboard!.on('keydown', key);
    scene.input.mouse?.disableContextMenu();
    scene.input.on('pointerdown', point);
    // The scene's input plugin outlives a restart, so these would pile up (each holding its old Controls) if left.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.keyboard?.off('keydown', key);
      scene.input.off('pointerdown', point);
    });
  }

  /** The first connected controller, if the browser has seen one (it needs a button press first). */
  pad(): Phaser.Input.Gamepad.Gamepad | undefined {
    const pad = this.scene.input.gamepad?.pad1;
    return pad && pad.connected ? pad : undefined;
  }

  read(): ControlState {
    const k = this.keys;
    const pressed = this.presses;
    this.presses = new Set();
    const just = (...codes: string[]) => codes.some((c) => pressed.has(c));
    const pointer = this.scene.input.activePointer;
    // Phaser reports a touch as a held left button, so only a real mouse fires this way.
    const mouse = !pointer.wasTouch && pointer.isDown;
    const move = {
      x: (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0),
      y: (k.DOWN.isDown || k.S.isDown ? 1 : 0) - (k.UP.isDown || k.W.isDown ? 1 : 0),
    };
    const mouseFire = mouse && pointer.leftButtonDown();
    let fire = k.SPACE.isDown || k.Z.isDown || k.J.isDown || mouseFire;
    let stick: ControlState['stick'] = null;
    const grabMouse = mouse && pointer.rightButtonDown();
    let grab = k.X.isDown || k.K.isDown || k.SHIFT.isDown || grabMouse;
    let confirm = just('Enter', 'NumpadEnter', 'Space');
    let back = just('Escape');
    let grabPressed = just('KeyX', 'KeyK', 'ShiftLeft', 'ShiftRight') || this.rightClick;
    this.rightClick = false;
    let mute = just('KeyM');
    let pause = just('KeyP');
    let nav = just('ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA') ? -1 : just('ArrowDown', 'ArrowRight', 'KeyS', 'KeyD') ? 1 : 0;
    if (move.x || move.y || fire || grab || confirm || back || mute || pause) this.device = 'kbm';

    const pad = this.pad();
    const down = new Set(pad ? TRACKED.filter((i) => pad.buttons[i]?.pressed) : []);
    const edges = new Set([...down].filter((i) => !this.prevButtons.has(i)));
    this.prevButtons = down;
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < DEADZONE ? 0 : v);
      let mx = dz(pad.leftStick.x);
      let my = dz(pad.leftStick.y);
      if (pad.left) mx = -1;
      if (pad.right) mx = 1;
      if (pad.up) my = -1;
      if (pad.down) my = 1;
      const trigger = pad.R2 > TRIGGER_THRESHOLD;
      if (mx || my || down.size || trigger) this.device = 'pad';
      if (mx || my) {
        move.x = mx;
        move.y = my;
      }
      const rx = pad.rightStick.x, ry = pad.rightStick.y;
      if (Math.hypot(rx, ry) > 0.35) {
        stick = { x: rx, y: ry };
        this.device = 'pad';
      }
      fire ||= down.has(BTN.A) || trigger || !!stick;
      grab ||= down.has(BTN.B) || down.has(BTN.X) || down.has(BTN.RB);
      grabPressed ||= edges.has(BTN.B) || edges.has(BTN.X) || edges.has(BTN.RB);
      confirm ||= edges.has(BTN.A) || edges.has(BTN.START);
      back ||= edges.has(BTN.BACK);
      mute ||= edges.has(BTN.Y);
      pause ||= edges.has(BTN.START);
      if (edges.has(BTN.UP) || edges.has(BTN.LEFT)) nav = -1;
      else if (edges.has(BTN.DOWN) || edges.has(BTN.RIGHT)) nav = 1;
    }

    // Touch: the floating stick flies, and the GRAB button is held, tapped and slid like the right mouse button.
    let cursor = { x: pointer.x, y: pointer.y }, dragging = grabMouse;
    if (touchControls.visible) {
      const s = touchControls.stick(), g = touchControls.grab(this.scene.scale.width);
      if (s && (s.x || s.y)) {
        move.x = s.x;
        move.y = s.y;
      }
      if (g) {
        grab = true;
        dragging = true;
        cursor = g;
      }
      if (touchControls.took()) grabPressed = true;
      if (s || g) this.device = 'touch';
    }

    const len = Math.hypot(move.x, move.y);
    if (len > 1) {
      move.x /= len;
      move.y /= len;
    }
    const aim = mouseFire ? { x: pointer.x, y: pointer.y } : null;
    return {
      move, fire, grab, grabPressed, grabMouse: dragging, cursor, pointer: aim, stick, confirm, back, mute, pause,
      nav, device: this.device,
    };
  }
}

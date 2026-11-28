import Phaser from 'phaser';
import { ARMOUR, BUY, CEASEFIRE, COLORS, FUEL, HEIGHT, HQ, HUD_SCALE, ORDERS, TEXT, TOP, UNITS, VIEW_H, WIDTH, type Kind } from '../config';
import { loadHi } from '../hi';
import { isMuted, toggleMute } from '../synth';
import { label } from '../text';
import { fitCamera, reducedMotion } from '../view';
import { ENEMY, YOU } from '../war';
import { glyph, type BattleScene } from './BattleScene';

/** The wheel's four directions: up, right, down, left. */
const DIRS = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
const NAMES: Record<Kind, string> = { infantry: 'RIFLES', scout: 'SCOUT CAR', tank: 'TANK', sam: 'SAM SITE' };
/** Where each part of the top bar starts, HUD units; the two buttons are centred on theirs. */
const BAR = { credits: 140, score: 236, ours: 330, theirs: 416, armour: 502, fuel: 584, ceasefire: 668, sound: 766, pause: 810 };
/** The buttons' tap targets: bigger than they look, at least 36 × 44 CSS px on an 844 × 390 phone. */
const BUTTON = { w: 44, h: 52 };
/** The minimap's width and the bottom of the outpost count under it, HUD units. */
const MINIMAP_W = 128, MINIMAP_BOTTOM = 116;

/** Everything drawn over the battle: a soft vignette, the top bar, the map in the corner and the hint strip. Coordinates are 2× game px. */
export class HudScene extends Phaser.Scene {
  private battle!: BattleScene;
  private minimap!: Phaser.GameObjects.Graphics;
  private gauges!: Phaser.GameObjects.Graphics;
  private credits!: Phaser.GameObjects.Text;
  private income!: Phaser.GameObjects.Text;
  private score!: Phaser.GameObjects.Text;
  private hi!: Phaser.GameObjects.Text;
  private ceasefire!: Phaser.GameObjects.Text;
  private ceasefireLabel!: Phaser.GameObjects.Text;
  private panel!: {
    box: Phaser.GameObjects.Graphics; title: Phaser.GameObjects.Text; lines: Phaser.GameObjects.Text[]; values: Phaser.GameObjects.Text[];
    note: Phaser.GameObjects.Text; options: Phaser.GameObjects.Text[]; zones: Phaser.GameObjects.Zone[]; hint: Phaser.GameObjects.Text;
  };
  private hint!: Phaser.GameObjects.Text;
  private fuelLabel!: Phaser.GameObjects.Text;
  private hqLabel!: Phaser.GameObjects.Text;
  private buttons!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private held!: Phaser.GameObjects.Text[];
  private wheel!: { box: Phaser.GameObjects.Graphics; title: Phaser.GameObjects.Text; icons: Phaser.GameObjects.Image[]; labels: Phaser.GameObjects.Text[] };
  private clock = 0;
  /** The high score when the operation began. */
  private best = 0;

  constructor() {
    super('hud');
  }

  create() {
    fitCamera(this, HUD_SCALE);
    this.battle = this.scene.get('battle') as BattleScene;
    this.clock = 0;
    this.best = loadHi();
    const s = HUD_SCALE, W = WIDTH * s, H = HEIGHT * s;
    if (!this.textures.exists('vignette')) this.textures.addCanvas('vignette', vignette(W, H - TOP * s));
    this.add.image(0, TOP * s, 'vignette').setOrigin(0, 0);
    const bar = this.add.graphics();
    bar.fillStyle(COLORS.night).fillRect(0, 0, W, TOP * s);
    bar.fillStyle(COLORS.line).fillRect(0, TOP * s - 1, W, 1);
    bar.fillStyle(0x000000, 0.35).fillRect(0, TOP * s, W, 2);
    label(this, 8, 1, `OPERATION ${this.battle.operation + 1} OF 4`, 10, TEXT.dim, { zoom: s });
    label(this, 8, 12, this.battle.map.name, 16, TEXT.brass, { zoom: s, bold: true });
    label(this, BAR.credits, 1, 'CREDITS', 10, TEXT.dim, { zoom: s });
    this.credits = label(this, BAR.credits, 12, '', 16, TEXT.brass, { zoom: s, bold: true });
    this.income = label(this, BAR.credits + 46, 15, '', 12, TEXT.dim, { zoom: s });
    label(this, BAR.score, 1, 'SCORE', 10, TEXT.dim, { zoom: s });
    this.hi = label(this, BAR.score + 40, 1, '', 10, TEXT.dim, { zoom: s });
    this.score = label(this, BAR.score, 12, '', 16, TEXT.ink, { zoom: s, bold: true });
    this.hqLabel = label(this, BAR.ours, 1, 'YOUR HQ', 10, TEXT.dim, { zoom: s });
    label(this, BAR.theirs, 1, 'ENEMY HQ', 10, TEXT.dim, { zoom: s });
    label(this, BAR.armour, 1, 'ARMOUR', 10, TEXT.dim, { zoom: s });
    this.fuelLabel = label(this, BAR.fuel, 1, 'FUEL', 10, TEXT.dim, { zoom: s });
    this.ceasefireLabel = label(this, BAR.ceasefire, 1, 'CEASEFIRE', 10, TEXT.dim, { zoom: s });
    this.ceasefire = label(this, BAR.ceasefire, 12, '', 16, TEXT.ink, { zoom: s, bold: true });
    this.gauges = this.add.graphics();
    this.minimap = this.add.graphics();
    this.held = [label(this, 0, 0, '', 12, TEXT.ink, { zoom: s, bold: true }), label(this, 0, 0, '', 12, TEXT.ink, { zoom: s, bold: true })];
    // Edge chevrons and the flash when you go down, under the panels and the wheel.
    this.overlay = this.add.graphics();
    // The sound and pause buttons: drawn small in the bar, with tap targets big enough for a thumb.
    this.buttons = this.add.graphics();
    const button = (x: number, act: () => void) => this.add.zone(x, BUTTON.h / 2, BUTTON.w, BUTTON.h).setInteractive({ useHandCursor: true })
      .on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        act();
      });
    button(BAR.sound, () => toggleMute(this.battle));
    button(BAR.pause, () => this.battle.togglePause());
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const hint = touch ? 'LEFT THUMB FLIES.  TAP GRAB ON YOUR PAD FOR RIFLES, AND AGAIN TO DROP THEM.\nHOLD GRAB AND SLIDE TO CHOOSE A UNIT OR AN ORDER.  THE CANNON FIRES BY ITSELF.'
      : 'TAP GRAB ON YOUR PAD FOR RIFLES, AND AGAIN TO DROP THEM.  HOLD GRAB AND POINT TO CHOOSE A UNIT OR AN ORDER.\nGRAB: X / SHIFT / RIGHT CLICK / B     FIRE: Z / SPACE / CLICK / A     FLY: ARROWS / WASD / STICK';
    this.hint = label(this, W / 2, H - 34, hint, 12, TEXT.ink, { zoom: s, align: 'center' });
    this.hint.setBackgroundColor('#161d1acc').setPadding(8, 2, 8, 2);
    const text = (size: number, color: string, align: 'left' | 'center' | 'right' = 'center') => label(this, 0, 0, '', size, color, { zoom: s, align });
    this.panel = {
      box: this.add.graphics(),
      title: text(26, TEXT.brass).setFontFamily('"Black Ops One", Impact, sans-serif'),
      lines: Array.from({ length: 6 }, () => text(12, TEXT.ink, 'left')),
      values: Array.from({ length: 6 }, () => text(12, TEXT.ink, 'right')),
      note: text(10, TEXT.brass),
      options: Array.from({ length: 3 }, () => text(14, TEXT.ink)),
      zones: Array.from({ length: 3 }, (_, i) => this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.battle.choose(i))),
      hint: text(10, TEXT.dim),
    };
    this.wheel = {
      box: this.add.graphics(),
      title: label(this, 0, 0, '', 12, TEXT.ink, { zoom: s, align: 'center' }).setStroke('#0b0d0b', 4),
      icons: BUY.map((k) => this.add.image(0, 0, UNITS[k].sprite).setScale(2)),
      labels: DIRS.map(() => label(this, 0, 0, '', 10, TEXT.ink, { zoom: s }).setStroke('#0b0d0b', 4)),
    };
  }

  update(_time: number, delta: number) {
    this.clock += delta / 1000;
    // The hint fades after a few seconds of play.
    this.hint.setAlpha(Phaser.Math.Clamp(9 - this.clock, 0, 1)).setVisible(!this.battle.panel() && this.battle.attract === undefined);
    this.drawBar();
    this.drawMinimap();
    this.drawOverlay();
    this.drawButtons();
    this.drawWheel();
    this.drawPanel();
  }

  /** The speaker (a cross over it when muted) and II (a triangle while paused), by shape. */
  private drawButtons() {
    const g = this.buttons.clear(), muted = isMuted(), paused = this.battle.paused;
    // A demo has no speaker or II.
    if (this.battle.attract !== undefined) return;
    const box = (cx: number) => {
      g.fillStyle(COLORS.black).fillRect(cx - 12, 3, 24, 26);
      g.lineStyle(2, COLORS.line).strokeRect(cx - 11, 4, 22, 24);
    };
    let cx = BAR.sound;
    box(cx);
    g.fillStyle(COLORS.ink).fillRect(cx - 7, 12, 4, 8).fillTriangle(cx - 4, 16, cx + 1, 9, cx + 1, 23);
    if (muted) {
      g.lineStyle(2, COLORS.signal).lineBetween(cx + 3, 12, cx + 9, 20).lineBetween(cx + 9, 12, cx + 3, 20);
    } else {
      g.lineStyle(2, COLORS.ink).beginPath().arc(cx + 2, 16, 4, -0.9, 0.9).strokePath().beginPath().arc(cx + 2, 16, 8, -0.8, 0.8).strokePath();
    }
    cx = BAR.pause;
    box(cx);
    g.fillStyle(COLORS.ink);
    if (paused) g.fillTriangle(cx - 4, 9, cx - 4, 23, cx + 6, 16);
    else g.fillRect(cx - 5, 9, 4, 14).fillRect(cx + 2, 9, 4, 14);
  }

  /**
   * Over the battlefield: a chevron at the edge for each threat out of sight (the Viper, with its diamond, and a
   * double chevron for whatever is attacking your HQ), and a white flash when your gunship goes down.
   */
  private drawOverlay() {
    const b = this.battle, g = this.overlay.clear(), s = HUD_SCALE, W = WIDTH * s, H = HEIGHT * s, v = b.view();
    if (b.flashT > 0 && !reducedMotion()) g.fillStyle(0xffffff, Math.min(0.55, b.flashT * 3.6)).fillRect(0, TOP * s, W, VIEW_H * s);
    if (b.over || b.paused) return;
    for (const t of b.threats()) {
      const sx = (t.x - v.x) * s, sy = (t.y - v.y + TOP) * s;
      if (sx > 0 && sx < W && sy > TOP * s && sy < H) continue;
      const ex = Phaser.Math.Clamp(sx, 16, W - 16);
      // Kept clear of the minimap and the outpost count in the top-right corner.
      const ey = Phaser.Math.Clamp(sy, ex > W - MINIMAP_W - 24 ? MINIMAP_BOTTOM + 16 : TOP * s + 16, H - 16), a = Math.atan2(sy - ey, sx - ex);
      const at = (d: number, side: number) => ({ x: ex + Math.cos(a) * d - Math.sin(a) * side, y: ey + Math.sin(a) * d + Math.cos(a) * side });
      const tri = (back: number, size: number, fill: number) => {
        const tip = at(back + size, 0), l = at(back - size * 0.8, -size), r = at(back - size * 0.8, size);
        g.fillStyle(fill).fillTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y);
      };
      if (t.kind === 'viper') {
        tri(4, 13, COLORS.black);
        tri(4, 10, COLORS.ink);
        // The enemy's diamond, just behind the chevron.
        const d = at(-14, 0);
        const diamond = (r: number, fill: number) => g.fillStyle(fill).fillTriangle(d.x - r, d.y, d.x + r, d.y, d.x, d.y - r).fillTriangle(d.x - r, d.y, d.x + r, d.y, d.x, d.y + r);
        diamond(8, 0xd8dccd);
        diamond(6, COLORS.black);
      } else {
        for (const back of [6, -8]) {
          tri(back, 12, COLORS.black);
          tri(back, 9, COLORS.signal);
        }
      }
    }
  }

  /**
   * The GRAB wheel, round the gunship while time runs slow: four units to buy (each with its cost) or four orders.
   * The picked one is boxed twice and lit; one you can't afford is faded and struck through.
   */
  private drawWheel() {
    const b = this.battle, w = b.wheel, ui = this.wheel, s = HUD_SCALE, g = ui.box.clear();
    const shown = w.open;
    ui.title.setVisible(shown);
    for (const o of [...ui.icons, ...ui.labels]) o.setVisible(false);
    if (!shown) return;
    const v = b.view(), c = b.craft, credits = b.war.credits[YOU];
    g.fillStyle(0x0a0e0c, 0.5).fillRect(0, TOP * s, WIDTH * s, VIEW_H * s);
    // Game px, kept far enough from the edges for the boxes, their labels and the title above them.
    const cx = Math.round(Phaser.Math.Clamp(c.x - v.x, 80, WIDTH - 80)), cy = Math.round(Phaser.Math.Clamp(c.y - v.y + TOP - 10, TOP + 52, HEIGHT - 44));
    const buy = w.kind === 'buy';
    ui.title.setText(buy ? `BUY  ·  ${credits} CREDITS` : `ORDERS FOR THE ${NAMES[c.carry ?? 'infantry']}`).setPosition(cx * s, (cy - 51) * s);
    DIRS.forEach((d, i) => {
      const bx = cx + d.x * 34, by = cy + d.y * 24, sel = w.sel === i, kind = BUY[i], cant = buy && credits < UNITS[kind].cost;
      g.fillStyle(COLORS.black).fillRect((bx - 11) * s, (by - 10) * s, 22 * s, 20 * s);
      g.fillStyle(sel ? COLORS.brass : COLORS.panel).fillRect((bx - 10) * s, (by - 9) * s, 20 * s, 18 * s);
      if (sel) g.fillStyle(COLORS.black).fillRect((bx - 8) * s, (by - 7) * s, 16 * s, 14 * s).fillStyle(COLORS.panel).fillRect((bx - 7) * s, (by - 6) * s, 14 * s, 12 * s);
      if (buy) {
        ui.icons[i].setPosition(bx * s, by * s).setAlpha(cant ? 0.35 : 1).setFlipX(true).setVisible(true);
        if (cant) {
          g.fillStyle(COLORS.signal);
          for (let k = -6; k <= 6; k++) g.fillRect((bx + k) * s, (by + k) * s, s, s);
        }
      } else glyph(g, ORDERS[i], bx * s, by * s, s * 2, sel ? COLORS.brass : COLORS.ink);
      const text = buy ? `${NAMES[kind]} ${UNITS[kind].cost}` : ORDERS[i].toUpperCase();
      const lx = bx + d.x * 14, ly = d.y < 0 ? by - 17 : d.y > 0 ? by + 11 : by - 4;
      ui.labels[i].setText(text).setColor(sel ? TEXT.brass : cant ? TEXT.dim : TEXT.ink)
        .setOrigin(d.x > 0 ? 0 : d.x < 0 ? 1 : 0.5, 0).setPosition(lx * s, ly * s).setVisible(true);
    });
  }

  /** Credits and income, score, both HQs (bars capped round for yours, square for theirs) and your armour. */
  private drawBar() {
    const war = this.battle.war, c = this.battle.craft, g = this.gauges.clear();
    const still = reducedMotion();
    this.credits.setText(`${war.credits[YOU]}`);
    this.income.setText(`+${war.incomeOf(YOU)}/s`).setX(BAR.credits + this.credits.width + 6);
    // Under attack, the label says so (and blinks, unless motion is reduced).
    const alarm = this.battle.alarm > 0 && !this.battle.over;
    this.hqLabel.setText(alarm ? 'YOUR HQ  !' : 'YOUR HQ').setColor(alarm ? TEXT.signal : TEXT.dim)
      .setAlpha(alarm && !still && Math.floor(this.clock * 4) % 2 ? 0.4 : 1);
    this.score.setText(`${war.score}`.padStart(6, '0'));
    // A demo's score is never a high score.
    this.hi.setText(`HI ${`${this.battle.attract === undefined ? Math.max(this.best, war.score) : this.best}`.padStart(6, '0')}`);
    const left = Math.ceil(this.battle.ceasefireLeft()), warn = left <= CEASEFIRE.warn && !this.battle.over;
    const flash = warn && !still && Math.floor(this.clock * 2) % 2 === 1;
    this.ceasefireLabel.setText(this.battle.overtime ? 'OVERTIME' : 'CEASEFIRE').setColor(warn ? TEXT.signal : TEXT.dim);
    this.ceasefire.setText(this.battle.overtime ? 'NEXT GAIN' : `${Math.floor(left / 60)}:${`${left % 60}`.padStart(2, '0')}`)
      .setColor(warn ? TEXT.signal : TEXT.ink).setAlpha(flash ? 0.45 : 1);
    const bar = (x: number, hp: number, round: boolean) => {
      g.fillStyle(COLORS.black).fillRect(x + 12, 16, 58, 10);
      g.fillStyle(COLORS.line).fillRect(x + 13, 17, 56, 8);
      g.fillStyle(0xeef0e6).fillRect(x + 13, 17, Math.round((56 * hp) / HQ.hp), 8);
      if (round) g.fillStyle(COLORS.black).fillCircle(x + 5, 21, 6).fillStyle(0xeef0e6).fillCircle(x + 5, 21, 4);
      else g.fillStyle(0xd8dccd).fillRect(x - 1, 15, 12, 12).fillStyle(COLORS.black).fillRect(x, 16, 10, 10);
    };
    bar(BAR.ours, war.hqs[YOU].hp, true);
    bar(BAR.theirs, war.hqs[ENEMY].hp, false);
    for (let i = 0; i < ARMOUR.max; i++) {
      const x = BAR.armour + i * 14;
      g.fillStyle(COLORS.black).fillRect(x, 15, 11, 11);
      if (i < c.armour && c.down <= 0) g.fillStyle(0xeef0e6).fillRect(x + 1, 16, 9, 9);
      else g.lineStyle(1, COLORS.line).strokeRect(x + 1.5, 16.5, 8, 8);
    }
    // Fuel: a bar marked in quarters; the label says when it's low or empty.
    const fuel = c.down > 0 ? 1 : c.fuel, low = fuel <= FUEL.low, blink = !still && Math.floor(this.clock * 3) % 2 === 0, f = BAR.fuel;
    g.fillStyle(COLORS.black).fillRect(f, 16, 66, 10);
    g.fillStyle(COLORS.line).fillRect(f + 1, 17, 64, 8);
    g.fillStyle(low && blink ? 0xffffff : 0xeef0e6).fillRect(f + 1, 17, Math.round(64 * fuel), 8);
    for (let q = 1; q < 4; q++) g.fillStyle(COLORS.black).fillRect(f + 1 + q * 16, 17, 1, 8);
    this.fuelLabel.setText(fuel <= 0 ? 'FUEL EMPTY' : low ? 'FUEL LOW' : 'FUEL').setColor(low ? TEXT.signal : TEXT.dim);
  }

  /**
   * The pause panel, or the end of an operation: a veil, the title, any lines of score, a note, and the choices. The
   * chosen one is a filled brass box with dark letters; the others are outlined, so the choice reads by shape.
   */
  private drawPanel() {
    const p = this.battle.panel(), ui = this.panel, g = ui.box.clear();
    const all = [ui.title, ...ui.lines, ...ui.values, ui.note, ...ui.options, ui.hint];
    for (const o of all) o.setVisible(false);
    for (const z of ui.zones) z.disableInteractive();
    if (!p) return;
    const W = WIDTH * HUD_SCALE, H = HEIGHT * HUD_SCALE, cx = W / 2;
    const rows = p.lines.length, optH = 48, gap = 8;
    const h = 64 + rows * 22 + (p.note ? 26 : 0) + p.options.length * (optH + gap) + 28, w = 520, top = Math.round((H - h) / 2) + 8;
    g.fillStyle(0x0a0e0c, 0.62).fillRect(0, TOP * HUD_SCALE, W, H);
    g.fillStyle(COLORS.black).fillRect(cx - w / 2 - 2, top - 2, w + 4, h + 4);
    g.fillStyle(COLORS.night, 0.96).fillRect(cx - w / 2, top, w, h);
    g.fillStyle(COLORS.line).fillRect(cx - w / 2, top, w, 2).fillRect(cx - w / 2, top + h - 2, w, 2);
    ui.title.setText(p.title).setColor(p.good ? TEXT.brass : TEXT.signal).setPosition(cx, top + 14).setVisible(true);
    let y = top + 60;
    p.lines.forEach(([k, v], i) => {
      // The first line says how it ended; the last is the score.
      const head = i === 0, last = k === 'SCORE';
      ui.lines[i].setText(k).setColor(head ? TEXT.ink : last ? TEXT.brass : TEXT.dim).setOrigin(head && !v ? 0.5 : 0, 0)
        .setPosition(head && !v ? cx : cx - w / 2 + 28, y).setVisible(true);
      ui.values[i].setText(v).setColor(last ? TEXT.brass : TEXT.ink).setPosition(cx + w / 2 - 28, y).setVisible(!!v);
      if (last) g.fillStyle(COLORS.line).fillRect(cx - w / 2 + 28, y - 5, w - 56, 1);
      y += 22;
    });
    if (p.note) {
      ui.note.setText(p.note).setColor(p.note.startsWith('NEW') ? TEXT.brass : TEXT.dim).setPosition(cx, y + 2).setVisible(true);
      y += 26;
    }
    y += 6;
    p.options.forEach((name, i) => {
      const sel = i === p.sel, bw = 300, bx = cx - bw / 2;
      if (sel) g.fillStyle(COLORS.black).fillRect(bx - 2, y - 2, bw + 4, optH + 4).fillStyle(COLORS.brass).fillRect(bx, y, bw, optH);
      else g.lineStyle(2, COLORS.dim).strokeRect(bx + 1, y + 1, bw - 2, optH - 2);
      ui.options[i].setText(sel ? `> ${name} <` : name).setColor(sel ? '#0b0d0b' : TEXT.ink).setPosition(cx, y + 15).setVisible(true);
      ui.zones[i].setPosition(cx, y + optH / 2).setSize(bw, optH).setInteractive({ useHandCursor: true });
      y += optH + gap;
    });
    const device = this.battle.inputDevice();
    const hint = device === 'pad' ? 'D-PAD TO CHOOSE  ·  A TO SELECT' + (this.battle.paused ? '  ·  START RESUMES  ·  BACK FOR THE TITLE' : '')
      : device === 'touch' ? 'TAP A CHOICE'
      : 'ARROWS TO CHOOSE  ·  ENTER OR CLICK TO SELECT' + (this.battle.paused ? '  ·  P RESUMES  ·  ESC FOR THE TITLE' : '');
    ui.hint.setText(hint).setPosition(cx, y + 2).setVisible(true);
  }

  /** The whole map in the top-right corner: yours white, theirs black, neutral hollow, by shape and brightness. */
  private drawMinimap() {
    const map = this.battle.map, s = HUD_SCALE;
    const mw = 64 * s, mh = Math.round((mw * map.height) / map.width), x0 = WIDTH * s - mw - 6, y0 = (TOP + 3) * s, k = mw / map.width;
    const px = (x: number) => Math.round(x0 + x * k), py = (y: number) => Math.round(y0 + y * k);
    const g = this.minimap.clear();
    g.fillStyle(COLORS.black, 0.85).fillRect(x0 - 2, y0 - 2, mw + 4, mh + 4);
    g.fillStyle(COLORS.map).fillRect(x0, y0, mw, mh);
    for (const c of map.cover) g.fillStyle(0x4f5a4c).fillEllipse(px(c.x), py(c.y), c.r * k * 2, c.r * k * 1.5);
    for (const p of map.ponds) g.fillStyle(0x3d5c66).fillEllipse(px(p.x), py(p.y), p.r * k * 2.8, p.r * k * 2);
    // Outposts: a small white cross (yours), a black square (theirs) or a hollow square (no one's).
    for (const o of this.battle.war.outposts) {
      if (o.owner === YOU) g.fillStyle(COLORS.black).fillRect(px(o.x) - 3, py(o.y) - 3, 7, 7).fillStyle(0xffffff).fillRect(px(o.x) - 1, py(o.y) - 3, 3, 7).fillRect(px(o.x) - 3, py(o.y) - 1, 7, 3);
      else if (o.owner === ENEMY) g.fillStyle(0xd8dccd).fillRect(px(o.x) - 3, py(o.y) - 3, 7, 7).fillStyle(COLORS.black).fillRect(px(o.x) - 2, py(o.y) - 2, 5, 5);
      else g.lineStyle(1, 0xd0d6c8).strokeRect(px(o.x) - 2.5, py(o.y) - 2.5, 5, 5);
    }
    // Units: white dots for yours, black for theirs.
    for (const u of this.battle.war.units) g.fillStyle(u.side === YOU ? 0xffffff : COLORS.black).fillRect(px(u.x) - 1, py(u.y) - 1, 2, 2);
    const [ours, theirs] = map.hq;
    g.fillStyle(0xffffff).fillRect(px(ours.x) - 1, py(ours.y) - 4, 3, 9).fillRect(px(ours.x) - 4, py(ours.y) - 1, 9, 3);
    g.fillStyle(COLORS.black).fillRect(px(theirs.x) - 4, py(theirs.y) - 4, 9, 9);
    // The Viper: a black diamond with a pale edge, the enemy's mark.
    const viper = this.battle.viper;
    if (!this.battle.viperBenched && viper.down <= 0) {
      const vx = px(viper.x), vy = py(viper.y);
      g.fillStyle(0xd8dccd);
      for (let i = 0; i < 5; i++) g.fillRect(vx - i, vy - 4 + i, i * 2 + 1, 1).fillRect(vx - i, vy + 4 - i, i * 2 + 1, 1);
      g.fillStyle(COLORS.black);
      for (let i = 0; i < 4; i++) g.fillRect(vx - i, vy - 3 + i, i * 2 + 1, 1).fillRect(vx - i, vy + 3 - i, i * 2 + 1, 1);
    }
    const v = this.battle.view();
    g.lineStyle(1, 0xffffff, 0.8).strokeRect(px(v.x) + 0.5, py(v.y) + 0.5, Math.round(v.w * k), Math.round(v.h * k));
    if (reducedMotion() || Math.floor(this.clock * 4) % 2 === 0) {
      const c = this.battle.craft;
      g.fillStyle(0xffffff).fillRect(px(c.x) - 2, py(c.y) - 2, 4, 4);
    }
    // Outposts held, the ceasefire's first test: a white cross for yours, a black square for theirs.
    const [mine, theirs2] = this.battle.held(), ty = y0 + mh + 4;
    g.fillStyle(COLORS.black, 0.85).fillRect(x0 - 2, ty, mw + 4, 18);
    const cx1 = x0 + 10, cx2 = x0 + mw / 2 + 10, cy = ty + 9;
    g.fillStyle(COLORS.black).fillRect(cx1 - 5, cy - 5, 11, 11).fillStyle(0xffffff).fillRect(cx1 - 1, cy - 5, 3, 11).fillRect(cx1 - 5, cy - 1, 11, 3);
    g.fillStyle(0xd8dccd).fillRect(cx2 - 5, cy - 5, 11, 11).fillStyle(COLORS.black).fillRect(cx2 - 4, cy - 4, 9, 9);
    this.held[0].setText(`${mine}`).setPosition(cx1 + 10, ty + 1);
    this.held[1].setText(`${theirs2}`).setPosition(cx2 + 10, ty + 1);
  }
}

/** A soft darkening toward the corners of the battlefield view, so the eye settles in the middle. */
function vignette(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  grad.addColorStop(0, 'rgba(6,10,8,0)');
  grad.addColorStop(1, 'rgba(6,10,8,0.38)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  return c;
}

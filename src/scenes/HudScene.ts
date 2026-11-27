import Phaser from 'phaser';
import { ARMOUR, COLORS, HEIGHT, HQ, HUD_SCALE, TEXT, TOP, WIDTH } from '../config';
import { label } from '../text';
import { fitCamera } from '../view';
import { ENEMY, YOU } from '../war';
import type { BattleScene } from './BattleScene';

/** Everything drawn over the battle: a soft vignette, the top bar, the map in the corner and the hint strip. Coordinates are 2× game px. */
export class HudScene extends Phaser.Scene {
  private battle!: BattleScene;
  private minimap!: Phaser.GameObjects.Graphics;
  private gauges!: Phaser.GameObjects.Graphics;
  private credits!: Phaser.GameObjects.Text;
  private income!: Phaser.GameObjects.Text;
  private score!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Container;
  private hint!: Phaser.GameObjects.Text;
  private clock = 0;

  constructor() {
    super('hud');
  }

  create() {
    fitCamera(this, HUD_SCALE);
    this.battle = this.scene.get('battle') as BattleScene;
    this.clock = 0;
    const s = HUD_SCALE, W = WIDTH * s, H = HEIGHT * s;
    if (!this.textures.exists('vignette')) this.textures.addCanvas('vignette', vignette(W, H - TOP * s));
    this.add.image(0, TOP * s, 'vignette').setOrigin(0, 0);
    const bar = this.add.graphics();
    bar.fillStyle(COLORS.night).fillRect(0, 0, W, TOP * s);
    bar.fillStyle(COLORS.line).fillRect(0, TOP * s - 1, W, 1);
    bar.fillStyle(0x000000, 0.35).fillRect(0, TOP * s, W, 2);
    label(this, 8, 1, 'OPERATION 1', 10, TEXT.dim, { zoom: s });
    label(this, 8, 12, this.battle.map.name, 16, TEXT.brass, { zoom: s, bold: true });
    label(this, 150, 1, 'CREDITS', 10, TEXT.dim, { zoom: s });
    this.credits = label(this, 150, 12, '', 16, TEXT.brass, { zoom: s, bold: true });
    this.income = label(this, 196, 15, '', 12, TEXT.dim, { zoom: s });
    label(this, 250, 1, 'SCORE', 10, TEXT.dim, { zoom: s });
    this.score = label(this, 250, 12, '', 16, TEXT.ink, { zoom: s, bold: true });
    label(this, 350, 1, 'YOUR HQ', 10, TEXT.dim, { zoom: s });
    label(this, 460, 1, 'ENEMY HQ', 10, TEXT.dim, { zoom: s });
    label(this, 570, 1, 'ARMOUR', 10, TEXT.dim, { zoom: s });
    this.gauges = this.add.graphics();
    this.minimap = this.add.graphics();
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const hint = touch ? 'TOUCH CONTROLS ARE ON THE WAY'
      : 'GRAB ON YOUR PAD BUYS A RIFLE SQUAD.  GRAB AGAIN DROPS IT: IT WALKS TO THE NEAREST OUTPOST AND TAKES IT.\nGRAB: X / SHIFT / RIGHT CLICK / B     FIRE: Z / SPACE / CLICK / A     FLY: ARROWS / WASD / STICK';
    this.hint = label(this, W / 2, H - 34, hint, 12, TEXT.ink, { zoom: s, align: 'center' });
    this.hint.setBackgroundColor('#161d1acc').setPadding(8, 2, 8, 2);
    this.banner = this.add.container(W / 2, H / 2).setVisible(false);
  }

  update(_time: number, delta: number) {
    this.clock += delta / 1000;
    // The hint fades after a few seconds of play.
    this.hint.setAlpha(Phaser.Math.Clamp(9 - this.clock, 0, 1));
    this.drawBar();
    this.drawMinimap();
    this.drawBanner();
  }

  /** Credits and income, score, both HQs (bars capped round for yours, square for theirs) and your armour. */
  private drawBar() {
    const war = this.battle.war, c = this.battle.craft, g = this.gauges.clear();
    this.credits.setText(`${war.credits[YOU]}`);
    this.income.setText(`+${war.incomeOf(YOU)}/s`).setX(150 + this.credits.width + 6);
    this.score.setText(`${war.score}`.padStart(6, '0'));
    const bar = (x: number, hp: number, round: boolean) => {
      g.fillStyle(COLORS.black).fillRect(x + 12, 16, 74, 10);
      g.fillStyle(COLORS.line).fillRect(x + 13, 17, 72, 8);
      g.fillStyle(0xeef0e6).fillRect(x + 13, 17, Math.round((72 * hp) / HQ.hp), 8);
      if (round) g.fillStyle(COLORS.black).fillCircle(x + 5, 21, 6).fillStyle(0xeef0e6).fillCircle(x + 5, 21, 4);
      else g.fillStyle(0xd8dccd).fillRect(x - 1, 15, 12, 12).fillStyle(COLORS.black).fillRect(x, 16, 10, 10);
    };
    bar(350, war.hqs[YOU].hp, true);
    bar(460, war.hqs[ENEMY].hp, false);
    for (let i = 0; i < ARMOUR.max; i++) {
      const x = 570 + i * 14;
      g.fillStyle(COLORS.black).fillRect(x, 15, 11, 11);
      if (i < c.armour && c.down <= 0) g.fillStyle(0xeef0e6).fillRect(x + 1, 16, 9, 9);
      else g.lineStyle(1, COLORS.line).strokeRect(x + 1.5, 16.5, 8, 8);
    }
  }

  /** When an HQ falls: who won, and the score, until the battle returns to the title. */
  private drawBanner() {
    const over = this.battle.over;
    if (!over || this.banner.visible) return;
    const s = HUD_SCALE;
    const panel = this.add.graphics().fillStyle(COLORS.night, 0.9).fillRect(-180, -48, 360, 96).lineStyle(2, COLORS.line).strokeRect(-180, -48, 360, 96);
    this.banner.add([
      panel,
      label(this, 0, -36, over.won ? 'ENEMY HQ DESTROYED' : 'YOUR HQ HAS FALLEN', 26, over.won ? TEXT.brass : TEXT.signal, { zoom: s, title: true, align: 'center' }),
      label(this, 0, 6, `SCORE ${this.battle.war.score}`, 16, TEXT.ink, { zoom: s, align: 'center' }),
      label(this, 0, 28, 'BACK TO THE TITLE IN A MOMENT', 10, TEXT.dim, { zoom: s, align: 'center' }),
    ]).setVisible(true);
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
    const v = this.battle.view();
    g.lineStyle(1, 0xffffff, 0.8).strokeRect(px(v.x) + 0.5, py(v.y) + 0.5, Math.round(v.w * k), Math.round(v.h * k));
    if (Math.floor(this.clock * 4) % 2 === 0) {
      const c = this.battle.craft;
      g.fillStyle(0xffffff).fillRect(px(c.x) - 2, py(c.y) - 2, 4, 4);
    }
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

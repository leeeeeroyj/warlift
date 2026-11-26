import Phaser from 'phaser';
import { COLORS, HEIGHT, HUD_SCALE, TEXT, TOP, WIDTH } from '../config';
import { label } from '../text';
import { fitCamera } from '../view';
import type { BattleScene } from './BattleScene';

/** Everything drawn over the battle: a soft vignette, the top bar, the map in the corner and the hint strip. Coordinates are 2× game px. */
export class HudScene extends Phaser.Scene {
  private battle!: BattleScene;
  private minimap!: Phaser.GameObjects.Graphics;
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
    this.minimap = this.add.graphics();
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.hint = label(this, W / 2, H - 22, touch ? 'TOUCH CONTROLS ARE ON THE WAY' : 'FLY: ARROWS / WASD / LEFT STICK     FIRE: Z / SPACE / CLICK / A     TITLE: ESC', 12, TEXT.ink, { zoom: s, align: 'center' });
    this.hint.setBackgroundColor('#161d1acc').setPadding(8, 2, 8, 2);
  }

  update(_time: number, delta: number) {
    this.clock += delta / 1000;
    // The hint fades after a few seconds of play.
    this.hint.setAlpha(Phaser.Math.Clamp(7 - this.clock, 0, 1));
    this.drawMinimap();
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
    for (const o of map.outposts) g.lineStyle(1, 0xd0d6c8).strokeRect(px(o.x) - 2.5, py(o.y) - 2.5, 5, 5);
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

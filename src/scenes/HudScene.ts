import Phaser from 'phaser';
import { COLORS, HUD_SCALE, TEXT, TOP, WIDTH, HEIGHT } from '../config';
import { label } from '../text';
import { fitCamera } from '../view';
import type { BattleScene } from './BattleScene';

/** Everything drawn over the battle: the top bar, the map in the corner and the hint strip. Coordinates are 2× game px. */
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
    const s = HUD_SCALE, W = WIDTH * s;
    this.add.graphics().fillStyle(COLORS.night).fillRect(0, 0, W, TOP * s).fillStyle(COLORS.line).fillRect(0, TOP * s - 1, W, 1);
    label(this, 8, 1, 'OPERATION 1', 10, TEXT.dim, { zoom: s });
    label(this, 8, 12, this.battle.map.name, 16, TEXT.brass, { zoom: s, bold: true });
    this.minimap = this.add.graphics();
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.hint = label(this, W / 2, HEIGHT * s - 22, touch ? 'TOUCH CONTROLS ARE ON THE WAY' : 'FLY: ARROWS / WASD / LEFT STICK      TITLE: ESC / BACK', 12, TEXT.ink, { zoom: s, align: 'center' });
    this.hint.setBackgroundColor('#161d1acc').setPadding(8, 2, 8, 2);
  }

  update(_time: number, delta: number) {
    this.clock += delta / 1000;
    // The hint fades after a few seconds of play.
    this.hint.setAlpha(Phaser.Math.Clamp(6 - this.clock, 0, 1));
    this.drawMinimap();
  }

  /** The whole map in the top-right corner: yours white, theirs black, neutral hollow, by shape and brightness. */
  private drawMinimap() {
    const map = this.battle.map, s = HUD_SCALE;
    const mw = 64 * s, mh = Math.round((mw * map.height) / map.width), x0 = WIDTH * s - mw - 6, y0 = (TOP + 3) * s, k = mw / map.width;
    const px = (x: number) => Math.round(x0 + x * k), py = (y: number) => Math.round(y0 + y * k);
    const g = this.minimap.clear();
    g.fillStyle(COLORS.black).fillRect(x0 - 2, y0 - 2, mw + 4, mh + 4);
    g.fillStyle(COLORS.map).fillRect(x0, y0, mw, mh);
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

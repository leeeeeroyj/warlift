// Milestone 1: the title, then the gunship flying over The Valley under the look-ahead camera.
// Usage: node tools/m1-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'm1-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5301, debugPort: 9501, width: 1664, height: 912 });
const { evaluate, until, shot, down, up, tap, check, done } = t;
const battle = `__warlift.scene.getScene('battle')`;
const SPEED = 112, MAP = { w: 1600, h: 640 }, VIEW = { w: 416, h: 212 }, EDGE = { x: 8, top: 14, bottom: 4 };

await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`));
await sleep(1200);
await shot('1-title');
check('title scene runs', true);
check('Black Ops One and Pixelify Sans loaded', await evaluate(`document.fonts.check('16px "Black Ops One"') && document.fonts.check('16px "Pixelify Sans"')`));
// A loaded face can still lack the glyphs (a wrong subset). If it draws every letter itself, its text measures the same
// whatever the fallback; any letter it lacks comes from the fallback and changes the width.
const widths = await evaluate(`(() => { const c = document.createElement('canvas').getContext('2d'); const w = (f) => { c.font = f; return c.measureText('OPERATION VALLEY WARLIFT 0123456789').width; };
  return { pixelify: [w('16px "Pixelify Sans", monospace'), w('16px "Pixelify Sans", serif')], blackops: [w('16px "Black Ops One", monospace'), w('16px "Black Ops One", serif')] }; })()`);
check('both fonts draw the Latin letters themselves', widths.pixelify[0] === widths.pixelify[1] && widths.blackops[0] === widths.blackops[1], JSON.stringify(widths));
check('every sprite and scenery strip loaded', await evaluate(`['gunship','rival','infantry','recon','tank','aa','hq','enemyHq','outpost','crate'].every((k) => __warlift.textures.get(k).getSourceImage().width === 16)
  && Object.entries({ pines: 9, oaks: 6, shrubs: 7, tufts: 6, stones: 10, stumps: 5, drums: 6, boxes: 6, sandbags: 5, barriers: 5, gear: 7, debris: 8 }).every(([k, n]) => __warlift.textures.get(k).frameTotal - 1 === n)`));

await tap('Enter');
await until(() => evaluate(`__warlift.scene.isActive('battle') && __warlift.scene.isActive('hud')`));
// The Viper would shoot the gunship down at the far corners; it has a test of its own.
await evaluate(`${battle}.viperBenched = true`);
await sleep(800);
const state = () => evaluate(`(() => { const s = ${battle}; return { ...s.craft, view: s.view(), camF: { ...s.camF }, time: s.time.now }; })()`);
const s0 = await state();
check('battle and HUD start, gunship over your helipad', Math.abs(s0.x - 124) < 1 && Math.abs(s0.y - 330) < 1, JSON.stringify(s0));
await shot('2-battle');

// Eight directions from the middle of the map: each push moves the gunship that way at full speed, and it turns to
// face the way it flies.
const centre = `(() => { const s = ${battle}; Object.assign(s.craft, { x: 800, y: 320, vx: 0, vy: 0 }); })()`;
const DIRS = [['ArrowRight'], ['ArrowLeft'], ['ArrowUp'], ['ArrowDown'], ['ArrowUp', 'ArrowRight'], ['ArrowUp', 'ArrowLeft'], ['ArrowDown', 'ArrowRight'], ['ArrowDown', 'ArrowLeft']];
for (const keys of DIRS) {
  await evaluate(centre);
  await sleep(100);
  const a = await state();
  for (const k of keys) await down(k);
  const ex = keys.includes('ArrowRight') ? 1 : keys.includes('ArrowLeft') ? -1 : 0;
  const ey = keys.includes('ArrowDown') ? 1 : keys.includes('ArrowUp') ? -1 : 0;
  const axis = ex && ey ? SPEED / Math.SQRT2 : SPEED;
  // Headless Chrome runs slowly, so wait on the game's own state, not the wall clock.
  const mid = await until(async () => { const s = await state(); return Math.abs(s.vx - ex * axis) < 0.5 && Math.abs(s.vy - ey * axis) < 0.5 && s; }, 8000).catch(() => state());
  for (const k of keys) await up(k);
  const dx = mid.x - a.x, dy = mid.y - a.y;
  const ok = (ex ? Math.sign(dx) === ex && Math.abs(mid.vx - ex * axis) < 0.5 : Math.abs(dx) < 0.01 && mid.vx === 0)
    && (ey ? Math.sign(dy) === ey && Math.abs(mid.vy - ey * axis) < 0.5 : Math.abs(dy) < 0.01 && mid.vy === 0);
  check(`flies ${keys.join('+')}`, ok, `moved ${dx.toFixed(1)}, ${dy.toFixed(1)}; velocity ${mid.vx.toFixed(1)}, ${mid.vy.toFixed(1)}`);
  if (ex) check(`  faces ${ex > 0 ? 'right' : 'left'}`, mid.face === ex, `face ${mid.face}`);
}
const stopped = await until(async () => { const s = await state(); return Math.hypot(s.vx, s.vy) < 0.5 && s; }, 8000).catch(() => state());
check('stops when the keys are released', Math.hypot(stopped.vx, stopped.vy) < 0.5, `${stopped.vx.toFixed(2)}, ${stopped.vy.toFixed(2)}`);

// Lead: flying right, the camera sits ahead, so the gunship is left of the view's centre.
await evaluate(centre);
await down('ArrowRight');
await until(async () => (await state()).x > 1100, 10000).catch(() => {});
const lead = await state();
await up('ArrowRight');
const offset = lead.x - (lead.view.x + VIEW.w / 2);
// The camera aims 0.45 s ahead but eases at 5 per second, so at full speed it trails its aim by 1/5 s: 112 × 0.25 = 28 px.
check('the camera leads the way it flies (28 px at full speed)', Math.abs(offset + 28) < 4, `gunship ${offset.toFixed(1)} px from the view's centre`);
check('the camera sits on whole pixels', Number.isInteger(lead.view.x) && Number.isInteger(lead.view.y), JSON.stringify(lead.view));
check('the view is 416 × 212 game px', lead.view.w === VIEW.w && lead.view.h === VIEW.h, JSON.stringify(lead.view));

// Edges: hold into each corner until it stops; the gunship stays on the map and the camera inside it.
const CORNERS = [[['ArrowLeft', 'ArrowUp'], EDGE.x, EDGE.top], [['ArrowRight', 'ArrowDown'], MAP.w - EDGE.x, MAP.h - EDGE.bottom]];
for (const [keys, wx, wy] of CORNERS) {
  for (const k of keys) await down(k);
  await until(async () => { const v = await state(); return v.x === wx && v.y === wy; }, 30000).catch(() => {});
  await sleep(600);
  const later = await state();
  for (const k of keys) await up(k);
  check(`stops at the ${keys.join('+')} corner`, later.x === wx && later.y === wy && later.vx === 0 && later.vy === 0, `at ${later.x.toFixed(1)}, ${later.y.toFixed(1)}`);
  await until(async () => { const v = await state(); return Math.abs(v.camF.x - Math.round(v.camF.x)) < 0.6 && Math.abs(v.camF.y - Math.round(v.camF.y)) < 0.6 && v; }, 5000).catch(() => {});
  const v = (await state()).view;
  check(`  the camera stays inside the map`, v.x >= 0 && v.y >= 0 && v.x + v.w <= MAP.w && v.y + v.h <= MAP.h, JSON.stringify(v));
  await shot(`3-corner-${keys.join('-')}`);
}

await evaluate(`(() => { const s = ${battle}; Object.assign(s.craft, { x: 800, y: 330, vx: 0, vy: 0 }); })()`);
await sleep(1500);
await shot('4-mid-map');
console.log(`fps while playing (headless, SwiftShader): ${await evaluate(`Math.round(__warlift.loop.actualFps)`)}`);

// Esc pauses; Esc again, from the pause panel, goes to the title.
await tap('Escape');
await until(() => evaluate(`${battle}.paused`), 3000).catch(() => {});
await tap('Escape');
await until(() => evaluate(`__warlift.scene.isActive('title') && !__warlift.scene.isActive('hud')`), 5000)
  .then(() => check('Esc pauses, and Esc again returns to the title and the HUD stops', true), () => check('Esc pauses, and Esc again returns to the title and the HUD stops', false));
done();

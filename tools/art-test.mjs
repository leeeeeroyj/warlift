// The art pass: scenery placement, rotor wash, the cannon, drums going up, and reduced motion.
// Usage: node tools/art-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'art-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5302, debugPort: 9502, width: 1664, height: 912 });
const { evaluate, until, shot, down, up, tap, send, check, done } = t;
const battle = `__warlift.scene.getScene('battle')`;
const put = (x, y) => evaluate(`Object.assign(${battle}.craft, { x: ${x}, y: ${y}, vx: 0, vy: 0 })`);

await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`));
await sleep(1500);
await shot('1-title');
await tap('Enter');
await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${battle}.war`));
// No Viper: the cannon's 30° targeting would land rounds on it, and it would fire back.
await evaluate(`${battle}.viperBenched = true`);
await sleep(800);

// Scenery: plenty of it, standing only on open ground (camps and outposts may stand on their pads), drawn in ground order.
const scenery = await evaluate(`(() => { const s = ${battle}, g = s.world.ground;
  const wild = s.props.filter((p) => ['tree', 'shrub', 'stone'].includes(p.kind));
  return { props: s.props.length, flats: s.world.dressing.flats.length, wild: wild.length,
    misplaced: wild.filter((p) => g.kindAt(p.x, p.y) !== 0).length,
    sorted: s.props.every((p) => p.image.depth === p.y),
    oneX: s.props.every((p) => p.image.scaleX === 1 && p.image.scaleY === 1),
    drums: s.props.filter((p) => p.kind === 'drum').length }; })()`);
check('the map is dressed (props, flats)', scenery.props > 500 && scenery.flats > 300, JSON.stringify(scenery));
check('trees, bushes and stones stand only on open ground', scenery.misplaced === 0, `${scenery.misplaced} of ${scenery.wild}`);
check('scenery draws in ground order, at its own size', scenery.sorted && scenery.oneX);
check('there are drums to shoot', scenery.drums >= 20, `${scenery.drums}`);

// Rotor wash: hovering throws up dust.
await put(400, 260);
await sleep(1200);
const dust = await evaluate(`${battle}.effects.count`);
check('rotor wash throws up dust while hovering', dust > 8, `${dust} particles`);
await shot('2-hover-dust');

// Flying fast leaves a trail.
await down('ArrowRight');
await sleep(1500);
await shot('3-flying-dust');
await up('ArrowRight');

// The cannon fires the way the gunship last flew, and every round lands within range.
await put(700, 120);
await evaluate(`Object.assign(${battle}.craft, { aim: { x: 1, y: 0 } })`);
// The most rounds in flight at once, read every frame in the page (polling from here can miss a short overlap).
await evaluate(`(() => { const s = ${battle}; window.__most = 0; s.events.on('postupdate', () => (__most = Math.max(__most, s.rounds.length))); })()`);
await down('z');
const firing = await until(async () => { const n = await evaluate(`__most`); return n >= 2 && n; }, 4000).catch(() => 0);
await sleep(150);
await shot('4-firing');
await up('z');
check('holding fire sends rounds out', firing >= 2, `${firing} in flight`);
const landed = await until(async () => (await evaluate(`${battle}.rounds.length`)) === 0, 4000).then(() => true, () => false);
check('rounds come down (none fly forever)', landed);

// The mouse aims: hold the left button below-right of the gunship and the rounds go that way.
await put(700, 300);
await sleep(300);
// Canvas px = (game px - view corner) × 4, with the view under the 16 px top bar.
const target = await evaluate(`(() => { const v = ${battle}.view(); return { x: Math.round((760 - v.x) * 4), y: Math.round((340 - v.y + 16) * 4) }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x, y: target.y });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', buttons: 1, clickCount: 1 });
const aimed = await until(async () => { const r = await evaluate(`${battle}.rounds[0] ?? null`); return r && r; }, 3000).catch(() => null);
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', buttons: 0, clickCount: 1 });
check('the mouse aims the cannon', aimed && aimed.dx > 0.6 && aimed.dy > 0.3, aimed ? `direction ${aimed.dx.toFixed(2)}, ${aimed.dy.toFixed(2)}` : 'no round');

// A fuel dump: shoot one drum and it goes up, setting off its neighbours.
const dump = await evaluate(`(() => { const s = ${battle};
  const d = s.props.find((p) => p.kind === 'drum' && p.x > 400 && p.x < 1200 && s.props.filter((q) => q.kind === 'drum' && Math.hypot(q.x - p.x, q.y - p.y) < 8).length >= 3
    && !s.props.some((q) => q !== p && q.x < p.x && q.x > p.x - 60 && Math.abs(q.y - p.y) < 5));
  return d ? { x: d.x, y: d.y } : null; })()`);
check('found a fuel dump in the open', !!dump, JSON.stringify(dump));
if (dump) {
  await put(dump.x - 50, dump.y - 2);
  await evaluate(`Object.assign(${battle}.craft, { aim: { x: 1, y: 0 }, face: 1 })`);
  await sleep(500);
  const before = await evaluate(`${battle}.props.filter((p) => p.kind === 'drum').length`);
  await down('z');
  const blew = await until(async () => (await evaluate(`${battle}.props.filter((p) => p.kind === 'drum').length`)) < before, 8000).then(() => true, () => false);
  await up('z');
  await sleep(120);
  await shot('5-explosion');
  const burst = await evaluate(`${battle}.effects.count`);
  check('a shot drum explodes', blew, `${burst} particles`);
  await sleep(700);
  const after = await evaluate(`${battle}.props.filter((p) => p.kind === 'drum').length`);
  check('  and sets off the drums beside it', before - after >= 3, `${before - after} went up`);
  await shot('6-explosion-later');
  await sleep(2500);
  await shot('7-aftermath');
}

// Over water the wash is spray, and shots splash.
const pond = await evaluate(`${battle}.map.ponds[0]`);
await put(pond.x, pond.y - 2);
await sleep(1200);
await shot('8-over-water');
const capped = await evaluate(`${battle}.effects.count`);
check('particles stay under the cap', capped <= 1400, `${capped}`);

// A big shake on a blast, normally.
const shake = await evaluate(`(() => { const e = ${battle}.effects; e.explode(${pond.x + 40}, ${pond.y}, 1); return e.shakeT > 0; })()`);
check('a blast shakes the view', shake);
console.log(`fps while playing (headless, SwiftShader): ${await evaluate(`Math.round(__warlift.loop.actualFps)`)}`);

// Reduced motion: no shake, the clouds hold still.
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await evaluate(`${battle}.scene.restart()`);
await sleep(1000);
const still = await evaluate(`(() => { const s = ${battle}, e = s.effects; e.explode(s.craft.x + 30, s.craft.y, 1);
  const clouds = s.children.list.find((o) => o.type === 'TileSprite'); return { shakeT: e.shakeT, x: clouds.tilePositionX }; })()`);
await sleep(800);
const still2 = await evaluate(`(() => { const s = ${battle}; return { shake: s.effects.shake, x: s.children.list.find((o) => o.type === 'TileSprite').tilePositionX }; })()`);
check('reduced motion: blasts don\'t shake the view', still.shakeT === 0 && still2.shake.x === 0 && still2.shake.y === 0);
check('reduced motion: the clouds hold still', still.x === still2.x);
done();

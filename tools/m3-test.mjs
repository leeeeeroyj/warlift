// Milestone 3, full roster and orders: the GRAB wheel (slow time, picked by keys, controller and mouse drag), all four
// orders, the flow field round cover, cover stopping ground fire, warnings before SAM sites and tanks fire, tanks
// doing double damage to HQs, scout cars firing on the move, fuel, and a contact sheet of every unit on both sides.
// Usage: node tools/m3-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

// A stand-in controller: the game polls navigator.getGamepads() every frame, so the test can press its buttons.
const init = `
  window.__pad = { connected: false, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  const fake = {
    id: 'Test pad (STANDARD GAMEPAD)', index: 0, mapping: 'standard',
    get connected() { return __pad.connected; }, get timestamp() { return performance.now(); },
    get axes() { return __pad.axes; }, get buttons() { return __pad.buttons; },
  };
  navigator.getGamepads = () => (__pad.connected ? [fake, null, null, null] : [null, null, null, null]);
  window.__button = (i, on) => { __pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; };
`;

const [project = '.', out = 'm3-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5304, debugPort: 9504, width: 1664, height: 912, init });
const { send, evaluate, until, shot, down, up, tap, check, done } = t;
const B = `__warlift.scene.getScene('battle')`;
const W = `${B}.war`;
const clock = () => evaluate(`${W}.clock`);
const real = () => evaluate(`${B}.realClock`);
/** Waits `secs` of battle time (slowed by the wheel), or of full-speed time. Headless Chrome is slow: never the wall clock. */
const wait = async (secs) => { const end = (await clock()) + secs; await until(async () => (await clock()) >= end, 90000); };
const realWait = async (secs) => { const end = (await real()) + secs; await until(async () => (await real()) >= end, 30000); };
const frames = () => realWait(0.07);
const put = (x, y, extra = '') => evaluate(`Object.assign(${B}.craft, { x: ${x}, y: ${y}, vx: 0, vy: 0 ${extra} })`);
const craft = () => evaluate(`(() => { const c = ${B}.craft; return { x: c.x, y: c.y, vx: c.vx, carry: c.carry, armour: c.armour, down: c.down, fuel: c.fuel }; })()`);
const wheel = () => evaluate(`(() => { const w = ${B}.wheel; return { open: w.open, kind: w.kind, sel: w.sel, pressed: w.pressed }; })()`);
const spawn = (side, kind, x, y, order) => evaluate(`(() => { const u = ${W}.spawn(${side}, '${kind}', ${x}, ${y}, '${order}'); return u.id; })()`);
const unit = (id) => evaluate(`(() => { const u = ${W}.units.find((u) => u.id === ${id}); return u && { x: u.x, y: u.y, hp: u.hp, order: u.order, warn: u.warn, moving: u.moving, kind: u.kind }; })()`);
const mine = () => evaluate(`${W}.units.filter((u) => u.side === 0).map((u) => ({ id: u.id, kind: u.kind, order: u.order, x: u.x, y: u.y }))`);
const fresh = async () => {
  await evaluate(`${W}.clear(); ${B}.viperBenched = true; Object.assign(${B}.craft, { carry: null, armour: 5, safe: 0, flash: 0, fuel: 1 })`);
  await evaluate(`__ev.length = 0`);
};
const mouse = (type, x, y, button = 'right') =>
  send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : button === 'right' ? 2 : 1, clickCount: 1 });

await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`));
await sleep(500);
await shot('0-title');
await tap('Enter');
await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${B}.war`));
await sleep(600);
// Record every sound, and the war's warnings, shots and HQ hits with the battle time they happen at.
await evaluate(`(() => {
  const s = ${B}.sfx, play = s.play.bind(s); window.__sounds = new Set(); s.play = (n) => { __sounds.add(n); play(n); };
  window.__ev = [];
  const w = ${W}, on = w.on;
  const wrap = (k, rec) => { const f = on[k]; on[k] = (...a) => { __ev.push({ k, t: w.clock, ...rec(...a) }); f(...a); }; };
  wrap('unitWarn', (u, air) => ({ id: u.id, air }));
  wrap('fired', (s) => {
    const u = w.units.find((u) => Math.abs(u.x - s.x) < 0.01 && Math.abs(u.y - 4 - s.y) < 0.01);
    return { kind: s.kind, side: s.side, id: u?.id, moving: u?.moving };
  });
  wrap('hqHit', (hq, damage) => ({ side: hq.side, damage }));
  window.__opened = false;
  ${B}.events.on('postupdate', () => { if (${B}.wheel.open) __opened = true; });
})()`);
await fresh();

// --- The flow field: every outpost and both HQs can be reached from both HQs ---
const reach = await evaluate(`(() => {
  const w = ${W}, n = w.nav, goals = [...w.outposts, ...w.hqs.map((h) => h.pad)];
  return w.hqs.every((h) => goals.every((g) => n.reachable(h.pad, g)));
})()`);
check('the flow field reaches every outpost and both HQs from both HQs', reach);

// --- A unit walks round woods to a point on the far side ---
{
  const id = await spawn(0, 'infantry', 574, 186, 'hold');
  await evaluate(`Object.assign(${W}.units.find((u) => u.id === ${id}), { ax: 668, ay: 186 })`);
  const t0 = await clock();
  const arrived = await until(async () => { const u = await unit(id); return Math.hypot(u.x - 668, u.y - 186) < 3; }, 60000).then(() => true, () => false);
  const took = (await clock()) - t0;
  // Straight through would be 94 px (6 s at 16 px/s); round the edge of the woods is about 130 px.
  check('a squad walks round the woods to the far side', arrived && took < 13, `${took.toFixed(1)} s`);
}

// --- The wheel, from the keys: hold GRAB on your pad, time slows, point, let go ---
await fresh();
const pad = await evaluate(`${W}.hqs[0].pad`);
await put(pad.x, pad.y);
await evaluate(`${W}.credits[0] = 300`);
await frames();
await down('x');
await realWait(0.3);
let wh = await wheel();
check('holding GRAB on your pad opens the buy wheel', wh.open && wh.kind === 'buy', JSON.stringify(wh));
{
  const c0 = await clock(), r0 = await real(), x0 = (await craft()).x;
  await realWait(1.2);
  const ratio = ((await clock()) - c0) / ((await real()) - r0);
  check('  and time runs at a third of its speed', Math.abs(ratio - 1 / 3) < 0.03, `×${ratio.toFixed(3)}`);
  await down('ArrowRight');
  await frames();
  await up('ArrowRight');
  await frames();
  wh = await wheel();
  check('  pointing right with the keys picks the scout car', wh.sel === 1, `sel ${wh.sel}`);
  check('  and the gunship hovers while the wheel is open', Math.abs((await craft()).x - x0) < 0.5);
  await shot('1-buy-wheel');
  const before = await evaluate(`${W}.credits[0]`);
  await up('x');
  await frames();
  const spent = before - (await evaluate(`${W}.credits[0]`));
  check('  letting go buys it', (await craft()).carry === 'scout' && (spent === 20 || spent === 18), `carry ${(await craft()).carry}, spent ${spent}`);
  const c1 = await clock(), r1 = await real();
  await realWait(0.5);
  const after = ((await clock()) - c1) / ((await real()) - r1);
  check('  and time runs at full speed again', Math.abs(after - 1) < 0.05, `×${after.toFixed(3)}`);
}

// --- The order wheel: drop the scout car on HOLD ---
await put(600, 330);
await frames();
await down('x');
await realWait(0.3);
wh = await wheel();
check('holding GRAB with a load opens the order wheel', wh.open && wh.kind === 'order', JSON.stringify(wh));
await down('ArrowDown');
await frames();
await up('ArrowDown');
await frames();
await shot('2-order-wheel');
await up('x');
await frames();
{
  const u = (await mine()).find((u) => u.kind === 'scout');
  check('  pointing down drops it on HOLD', u?.order === 'hold', JSON.stringify(u));
  await wait(3);
  const v = await unit(u.id);
  check('  and HOLD keeps it where it was dropped', Math.hypot(v.x - u.x, v.y - u.y) < 3, `moved ${Math.hypot(v.x - u.x, v.y - u.y).toFixed(1)} px`);
}

// --- Letting go without pointing does nothing; a tap while flying doesn't pick an order ---
await fresh();
await put(pad.x, pad.y);
await evaluate(`${W}.credits[0] = 300`);
await frames();
await down('x');
await realWait(0.4);
await up('x');
await frames();
check('letting go of an open wheel without pointing buys nothing', (await craft()).carry === null && (await evaluate(`${W}.credits[0]`)) >= 300);
await evaluate(`${B}.craft.carry = 'infantry'`);
await put(600, 330);
await evaluate(`__opened = false`);
await down('ArrowRight');
await realWait(0.2);
await tap('x', 60);
await frames();
await up('ArrowRight');
{
  const u = (await mine())[0];
  check('a tap of GRAB while flying drops on the usual order, without the wheel', u?.order === 'take' && !(await evaluate('__opened')), JSON.stringify(u));
}

// --- Can't afford it: the wheel shows it and refuses ---
await fresh();
await put(pad.x, pad.y);
await evaluate(`${W}.credits[0] = 15; __sounds.delete('no')`);
await frames();
await down('x');
await realWait(0.3);
await down('ArrowDown');
await frames();
await up('ArrowDown');
await shot('3-buy-wheel-short');
await up('x');
await frames();
check('picking a tank with 15 credits buys nothing and says no', (await craft()).carry === null && (await evaluate(`__sounds.has('no')`)));

// --- The wheel from a controller: hold B, push the left stick ---
await fresh();
await evaluate(`__pad.connected = true; ${W}.credits[0] = 300`);
await put(pad.x, pad.y);
await realWait(0.2);
await evaluate(`__button(1, true)`);
await realWait(0.3);
wh = await wheel();
check('controller: holding B opens the wheel', wh.open && wh.kind === 'buy', JSON.stringify(wh));
await evaluate(`__pad.axes[1] = 1`);
await frames();
await evaluate(`__pad.axes[1] = 0; __button(1, false)`);
await frames();
check('  and the stick pushed down picks the tank', (await craft()).carry === 'tank', `${(await craft()).carry}`);
await put(600, 330);
await frames();
await evaluate(`__button(1, true)`);
await realWait(0.1);
// Pointing at once (no wait) opens the wheel too.
await evaluate(`__pad.axes[1] = -1`);
await frames();
wh = await wheel();
await evaluate(`__pad.axes[1] = 0; __button(1, false)`);
await frames();
{
  const u = (await mine()).find((u) => u.kind === 'tank');
  check('  pushing up at once drops it on PUSH', wh.open && u?.order === 'push', `${JSON.stringify(wh)} ${u?.order}`);
}
await evaluate(`__pad.connected = false`);

// --- The wheel from the mouse: hold the right button and drag ---
await fresh();
await evaluate(`${W}.credits[0] = 300`);
await put(pad.x, pad.y);
await frames();
await mouse('mouseMoved', 800, 400);
await mouse('mousePressed', 800, 400);
await frames();
await mouse('mouseMoved', 740, 404);
await frames();
wh = await wheel();
await mouse('mouseReleased', 740, 404);
await frames();
check('mouse: dragging left with the right button held picks the SAM site', wh.open && wh.sel === 3 && (await craft()).carry === 'sam', `${JSON.stringify(wh)} ${(await craft()).carry}`);

// --- Each order sends a unit to the right place ---
await fresh();
await put(300, 600);
await evaluate(`${W}.setOutpost(3, 1)`);
const o3 = await evaluate(`${W}.outposts[3]`);
{
  const id = await spawn(0, 'scout', 700, 330, 'push');
  const ok = await until(async () => { const u = await unit(id); return Math.hypot(u.x - (o3.x - 14), u.y - (o3.y + 6)) < 6; }, 60000).then(() => true, () => false);
  check('PUSH marches on the nearest enemy outpost', ok);
}
await fresh();
await put(300, 600);
{
  const id = await spawn(0, 'infantry', 700, 330, 'take');
  const ok = await until(async () => (await evaluate(`${W}.outposts[3].owner`)) === 0, 90000).then(() => true, () => false);
  await wait(0.3);
  check('TAKE walks to the nearest outpost that isn\'t yours and takes it', ok);
  check('  then digs in on HOLD', (await unit(id))?.order === 'hold');
}
await fresh();
await put(300, 600);
await evaluate(`${W}.setOutpost(3, 0)`);
{
  const id = await spawn(0, 'scout', 700, 330, 'patrol');
  await wait(4);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(await unit(id));
    await wait(0.5);
  }
  const near = seen.every((u) => Math.hypot(u.x - o3.x, u.y - o3.y) < 50);
  const span = Math.max(...seen.map((u) => u.x)) - Math.min(...seen.map((u) => u.x));
  check('PATROL circles your nearest outpost', near && span > 20, `span ${span.toFixed(0)} px`);
}

// --- Cover stops ground fire ---
await fresh();
await put(300, 600);
{
  const a = await spawn(0, 'infantry', 682, 410, 'hold'), b = await spawn(1, 'infantry', 718, 410, 'hold');
  await wait(3);
  const shots = await evaluate(`__ev.filter((e) => e.k === 'fired').length`);
  const hp = [(await unit(a)).hp, (await unit(b)).hp];
  check('two squads with rocks between them hold their fire', shots === 0 && hp[0] === 2 && hp[1] === 2, `${shots} shots`);
}
await fresh();
{
  await spawn(0, 'infantry', 682, 470, 'hold');
  await spawn(1, 'infantry', 718, 470, 'hold');
  await wait(3);
  const shots = await evaluate(`__ev.filter((e) => e.k === 'fired').length`);
  check('  in the open, the same two trade fire', shots > 0, `${shots} shots`);
}

// --- Scout cars fire on the move; rifle squads stop to fight ---
await fresh();
await put(300, 600);
await evaluate(`${W}.setOutpost(3, 1)`);
{
  // The targets are SAM sites, whose guns reach 24 px on the ground, so neither attacker is lost before it's seen.
  const sc = await spawn(0, 'scout', 700, 300, 'push');
  await spawn(1, 'sam', 760, 300, 'hold');
  const inf = await spawn(0, 'infantry', 700, 360, 'push');
  await spawn(1, 'sam', 745, 360, 'hold');
  await wait(4);
  const ev = await evaluate(`__ev.filter((e) => e.k === 'fired' && e.side === 0)`);
  const scout = ev.filter((e) => e.id === sc), squad = ev.filter((e) => e.id === inf);
  check('a scout car fires on the move', scout.length > 0 && scout.some((e) => e.moving), `${scout.length} shots, ${scout.filter((e) => e.moving).length} moving`);
  // `moving` is read before the frame's move, so the first shot (the frame it comes into range) can show the step before.
  check('  a rifle squad stops to fight', squad.length > 1 && squad.slice(1).every((e) => !e.moving), `${squad.length} shots`);
}

// --- SAM sites: a ring and a ! for 0.5 s before every missile, which hits a gunship that stays put ---
await fresh();
await put(700, 296);
{
  const sam = await spawn(1, 'sam', 700, 330, 'hold');
  await until(async () => ((await unit(sam))?.warn ?? 0) > 0.25, 60000);
  await shot('4-sam-warning');
  await until(() => evaluate(`__ev.some((e) => e.k === 'fired' && e.kind === 'missile')`), 60000);
  await wait(0.6);
  const ev = await evaluate(`__ev`);
  const fired = ev.filter((e) => e.k === 'fired' && e.kind === 'missile');
  const gaps = fired.map((f) => {
    const w = ev.filter((e) => e.k === 'unitWarn' && e.id === sam && e.air && e.t <= f.t).pop();
    return w ? f.t - w.t : -1;
  });
  check('a SAM site never fires at the gunship without 0.5 s of warning', fired.length > 0 && gaps.every((g) => g >= 0.49), gaps.map((g) => g.toFixed(2)).join(', '));
  check('  its missile hits a gunship that stays put', (await craft()).armour < 5, `armour ${(await craft()).armour}`);
  // Dodge: move off as soon as the next warning shows.
  const armour = (await craft()).armour;
  await until(async () => ((await unit(sam))?.warn ?? 0) > 0.3, 60000);
  await put(700, 230);
  await wait(1);
  check('  and misses one that moves off when the warning shows', (await craft()).armour === armour, `armour ${(await craft()).armour}`);
}

// --- Tanks flash before they fire, and do double damage to an HQ ---
await fresh();
{
  const hq = await evaluate(`${W}.hqs[1]`);
  await put(hq.x - 100, hq.y + 30);
  await wait(1.5);
  const tank = await spawn(0, 'tank', hq.x - 52, hq.y + 8, 'hold');
  // It flashes on and off, faster than a screenshot can catch: pause the war and show it lit, as reduced motion does.
  await until(async () => ((await unit(tank))?.warn ?? 0) > 0.1, 60000, 5);
  await evaluate(`${W}.__update = ${W}.update; ${W}.update = () => {}; ${B}.still = true`);
  await realWait(0.2);
  await shot('5-tank-flash');
  await evaluate(`${W}.update = ${W}.__update; ${B}.still = false`);
  await until(() => evaluate(`__ev.some((e) => e.k === 'hqHit' && e.side === 1)`), 60000);
  const ev = await evaluate(`__ev`);
  const hit = ev.find((e) => e.k === 'hqHit' && e.side === 1);
  const shell = ev.find((e) => e.k === 'fired' && e.kind === 'shell');
  const warn = ev.filter((e) => e.k === 'unitWarn' && e.id === tank && e.t <= shell.t).pop();
  check('a tank shows its warning 0.35 s before it fires', warn && shell.t - warn.t >= 0.34, `${warn ? (shell.t - warn.t).toFixed(2) : '?'} s`);
  check('  and its shell does double damage to an HQ', hit.damage === 6, `${hit.damage}`);
}

// --- Fuel ---
await fresh();
await put(600, 330, ', fuel: 1');
await frames();
{
  const f0 = (await craft()).fuel, t0 = await clock();
  await wait(3);
  const used = f0 - (await craft()).fuel, expect = ((await clock()) - t0) / 75;
  check('fuel burns away from your pads, 75 s to a tank', Math.abs(used - expect) < 0.004, `${used.toFixed(4)} vs ${expect.toFixed(4)}`);
}
await evaluate(`__sounds.delete('low')`);
await put(600, 330, ', fuel: 0.203');
await wait(0.6);
await shot('6-fuel-low');
check('  and the HUD warns when it\'s low', (await evaluate(`__sounds.has('low')`)) && (await evaluate(`__warlift.scene.getScene('hud').fuelLabel.text`)) === 'FUEL LOW');
await put(600, 330, ', fuel: 0');
await down('ArrowRight');
await wait(1.5);
const empty = await craft();
await up('ArrowRight');
check('empty, the gunship flies at 45% and doesn\'t crash', Math.abs(empty.vx - 112 * 0.45) < 3 && empty.armour === 5 && empty.down <= 0, `${empty.vx.toFixed(1)} px/s`);
check('  and the HUD says so', (await evaluate(`__warlift.scene.getScene('hud').fuelLabel.text`)) === 'FUEL EMPTY');
await evaluate(`__sounds.delete('refuel')`);
await put(pad.x, pad.y, ', fuel: 0.5');
{
  const t0 = await clock();
  await wait(1);
  const gained = (await craft()).fuel - 0.5, expect = Math.min(0.5, ((await clock()) - t0) * 0.4);
  check('fuel refills over your pad', Math.abs(gained - expect) < 0.03 && (await evaluate(`__sounds.has('refuel')`)), `+${gained.toFixed(3)}`);
}

// --- A contact sheet: every unit on both sides at both facings ---
await fresh();
await put(760, 306);
await wait(1.5);
await evaluate(`(() => {
  const w = ${W};
  w.__update = w.update;
  ['infantry', 'scout', 'sam', 'tank'].forEach((k, i) => {
    [[0, 260, 1], [0, 284, -1], [1, 336, 1], [1, 360, -1]].forEach(([side, y, face]) => {
      const u = w.spawn(side, k, 700 + i * 40, y);
      u.face = face;
    });
  });
  w.update = () => {};
})()`);
await realWait(0.3);
await shot('7-contact-sheet');
await evaluate(`document.querySelector('canvas').style.filter = 'grayscale(1)'`);
await realWait(0.1);
await shot('8-contact-sheet-grey');
await evaluate(`document.querySelector('canvas').style.filter = ''; ${W}.update = ${W}.__update`);

// --- Sound: every effect milestone 3 adds is wired up ---
const want = ['open', 'tick', 'tank', 'sam', 'samWarn', 'refuel', 'low'];
const heard = await evaluate(`[...__sounds]`);
const missing = want.filter((n) => !heard.includes(n));
check('every milestone 3 sound is played', missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : want.join(', '));

done();

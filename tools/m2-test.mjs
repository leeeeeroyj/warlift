// Milestone 2, first playable: buying, carrying, dropping and lifting; outposts taken and held; the cannon on units
// and the enemy HQ; crates, income and score; the HQ guns and the gunship going down; the enemy's waves; and a
// beginner, on taps alone, taking an outpost inside a minute.
// Usage: node tools/m2-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'm2-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5303, debugPort: 9503, width: 1664, height: 912 });
const { evaluate, until, shot, down, up, tap, check, done } = t;
const B = `__warlift.scene.getScene('battle')`;
const W = `${B}.war`;
const clock = () => evaluate(`${W}.clock`);
/** Waits `secs` of scene time (headless Chrome runs slowly, so never the wall clock). */
const wait = async (secs) => { const end = (await clock()) + secs; await until(async () => (await clock()) >= end, 60000); };
const put = (x, y, extra = '') => evaluate(`Object.assign(${B}.craft, { x: ${x}, y: ${y}, vx: 0, vy: 0 ${extra} })`);
const craft = () => evaluate(`(() => { const c = ${B}.craft; return { x: c.x, y: c.y, carry: c.carry, armour: c.armour, down: c.down, safe: c.safe }; })()`);
/** A tap of GRAB, which acts on release: wait for two frames after it so the release has been read. */
const grab = async () => {
  await tap('x', 60);
  const r = await evaluate(`${B}.realClock`);
  await until(async () => (await evaluate(`${B}.realClock`)) > r + 0.06, 5000);
};

await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`));
await sleep(500);
await tap('Enter');
await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${B}.war`));
await sleep(600);
// Record every sound the game asks for, whether or not headless Chrome lets audio run.
await evaluate(`(() => { const s = ${B}.sfx, play = s.play.bind(s); window.__sounds = new Set(); s.play = (n) => { __sounds.add(n); play(n); }; })()`);
// Hold the enemy's waves back until the test asks for one.
await evaluate(`${W}.nextWave = 1e9`);

// --- Beginner, taps only, against the clock (the first thing a new player does) ---
const start = await clock();
const before = await evaluate(`${W}.credits[0]`);
await grab();
const spent = before - (await evaluate(`${W}.credits[0]`));
// An income tick (+2) may land between the two reads.
check('a tap on your pad buys a rifle squad for 10 credits', (await craft()).carry === 'infantry' && (spent === 10 || spent === 8), `spent ${spent}`);
const flyTo = async (x, y, near = 4) => {
  const held = new Set();
  const set = async (k, on) => { if (on && !held.has(k)) { await down(k); held.add(k); } if (!on && held.has(k)) { await up(k); held.delete(k); } };
  await until(async () => {
    const c = await craft();
    const dx = x - c.x, dy = y - c.y;
    await set('ArrowRight', dx > near); await set('ArrowLeft', dx < -near); await set('ArrowDown', dy > near); await set('ArrowUp', dy < -near);
    return Math.abs(dx) <= near && Math.abs(dy) <= near;
  }, 60000, 30);
  for (const k of held) await up(k);
  await until(async () => { const v = await evaluate(`Math.hypot(${B}.craft.vx, ${B}.craft.vy)`); return v < 3; }, 5000).catch(() => {});
};
const [o0] = await evaluate(`${W}.outposts.map((o) => ({ x: o.x, y: o.y }))`);
await flyTo(o0.x, o0.y + 4);
await shot('1-carrying-to-outpost');
await grab();
const taken = await until(async () => (await evaluate(`${W}.outposts[0].owner`)) === 0, 60000).then(() => true, () => false);
const firstMinute = (await clock()) - start;
check('first minute: a beginner on taps takes an outpost inside 60 s', taken && firstMinute < 60, `${firstMinute.toFixed(1)} s of play`);
await shot('2-outpost-taken');
check('  and scores 300 for it', (await evaluate(`${W}.score`)) === 300, `${await evaluate(`${W}.score`)}`);

// --- Lift: the squad you put down comes back up, and goes down again on its usual order ---
const unit = await evaluate(`(() => { const u = ${W}.units.find((u) => u.side === 0); return { x: u.x, y: u.y, order: u.order }; })()`);
await put(unit.x, unit.y - 2);
await sleep(200);
await grab();
check('a tap over your own unit lifts it', (await craft()).carry === 'infantry' && (await evaluate(`${W}.units.filter((u) => u.side === 0).length`)) === 0, `it was on ${unit.order}`);
await put(600, 330);
await sleep(200);
await grab();
const dropped = await evaluate(`${W}.units.find((u) => u.side === 0)?.order`);
check('a lifted unit keeps no order: dropped again, it starts on TAKE', dropped === 'take', dropped);

// --- Capture timing, from the dev hooks ---
const captureTime = async (n) => {
  await evaluate(`${W}.clear()`);
  const o = await evaluate(`${W}.outposts[3]`);
  await evaluate(`(() => { for (let i = 0; i < ${n}; i++) ${W}.spawn(0, 'infantry', ${o.x} - 4 + i * 8, ${o.y} + 5, 'hold'); })()`);
  const t0 = await clock();
  await until(async () => (await evaluate(`${W}.outposts[3].owner`)) === 0, 30000);
  return (await clock()) - t0;
};
const one = await captureTime(1), two = await captureTime(2);
check('one squad takes a neutral outpost in 3 s', Math.abs(one - 3) < 0.25, `${one.toFixed(2)} s`);
check('two squads take it in 1.5 s', Math.abs(two - 1.5) < 0.2, `${two.toFixed(2)} s`);

await evaluate(`${W}.clear()`);
const o2 = await evaluate(`${W}.outposts[2]`);
await evaluate(`${W}.spawn(0, 'infantry', ${o2.x}, ${o2.y} + 5, 'hold'); ${W}.spawn(1, 'infantry', ${o2.x} + 26, ${o2.y} + 4, 'hold')`);
await wait(0.6);
check('an enemy within 30 px stops the flag', (await evaluate(`${W}.outposts[2].prog`)) === 0, `${await evaluate(`${W}.outposts[2].prog`)}`);

await evaluate(`${W}.clear()`);
await evaluate(`${W}.setOutpost(4, 1)`);
await evaluate(`${W}.spawn(0, 'infantry', ${await evaluate(`${W}.outposts[4].x`)}, ${await evaluate(`${W}.outposts[4].y`)} + 5, 'hold')`);
await until(async () => (await evaluate(`${W}.outposts[4].owner`)) === null, 10000).catch(() => {});
const drained = await evaluate(`${W}.outposts[4]`);
check('an enemy outpost drains to neutral first', drained.owner === null && drained.prog >= -0.05 && drained.prog < 0.5, JSON.stringify(drained));
await until(async () => (await evaluate(`${W}.outposts[4].owner`)) === 0, 10000).catch(() => {});
check('  then becomes yours', (await evaluate(`${W}.outposts[4].owner`)) === 0);

// --- Income: 2 a second for the HQ, 1 per outpost ---
await evaluate(`${W}.clear(); ${W}.setOutpost(0, 0); ${W}.setOutpost(1, 0); ${W}.setOutpost(6, 1)`);
const c0 = await evaluate(`${W}.credits[0]`);
await until(async () => (await evaluate(`${W}.credits[0]`)) !== c0, 5000);
const c1 = await evaluate(`${W}.credits[0]`);
check('income ticks 2 + outposts each second', c1 - c0 === 4, `+${c1 - c0} with 2 outposts`);
check('  and the HUD shows it', (await evaluate(`__warlift.scene.getScene('hud').income.text`)) === '+4/s');

// --- The cannon on an enemy squad: it goes down, drops a crate, and the crate pays out ---
await evaluate(`${W}.clear()`);
await put(700, 330, `, aim: { x: 1, y: 0 }, face: 1`);
await evaluate(`${W}.spawn(1, 'infantry', 770, 332, 'hold')`);
const score0 = await evaluate(`${W}.score`);
await down('z');
const killed = await until(async () => (await evaluate(`${W}.units.length`)) === 0, 15000).then(() => true, () => false);
await up('z');
await shot('3-squad-down');
check('the cannon finds and kills an enemy squad ahead', killed);
check('  for 50 points', (await evaluate(`${W}.score`)) - score0 === 50);
const crate = await evaluate(`${W}.crates[0] ?? null`);
check('  and it drops a crate worth 5', crate?.value === 5);
const cr0 = await evaluate(`${W}.credits[0]`);
await put(crate.x, crate.y);
await until(async () => (await evaluate(`${W}.crates.length`)) === 0, 5000).catch(() => {});
const cr1 = await evaluate(`${W}.credits[0]`);
check('flying over a crate takes it', cr1 - cr0 >= 5 && cr1 - cr0 <= 9, `+${cr1 - cr0} (crate and maybe a second of income)`);

// --- The enemy HQ: its gun warns, then fires; your cannon chips its hit points ---
await evaluate(`${W}.clear()`);
const hq = await evaluate(`${W}.hqs[1]`);
await put(hq.x - 60, hq.y + 2, `, aim: { x: 1, y: 0 }, face: 1`);
const warned = await until(() => evaluate(`${W}.hqs[1].warn > 0`), 10000).then(() => true, () => false);
await shot('4-hq-gun-warns');
check('the enemy HQ gun shows its light before it fires', warned);
const hp0 = await evaluate(`${W}.hqs[1].hp`), sc0 = await evaluate(`${W}.score`);
await down('z');
await wait(1.2);
await up('z');
const hp1 = await evaluate(`${W}.hqs[1].hp`), sc1 = await evaluate(`${W}.score`);
check('your cannon damages the enemy HQ, 10 points a hit', hp1 < hp0 && sc1 - sc0 === (hp0 - hp1) * 10, `${hp0} → ${hp1}, +${sc1 - sc0}`);
const hit = await until(async () => (await craft()).armour < 5, 15000).then(() => true, () => false);
check('the HQ gun hits the gunship', hit, `armour ${(await craft()).armour}`);

// --- Going down: the load is lost, and the gunship is back over the helipad ---
await evaluate(`Object.assign(${B}.craft, { armour: 1, carry: 'infantry' })`);
const fell = await until(async () => (await craft()).down > 0, 15000).then(() => true, () => false);
await sleep(150);
await shot('5-gunship-down');
const lost = await craft();
check('at no armour the gunship goes down and loses its load', fell && lost.carry === null);
await until(async () => (await craft()).down <= 0, 20000);
const back = await craft();
const pad = await evaluate(`${W}.hqs[0].pad`);
check('  and is back over the helipad, mended, a moment later', back.x === pad.x && back.y === pad.y && back.armour === 5 && back.safe > 0, JSON.stringify(back));

// --- Repairs over your pad ---
await evaluate(`${B}.craft.armour = 3`);
await wait(1.7);
check('over your pad it mends a hit every 1.5 s', (await craft()).armour === 4, `armour ${(await craft()).armour}`);

// --- Not enough credits ---
await evaluate(`${W}.credits[0] = 4`);
await grab();
check('with too few credits it buys nothing', (await craft()).carry === null && (await evaluate(`${W}.credits[0]`)) >= 4);

// --- The enemy's wave walks out to take outposts ---
await evaluate(`${W}.clear(); ${W}.nextWave = ${W}.clock`);
await wait(0.2);
const wave = await evaluate(`${W}.units.filter((u) => u.side === 1 && u.kind === 'infantry').map((u) => u.order)`);
check('an enemy wave\'s rifle squads walk out on TAKE', wave.length === 2 && wave.every((o) => o === 'take'), JSON.stringify(wave));
const x0 = await evaluate(`${W}.units.filter((u) => u.side === 1)[0].x`);
await wait(2);
check('  toward the outposts', (await evaluate(`${W}.units.filter((u) => u.side === 1)[0].x`)) < x0 - 20);
await evaluate(`Object.assign(${B}.craft, { x: 1290, y: 260 })`);
await wait(1.5);
await shot('6-enemy-wave');

// --- Sound: every effect milestone 2 promises is wired up ---
const sounds = await evaluate(`[...__sounds]`);
const need = ['cannon', 'winch', 'buy', 'drop', 'capture', 'kill', 'hit', 'boom', 'coin', 'no'];
check('every milestone 2 sound is played somewhere', need.every((n) => sounds.includes(n)), `missing: ${need.filter((n) => !sounds.includes(n)).join(', ') || 'none'}`);
await tap('m');
await sleep(300);
const muted = await evaluate(`localStorage.getItem('warlift-muted') === '1'`);
await tap('m');
await sleep(300);
check('M mutes, M again unmutes, and the setting is kept', muted && (await evaluate(`localStorage.getItem('warlift-muted') === '0'`)));
check('music is scheduled', await evaluate(`!!${B}.music.timer`));
console.log(`fps while playing (headless, SwiftShader): ${await evaluate(`Math.round(__warlift.loop.actualFps)`)}`);
done();

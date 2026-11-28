// Milestone 4, structure: the Viper buys, carries, drops, collects crates and fights by your rules and never spends
// credits it doesn't have; it takes an outpost in every operation; the four operations; the ceasefire (outposts, then
// HQ strength, then overtime); winning and losing, the debrief and its bonuses, NEXT OPERATION, CONTINUE and RETRY.
// Usage: node tools/m4-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'm4-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5306, debugPort: 9506, width: 1664, height: 912 });
const { evaluate, until, shot, tap, down, up, check, done } = t;
const B = `__warlift.scene.getScene('battle')`;
const H = `__warlift.scene.getScene('hud')`;
const W = `${B}.war`;
const clock = () => evaluate(`${W}.clock`);
const wait = async (secs) => { const end = (await clock()) + secs; await until(async () => (await clock()) >= end, 120000); };
/** Waits full-speed play time, which keeps running after an operation is decided (the battle clock stops). */
const realWait = async (secs) => { const end = (await evaluate(`${B}.realClock`)) + secs; await until(async () => (await evaluate(`${B}.realClock`)) >= end, 60000); };
const NAMES = ['THE VALLEY', 'DUST BOWL', 'FROSTLINE', 'IRON GATE'];
/** Restarts the battle at operation `n` (keeping the run's score) and waits for it to be ready. */
const goTo = async (n) => {
  await evaluate(`${B}.skipOperation(${n})`);
  await until(() => evaluate(`${B}.operation === ${n} && !!${B}.war && ${W}.clock < 2 && !${B}.over && __warlift.scene.isActive('hud')`), 20000);
  await sleep(300);
};
/** Waits for the end panel to take input. */
const panel = async () => {
  await until(() => evaluate(`!!${B}.over && ${B}.over.t >= 3.05`), 20000);
  return evaluate(`${B}.panel()`);
};

await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`));
await evaluate(`localStorage.clear()`);
await sleep(400);
await tap('Enter');
await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${W}`));
await sleep(500);

// Record every sound, every Viper buy and drop (with the rules that apply), and captures by side.
const instrument = `(() => {
  const b = ${B}, s = b.sfx;
  // On the class, so the fresh Sfx each restart makes is recorded too.
  const proto = Object.getPrototypeOf(s);
  if (!proto.__wrapped) { const play = proto.play; proto.play = function (n) { (window.__sounds ??= new Set()).add(n); return play.call(this, n); }; proto.__wrapped = true; }
  window.__viper ??= { buys: [], drops: [], negative: false };
  const buy = Object.getPrototypeOf(b).buy, drop = Object.getPrototypeOf(b).drop;
  b.buy = function (c, kind) {
    const before = this.war.credits[c.side], onPad = !!this.war.padAt(c.side, c.x, c.y), carrying = !!c.carry;
    buy.call(this, c, kind);
    if (c.side === 1) __viper.buys.push({ kind, before, after: this.war.credits[c.side], onPad, carrying, bought: c.carry === kind && !carrying });
  };
  b.drop = function (c, order) {
    const kind = c.carry, n = this.war.units.length;
    drop.call(this, c, order);
    if (c.side === 1 && kind) __viper.drops.push({ kind, order, x: c.x, y: c.y, spawned: this.war.units.length === n + 1 });
  };
  window.__captures = [0, 0];
  const on = b.war.on, captured = on.captured;
  on.captured = (o, side, deep) => { __captures[side]++; captured(o, side, deep); };
  b.events.on('postupdate', () => { if (b.war.credits[1] < 0) __viper.negative = true; });
})()`;
await evaluate(instrument);

// --- Operation 1 opens on The Valley with the ceasefire clock running ---
check('operation 1 is The Valley', (await evaluate(`${B}.operation === 0 && ${B}.map.name`)) === 'THE VALLEY');
check('  the HUD names the operation and runs the ceasefire clock from 6:00',
  await evaluate(`${H}.children.list.some((o) => o.text === 'OPERATION 1 OF 4') && /^[56]:[0-5][0-9]$/.test(${H}.ceasefire.text)`), await evaluate(`${H}.ceasefire.text`));

// --- The Viper, in real time: it buys on its pad with its own credits, carries, and drops ---
await until(() => evaluate(`__viper.drops.length >= 2`), 120000).catch(() => {});
const v = await evaluate(`__viper`);
check('the Viper buys units on its pads', v.buys.some((b) => b.bought) && v.buys.filter((b) => b.bought).every((b) => b.onPad), JSON.stringify(v.buys.slice(0, 3)));
check('  paying their cost from the enemy\'s credits', v.buys.filter((b) => b.bought).every((b) => b.before - b.after === { infantry: 10, scout: 20, sam: 25, tank: 40 }[b.kind]));
check('  and never buying what it can\'t afford', v.buys.every((b) => b.bought === (b.before >= { infantry: 10, scout: 20, sam: 25, tank: 40 }[b.kind] && !b.carrying)) && !v.negative);
check('the Viper carries its units out and drops them with orders', v.drops.length >= 2 && v.drops.every((d) => d.spawned && d.order), JSON.stringify(v.drops.slice(0, 3)));
await evaluate(`Object.assign(${B}.craft, { x: ${B}.viper.x - 60, y: ${B}.viper.y + 10, vx: 0, vy: 0 })`);
await sleep(700);
await shot('1-viper');

// --- It burns fuel away from its pads, like yours ---
{
  await evaluate(`Object.assign(${B}.viper, { x: 800, y: 320, vx: 0, vy: 0, fuel: 1, carry: null }); ${B}.commander.think = 3`);
  const f0 = await evaluate(`${B}.viper.fuel`);
  await wait(1.5);
  const f1 = await evaluate(`${B}.viper.fuel`);
  check('the Viper burns fuel away from its pads', f1 < f0 && Math.abs((f0 - f1) * 75 - 1.5) < 0.4, `${f0} -> ${f1}`);
}

// --- It detours for a crate and takes it, by the same rule as yours ---
{
  await evaluate(`${W}.clear(); ${B}.commander.think = 0; Object.assign(${B}.viper, { x: 800, y: 320, vx: 0, vy: 0, carry: null, fuel: 1, armour: 8 }); Object.assign(${B}.craft, { x: 690, y: 300, vx: 0, vy: 0, safe: 99 })`);
  await evaluate(`${W}.crates.push({ x: 760, y: 340, value: 12, t: 12 })`);
  const c0 = await evaluate(`${W}.credits[1]`), n0 = await evaluate(`${B}.stats.crates[1]`);
  const took = await until(() => evaluate(`${B}.stats.crates[1] > ${n0}`), 30000).then(() => true, () => false);
  check('the Viper detours for a crate and takes it', took);
  check('  and the crate\'s credits go to the enemy', (await evaluate(`${W}.credits[1]`)) - c0 >= 12);
  check('  and it made the "Viper took it" sound', await evaluate(`__sounds.has('snatch')`));
  await evaluate(`${B}.craft.safe = 0`);
}

// --- It duels your gunship, and you can shoot it down: 500, or 1,000 while it carries ---
{
  // Clear scenery out of the line of fire (the centre outpost's tower stands between them), for this check only.
  await evaluate(`${B}.__props = ${B}.props; ${B}.props = []`);
  await evaluate(`${W}.clear(); Object.assign(${B}.viper, { x: 820, y: 320, vx: 0, vy: 0, carry: null, armour: 8, safe: 0, down: 0 }); ${B}.commander.think = 99;
    Object.assign(${B}.craft, { x: 760, y: 320, vx: 0, vy: 0, armour: 5, safe: 0, down: 0, face: 1, aim: { x: 1, y: 0 } })`);
  const hit = await until(() => evaluate(`${B}.craft.armour < 5 || ${B}.rounds.some((r) => r.side === 1)`), 15000).then(() => true, () => false);
  check('the Viper fires on your gunship when it\'s close', hit);
  await evaluate(`Object.assign(${B}.craft, { armour: 5, safe: 99 }); Object.assign(${B}.viper, { armour: 2, carry: null }); ${B}.rounds = []`);
  const s0 = await evaluate(`${W}.score`);
  await down('z');
  await until(() => evaluate(`${B}.viper.down > 0`), 15000).catch(() => {});
  await up('z');
  check('your cannon shoots the Viper down (500)', (await evaluate(`${B}.viper.down > 0`)) && (await evaluate(`${W}.score`)) - s0 === 500, `+${(await evaluate(`${W}.score`)) - s0}`);
  check('  and it\'s out for 5 s', Math.abs((await evaluate(`${B}.viper.down`)) - 5) < 0.6);
  await until(() => evaluate(`${B}.viper.down <= 0`), 30000);
  check('  then back over its helipad with full armour', await evaluate(`(() => { const v = ${B}.viper, p = ${W}.hqs[1].pad; return v.x === p.x && v.y === p.y && v.armour === 8 && v.safe > 0; })()`));
  await evaluate(`Object.assign(${B}.viper, { x: 820, y: 320, vx: 0, vy: 0, armour: 2, safe: 0, carry: 'tank' }); ${B}.rounds = []`);
  const s1 = await evaluate(`${W}.score`);
  await down('z');
  await until(() => evaluate(`${B}.viper.down > 0`), 15000).catch(() => {});
  await up('z');
  await sleep(250);
  await shot('2-viper-down-carrying');
  check('  shot down while carrying: 1,000, and the load is lost', (await evaluate(`${W}.score`)) - s1 === 1000 && (await evaluate(`${B}.viper.carry`)) === null, `+${(await evaluate(`${W}.score`)) - s1}`);
  await evaluate(`${B}.craft.safe = 0; ${B}.commander.think = 0; ${B}.props = ${B}.__props`);
}

// --- Every operation: the right map, and the Viper takes an outpost (simulated against the planner) ---
for (let n = 0; n < 4; n++) {
  await goTo(n);
  await evaluate(instrument);
  check(`operation ${n + 1} is ${NAMES[n]}`, (await evaluate(`${B}.map.name`)) === NAMES[n]
    && await evaluate(`${H}.children.list.some((o) => o.text === 'OPERATION ${n + 1} OF 4')`));
  await sleep(600);
  await shot(`3-operation-${n + 1}`);
  const r = JSON.parse(await evaluate(`JSON.stringify(${B}.simulate())`));
  const caps = await evaluate(`__captures`);
  check(`  the Viper takes an outpost and collects crates in ${NAMES[n]}`, caps[1] > 0 && r.crates[1] > 0, `captures ${caps}, crates ${r.crates}, ${r.won ? 'won' : 'lost'} by ${r.why}`);
  check('  never spending credits it doesn\'t have', !(await evaluate(`__viper.negative`)) && (await evaluate(`__viper.buys.filter((b) => b.bought).every((b) => b.before >= { infantry: 10, scout: 20, sam: 25, tank: 40 }[b.kind] && b.onPad)`)));
}

// --- The ceasefire: the warning at 0:30, then more outposts win ---
await goTo(0);
await evaluate(`${B}.viperBenched = true; ${W}.clear(); ${B}.setCeasefire(31)`);
await wait(1.3);
check('the ceasefire warning sounds 30 s out', await evaluate(`__sounds.has('ceasefire')`));
await evaluate(`[0, 1, 2].forEach((i) => ${W}.setOutpost(i, 0)); [5, 6].forEach((i) => ${W}.setOutpost(i, 1)); ${B}.setCeasefire(0.3)`);
await realWait(0.6);
check('at the ceasefire, more outposts wins', await evaluate(`${B}.over && ${B}.over.won && ${B}.over.why === 'ceasefire'`));
{
  const p = await panel();
  check('  and the debrief says so', p.title === 'OPERATION 1 WON' && p.lines[0][0].startsWith('CEASEFIRE: 3 OUTPOSTS TO 2'), JSON.stringify(p.lines[0]));
}
await goTo(0);
await evaluate(`${B}.viperBenched = true; ${W}.clear(); ${W}.setOutpost(0, 0); ${W}.setOutpost(6, 1); ${W}.hqs[0].hp = 80; ${B}.setCeasefire(0.3)`);
await realWait(0.6);
check('outposts level: the stronger HQ wins (theirs, here)', await evaluate(`${B}.over && !${B}.over.won && ${B}.over.why === 'ceasefire'`));
await goTo(0);
await evaluate(`${B}.viperBenched = true; ${W}.clear(); ${W}.setOutpost(0, 0); ${W}.setOutpost(6, 1); ${B}.setCeasefire(0.3)`);
await realWait(0.8);
check('outposts and HQs level: overtime, not a result', await evaluate(`!${B}.over && ${B}.overtime && ${H}.ceasefireLabel.text === 'OVERTIME'`));
await shot('4-overtime');
await evaluate(`${W}.setOutpost(1, 0)`);
await realWait(0.2);
check('  and the next gain decides it', await evaluate(`${B}.over && ${B}.over.won`));

// --- Winning by the HQ: the bonuses, NEXT OPERATION carries the score ---
await goTo(0);
await evaluate(`${B}.viperBenched = true; ${W}.clear(); [0, 1, 3].forEach((i) => ${W}.setOutpost(i, 0)); ${W}.score = 1000; ${B}.setCeasefire(200)`);
await evaluate(`${W}.damageHq(${W}.hqs[1], 100, 0)`);
{
  const score = await evaluate(`${W}.score`);
  // Hitting the HQ for its last 100 hp scores 1,000 as well.
  const expected = 1000 + 1000 + 5000 + 3 * 1000 + Math.ceil(await evaluate(`${B}.ceasefireLeft()`)) * 5;
  check('destroying the enemy HQ wins: +5,000, +1,000 an outpost held, +5 a second left', score === expected, `${score} vs ${expected}`);
  const p = await panel();
  await shot('5-debrief-won');
  check('  the debrief lists the bonuses and offers NEXT OPERATION or TITLE', p.title === 'OPERATION 1 WON' && p.lines[0][0] === 'ENEMY HQ DESTROYED'
    && p.lines.some(([k, v]) => k.startsWith('OUTPOSTS HELD  3') && v === '+3000') && p.options.join() === 'NEXT OPERATION,TITLE', JSON.stringify(p));
  await tap('Enter');
  await until(() => evaluate(`${B}.operation === 1 && !!${B}.war && !${B}.over`), 20000);
  check('NEXT OPERATION goes on to Dust Bowl with the score carried', (await evaluate(`${W}.score`)) === score && (await evaluate(`${B}.score0`)) === score);
}

// --- Losing: CONTINUE replays the operation from its starting score, and the run can't set a high score ---
{
  await sleep(300);
  await evaluate(`${B}.viperBenched = true; ${W}.score += 2500`);
  const start = await evaluate(`${B}.score0`);
  await evaluate(`__sounds.delete('defeat'); ${W}.damageHq(${W}.hqs[0], 100, 1)`);
  const p = await panel();
  await shot('6-debrief-lost');
  check('your HQ falling loses: CONTINUE, RETRY or TITLE', p.title === 'OPERATION 2 LOST' && p.lines[0][0] === 'YOUR HQ HAS FALLEN' && p.options.join() === 'CONTINUE,RETRY FROM OPERATION 1,TITLE', JSON.stringify(p));
  check('  and the defeat stinger plays', await evaluate(`__sounds.has('defeat')`));
  await tap('Enter');
  await until(() => evaluate(`${B}.operation === 1 && !!${B}.war && !${B}.over`), 20000);
  await evaluate(instrument);
  check('CONTINUE replays operation 2 from the score it started with', (await evaluate(`${W}.score`)) === start && await evaluate(`${B}.continued`));
  const hi = await evaluate(`localStorage.getItem('warlift-hi')`);
  await evaluate(`${B}.viperBenched = true; ${W}.score = 999999; ${W}.damageHq(${W}.hqs[0], 100, 1)`);
  const p2 = await panel();
  check('  a continued run never sets a high score', (await evaluate(`localStorage.getItem('warlift-hi')`)) === hi && /CAN'T SET A HIGH SCORE/.test(p2.note), `${hi} / ${p2.note}`);
  await tap('ArrowDown');
  await sleep(150);
  check('  the arrows move the choice', (await evaluate(`${B}.over.sel`)) === 1 && await evaluate(`__sounds.has('step')`));
  await tap('Enter');
  await until(() => evaluate(`${B}.operation === 0 && !!${B}.war && !${B}.over`), 20000);
  check('RETRY starts the run again at operation 1 with no score', (await evaluate(`${W}.score`)) === 0 && !(await evaluate(`${B}.continued`)));
}

// --- The last operation: CAMPAIGN COMPLETE ---
await goTo(3);
await evaluate(`${B}.viperBenched = true; __sounds.delete('win'); ${W}.damageHq(${W}.hqs[1], 100, 0)`);
{
  const p = await panel();
  await shot('7-campaign-complete');
  check('winning Iron Gate completes the campaign: RETRY or TITLE', p.title === 'CAMPAIGN COMPLETE' && p.options.join() === 'RETRY FROM OPERATION 1,TITLE', JSON.stringify(p.options));
  check('  with the victory stinger', await evaluate(`__sounds.has('win')`));
  await tap('ArrowDown');
  await sleep(150);
  await tap('Enter');
  await until(() => evaluate(`__warlift.scene.isActive('title') && !__warlift.scene.isActive('hud')`), 10000).then(() => check('TITLE goes back to the title', true), () => check('TITLE goes back to the title', false));
}
const need = ['win', 'defeat', 'ceasefire', 'confirm', 'step', 'snatch'];
const sounds = await evaluate(`[...__sounds]`);
check('every milestone 4 sound so far is played somewhere', need.every((n) => sounds.includes(n)), `missing: ${need.filter((n) => !sounds.includes(n)).join(', ') || 'none'}`);
done();

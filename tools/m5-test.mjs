// Milestone 5, HUD, music and feedback: every sound is played somewhere; the title theme and each operation's music
// play, their layers change only on bar lines, the alarm joins while your HQ is under attack, the music holds on pause
// and stops when an operation is decided; mute survives a reload; the HUD's speaker and II work; edge chevrons point
// at the Viper and at whatever attacks your HQ; and reduced motion has no shake, flash or blinking.
// Usage: node tools/m5-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'm5-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5309, debugPort: 9509, width: 1664, height: 912 });
const { send, evaluate, until, shot, tap, down, up, click, check, done } = t;
const B = `__warlift.scene.getScene('battle')`;
const H = `__warlift.scene.getScene('hud')`;
const T = `__warlift.scene.getScene('title')`;
const W = `${B}.war`;
const clock = () => evaluate(`${W}.clock`);
const wait = async (secs) => { const end = (await clock()) + secs; await until(async () => (await clock()) >= end, 120000); };
const realWait = async (secs) => { const end = (await evaluate(`${B}.realClock`)) + secs; await until(async () => (await evaluate(`${B}.realClock`)) >= end, 60000); };
/** Clicks a point in a scene's own units (`k` units per canvas-fitted width). */
const clickAt = async (x, y, units) => {
  const r = await evaluate(`(() => { const b = __warlift.canvas.getBoundingClientRect(); return { x: b.left, y: b.top, k: b.width / ${units} }; })()`);
  await click(r.x + x * r.k, r.y + y * r.k);
};
const muted = () => evaluate(`import('/src/synth.ts').then((m) => m.isMuted())`);
const toTitle = () => until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`), 30000);
const startBattle = async () => {
  await tap('Enter');
  await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${W} && __warlift.scene.isActive('hud')`), 10000);
  await sleep(400);
};

// Every sound name played, from any scene: recorded on the class, so each fresh Sfx is covered.
const instrument = `import('/src/sfx.ts').then((m) => {
  const proto = m.Sfx.prototype;
  if (!proto.__wrapped) { const play = proto.play; proto.play = function (n) { (window.__sounds ??= new Set()).add(n); return play.call(this, n); }; proto.__wrapped = true; }
  window.__sounds ??= new Set();
  return m.SFX_NAMES;
})`;

await toTitle();
await evaluate(`localStorage.clear()`);
const NAMES = await evaluate(instrument);
await sleep(300);

// --- The title theme and mute ---
// A modifier key alone isn't a user gesture to the browser; a letter is.
await tap('j');
await until(() => evaluate(`__warlift.sound.context.state === 'running'`), 5000).catch(() => {});
check('audio starts after the first key press', await evaluate(`__warlift.sound.context.state === 'running'`));
const p0 = await evaluate(`${T}.music.position`);
await sleep(1200);
check('the title theme plays', (await evaluate(`${T}.music.position`)) > p0 && (await evaluate(`${T}.music.full`)));
await tap('m');
await sleep(150);
check('M mutes, and the setting is stored', (await muted()) && (await evaluate(`localStorage.getItem('warlift-muted')`)) === '1');
// Mark the old page, so the wait below can't be answered by it before the reload starts.
await evaluate(`window.__old = 1`);
await send('Page.reload', {});
await until(() => evaluate(`!window.__old && !!window.__warlift && __warlift.scene.isActive('title')`), 30000);
await evaluate(instrument);
await sleep(500);
check('mute survives a reload', await muted());
await shot('1-title-muted');
await clickAt(416 - 14, 12, 416);
await sleep(200);
check('the title\'s speaker unmutes', !(await muted()) && (await evaluate(`localStorage.getItem('warlift-muted')`)) === '0');

// --- Battle music, the HUD's speaker and II ---
await startBattle();
check('the title theme stops when the battle starts', !(await evaluate(`${T}.music.playing`)));
const st = () => evaluate(`${B}.musicState()`);
let m0 = await st();
await sleep(1200);
let m1 = await st();
check('the battle music plays', m1.playing && m1.position > m0.position);
await clickAt(766, 16, 832);
await sleep(150);
check('the HUD speaker mutes', await muted());
await shot('2-hud-muted');
await clickAt(766, 16, 832);
await sleep(150);
check('  and unmutes', !(await muted()));
await clickAt(810, 16, 832);
await sleep(150);
check('II pauses', await evaluate(`${B}.paused`));
m0 = await st();
await sleep(800);
m1 = await st();
check('the music holds while paused', !m1.playing && m1.position === m0.position);
await shot('3-paused-buttons');
await tap('ArrowDown');
await sleep(120);
await tap('ArrowUp');
await sleep(120);
await clickAt(810, 16, 832);
await sleep(300);
m1 = await st();
check('II resumes, and the music picks up where it stopped', !(await evaluate(`${B}.paused`)) && m1.playing && m1.position >= m0.position);

// --- The layers follow the fight, on bar lines ---
// A quiet field, then enemy units round your gunship and a firefight: stabs, then the lead.
await evaluate(`${W}.clear(); ${B}.viperBenched = true; Object.assign(${B}.craft, { x: 600, y: 320, vx: 0, vy: 0, safe: 99, armour: 5 })`);
await wait(3);
check('a quiet field plays only drums and bass', !(await st()).layers.stabs && !(await st()).layers.lead);
// Tough enough to outlast the firefight, so the test measures the music, not the kill.
await evaluate(`${W}.spawn(1, 'tank', 690, 330, 'hold').hp = 999; ${W}.spawn(1, 'tank', 694, 300, 'hold').hp = 999`);
await until(async () => (await st()).layers.stabs, 15000).catch(() => {});
check('the enemy near your gunship brings in the stabs', (await st()).layers.stabs);
await down('z');
await until(async () => (await st()).layers.lead, 15000).catch(() => {});
await up('z');
check('a firefight brings in the lead', (await st()).layers.lead);
await evaluate(`${W}.clear()`);
await until(async () => !(await st()).layers.stabs, 20000).catch(() => {});
check('and they leave when the field is quiet again', !(await st()).layers.stabs && !(await st()).layers.lead);
const changes = (await st()).changes;
check('every layer change falls on a bar line', changes.length >= 4 && changes.every((c) => c.step % 8 === 0), JSON.stringify(changes.slice(-6)));

// --- Your HQ's alarm: the sound, the layer, the HUD and an edge chevron ---
await evaluate(`Object.assign(${B}.craft, { x: 900, y: 320 })`);
await wait(1);
// Outside the HQ gun's reach (74) but inside the alarm's (90), and tough, so it stays.
await evaluate(`${W}.spawn(1, 'tank', ${W}.hqs[0].x + 82, ${W}.hqs[0].y + 10, 'hold').hp = 999`);
await until(() => evaluate(`${B}.alarm > 0`), 10000);
await sleep(250);
check('an enemy near your HQ sounds the alarm', await evaluate(`__sounds.has('alarm')`));
check('  the HUD says so', /!/.test(await evaluate(`${H}.hqLabel.text`)));
check('  and a chevron points at the attacker', await evaluate(`${B}.threats().some((t) => t.kind === 'hq')`));
await until(async () => (await st()).layers.alarm, 10000).catch(() => {});
check('  and the music\'s alarm joins on a bar line', (await st()).layers.alarm && (await st()).changes.filter((c) => c.layer === 'alarm').every((c) => c.step % 8 === 0));
await sleep(300);
await shot('4-alarm-chevron');
await evaluate(`${W}.clear()`);

// --- The Viper's chevron ---
await evaluate(`${B}.viperBenched = false; Object.assign(${B}.viper, { x: 1450, y: 200, down: 0 }); ${B}.commander.think = 99`);
await sleep(300);
check('a chevron points at the Viper when it\'s out of sight', await evaluate(`${B}.threats().some((t) => t.kind === 'viper')`));
await shot('5-viper-chevron');
await evaluate(`${B}.commander.think = 0`);

// --- A firefight on screen, mid-burst: every warning and shot ---
await evaluate(`(() => {
  const w = ${W}; w.clear();
  Object.assign(${B}.craft, { x: 760, y: 330, vx: 0, vy: 0, safe: 0, armour: 5 });
  Object.assign(${B}.viper, { x: 860, y: 280, down: 0, armour: 8 });
  w.spawn(0, 'infantry', 750, 362, 'hold'); w.spawn(0, 'scout', 740, 380, 'hold'); w.spawn(0, 'tank', 700, 340, 'hold'); w.spawn(0, 'sam', 720, 300, 'hold');
  w.spawn(1, 'infantry', 772, 362, 'hold'); w.spawn(1, 'scout', 790, 384, 'hold'); w.spawn(1, 'tank', 830, 350, 'hold'); w.spawn(1, 'sam', 800, 310, 'hold');
})()`);
await down('z');
await wait(2.2);
await shot('6-mid-burst');
await wait(3);
await up('z');
await evaluate(`${B}.craft.safe = 99`);

// --- The autopilot plays a while in real time, for the rest of the sounds ---
await evaluate(`${W}.clear(); ${B}.autopilot(true); ${W}.credits[0] = 200`);
const want = new Set(['rifle', 'gun', 'tank', 'sam', 'samWarn', 'warn', 'kill', 'blast', 'hit', 'cannon', 'buy', 'drop', 'capture', 'coin', 'refuel']);
await until(async () => {
  const have = new Set(await evaluate(`[...__sounds]`));
  return [...want].every((n) => have.has(n));
}, 120000, 1000).catch(() => {});
await evaluate(`${B}.autopilot(false)`);

// --- Scripted sounds: a tap with nothing to buy, the wheel, lifting, refuelling, low fuel, a capture, a lost outpost,
// the Viper's crate. Each is tried up to three times, so a stray shot or a busy frame can't make the census flaky.
const ensure = async (name, act, secs = 6) => {
  for (let i = 0; i < 3 && !(await evaluate(`__sounds.has('${name}')`)); i++) {
    await act();
    await until(() => evaluate(`__sounds.has('${name}')`), secs * 1000).catch(() => {});
  }
};
const hq = await evaluate(`${W}.hqs[0].pad`);
const onPad = (extra = '') => evaluate(`${W}.clear(); ${B}.viperBenched = true; Object.assign(${B}.craft, { x: ${hq.x}, y: ${hq.y}, vx: 0, vy: 0, carry: null, fuel: 1, safe: 99, down: 0, armour: 5 ${extra} })`);
await ensure('no', async () => { await onPad(); await evaluate(`${W}.credits[0] = 0`); await realWait(0.3); await tap('x'); });
await ensure('refuel', async () => { await onPad(', fuel: 0.5, onPad: false'); });
await ensure('tick', async () => {
  await onPad();
  await evaluate(`${W}.credits[0] = 100`);
  await realWait(0.3);
  await down('x');
  await sleep(400);
  await tap('ArrowRight');
  await sleep(200);
  await up('x');
});
await ensure('winch', async () => {
  await evaluate(`(() => { const c = ${B}.craft; c.carry = null; Object.assign(c, { x: 700, y: 320, safe: 99, down: 0 }); ${W}.clear(); ${W}.spawn(0, 'infantry', 700, 322, 'hold'); })()`);
  await realWait(0.3);
  await tap('x');
});
await ensure('low', async () => {
  await evaluate(`Object.assign(${B}.craft, { carry: null, fuel: ${0.26}, x: 700, y: 320, safe: 99, down: 0 })`);
  await down('ArrowRight');
  await until(() => evaluate(`__sounds.has('low')`), 20000).catch(() => {});
  await up('ArrowRight');
});
await ensure('capture', async () => {
  await evaluate(`(() => { const w = ${W}; w.clear(); w.setOutpost(3, null); const o = w.outposts[3]; w.spawn(0, 'infantry', o.x - 4, o.y + 2, 'take'); Object.assign(${B}.craft, { x: o.x, y: o.y + 30, safe: 99, fuel: 1, down: 0 }); })()`);
}, 10);
await ensure('lose', async () => {
  await evaluate(`(() => { const w = ${W}; w.clear(); w.setOutpost(3, 0); const o = w.outposts[3]; w.spawn(1, 'infantry', o.x + 4, o.y + 2, 'take'); Object.assign(${B}.craft, { x: o.x, y: o.y + 30, safe: 99, fuel: 1, down: 0 }); })()`);
}, 15);
await ensure('gun', async () => {
  await evaluate(`(() => { const w = ${W}, h = w.hqs[0]; w.clear(); ${B}.viperBenched = true; w.spawn(1, 'infantry', h.x + 40, h.y + 8, 'hold'); Object.assign(${B}.craft, { x: h.x + 20, y: h.y + 10, safe: 99, down: 0 }); })()`);
});
await ensure('coin', async () => {
  await evaluate(`(() => { const w = ${W}, c = ${B}.craft; w.clear(); ${B}.viperBenched = true; Object.assign(c, { x: 700, y: 320, safe: 0, down: 0 }); w.crates.push({ x: 700, y: 320, value: 5, t: 12 }); })()`);
});
await ensure('tank', async () => {
  await evaluate(`(() => { const w = ${W}; w.clear(); Object.assign(${B}.craft, { x: 700, y: 300, safe: 99, down: 0 }); w.spawn(0, 'tank', 680, 330, 'hold').hp = 999; w.spawn(1, 'tank', 715, 330, 'hold').hp = 999; })()`);
});
await ensure('blast', async () => {
  await evaluate(`(() => { const w = ${W}; w.clear(); Object.assign(${B}.craft, { x: 700, y: 300, safe: 99, down: 0 }); w.spawn(0, 'tank', 690, 330, 'hold').hp = 999; w.spawn(1, 'scout', 712, 330, 'hold').hp = 1; })()`);
});
await ensure('snatch', async () => {
  await evaluate(`(() => { const w = ${W}; w.clear(); ${B}.viperBenched = false; ${B}.commander.think = 0; Object.assign(${B}.viper, { x: 800, y: 320, vx: 0, vy: 0, carry: null, fuel: 1, armour: 8, down: 0 }); Object.assign(${B}.craft, { x: 720, y: 300, safe: 99 }); w.crates.push({ x: 770, y: 330, value: 12, t: 12 }); })()`);
}, 15);

// --- Shooting the Viper down: the flash is skipped only with reduced motion; here it shows ---
await evaluate(`Object.assign(${B}.craft, { armour: 1, safe: 0, down: 0 })`);
await evaluate(`${B}.hitCraft(${B}.craft, 1, ${B}.craft.x, ${B}.craft.y)`);
check('your gunship going down flashes the view', (await evaluate(`${B}.flashT`)) > 0);
await realWait(4);

// --- Pause, the menu, the ceasefire, the end: music stops and the stingers play ---
await tap('p');
await sleep(150);
await tap('ArrowDown');
await sleep(150);
await tap('ArrowUp');
await sleep(150);
await tap('Enter');
await sleep(200);
await evaluate(`${B}.setCeasefire(31)`);
await wait(1.5);
await evaluate(`${B}.viperBenched = true; ${W}.damageHq(${W}.hqs[1], 200, 0)`);
await until(() => evaluate(`!!${B}.over`), 10000);
await sleep(300);
check('the music stops when the operation is decided', !(await st()).playing);
await until(() => evaluate(`${B}.over.t >= 3.05`), 20000);
await tap('ArrowDown');
await sleep(150);
await tap('Enter');
await toTitle();
await startBattle();
await evaluate(`${B}.viperBenched = true; ${W}.damageHq(${W}.hqs[0], 200, 1)`);
await until(() => evaluate(`!!${B}.over`), 10000);
await sleep(300);

const have = new Set(await evaluate(`[...__sounds]`));
const unplayed = NAMES.filter((n) => !have.has(n));
check(`every one of the ${NAMES.length} sounds is played somewhere`, unplayed.length === 0, unplayed.length ? `not heard: ${unplayed.join(', ')}` : '');
check('each operation has its own music, The Valley 144 BPM rising 4 each to 156', await evaluate(`import('/src/music.ts').then((m) => m.SONGS.slice(0, 4).map((s) => s.bpm).join() === '144,148,152,156' && new Set(m.SONGS.map((s) => s.lead.join())).size === m.SONGS.length)`));

// --- Reduced motion: no shake, flash or blinking ---
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await until(() => evaluate(`${B}.over && ${B}.over.t >= 3.05`), 20000);
await tap('ArrowDown');
await sleep(150);
await tap('ArrowDown');
await sleep(150);
await tap('Enter');
await toTitle();
await startBattle();
check('reduced motion is read', await evaluate(`${B}.still`));
await evaluate(`(() => { const w = ${W}; w.clear(); ${B}.viperBenched = true; Object.assign(${B}.craft, { x: 600, y: 320, armour: 1, safe: 0, fuel: 0.1 }); })()`);
await evaluate(`${B}.effects.explode(620, 330, 2); ${B}.hitCraft(${B}.craft, 1, 600, 320)`);
await sleep(50);
check('  no shake', await evaluate(`${B}.effects.shake.x === 0 && ${B}.effects.shake.y === 0 && ${B}.effects.shakeT === 0`));
check('  no flash when your gunship goes down', (await evaluate(`${B}.flashT`)) <= 0);
const bobs = [];
for (let i = 0; i < 6; i++) {
  bobs.push(await evaluate(`${H}.fuelLabel.alpha + ',' + ${H}.ceasefire.alpha`));
  await sleep(170);
}
check('  no blinking in the top bar', new Set(bobs).size === 1, bobs.join(' '));
done();

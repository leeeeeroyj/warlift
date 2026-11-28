// Milestone 6, touch and mobile, at two phone sizes (844 × 390 and 932 × 430) with touch emulation: the title's touch
// help and START; the floating stick flies; a tap on GRAB buys on a pad and drops; holding GRAB and sliding picks an
// order; a tap lifts a unit; the cannon fires by itself; II pauses and RESUME resumes; the speaker mutes; every tap
// target is at least 36 CSS px; turning the phone upright pauses; the controls hide on the title, paused and at the end.
// Usage: node tools/m6-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'm6-out'] = process.argv.slice(2);
const SIZES = [[844, 390], [932, 430]];
const t = await session({ project, out, port: 5310, debugPort: 9510, width: SIZES[0][0], height: SIZES[0][1], touch: true, mobile: true });
const { send, evaluate, until, shot, press, move, lift, check, done } = t;
const B = `__warlift.scene.getScene('battle')`;
const H = `__warlift.scene.getScene('hud')`;
const W = `${B}.war`;
const realWait = async (secs) => { const end = (await evaluate(`${B}.realClock`)) + secs; await until(async () => (await evaluate(`${B}.realClock`)) >= end, 60000); };
/** The canvas's place on the page and CSS px per game px. */
const rect = () => evaluate(`(() => { const b = __warlift.canvas.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, k: b.width / 416 }; })()`);
/** A quick tap with one finger at CSS px (well under GRAB's 0.18 s hold, even on a slow headless frame). */
const tapAt = async (x, y, id = 9) => {
  await press(id, x, y);
  await sleep(30);
  await lift(id);
  await sleep(120);
};
/** A point in game px (the HUD's units are half a game px) as CSS px. */
const game = async (gx, gy) => { const r = await rect(); return { x: r.x + gx * r.k, y: r.y + gy * r.k }; };
const visible = (which) => evaluate(`(() => { const el = document.querySelector('[data-touch=${which}]'); return !!el && el.style.display !== 'none'; })()`);
const metrics = (w, h, portrait = false) => send('Emulation.setDeviceMetricsOverride', {
  width: w, height: h, deviceScaleFactor: 1, mobile: true, screenOrientation: portrait ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 },
});

for (const [sw, sh] of SIZES) {
  const tag = `${sw}×${sh}`;
  await metrics(sw, sh);
  await send('Page.reload', {});
  await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`), 30000);
  await sleep(700);

  // --- The title ---
  const titleText = await evaluate(`__warlift.scene.getScene('title').children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text).join('|')`);
  check(`${tag}: the title shows the touch controls and no keyboard or controller help`, /TOUCH/.test(titleText) && /FIRES BY ITSELF/.test(titleText) && !/KEYBOARD/.test(titleText) && !/CONTROLLER/.test(titleText));
  check(`${tag}: no touch stick or GRAB on the title`, !(await visible('stick')) && !(await visible('grab')));
  await shot(`${sw}-1-title`);
  const r = await rect();
  check(`${tag}: START's tap target is at least 36 CSS px tall`, 26 * r.k >= 36, `${(26 * r.k).toFixed(1)} px`);
  check(`${tag}: the title speaker's tap target is at least 36 CSS px`, 26 * r.k >= 36);
  const start = await game(208, 108);
  await tapAt(start.x, start.y);
  await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${W} && __warlift.scene.isActive('hud')`), 10000);
  await sleep(600);
  await evaluate(`${B}.viperBenched = true; ${W}.clear()`);
  check(`${tag}: a tap on START starts the battle, in touch mode`, (await evaluate(`${B}.inputDevice()`)) === 'touch');
  check(`${tag}: the stick and GRAB show while flying`, (await visible('stick')) && (await visible('grab')));
  const hint = await evaluate(`${H}.hint.text`);
  check(`${tag}: the hint strip gives the touch controls`, /LEFT THUMB/.test(hint) && /SLIDE/.test(hint));

  // --- Flying with the floating stick ---
  await evaluate(`Object.assign(${B}.craft, { x: 600, y: 320, vx: 0, vy: 0, safe: 99, fuel: 1 })`);
  const x0 = await evaluate(`${B}.craft.x`);
  await press(1, sw * 0.18, sh * 0.6);
  await move(1, sw * 0.18 + 30, sh * 0.6);
  await realWait(1);
  check(`${tag}: the floating stick flies the gunship`, (await evaluate(`${B}.craft.x`)) > x0 + 30);
  await shot(`${sw}-2-flying`);
  await lift(1);

  // --- GRAB: a tap buys on a pad, a tap drops ---
  const pad = await evaluate(`${W}.hqs[0].pad`);
  await evaluate(`Object.assign(${B}.craft, { x: ${pad.x}, y: ${pad.y}, vx: 0, vy: 0, carry: null }); ${W}.credits[0] = 100`);
  await realWait(0.3);
  await tapAt(sw * 0.86, sh * 0.6);
  await realWait(0.2);
  check(`${tag}: a tap on GRAB on your pad buys a rifle squad`, (await evaluate(`${B}.craft.carry`)) === 'infantry' && (await evaluate(`${W}.credits[0]`)) <= 93,
    JSON.stringify(await evaluate(`({ carry: ${B}.craft.carry, credits: ${W}.credits[0], wheel: ${B}.wheel, onPad: !!${W}.padAt(0, ${B}.craft.x, ${B}.craft.y), device: ${B}.inputDevice() })`)));
  await evaluate(`Object.assign(${B}.craft, { x: 700, y: 330, vx: 0, vy: 0 })`);
  await realWait(0.3);
  const n0 = await evaluate(`${W}.units.length`);
  await tapAt(sw * 0.86, sh * 0.6);
  await realWait(0.2);
  check(`${tag}: a tap drops it on its usual order`, (await evaluate(`${W}.units.length`)) === n0 + 1 && (await evaluate(`${W}.units.at(-1).order`)) === 'take');

  // --- A tap lifts a unit underneath ---
  await evaluate(`(() => { const u = ${W}.units.at(-1) ?? ${W}.spawn(0, 'infantry', 700, 332, 'hold'); Object.assign(${B}.craft, { x: u.x, y: u.y - 2, carry: null }); })()`);
  await realWait(0.3);
  await tapAt(sw * 0.86, sh * 0.6);
  await realWait(0.2);
  check(`${tag}: a tap over your unit lifts it`, (await evaluate(`${B}.craft.carry`)) === 'infantry');

  // --- Holding GRAB and sliding up picks PUSH ---
  await evaluate(`Object.assign(${B}.craft, { x: 720, y: 330, vx: 0, vy: 0 })`);
  await realWait(0.3);
  const n1 = await evaluate(`${W}.units.length`);
  await press(2, sw * 0.86, sh * 0.62);
  await realWait(0.3);
  check(`${tag}: holding GRAB opens the wheel`, await evaluate(`${B}.wheel.open`));
  await move(2, sw * 0.86, sh * 0.62 - 30);
  await sleep(250);
  check(`${tag}: sliding up points at PUSH`, (await evaluate(`${B}.wheel.sel`)) === 0);
  await shot(`${sw}-3-wheel`);
  await lift(2);
  await realWait(0.2);
  check(`${tag}: letting go drops the squad on PUSH`, (await evaluate(`${W}.units.length`)) === n1 + 1 && (await evaluate(`${W}.units.at(-1).order`)) === 'push');

  // --- The cannon fires by itself ---
  await evaluate(`${W}.clear(); Object.assign(${B}.craft, { x: 700, y: 320, vx: 0, vy: 0, carry: null, safe: 99 }); ${W}.spawn(1, 'tank', 740, 330, 'hold').hp = 999`);
  await evaluate(`window.__shots = 0; const b = ${B}, sh = Object.getPrototypeOf(b).shoot; b.shoot = function (c, ...a) { if (c === this.craft) __shots++; return sh.call(this, c, ...a); }`);
  await realWait(1);
  check(`${tag}: the cannon fires by itself at an enemy in range`, (await evaluate(`__shots`)) > 3);
  await evaluate(`${W}.clear(); __shots = 0`);
  await realWait(0.6);
  check(`${tag}: and holds fire with nothing in range`, (await evaluate(`__shots`)) === 0);
  await evaluate(`delete ${B}.shoot`);

  // --- The top bar's speaker and II ---
  const hud = (hx, hy) => game(hx / 2, hy / 2);
  check(`${tag}: the speaker's and II's tap targets are at least 36 × 44 CSS px`, 22 * r.k >= 36 && 26 * r.k >= 44, `${(22 * r.k).toFixed(1)} × ${(26 * r.k).toFixed(1)}`);
  const mutedNow = () => evaluate(`import('/src/synth.ts').then((m) => m.isMuted())`);
  const sp = await hud(766, 16);
  await tapAt(sp.x, sp.y);
  check(`${tag}: tapping the speaker mutes`, await mutedNow());
  await tapAt(sp.x, sp.y);
  check(`${tag}: and again unmutes`, !(await mutedNow()));
  const ii = await hud(810, 16);
  await tapAt(ii.x, ii.y);
  check(`${tag}: tapping II pauses`, await evaluate(`${B}.paused`));
  check(`${tag}: the stick and GRAB hide while paused`, !(await visible('stick')) && !(await visible('grab')));
  check(`${tag}: the pause panel says TAP A CHOICE`, (await evaluate(`${H}.panel.hint.text`)) === 'TAP A CHOICE');
  await shot(`${sw}-4-paused`);
  const z = await evaluate(`(() => { const z = ${H}.panel.zones[0]; return { x: z.x, y: z.y, h: z.height }; })()`);
  check(`${tag}: RESUME's tap target is at least 36 CSS px tall`, (z.h / 2) * r.k >= 36);
  const res = await hud(z.x, z.y);
  await tapAt(res.x, res.y);
  await sleep(200);
  check(`${tag}: tapping RESUME resumes`, !(await evaluate(`${B}.paused`)) && (await visible('grab')));

  // --- Turning the phone upright pauses ---
  await metrics(sh, sw, true);
  await until(() => evaluate(`${B}.paused`), 3000).catch(() => {});
  check(`${tag}: turning the phone upright pauses the battle`, await evaluate(`${B}.paused`));
  check(`${tag}: and asks you to turn it sideways`, await evaluate(`getComputedStyle(document.getElementById('rotate')).display !== 'none'`));
  await shot(`${sw}-5-portrait`);
  await metrics(sw, sh);
  await sleep(400);
  const res2 = await hud(z.x, z.y);
  await tapAt(res2.x, res2.y);
  await sleep(200);
  check(`${tag}: back sideways, RESUME carries on`, !(await evaluate(`${B}.paused`)));

  // --- The end of an operation hides the controls; its panel takes taps ---
  await evaluate(`${W}.damageHq(${W}.hqs[0], 200, 1)`);
  await until(() => evaluate(`${B}.over && ${B}.over.t >= 3.05`), 20000);
  check(`${tag}: the controls hide once the operation is decided`, !(await visible('stick')) && !(await visible('grab')));
  await shot(`${sw}-6-lost`);
  const opt = await evaluate(`(() => { const z = ${H}.panel.zones[2]; return { x: z.x, y: z.y }; })()`);
  const title = await hud(opt.x, opt.y);
  await tapAt(title.x, title.y);
  await until(() => evaluate(`__warlift.scene.isActive('title')`), 8000).catch(() => {});
  check(`${tag}: tapping TITLE on the end panel goes to the title`, await evaluate(`__warlift.scene.isActive('title')`));
}
done();

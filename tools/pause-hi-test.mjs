// Pause and high score: P, Esc, a controller's Start and the page going to the background pause the battle; P,
// Start, Enter or a click on RESUME resumes; Esc from the pause panel goes to the title. A run's score becomes the high
// score (warlift-hi), kept across a reload and shown on the title, in the HUD and on the end panel, and a lower score
// doesn't replace it.
// Usage: node tools/pause-hi-test.mjs <project-dir> <out-dir>
import { session, sleep } from './cdp.mjs';

// A stand-in controller: the game polls navigator.getGamepads() every frame.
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

const [project = '.', out = 'pause-hi-out'] = process.argv.slice(2);
const t = await session({ project, out, port: 5307, debugPort: 9507, width: 1664, height: 912, init });
const { send, evaluate, until, shot, tap, click, check, done } = t;
const B = `__warlift.scene.getScene('battle')`;
const H = `__warlift.scene.getScene('hud')`;
const W = `${B}.war`;
const paused = () => evaluate(`${B}.paused`);
/** Everything that should hold still while paused: the battle clock, both gunships and every unit. */
const motion = () => evaluate(`${W}.clock + ${B}.viper.x + ${B}.viper.y + ${W}.units.reduce((a, u) => a + u.x + u.y, 0)`);
const start = async () => {
  await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`), 30000);
  await sleep(500);
  await tap('Enter');
  await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${W} && __warlift.scene.isActive('hud')`), 10000);
  await until(() => evaluate(`${W}.clock > 1.5`), 20000);
};
/** Clicks a point given in HUD units (half a design px). */
const clickHud = async (hx, hy) => {
  const r = await evaluate(`(() => { const b = __warlift.canvas.getBoundingClientRect(); return { x: b.left, y: b.top, k: b.width / 832 }; })()`);
  await click(r.x + hx * r.k, r.y + hy * r.k);
};
const press = async (i) => {
  await evaluate(`__button(${i}, true)`);
  await sleep(250);
  await evaluate(`__button(${i}, false)`);
  await sleep(250);
};

await until(() => evaluate(`!!window.__warlift`));
await evaluate(`localStorage.clear()`);
await start();

// --- Pausing and resuming ---
await tap('p');
await sleep(150);
const a = await motion();
await sleep(700);
check('P pauses: the battle clock, the Viper and every unit hold still', (await paused()) && (await motion()) === a);
check('  and the game clock and tweens stop too', await evaluate(`${B}.time.paused`));
check('the pause panel shows PAUSED with RESUME and TITLE', await evaluate(`${H}.panel.title.visible && ${H}.panel.title.text === 'PAUSED'
  && ${H}.panel.options[0].visible && ${H}.panel.options[1].text === 'TITLE'`));
await shot('1-paused');
await tap('p');
await sleep(500);
check('P again resumes', !(await paused()) && (await motion()) !== a && !(await evaluate(`${B}.time.paused`)));
await tap('p');
await sleep(150);
await tap('Enter');
await sleep(150);
check('Enter resumes', !(await paused()));
await tap('Escape');
await sleep(150);
check('Esc during play pauses (it doesn\'t throw the run away)', await paused());
const resume = await evaluate(`(() => { const z = ${H}.panel.zones[0]; return { x: z.x, y: z.y }; })()`);
await clickHud(resume.x, resume.y);
await sleep(200);
check('clicking RESUME resumes', !(await paused()));

// --- A controller's Start ---
await evaluate(`__pad.connected = true`);
await press(0);
await press(9);
check('Start on a controller pauses', await paused());
check('  and the panel gives the controller\'s hints', /START RESUMES/.test(await evaluate(`${H}.panel.hint.text`)), await evaluate(`${H}.panel.hint.text`));
await press(9);
check('Start again resumes', !(await paused()));
await evaluate(`__pad.connected = false`);

// --- The page going to the background ---
await evaluate(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`);
await sleep(100);
check('the page going to the background pauses', await paused());
// Phaser's own loop sleeps on the same event: wake it.
await evaluate(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))`);
await sleep(400);
check('  and it stays paused when the page comes back', await paused());
await tap('Escape');
await until(() => evaluate(`__warlift.scene.isActive('title')`), 5000).catch(() => {});
check('Esc from the pause panel goes to the title', await evaluate(`__warlift.scene.isActive('title') && !__warlift.scene.isActive('hud')`));

// --- The high score ---
await start();
check('a run started after leaving from pause isn\'t paused', !(await paused()) && !(await evaluate(`${B}.time.paused`)));
const lose = async (score) => {
  await evaluate(`${B}.viperBenched = true; ${W}.score = ${score}; ${W}.damageHq(${W}.hqs[0], 100, 1)`);
  await until(() => evaluate(`${B}.over && ${B}.over.t >= 3.05`), 20000);
  await sleep(200);
};
await lose(1234);
await shot('2-new-high');
check('losing saves the high score', (await evaluate(`localStorage.getItem('warlift-hi')`)) === '1234');
check('  the panel says NEW HIGH SCORE!', await evaluate(`${H}.panel.note.visible && ${H}.panel.note.text === 'NEW HIGH SCORE!'`));
await tap('p');
await sleep(150);
check('pausing is refused once the operation is decided', !(await paused()));
await tap('ArrowDown');
await sleep(150);
await tap('Enter');
await until(() => evaluate(`${B}.operation === 0 && !${B}.over && !!${W}`), 10000);
await sleep(400);
check('the HUD shows HI', (await evaluate(`${H}.hi.text`)) === 'HI 001234', await evaluate(`${H}.hi.text`));
await lose(500);
check('a lower score leaves it alone', (await evaluate(`localStorage.getItem('warlift-hi')`)) === '1234');
check('  and the panel shows the high score', await evaluate(`${B}.panel().lines.some(([k, v]) => k === 'HI' && v === '1234')`));
await tap('Escape');
await until(() => evaluate(`__warlift.scene.isActive('title')`), 5000);
await sleep(400);
await shot('3-title');
check('the title shows HI', await evaluate(`__warlift.scene.getScene('title').children.list.some((o) => o.text === 'HI 001234')`));

// --- Leaving mid-run from the pause panel keeps a better score ---
await start();
await evaluate(`${W}.score = 7000`);
await tap('p');
await sleep(150);
await tap('Escape');
await until(() => evaluate(`__warlift.scene.isActive('title')`), 5000);
check('leaving a run from the pause panel keeps its score as the high score', (await evaluate(`localStorage.getItem('warlift-hi')`)) === '7000');

// --- Kept across a reload ---
await send('Page.reload', {});
await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`), 30000);
await sleep(800);
check('the high score is kept across a reload', await evaluate(`__warlift.scene.getScene('title').children.list.some((o) => o.text === 'HI 007000')`));
done();

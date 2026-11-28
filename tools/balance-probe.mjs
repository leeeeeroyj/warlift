// Balance probe: the planner flies your gunship against the Viper in every operation, several times each, with no
// drawing, and logs who won, how, how long it took and how many crates each side took. A sanity check that the
// operations ramp up, not a substitute for a person playing.
// Usage: node tools/balance-probe.mjs <project-dir> <out-dir> [runs per operation]
import { session, sleep } from './cdp.mjs';

const [project = '.', out = 'probe-out', runsArg = '8'] = process.argv.slice(2);
const runs = Number(runsArg);
const t = await session({ project, out, port: 5305, debugPort: 9505, width: 832, height: 456 });
const { evaluate, until, tap } = t;
const B = `__warlift.scene.getScene('battle')`;

await until(() => evaluate(`!!(window.__warlift && __warlift.scene.isActive('title'))`));
await sleep(300);
await tap('Enter');
await until(() => evaluate(`__warlift.scene.isActive('battle') && !!${B}.war`));

const all = [];
for (let op = 0; op < 4; op++) {
  const rows = [];
  for (let i = 0; i < runs; i++) {
    await evaluate(`${B}.skipOperation(${op})`);
    await until(() => evaluate(`${B}.operation === ${op} && !!${B}.war && ${B}.war.clock < 1 && !${B}.over`));
    rows.push(JSON.parse(await evaluate(`JSON.stringify(${B}.simulate())`)));
  }
  const wins = rows.filter((r) => r.won).length, byHq = rows.filter((r) => r.why === 'hq').length;
  const mean = (f) => rows.reduce((n, r) => n + f(r), 0) / rows.length;
  const line = {
    operation: op + 1, runs, pilotWins: wins, endedByHq: byHq, minutes: +(mean((r) => r.secs) / 60).toFixed(2),
    crates: [mean((r) => r.crates[0]), mean((r) => r.crates[1])].map((n) => +n.toFixed(1)),
    outposts: [mean((r) => r.held[0]), mean((r) => r.held[1])].map((n) => +n.toFixed(1)),
    downs: [mean((r) => r.downs[0]), mean((r) => r.downs[1])].map((n) => +n.toFixed(1)),
    hq: [mean((r) => r.hq[0]), mean((r) => r.hq[1])].map((n) => Math.round(n)),
  };
  all.push(line);
  console.log(JSON.stringify(line));
}
t.check('every simulated operation ends', all.every((l) => l.minutes <= 7));
t.done();

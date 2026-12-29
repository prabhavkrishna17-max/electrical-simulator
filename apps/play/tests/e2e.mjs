// Plays the built game through its real buttons. Run: npm run build && npm run e2e
// Needs Playwright with Chromium. Screenshots go to $SHOTS if set.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const shots = process.env.SHOTS, only = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {}) });
const url = pathToFileURL(new URL('../dist/index.html', import.meta.url).pathname).href;

async function open(name, lang, view = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport: view, hasTouch: true, ignoreHTTPSErrors: true, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|net::/.test(m.text()) && errors.push(m.text()));
  await page.goto(url, { waitUntil: 'commit' }); await page.waitForSelector('.langs');
  const g = {
    page, errors,
    shot: async (n) => { if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/${name}-${n}.png` }); } },
    tap: (sel) => page.click(sel, { timeout: 15000 }),
    card: () => page.click('.card button >> nth=0'),
    say: () => page.textContent('.say p'),
    job: async (n) => { await page.click(`[data-j="${n}"]`); await page.waitForSelector('#power'); },
    /** Open a part, then tap one of its screws. */
    at: async (t) => { await page.click(`.spot[data-id="${t.split('.')[0]}"]`); await page.click(`.spot[data-id="${t}"]`); },
    /** Hold the button until the screw is tight. */
    tighten: async () => { await page.waitForSelector('#hold'); await page.dispatchEvent('#hold', 'pointerdown'); await page.waitForSelector('#hold', { state: 'detached', timeout: 15000 }); },
    wire: async (a, b) => {
      await g.at(a);
      if (await page.locator('.card').count()) await g.card(); // screw already has a wire: choose "new wire"
      await g.tighten(); await g.at(b); await g.tighten(); await page.waitForSelector('#power');
    },
    power: () => page.click('#power'),
  };
  await g.shot('1-language'); await page.click(`[data-l="${lang}"]`); await g.shot('2-safety'); await g.card(); await g.shot('3-home'); await page.click('#play'); await g.shot('3-jobs');
  return g;
}
const win = async (g) => { await g.page.waitForSelector('.got', { timeout: 20000 }); };

const tests = {
  async tamilFirstJobs() {
    const g = await open('ta', 'ta');
    await g.job(0); await g.shot('4-room');
    await g.tap('.spot[data-id="db"]'); await g.shot('5-mainboard');
    await g.tap('.spot[data-id="db.L"]'); await g.shot('6-tighten'); await g.tighten(); await g.shot('6-in-hand');
    await g.tap('.spot[data-id="lamp2"]'); await g.shot('7-lamp-open'); await g.tap('.spot[data-id="lamp2.a"]'); await g.tighten();
    await g.wire('db.N', 'lamp2.b'); await g.shot('8-wired');
    await g.power(); await g.shot('9-lit'); await win(g); await g.shot('10-win');
    assert.equal(await g.page.locator('.got div.on').count(), 3);
    return g;
  },
  async shortCircuitAndShockGuard() {
    const g = await open('short', 'en'); await g.job(0);
    await g.wire('db.L', 'lamp2.a'); await g.wire('lamp2.a', 'db.N'); await g.power();
    await g.page.waitForSelector('.card.bad'); await g.shot('trip');
    assert.match(await g.page.textContent('.card'), /Short circuit.*47\d amps/s);
    await g.card(); assert.match(await g.page.textContent('#power'), /ON/);
    await g.tap('#undo'); await g.power(); await g.page.waitForFunction(() => /cannot return/.test(document.querySelector('.say p').textContent));
    await g.tap('.spot[data-id="lamp2"]'); assert.match(await g.page.textContent('.card'), /could kill/); await g.shot('stop'); await g.card();
    return g;
  },
  async hiddenDanger() {
    const g = await open('danger', 'hi'); await g.job(2); await g.shot('start');
    await g.power(); await g.tap('#tester'); await g.at('lamp2.b'); await g.page.waitForTimeout(1600); assert.match(await g.say(), /230/); await g.shot('tester'); await g.tap('#back'); await g.tap('#tester');
    await g.tap('[data-w="s1"]'); await g.page.waitForFunction(() => /होल्डर/.test(document.querySelector('.say p').textContent)); await g.shot('works-but-unsafe');
    await g.power();
    for (const t of ['lamp2.a', 'lamp2.b', 'board.s1o']) { await g.at(t); await g.page.click('.card button:nth-of-type(2)'); }
    await g.wire('db.L', 'board.s1i'); await g.wire('board.s1o', 'lamp2.a'); await g.wire('db.N', 'lamp2.b');
    await g.power(); await win(g); return g;
  },
  async twoLights() {
    const g = await open('two', 'en'); await g.job(3);
    for (const [a, b] of [['db.L', 'board.s1i'], ['board.s1i', 'board.s2i'], ['board.s1o', 'lamp1.a'], ['board.s2o', 'lamp2.a'], ['db.N', 'lamp1.b'], ['lamp1.b', 'lamp2.b']]) await g.wire(a, b);
    await g.power(); await g.tap('[data-w="s1"]'); await g.shot('one-on'); await g.tap('[data-w="s2"]'); await win(g); return g;
  },
  async burningSmell() {
    const g = await open('burn', 'en'); await g.job(5); await g.shot('start'); await g.power();
    await g.page.waitForFunction(() => /very hot/.test(document.querySelector('.say p').textContent), null, { timeout: 30000 }); await g.shot('smoke');
    await g.page.waitForSelector('.card.bad', { timeout: 40000 }); assert.match(await g.page.textContent('.card'), /MCB did not trip/); await g.card();
    await g.tap('.spot[data-id="socket1"]'); await g.shot('scorched'); await g.tap('.spot[data-id="socket1.L"]'); assert.match(await g.page.textContent('.card'), /loose/); await g.card(); await g.tighten();
    await g.power(); await win(g); return g;
  },
  async serviceCall() {
    const g = await open('call', 'ta'); await g.tap('#call'); await g.shot('ringing'); await g.tap('#answer'); await g.page.waitForSelector('#power');
    assert.match(await g.say(), /பல்பு/); await g.shot('complaint'); await g.tap('#power'); await g.tap('[data-w="s1"]'); await g.tap('#tester');
    // Follow the live end: the first wire that is live at one end and dead at the other is the broken one.
    const wires = [['db.L', 'board.s1i'], ['board.s1o', 'lamp2.a'], ['db.N', 'lamp2.b']]; let bad;
    const live = async (x) => { await g.at(x); await g.page.waitForFunction(() => /\d \S+$/.test(document.querySelector('.say p').textContent)); const v = +(await g.say()).match(/(\d+) \S+$/)[1]; await g.tap('#back'); return v > 100; };
    for (const [a, b] of wires) if (await live(a) !== await live(b)) { bad = [a, b]; break; }
    await g.shot('tested'); await g.tap('#tester'); await g.power(); bad ??= wires[2];
    await g.at(bad[0]); await g.shot('wires'); await g.page.click('.card button:nth-of-type(2)'); assert.match(await g.say(), /அறுந்திருந்தது/);
    await g.wire(...bad); await g.power(); if (await g.page.getAttribute('[data-w="s1"]', 'aria-pressed') === 'false') await g.tap('[data-w="s1"]');
    await win(g); await g.shot('fixed'); assert.equal(await g.page.locator('.got div.on').count(), 2); return g;
  },
  async socketAndOverload() {
    const g = await open('free', 'en', { width: 900, height: 520 }); await g.job(6);
    for (const n of [1, 2]) for (const t of ['L', 'N', 'E']) await g.wire(`db.${t}`, `socket${n}.${t}`);
    await g.power();
    const plug = async (n, i) => { await g.tap(`.spot[data-id="socket${n}"]`); await g.page.click(`.card button:nth-of-type(${i})`); };
    await plug(1, 1); await plug(2, 2); await g.shot('overload');
    await g.page.waitForSelector('.card.bad', { timeout: 40000 }); assert.match(await g.page.textContent('.card'), /Overload/); await g.shot('overtrip'); await g.card();
    await g.power(); await g.page.waitForSelector('.meter'); 
    await plug(2, 3); assert.match(await g.page.textContent('.card'), /Earth leakage/); await g.card(); return g;
  },
};
let failed = 0;
await Promise.all(Object.entries(tests).filter(([n]) => !only || n === only).map(async ([name, f]) => {
  try { const g = await f(); assert.deepEqual(g.errors, []); console.log('ok  ', name); }
  catch (e) { failed++; console.log('FAIL', name, String(e.message).slice(0, 700)); }
}));
await browser.close(); process.exit(failed ? 1 : 0);

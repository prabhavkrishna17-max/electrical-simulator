// Plays the built game through its real buttons. Run: npm run build && npm run e2e
// Needs Playwright with Chromium. Screenshots go to $SHOTS if set.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const shots = process.env.SHOTS, only = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {}) });
const dist = new URL('../dist/', import.meta.url), TYPES = { html: 'text/html', mjs: 'text/javascript', wasm: 'application/wasm', json: 'application/json', zip: 'application/zip' };
const server = createServer(async (q, r) => { if (process.env.ALONE && q.url.startsWith('/py/')) { r.writeHead(404); return r.end(); } const f = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; try { const b = await readFile(new URL(f, dist)); r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] ?? 'text/plain' }); r.end(q.method === 'HEAD' ? '' : b); } catch { r.writeHead(404); r.end(); } });
await new Promise((ok) => server.listen(0, ok));
const url = `http://localhost:${server.address().port}/`;

async function open(name, lang, view = { width: 390, height: 844 }, stop = false) {
  const ctx = await browser.newContext({ viewport: view, hasTouch: true, ignoreHTTPSErrors: true, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|net::/.test(m.text()) && !(process.env.ALONE && /404/.test(m.text())) && errors.push(m.text()));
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
  await g.shot('1-language'); await page.click(`[data-l="${lang}"]`); await g.shot('2-safety'); await g.card(); await g.shot('3-home'); if (stop) return g; await page.click('#play'); await g.shot('3-jobs');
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
  async fanSpeed() {
    const g = await open('fan', 'ta'), p = g.page; await g.job(6); await g.shot('room'); await g.tap('.spot[data-id="board"]'); await g.shot('board'); await g.tap('#back'); await g.tap('.spot[data-id="fan"]'); await g.shot('box'); await g.tap('#back');
    for (const [a, b] of [['db.L', 'board.s1i'], ['board.s1o', 'board.r1i'], ['board.r1o', 'fan.a'], ['db.N', 'fan.b'], ['db.E', 'fan.E']]) await g.wire(a, b);
    await g.shot('wired'); await g.power(); const amps = async () => +(await p.textContent('.meter')).match(/[\d.]+/)[0];
    await g.tap('[data-w="s1"]'); const mid = await amps(); await g.tap('[data-d="r1"]'); await g.tap('[data-d="r1"]'); assert.ok(await amps() > mid, 'full speed takes more current'); await g.shot('running'); await win(g); await g.shot('win'); return g;
  },
  async twoWay() {
    const g = await open('stairs', 'hi'), p = g.page; await g.job(7); await g.tap('.spot[data-id="boardA"]'); await g.shot('switch'); await g.tap('#back');
    for (const [a, b] of [['db.L', 'boardA.s1c'], ['boardA.s11', 'boardB.s21'], ['boardA.s12', 'boardB.s22'], ['boardB.s2c', 'lamp2.a'], ['db.N', 'lamp2.b']]) await g.wire(a, b);
    await g.shot('wired'); await g.power(); await g.tap('[data-w="s1"]'); assert.match(await p.textContent('.meter'), /0\.00/); await g.tap('[data-w="s2"]'); assert.match(await p.textContent('.meter'), /0\.26/); await g.shot('lit'); await win(g); return g;
  },
  async planHouse() {
    const g = await open('plan', 'ta', undefined, true), p = g.page, T = { timeout: 40000 };
    await g.tap('#plan'); await g.shot('start'); await g.tap('[data-s="sample"]'); await p.waitForSelector('.wires:not(.old) path', { ...T, state: 'attached' }); await g.shot('sheet');
    const wire = async () => { await g.tap('[data-tab="list"]'); await p.waitForSelector('[data-line="wire.cu.fr.1_5.red"]', T); const n = await p.textContent('[data-line="wire.cu.fr.1_5.red"] span'); return n; };
    assert.match(await wire(), /4/); await g.shot('list');
    // Prices: typed by the user, GST taken out or added by the engine. 1180 with GST = 1000 + 180, four coils = 4720.
    await g.tap('[data-price="wire.cu.fr.1_5.red"]'); await p.fill('#amount', '1180'); await g.shot('price'); await p.click('.veil button >> nth=0');
    await p.waitForFunction(() => /4,720/.test(document.querySelector('.sum b').textContent), null, T); assert.match(await p.textContent('.sum em'), /32/);
    await g.tap('[data-line="wire.cu.fr.1_5.red"]'); await g.shot('why'); await g.tap('[data-show]'); await p.waitForSelector('.wires .lit', { state: 'attached' }); await g.shot('lit');
    await g.tap('[data-tab="checks"]'); await g.shot('checks'); await g.tap('[data-tab="draw"]');
    // Move the hall light with a finger: the material must change.
    const at = async (s) => { let b; for (let i = 0; !b && i < 20; i++) { b = await p.locator(s).first().boundingBox(); if (!b) await p.waitForTimeout(100); } return [b.x + b.width / 2, b.y + b.height / 2]; };
    const drag = async (a, dx, dy) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(a[0] + dx / 2, a[1] + dy / 2); await p.mouse.move(a[0] + dx, a[1] + dy); await p.mouse.up(); };
    const metres = async () => { await wire(); if (!await p.locator('.line.open dd').count()) await g.tap('[data-line="wire.cu.fr.1_5.red"]'); const m = await p.textContent('.line.open dd'); await g.tap('[data-tab="draw"]'); return m; };
    const before = await metres(); await drag(await at('.items .light .pad'), 30, 40); await p.waitForSelector('.wires:not(.old)', { ...T, state: 'attached' }); assert.notEqual(await metres(), before);
    await g.tap('#undo'); await p.waitForSelector('.wires:not(.old)', { ...T, state: 'attached' }); assert.equal(await metres(), before);
    // A new house from nothing, without typing.
    await g.tap('#back'); await g.tap('[data-s="blank"]'); await g.shot('blank'); await g.tap('[data-add="hall"]'); await g.shot('room'); await g.tap('#fill'); await g.tap('[data-step="w,1"]'); await g.tap('#done');
    await g.tap('[data-put="fan"]'); const [x, y] = await at('.rooms rect'); await p.mouse.click(x - 70, y); await g.tap('[data-put="fan"]');
    assert.equal(await p.locator('.items .fan').count(), 2); await p.waitForSelector('.wires:not(.old) path', { ...T, state: 'attached' }); await g.shot('mine');
    // Only wiring is planned: the bill says so and leads to the water plan.
    await g.tap('[data-trade="house"]'); await g.tap('.row[data-to="water,draw"]'); assert.equal(await p.getAttribute('.plan', 'data-trade'), 'water'); return g;
  },
  async oldName() { // a plan saved when the app was called GharSim still opens
    const g = await open('old', 'en', undefined, true), p = g.page, T = { timeout: 40000, state: 'attached' };
    await g.tap('#plan'); await g.tap('[data-s="sample"]'); await p.waitForSelector('.wires:not(.old) path', T); const n = await p.locator('.items > *').count(); assert.ok(n > 20);
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('minnal.')) { localStorage.setItem(k.replace('minnal.', 'gharsim.'), localStorage.getItem(k)); localStorage.removeItem(k); } });
    await p.reload(); await p.click('[data-l="en"]'); await g.card(); await g.tap('#plan'); await g.tap('[data-s="keep"]'); await p.waitForSelector('.wires:not(.old) path', T);
    assert.equal(await p.locator('.items > *').count(), n); return g;
  },
  async planWater() {
    const g = await open('water', 'ta', undefined, true), p = g.page, T = { timeout: 40000 }, drawn = () => p.waitForSelector('.wires:not(.old) .cold path', { ...T, state: 'attached' });
    await g.tap('#plan'); await g.tap('[data-s="sample"]'); await g.tap('[data-trade="water"]'); await drawn(); await g.shot('sheet');
    for (const n of ['cold', 'hot', 'drain', 'rise']) assert.ok(await p.locator(`.wires .${n} path`).count(), n);
    await g.tap('[data-tab="list"]'); await p.waitForSelector('[data-line]', T); await g.shot('list'); assert.ok(!/undefined|t_|pipe\.|swr/.test(await p.textContent('.panel')), 'every part has a name'); assert.match(await p.textContent('[data-line="pump.house"] span'), /34 L.*11/);
    await g.tap('[data-line^="pipe.swr.110"]'); await g.tap('[data-show]'); await p.waitForSelector('.wires .drain .lit', { state: 'attached' }); await g.shot('lit');
    await g.tap('[data-tab="checks"]'); await g.shot('checks'); assert.ok(!/undefined|w_/.test(await p.textContent('.panel')));
    // By hand: 5 people x 150 L = 750 L a day, so 1,000 L on the roof and half of that in the ground. The pump fills it in 30 minutes: 33.3, so 34 L a minute.
    // 8 people = 1,200 L a day: 1,500 L on the roof, 750 L below, 50 L a minute.
    assert.match(await p.textContent('.panel'), /750/); assert.match(await p.textContent('.tankcard'), /1,000 L.*34 L.*500 L/s); for (let i = 0; i < 3; i++) await g.tap('[data-count="people,1"]'); await p.waitForFunction(() => /1,500 L.*50 L.*750 L/s.test(document.querySelector('.tankcard').textContent) && /1,200/.test(document.querySelector('.use').textContent), null, T);
    await p.evaluate(() => { document.querySelector('.panel').scrollTop = 420; }); await g.shot('checks2');
    // Wiring is still there, untouched.
    await g.tap('[data-trade="wiring"]'); await g.tap('[data-tab="list"]'); await p.waitForSelector('[data-line="wire.cu.fr.1_5.red"]', T);
    // A new bathroom from nothing: tank and drain come by themselves, and the geyser asks for its valve.
    await g.tap('#back'); await g.tap('#back'); await g.tap('[data-s="blank"]'); await g.tap('[data-trade="water"]'); await g.tap('[data-add="bath"]'); await g.tap('#fill'); await g.tap('#done'); await drawn(); await g.shot('mine');
    await g.tap('[data-tab="checks"]'); await p.waitForSelector('.say1.critical', T); assert.ok(!await p.locator('.tankcard.tall').count()); await g.shot('mine-nopump');
    // One tap adds the pump and the ground tank.
    await g.tap('#addpump'); await p.waitForSelector('.tankcard.tall', T); await g.shot('mine-checks'); assert.ok(!/[a-z]{4,}/.test(await p.textContent('.panel')), 'no English left on a Tamil page'); await g.tap('.say1.critical');
    // The bill says what to put right first, and leads there.
    await g.tap('[data-trade="house"]'); await p.waitForSelector('.row.fix[data-to="water,checks"]', T); await g.shot('mine-bill'); await g.tap('.row.fix[data-to="water,checks"]'); await p.waitForSelector('.say1.critical', T); return g;
  },
  /** Both trades in one bill. Prices by hand: the red wire is 4 coils at 1180 with GST, the tank 1 at 5900 with GST. */
  async planBill() {
    const g = await open('bill', 'ta', undefined, true), p = g.page, T = { timeout: 40000 }, n = async (s) => +(await p.textContent(s)).replace(/[^\d.]/g, '');
    await g.tap('#plan'); await g.tap('[data-s="sample"]'); await g.tap('[data-trade="house"]'); await p.waitForSelector('.row[data-to="water,list"]', T); await g.shot('empty'); assert.match(await p.textContent('.sum b'), /–/);
    const price = async (trade, line, rupees) => { await g.tap(`[data-trade="${trade}"]`); if (!await p.locator('.tabs button[data-tab="list"][aria-pressed="true"]').count()) await g.tap('[data-tab="list"]'); await p.waitForSelector(line, T); await g.tap(line); await p.fill('#amount', rupees); await p.click('.veil button >> nth=0'); };
    await price('wiring', '[data-price="wire.cu.fr.1_5.red"]', '1180'); await price('water', '[data-price="tank.1000"]', '5900'); await g.tap('[data-trade="house"]');
    await p.waitForFunction(() => /10,620/.test(document.querySelector('.sum b')?.textContent), null, T); // 4720 + 5900
    const points = []; for (const [t, rate] of [['wiring', '100'], ['water', '200']]) { await p.waitForSelector(`[data-wage="${t}"]`, T); points.push(+(await p.textContent(`[data-wage="${t}"] small`)).match(/\d+/)[0] * +rate); await g.tap(`[data-wage="${t}"]`); await p.fill('#amount', rate); await p.click('.veil button >> nth=0'); await p.waitForSelector(`[data-wage="${t}"] small:has-text("₹")`, T); }
    assert.equal(points[1], 12 * 200); await p.waitForFunction((x) => +(document.querySelector('.grand strong')?.textContent ?? '').replace(/[^\d.]/g, '') === x, 10620 + points[0] + points[1], T); assert.equal(await n('.sum b'), 10620 + points[0] + points[1]);
    await g.shot('priced'); await p.evaluate(() => { document.querySelector('.panel').scrollTop = 9999; }); await g.shot('end'); assert.ok(!/undefined|[a-z]{4,}/.test((await p.textContent('.panel')).replace(/WhatsApp/g, '')), 'no English left on a Tamil page');
    await g.tap('.row[data-to="water,list"]'); await p.waitForSelector('[data-price="tank.1000"]', T); assert.equal(await p.getAttribute('.plan', 'data-trade'), 'water');
    await g.tap('[data-trade="house"]'); await g.tap('#back'); await p.waitForSelector('.plan[data-tab="draw"]'); return g;
  },
  async planWide() {
    const g = await open('wide', 'en', { width: 1180, height: 700 }, true), p = g.page; await g.tap('#plan'); await g.tap('[data-s="sample"]'); await g.tap('[data-tab="list"]');
    await p.waitForSelector('[data-line]', { timeout: 60000 }); await g.shot('list'); await g.tap('[data-line="conduit.pvc.20"]'); await g.tap('[data-show]'); await g.shot('lit');
    await g.tap('[data-trade="house"]'); await p.waitForSelector('.row', { timeout: 60000 }); for (const n of ['cold', 'drain', 'rise']) assert.ok(await p.locator(`.wires .${n} path`).count(), n); assert.equal(await p.locator('.items .faint').count(), 0); await g.shot('bill'); return g;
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
    const g = await open('free', 'en', { width: 900, height: 520 }); await g.job(8);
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
await browser.close(); server.close(); process.exit(failed ? 1 : 0);

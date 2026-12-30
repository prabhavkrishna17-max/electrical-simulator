// Plays the built game with real drags and taps. Run: npm run build && npm run e2e [test]
// Needs Playwright with Chromium. Screenshots go to $SHOTS if set.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS, only = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
const url = new URL('../dist/index.html', import.meta.url).href;
/** The right terminal for each wire, level by level. */
const RIGHT = [{ red: 'a.L' }, { red: 'a.L', black: 'a.N' }, { red: 'a.L', black: 'a.N' }, { red: 's.in', loop: 'a.L', black: 'a.N' }, { red: 'a.L', black: 'a.N', green: 'a.E' }, { red: 'a.L', black: 'a.N', red2: 'a.L2', black2: 'a.N2' },
  { red: 'a.L', black: 'a.N' }, { red: 's.in', loop: 'a.L', black: 'a.N', green: 'a.E' }, { red: 'a.L', black: 'a.N', green: 'a.E' }, { red: 's.in', loop: 'a.L', black: 'a.N', green: 'a.E' }];

async function open(name, { lang = 'en', done = 0, view = { width: 390, height: 844 }, scale = 1, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, ignoreHTTPSErrors: true, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce' });
  await ctx.addInitScript(([l, d]) => { if (!localStorage.getItem('current.lang')) { localStorage.setItem('current.lang', l); localStorage.setItem('current.done', d); } }, [lang, String(done)]);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/ERR_|net::/.test(m.text()) && errors.push(m.text()));
  await page.goto(url, { waitUntil: 'commit' }); await page.waitForSelector('#play'); await page.evaluate(() => document.fonts.ready);
  const mid = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const g = {
    page, errors, name,
    shot: async (n, ms = 350) => { if (shots) { await page.waitForTimeout(ms); await page.screenshot({ path: `${shots}/${name}-${n}.png` }); } },
    play: async () => { await page.click('#play'); await page.waitForSelector('#points button'); await page.waitForTimeout(process.env.MOTION ? 1500 : 120); },
    drag: async (plug, hole) => { const a = await mid(`[data-p="${plug}"]`), b = await mid(`[data-h="${hole}"]`); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b); await page.mouse.up(); },
    fill: async (map) => { for (const [p, h] of Object.entries(map)) await g.drag(p, h); },
    power: () => page.click('#power', { timeout: 8000 }),
    press: () => page.click('#press', { timeout: 8000 }),
    ends: async (r) => { await page.waitForSelector(r === 'win' ? '.won #next' : `.lost.${r} #retry`, { timeout: 10000 }); },
  };
  return g;
}
/** Every ending of one language stays on the screen, on the smallest phone and on a phone held sideways. */
async function bigWords(lang) {
  const ends = [[6, { red: 'a.N', thin: 'a.L' }, 'dark'], [5, { red: 'a.L', black: 'a.L2', red2: 'a.N', black2: 'a.N2' }, 'boom'], [4, { red: 'a.L', green: 'a.N', black: 'a.E' }, 'trip'], [4, { red: 'a.E', black: 'a.L', green: 'a.N' }, 'zap'], [6, { thin: 'a.L', black: 'a.N' }, 'burn'], [1, { red: 'a.N', black: 'a.L' }, 'swap'], [3, { red: 'a.L', loop: 's.in', black: 'a.N' }, 'stuck'], [1, { red: 'a.L', black: 'a.N' }, 'win']];
  const bad = [], small = { width: 320, height: 568 }, flat = { width: 844, height: 390 };
  const check = async (g, sel) => { for (const v of [small, flat]) { await g.page.setViewportSize(v); await g.page.waitForTimeout(50); await g.shot(v.width, 50); bad.push(...await g.page.evaluate(() => { const [a, b] = ['.why', '.lost .go'].map((q) => document.querySelector(q)?.getBoundingClientRect()), go = document.querySelector('.go').getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(document.querySelector('.go span')); const t = r.getBoundingClientRect(); return [...a && b && a.bottom > b.top + 0.5 && a.right > b.left && a.left < b.right ? [`${innerWidth}: the words touch the button`] : [], ...t.width > go.width - 12 ? [`${innerWidth}: the button is too narrow`] : []]; }), ...await g.page.evaluate((sel) => [...document.querySelectorAll(sel)].flatMap((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ? [`${innerWidth}: ${e.textContent} ${Math.round(r.left)} to ${Math.round(r.right)}`] : []; }), sel)); } };
  for (const [done, map, r] of ends) {
    const g = await open(`${lang}-${r}`, { lang, done, view: small }); if (r === 'win') { await check(g, '.logo span, .go, .safe'); await g.page.setViewportSize(small); }
    await g.play(); await g.fill(map); await g.power(); await g.ends(r); await check(g, '.slam, .why, .go'); assert.deepEqual(g.errors, []); await g.page.context().close();
  }
  assert.deepEqual(bad, []); return open('words');
}
const tests = {
  async wholeVillage() { // all ten levels in one go, in Tamil
    const g = await open('village', { lang: 'ta' }); await g.shot('lobby');
    await g.play();
    for (const [i, map] of RIGHT.entries()) {
      await g.fill(map); await g.power(); if ([3, 7, 9].includes(i)) await g.press(); await g.ends('win'); await g.page.click('#next'); if (i < 9) await g.page.waitForSelector('#points button'); await g.page.waitForTimeout(100);
    }
    assert.equal(await g.page.getAttribute('#lamps', 'data-lit'), '10'); await g.shot('party');
    await g.play(); assert.ok(await g.page.locator('[data-p="red"]').count()); return g; // a new night begins
  },
  async mistakes() { // each mistake shows its own ending, and only wrong wires come out
    const g = await open('oops', { done: 1 }); await g.play();
    await g.fill({ red: 'a.N', black: 'a.L' }); await g.power(); await g.ends('swap'); await g.page.click('#retry'); assert.equal(await g.page.locator('#power').count(), 0);
    await g.fill({ red: 'a.L', black: 'a.N' }); await g.power(); await g.ends('win'); return g;
  },
  async dangers() {
    for (const [done, map, r] of [[5, { red: 'a.L', black: 'a.L2', red2: 'a.N', black2: 'a.N2' }, 'boom'], [4, { red: 'a.E', black: 'a.L', green: 'a.N' }, 'zap'], [6, { thin: 'a.L', black: 'a.N' }, 'burn'], [3, { red: 'a.L', loop: 's.in', black: 'a.N' }, 'stuck'], [4, { red: 'a.L', green: 'a.N', black: 'a.E' }, 'trip']]) {
      const g = await open(r, { done }); await g.play(); await g.fill(map); await g.shot('wired'); await g.power(); await g.ends(r); await g.shot('end', 700); assert.deepEqual(g.errors, []); await g.page.context().close();
    }
    return open('dangers');
  },
  async fingers() { // a real touch drag on a small phone, on the level with the most wires
    const g = await open('touch', { lang: 'ta', done: 9, view: { width: 360, height: 640 }, touch: true }), cdp = await g.page.context().newCDPSession(g.page);
    const mid = async (s) => { const b = await g.page.locator(s).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    await g.page.tap('#play'); await g.page.waitForSelector('#points button'); await g.page.waitForTimeout(150);
    for (const [k, v] of Object.entries(RIGHT[9])) { const a = await mid(`[data-p="${k}"]`), b = await mid(`[data-h="${v}"]`); await send('touchStart', a); for (const u of [0.3, 0.7, 1]) await send('touchMove', { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }); await send('touchEnd'); }
    await g.page.tap('#power'); await g.page.tap('#press'); await g.ends('win'); return g;
  },
  async realLever() { // the breaker's own lever switches the power on, but only when every terminal has a wire
    const g = await open('lever', { done: 1 }); await g.play(); const box = async () => { const a = await g.page.locator('[data-h="a.L"]').boundingBox(), b = await g.page.locator('[data-h="a.N"]').boundingBox(); await g.page.mouse.click((a.x + b.x) / 2 + 29, 680); };
    await box(); await g.page.waitForTimeout(150); assert.equal(await g.page.locator('.lost, .won').count(), 0);
    await g.fill({ red: 'a.L', black: 'a.N' }); await box(); await g.ends('win'); return g;
  },
  wordsTa: () => bigWords('ta'), wordsHi: () => bigWords('hi'), wordsEn: () => bigWords('en'),
  async tapsAndKeys() { // no dragging: tap a wire, tap a terminal; or use only the keyboard
    const g = await open('taps', { lang: 'hi', done: 1 }); await g.play();
    const at = async (s) => { const b = await g.page.locator(s).boundingBox(); await g.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    await at('[data-p="red"]'); await g.page.waitForTimeout(80); await at('[data-h="a.L"]');
    await g.page.focus('[data-p="black"]'); await g.page.keyboard.press('Enter'); await g.page.focus('[data-h="a.N"]'); await g.page.keyboard.press('Enter');
    await g.power(); await g.ends('win'); return g;
  },
};
let failed = 0;
for (const [name, run] of Object.entries(tests)) if (!only || only === name) {
  try { const g = await run(); assert.deepEqual(g.errors, []); await g.page.context().close(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, e.message.slice(0, 400)); }
}
await browser.close(); process.exit(failed ? 1 : 0);
export { };

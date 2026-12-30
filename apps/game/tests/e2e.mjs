// Plays the built game with real drags and taps. Run: npm run build && npm run e2e [test]
// Needs Playwright with Chromium. Screenshots go to $SHOTS if set.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS, only = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
const url = new URL('../dist/index.html', import.meta.url).href;
/** The same page with every letter `k` times larger, as on a phone set to large text. Written once per run. */
const made = {}, large = (k) => {
  if (!made[k]) { const file = join(tmpdir(), `current-${process.pid}-${k}.html`); writeFileSync(file, readFileSync(new URL(url), 'utf8').replace(/<style[^>]*>[^]*?<\/style>/g, (css) => css.replace(/font-size:\s*([^;}]+)/g, `font-size:calc(($1)*${k})`).replace(/font:\s*700 18px/g, `font:700 ${18 * k}px`))); process.on('exit', () => rmSync(file, { force: true })); made[k] = pathToFileURL(file).href; }
  return made[k];
};
/** The right terminal for each wire, level by level. */
const RIGHT = [{ red: 'a.L' }, { red: 'a.L', black: 'a.N' }, { red: 'a.L', black: 'a.N' }, { red: 's.in', loop: 'a.L', black: 'a.N' }, { red: 'a.L', black: 'a.N', green: 'a.E' }, { red: 'a.L', black: 'a.N', red2: 'a.L2', black2: 'a.N2' },
  { red: 'a.L', black: 'a.N' }, { red: 's.in', loop: 'a.L', black: 'a.N', green: 'a.E' }, { red: 'a.L', black: 'a.N', green: 'a.E' }, { red: 's.in', loop: 'a.L', black: 'a.N', green: 'a.E' }];

async function open(name, { lang = 'en', done = 0, view = { width: 390, height: 844 }, scale = 1, touch = false, slow = 0, text = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, ignoreHTTPSErrors: true, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce' });
  await ctx.addInitScript(([l, d]) => { if (!localStorage.getItem('current.lang')) { localStorage.setItem('current.lang', l); localStorage.setItem('current.done', d); } }, [lang, String(done)]);
  if (slow) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, async (r) => { await new Promise((ok) => setTimeout(ok, slow)); await r.continue(); });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/ERR_|net::/.test(m.text()) && errors.push(m.text()));
  let from = url;
  if (text !== 1) { // Android makes every letter bigger, also those whose size the game sets itself
    from = large(text);
    await page.addInitScript((k) => { // sizes set by script grow too
      const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style');
      Object.defineProperty(HTMLElement.prototype, 'style', { ...d, get() {
        return new Proxy(d.get.call(this), { get: (t, key) => { const v = t[key]; return typeof v === 'function' ? v.bind(t) : v; }, set: (t, key, v) => { t[key] = key === 'fontSize' && v ? `${parseFloat(v) * k}px` : v; return true; } });
      } });
    }, text);
  }
  await page.goto(from, { waitUntil: 'commit' }); await page.waitForSelector('#play'); if (!slow) await page.evaluate(() => document.fonts.ready);
  const mid = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const g = {
    page, errors, name,
    shot: async (n, ms = 350) => { if (shots) { await page.waitForTimeout(ms); await page.screenshot({ path: `${shots}/${name}-${n}.png` }); } },
    play: async () => { await page.click('#play'); await page.waitForSelector('#points button'); await page.waitForTimeout(process.env.MOTION ? 1500 : 120); },
    drag: async (plug, hole) => { const a = await mid(`[data-p="${plug}"]`), b = await mid(`[data-h="${hole}"]`); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b); await page.mouse.up(); },
    fill: async (map) => { for (const [p, h] of Object.entries(map)) await g.drag(p, h); },
    power: () => page.click('#power', { timeout: 8000 }),
    /** Words that leave the screen, touch the button, or do not fit in it. */
    outside: (sel) => page.evaluate((sel) => {
      const box = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }, one = (q) => document.querySelector(q), out = [];
      for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`${e.textContent} ${Math.round(r.left)} to ${Math.round(r.right)}`); }
      const go = one('.go')?.getBoundingClientRect(), why = one('.why')?.getBoundingClientRect(); if (go && box(one('.go span')).width > go.width - 12) out.push('the button is too narrow');
      if (document.querySelector('#play') && Math.abs(go.left + go.right - innerWidth) > 4) out.push('the button is not in the middle');
      if (go && why && why.bottom > go.top + 0.5 && why.right > go.left && why.left < go.right) out.push('the words touch the button'); return out;
    }, sel),
    press: () => page.click('#press', { timeout: 8000 }),
    ends: async (r) => { await page.waitForSelector(r === 'win' ? '.won #next' : `.lost.${r} #retry`, { timeout: 10000 }); },
  };
  return g;
}
/** Every ending of one language stays on the screen: on the smallest phone, sideways, and with the large text many people set on their phone. */
async function bigWords(lang, text = 1) {
  const ends = [[6, { red: 'a.N', thin: 'a.L' }, 'dark'], [5, { red: 'a.L', black: 'a.L2', red2: 'a.N', black2: 'a.N2' }, 'boom'], [4, { red: 'a.L', green: 'a.N', black: 'a.E' }, 'trip'], [4, { red: 'a.E', black: 'a.L', green: 'a.N' }, 'zap'], [6, { thin: 'a.L', black: 'a.N' }, 'burn'], [1, { red: 'a.N', black: 'a.L' }, 'swap'], [3, { red: 'a.L', loop: 's.in', black: 'a.N' }, 'stuck'], [1, { red: 'a.L', black: 'a.N' }, 'win']];
  const bad = [], small = { width: text > 1 ? 360 : 320, height: text > 1 ? 740 : 568 }, flat = { width: 844, height: 390 };
  const check = async (g, sel) => { for (const v of [small, flat]) { await g.page.setViewportSize(v); await g.page.waitForTimeout(50); await g.shot(v.width, 50); bad.push(...(await g.outside(sel)).map((x) => `${g.name} ${v.width}: ${x}`)); } };
  for (const [done, map, r] of ends) {
    const g = await open(`${lang}${text > 1 ? '-large' : ''}-${r}`, { lang, done, view: small, text }); if (r === 'win') { await check(g, '.logo span, .go, .safe'); await g.page.setViewportSize(small); }
    await g.play(); await check(g, '.job h2, .job p'); await g.page.setViewportSize(small); await g.page.waitForTimeout(50); await g.fill(map); if (r === 'win') { await check(g, '.go'); await g.page.setViewportSize(small); await g.page.waitForTimeout(50); } await g.power(); await g.ends(r); await check(g, '.slam, .why, .go'); assert.deepEqual(g.errors, []); await g.page.context().close();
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
  largeTa: () => bigWords('ta', 1.3), largeHi: () => bigWords('hi', 1.3), largeEn: () => bigWords('en', 1.3),
  async lateLetters() { // Tamil and Hindi letters arrive over the network only when somebody asks for them
    const g = await open('late', { view: { width: 320, height: 640 }, slow: 900 });
    for (const lang of ['hi', 'ta', 'en']) { await g.page.evaluate((l) => { while (document.documentElement.lang !== l) document.querySelector('#lang').click(); }, lang); await g.page.waitForTimeout(1500); assert.deepEqual(await g.outside('.logo span, .go, .safe'), []); }
    return g;
  },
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

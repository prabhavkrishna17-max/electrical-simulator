// Plays the built game with real drags and taps. Run: npm run build && npm run e2e [test]
// Needs Playwright with Chromium. Screenshots go to $SHOTS if set.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS,
  only = process.argv[2];
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
// The game is opened from a web address, as players do. Opened as a file, Chromium sometimes forgets what a test stored.
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
/** The same page with every letter `k` times larger, as on a phone set to large text. */
const large = (k) =>
  html.replace(/<style[^>]*>[^]*?<\/style>/g, (css) =>
    css.replace(/font-size:\s*([^;}]+)/g, `font-size:calc(($1)*${k})`).replace(/font:\s*700 18px/g, `font:700 ${18 * k}px`),
  );
const pages = { 1: html };
const server = createServer((ask, answer) => {
  const k = Number(ask.url.slice(1));
  answer.setHeader('content-type', 'text/html; charset=utf-8');
  answer.end(k ? (pages[k] ??= large(k)) : '');
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
/** The right terminal for each wire, level by level. */
const RIGHT = [
  { red: 'a.L' },
  { red: 'a.L', black: 'a.N' },
  { red: 'a.L', black: 'a.N' },
  { red: 's.in', loop: 'a.L', black: 'a.N' },
  { red: 'a.L', black: 'a.N', green: 'a.E' },
  { red: 'a.L', black: 'a.N', red2: 'a.L2', black2: 'a.N2' },
  { red: 'a.L', black: 'a.N' },
  { red: 's.in', loop: 'a.L', black: 'a.N', green: 'a.E' },
  { red: 'a.L', black: 'a.N', green: 'a.E' },
  { red: 's.in', loop: 'a.L', black: 'a.N', green: 'a.E' },
];

async function open(
  name,
  { lang = 'en', done = 0, view = { width: 390, height: 844 }, scale = 1, touch = false, text = 1 } = {},
) {
  const ctx = await browser.newContext({
    viewport: view,
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
    ignoreHTTPSErrors: true,
    reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
  });
  await ctx.addInitScript(
    ([l, d]) => {
      if (!localStorage.getItem('current.lang')) {
        localStorage.setItem('current.lang', l);
        localStorage.setItem('current.done', d);
      }
    },
    [lang, String(done)],
  );
  const page = await ctx.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|net::/.test(m.text()) && errors.push(m.text()));
  if (text !== 1) {
    await page.addInitScript((k) => {
      // sizes set by script grow too
      const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style');
      Object.defineProperty(HTMLElement.prototype, 'style', {
        ...d,
        get() {
          return new Proxy(d.get.call(this), {
            get: (t, key) => {
              const v = t[key];
              return typeof v === 'function' ? v.bind(t) : v;
            },
            set: (t, key, v) => {
              t[key] = key === 'fontSize' && v ? `${parseFloat(v) * k}px` : v;
              return true;
            },
          });
        },
      });
    }, text);
  }
  await page.goto(url + text, { waitUntil: 'commit' });
  await page.waitForSelector('#play');
  await page.evaluate(() => document.fonts.ready);
  const mid = async (sel) => {
    const b = await page.locator(sel).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const g = {
    page,
    errors,
    name,
    shot: async (n, ms = 350) => {
      if (shots) {
        await page.waitForTimeout(ms);
        await page.screenshot({ path: `${shots}/${name}-${n}.png` });
      }
    },
    play: async () => {
      await page.click('#play');
      await page.waitForSelector('#points button');
      await page.waitForTimeout(process.env.MOTION ? 1500 : 120);
    },
    drag: async (plug, hole) => {
      const a = await mid(`[data-p="${plug}"]`),
        b = await mid(`[data-h="${hole}"]`);
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 4) return;
      /* it is there already */ await page.mouse.move(...a);
      await page.mouse.down();
      await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      await page.mouse.move(...b);
      await page.mouse.up();
    },
    fill: async (map) => {
      for (const [p, h] of Object.entries(map)) await g.drag(p, h);
    },
    power: () => page.click('#power', { timeout: 8000 }),
    /** Words that leave the screen, touch the button, or do not fit in it. */
    outside: (sel) =>
      page.evaluate((sel) => {
        const box = (e) => {
            const r = document.createRange();
            r.selectNodeContents(e);
            return r.getBoundingClientRect();
          },
          one = (q) => document.querySelector(q),
          out = [];
        for (const e of document.querySelectorAll(sel)) {
          const r = e.getBoundingClientRect();
          if (
            r.left < -1 ||
            r.right > innerWidth + 1 ||
            (!e.closest('.nights, .rows') && (r.top < -1 || r.bottom > innerHeight + 1))
          )
            out.push(`${e.textContent} ${Math.round(r.left)} to ${Math.round(r.right)}`);
        }
        for (const e of document.querySelectorAll('.side span'))
          if (box(e).right > e.closest('button').getBoundingClientRect().right - 4)
            out.push(`${e.textContent} is too wide for its button`);
        const go = one('.go')?.getBoundingClientRect(),
          why = one('.why')?.getBoundingClientRect();
        if (go && box(one('.go span')).width > go.width - 12) out.push('the button is too narrow');
        if (one('#play') && Math.abs(go.left + go.right - innerWidth) > 4) out.push('the button is not in the middle');
        if (go && why && why.bottom > go.top + 0.5 && why.right > go.left && why.left < go.right)
          out.push('the words touch the button');
        return out;
      }, sel),
    press: () => page.click('#press', { timeout: 8000 }),
    ends: async (r) => {
      await page.waitForSelector(r === 'win' ? '.won #next' : `.lost.${r} #retry`, { timeout: 10000 });
    },
  };
  return g;
}
/** Every ending of one language stays on the screen: on the smallest phone, sideways, and with the large text many people set on their phone. */
async function bigWords(lang, text = 1) {
  const ends = [
    [6, { red: 'a.N', thin: 'a.L' }, 'dark'],
    [5, { red: 'a.L', black: 'a.L2', red2: 'a.N', black2: 'a.N2' }, 'boom'],
    [4, { red: 'a.L', green: 'a.N', black: 'a.E' }, 'trip'],
    [4, { red: 'a.E', black: 'a.L', green: 'a.N' }, 'zap'],
    [6, { thin: 'a.L', black: 'a.N' }, 'burn'],
    [1, { red: 'a.N', black: 'a.L' }, 'swap'],
    [3, { red: 'a.L', loop: 's.in', black: 'a.N' }, 'stuck'],
    [1, { red: 'a.L', black: 'a.N' }, 'win'],
  ];
  const bad = [],
    small = { width: text > 1 ? 360 : 320, height: text > 1 ? 740 : 568 },
    flat = { width: 844, height: 390 };
  const check = async (g, sel) => {
    for (const v of [small, flat]) {
      await g.page.setViewportSize(v);
      await g.page.waitForTimeout(50);
      await g.shot(v.width, 50);
      bad.push(...(await g.outside(sel)).map((x) => `${g.name} ${v.width}: ${x}`));
    }
  };
  for (const [done, map, r] of ends) {
    const g = await open(`${lang}${text > 1 ? '-large' : ''}-${r}`, { lang, done, view: small, text });
    if (r === 'win') {
      await check(g, '.logo span, #play, #play small, .side, .side span, .safe');
      await g.page.setViewportSize(small);
      await g.page.click('#map');
      await check(g, 'header h2, .total, .nights h3, .tile strong');
      await g.page.click('#back');
      await g.page.click('#settings');
      await check(g, 'header h2, .row span');
      await g.page.click('#back');
      await g.page.setViewportSize(small);
      await g.page.waitForSelector('#play');
    }
    await g.play();
    await check(g, '.job small, .job h2, .job p');
    await g.page.setViewportSize(small);
    await g.page.waitForTimeout(50);
    await g.fill(map);
    if (r === 'win') {
      await check(g, '.go');
      await g.page.setViewportSize(small);
      await g.page.waitForTimeout(50);
    }
    await g.power();
    await g.ends(r);
    await check(g, '.slam, .why, .go, .side');
    assert.deepEqual(g.errors, []);
    await g.page.context().close();
  }
  assert.deepEqual(bad, []);
  return open('words');
}
const tests = {
  async wholeVillage() {
    // all ten levels in one go, in Tamil
    const g = await open('village', { lang: 'ta' });
    await g.shot('lobby');
    await g.play();
    for (const [i, map] of RIGHT.entries()) {
      await g.fill(map);
      await g.power();
      if ([3, 7, 9].includes(i)) await g.press();
      await g.ends('win');
      await g.page.click('#next');
      if (i < 9) await g.page.waitForSelector('#points button');
      await g.page.waitForTimeout(100);
    }
    assert.equal(await g.page.getAttribute('#lamps', 'data-lit'), '10');
    await g.shot('party');
    await g.play();
    assert.ok(await g.page.locator('[data-p="red"]').count());
    return g; // a new night begins
  },
  async mistakes() {
    // each mistake shows its own ending, and only wrong wires come out
    const g = await open('oops', { done: 1 });
    await g.play();
    await g.fill({ red: 'a.N', black: 'a.L' });
    await g.power();
    await g.ends('swap');
    await g.page.click('#retry');
    assert.equal(await g.page.locator('#power').count(), 0);
    await g.fill({ red: 'a.L', black: 'a.N' });
    await g.power();
    await g.ends('win');
    return g;
  },
  async dangers() {
    for (const [done, map, r] of [
      [5, { red: 'a.L', black: 'a.L2', red2: 'a.N', black2: 'a.N2' }, 'boom'],
      [4, { red: 'a.E', black: 'a.L', green: 'a.N' }, 'zap'],
      [6, { thin: 'a.L', black: 'a.N' }, 'burn'],
      [3, { red: 'a.L', loop: 's.in', black: 'a.N' }, 'stuck'],
      [4, { red: 'a.L', green: 'a.N', black: 'a.E' }, 'trip'],
    ]) {
      const g = await open(r, { done });
      await g.play();
      await g.fill(map);
      await g.shot('wired');
      await g.power();
      await g.ends(r);
      await g.shot('end', 700);
      assert.deepEqual(g.errors, []);
      await g.page.context().close();
    }
    return open('dangers');
  },
  async fingers() {
    // a real touch drag on a small phone, on the level with the most wires
    const g = await open('touch', { lang: 'ta', done: 9, view: { width: 360, height: 640 }, touch: true }),
      cdp = await g.page.context().newCDPSession(g.page);
    const mid = async (s) => {
        const b = await g.page.locator(s).boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      },
      send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    await g.page.tap('#play');
    await g.page.waitForSelector('#points button');
    await g.page.waitForTimeout(150);
    for (const [k, v] of Object.entries(RIGHT[9])) {
      const a = await mid(`[data-p="${k}"]`),
        b = await mid(`[data-h="${v}"]`);
      await send('touchStart', a);
      for (const u of [0.3, 0.7, 1]) await send('touchMove', { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
      await send('touchEnd');
    }
    // a second finger resting on the glass must not leave a wire in the air
    const palm = { x: 180, y: 120, id: 1 };
    const a = await mid('[data-p="red"]');
    const two = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await two('touchStart', [palm]);
    await two('touchStart', [palm, { ...a, id: 2 }]);
    await two('touchMove', [palm, { x: a.x, y: a.y + 40, id: 2 }]);
    await two('touchEnd', [palm]);
    await two('touchEnd', []);
    assert.equal(await g.page.locator('#power').count(), 1);
    await g.page.tap('#power');
    await g.page.tap('#press');
    await g.ends('win');
    return g;
  },
  async realLever() {
    // the breaker's own lever switches the power on, but only when every terminal has a wire
    const g = await open('lever', { done: 1 });
    await g.play();
    const box = async () => {
      const a = await g.page.locator('[data-h="a.L"]').boundingBox(),
        b = await g.page.locator('[data-h="a.N"]').boundingBox();
      await g.page.mouse.click((a.x + b.x) / 2 + 29, 680);
    };
    await box();
    await g.page.waitForTimeout(150);
    assert.equal(await g.page.locator('.lost, .won').count(), 0);
    await g.fill({ red: 'a.L', black: 'a.N' });
    await box();
    await g.ends('win');
    return g;
  },
  wordsTa: () => bigWords('ta'),
  wordsHi: () => bigWords('hi'),
  wordsEn: () => bigWords('en'),
  largeTa: () => bigWords('ta', 1.3),
  largeHi: () => bigWords('hi', 1.3),
  largeEn: () => bigWords('en', 1.3),
  async offline() {
    // the game asks the network for nothing, and brings its own letters
    const g = await open('offline', { lang: 'ta', done: 3 }),
      asked = [];
    g.page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && r.url() !== g.page.url()) asked.push(r.url());
    });
    await g.page.reload();
    await g.page.waitForSelector('#play');
    for (const lang of ['ta', 'hi', 'en']) {
      await g.page.evaluate((l) => {
        while (document.documentElement.lang !== l) document.querySelector('#lang').click();
      }, lang);
      await g.page.evaluate(() => document.fonts.ready);
      assert.deepEqual(await g.outside('.logo span, .go, .safe'), []);
    }
    const fonts = await g.page.evaluate(() => [...document.fonts].map((f) => f.status));
    assert.deepEqual(fonts, ['loaded', 'loaded', 'loaded']);
    assert.deepEqual(asked, []);
    await g.play();
    return g;
  },
  async repairs() {
    // the second night: every board arrives with a mistake inside; power is offered only after something was changed
    const g = await open('repairs', { lang: 'hi', done: 10 });
    await g.play();
    for (const [i, map] of RIGHT.entries()) {
      assert.equal(await g.page.locator('#power').count(), 0, `job ${i}`);
      await g.shot(i);
      await g.fill(i ? map : { red: 'a.L', black: 'a.N' });
      await g.power();
      if ([3, 7, 9].includes(i)) await g.press();
      await g.ends('win');
      assert.equal(await g.page.locator('.stars .on').count(), 3);
      await g.page.click('#next');
      if (i < 9) await g.page.waitForSelector('#points button');
      await g.page.waitForTimeout(100);
    }
    assert.equal(await g.page.getAttribute('#lamps', 'data-lit'), '10');
    return g;
  },
  async stars() {
    // one star less for each mistake; a finished place can be played again for a better result, and the night stays where it was
    const g = await open('stars', { done: 2 });
    await g.play();
    await g.fill({ red: 'a.N', black: 'a.L' });
    await g.power();
    await g.ends('swap');
    await g.page.click('#retry');
    await g.fill(RIGHT[2]);
    await g.power();
    await g.ends('win');
    assert.equal(await g.page.locator('.stars .on').count(), 2);
    await g.page.click('#map'); // from here straight to the list of levels
    const on = (n) => g.page.locator(`[data-level="${n}"] .stars .on`).count();
    assert.equal(await g.page.locator('.tile').count(), 20); // this night and the next
    assert.equal(await g.page.locator('.tile[disabled]').count(), 16);
    assert.equal(await g.page.locator('.tile.now b').textContent(), '4');
    assert.equal(await on(2), 2);
    assert.match(await g.page.textContent('.total'), /^2$/);
    await g.shot('levels');
    await g.page.click('[data-level="2"]');
    await g.page.waitForSelector('#points button');
    assert.match(await g.page.textContent('.job small'), /3$/);
    await g.page.waitForTimeout(120);
    await g.fill(RIGHT[2]);
    await g.power();
    await g.ends('win');
    await g.page.click('#next'); // on to the next level, which is the one still open
    await g.page.waitForSelector('#points button');
    assert.match(await g.page.textContent('.job small'), /4$/);
    await g.page.click('#back'); // back to the list, because the level was opened there
    assert.equal(await on(2), 3);
    assert.equal(await g.page.evaluate(() => localStorage.getItem('current.done')), '3');
    await g.page.reload();
    assert.match(await g.page.textContent('#play small'), /4$/);
    await g.page.click('#map');
    assert.equal(await on(2), 3);
    return g; // and the phone remembers it
  },
  async settings() {
    const g = await open('settings', { done: 7 }),
      at = (k) => g.page.evaluate((k) => localStorage.getItem(`current.${k}`), k);
    await g.page.click('#settings');
    await g.page.click('#sound');
    assert.equal(await at('mute'), '1');
    await g.page.click('#voice');
    assert.equal(await at('voice'), '0');
    await g.page.click('#lang');
    assert.equal(await at('lang'), 'ta');
    await g.page.click('#restart');
    await g.page.click('#no');
    assert.equal(await at('done'), '7');
    await g.page.click('#restart');
    await g.page.click('#yes');
    await g.page.waitForSelector('#play');
    assert.equal(await at('done'), '0');
    assert.match(await g.page.textContent('#play small'), /1$/);
    return g;
  },
  async phoneBack() {
    // the phone's back button leaves the level, not the game
    const g = await open('back', { done: 1 });
    await g.play();
    await g.page.evaluate(() => history.back());
    await g.page.waitForSelector('#play', { timeout: 4000 });
    await g.page.click('#map');
    await g.page.evaluate(() => history.back());
    await g.page.waitForSelector('#play', { timeout: 4000 });
    await g.play();
    // Back and at once Play again: the level must stay open
    await g.page.evaluate(async () => {
      document.querySelector('#back').click();
      while (!document.querySelector('#play')) await new Promise(requestAnimationFrame);
      document.querySelector('#play').click();
    });
    await g.page.waitForTimeout(600);
    assert.ok(await g.page.locator('#points button').count());
    await g.page.click('#back');
    await g.page.waitForSelector('#play', { timeout: 4000 });
    return g;
  },
  async battery() {
    // when nothing moves, nothing is drawn; the phone may also take the graphics away and give them back
    const g = await open('battery', { done: 1 });
    await g.play();
    await g.page.waitForTimeout(2500);
    const drawn = await g.page.evaluate(async () => {
      const c = document.querySelector('#world').getContext('webgl2');
      let n = 0;
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced']) {
        const f = c[k];
        c[k] = function (...a) {
          n++;
          return f.apply(this, a);
        };
      }
      await new Promise((ok) => setTimeout(ok, 800));
      return n;
    });
    assert.equal(drawn, 0);
    const light = async () => {
      const png = (await g.page.screenshot({ clip: { x: 40, y: 340, width: 300, height: 300 } })).toString('base64');
      return g.page.evaluate(async (b) => {
        const i = new Image();
        i.src = `data:image/png;base64,${b}`;
        await i.decode();
        const e = document.createElement('canvas'),
          q = e.getContext('2d');
        e.width = e.height = 60;
        q.drawImage(i, 0, 0, 60, 60);
        const d = q.getImageData(0, 0, 60, 60).data;
        let s = 0;
        for (let k = 0; k < d.length; k += 4) s += d[k];
        return s / 3600;
      }, png);
    };
    const before = await light();
    await g.page.evaluate(async () => {
      const x = document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context');
      x.loseContext();
      await new Promise((ok) => setTimeout(ok, 300));
      x.restoreContext();
    });
    await g.page.waitForTimeout(2500);
    const after = await light();
    await g.shot('again');
    assert.ok(before > 60 && Math.abs(after - before) < 8, `${before} ${after}`);
    await g.fill(RIGHT[1]);
    await g.power();
    await g.ends('win');
    g.errors.length = 0;
    return g;
  },
  async tapsAndKeys() {
    // no dragging: tap a wire, tap a terminal; or use only the keyboard
    const g = await open('taps', { lang: 'hi', done: 1 });
    await g.play();
    const at = async (s) => {
      const b = await g.page.locator(s).boundingBox();
      await g.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    };
    await at('[data-p="red"]');
    await g.page.waitForTimeout(80);
    await at('[data-h="a.L"]');
    await g.page.focus('[data-p="black"]');
    await g.page.keyboard.press('Enter');
    await g.page.focus('[data-h="a.N"]');
    await g.page.keyboard.press('Enter');
    await g.power();
    await g.ends('win');
    return g;
  },
};
let failed = 0;
for (const [name, run] of Object.entries(tests))
  if (!only || only === name) {
    try {
      const g = await run();
      assert.deepEqual(g.errors, []);
      await g.page.context().close();
      console.log('ok  ', name);
    } catch (e) {
      failed++;
      console.log('FAIL', name, e.message.slice(0, 400));
    }
  }
await browser.close();
process.exit(failed ? 1 : 0);
export {};

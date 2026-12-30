// Plays the built game with real drags and taps. Run: npm run build && npm run e2e [test ...]
// Needs Playwright with Chromium. Screenshots go to $SHOTS if set.
import { createRequire } from 'node:module';
import { AsyncLocalStorage } from 'node:async_hooks';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as sources } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS,
  only = process.argv.slice(2);
/** Each worker has a browser of its own: one browser draws only one page at a time. */
const browser = new AsyncLocalStorage(),
  launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// The game is opened from a web address, as players do. Opened as a file, Chromium sometimes forgets what a test stored.
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
/** The same page with every letter `k` times larger, as on a phone set to large text. Sizes in em follow their parent by themselves. */
const large = (k) =>
  html.replace(/<style[^>]*>[^]*?<\/style>/g, (css) =>
    css
      .replace(/font-size:\s*([^;}]+)/g, (all, v) => (/\dem/.test(v) ? all : `font-size:calc((${v})*${k})`))
      .replace(/font:\s*700 18px/g, `font:700 ${18 * k}px`),
  );
const pages = { 1: html };
const server = createServer((ask, answer) => {
  const k = Number(ask.url.slice(1));
  answer.setHeader('content-type', 'text/html; charset=utf-8');
  answer.end(k ? (pages[k] ??= large(k)) : '');
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
// Which place calls for a repair is the game's choice, so ask the game itself. The wiring below is written by hand.
const src = await sources({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
const { call } = await src.ssrLoadModule('/src/jobs.ts'),
  { LEVELS } = await src.ssrLoadModule('/src/levels.ts');
await src.close();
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
  { red: 'a.1', link: 'b.1', black: 'b.2' },
  { red: 'a.L', black: 'a.N' },
  { one: 't.1', two: 't.2', loop: 'a.L' },
  { a1: 'kettle.L', a2: 'mixer.L', b1: 'oven.L', b2: 'fridge.L' },
  { black: 'a.N', link: 'y-', red: 'a.L' },
  { safeRed: 'a.L', safeBlack: 'a.N' },
  { red: 'c.1', engine: 'c.2', loop: 'a.L' },
  { red: 'p.in', loop1: 'q.in', loop2: 'a.L' },
  { red: 'm.U', yellow: 'm.V', blue: 'm.W' },
  { red: 'f.1', yellow: 'f.2', blue: 'f.3', black: 'star' },
];
/** How often the player has to press something after the power is on. */
const PRESSES = { 3: 1, 7: 1, 9: 1, 12: 2, 15: 1, 16: 1, 17: 2 };
/** One wrong wiring for each ending: level (from 0), wiring, presses until it shows. */
const ENDS = {
  dark: [6, { red: 'a.N', thin: 'a.L' }],
  boom: [5, { red: 'a.L', black: 'a.L2', red2: 'a.N', black2: 'a.N2' }],
  trip: [4, { red: 'a.L', green: 'a.N', black: 'a.E' }],
  zap: [4, { red: 'a.E', black: 'a.L', green: 'a.N' }],
  burn: [6, { thin: 'a.L', black: 'a.N' }],
  swap: [1, { red: 'a.N', black: 'a.L' }],
  stuck: [3, { red: 'a.L', loop: 's.in', black: 'a.N' }],
  pop: [10, { link: 'a.1', red: 'b.1', black: 'b.2' }],
  weak: [11, { thin: 'a.L', thinBlack: 'a.N' }],
  half: [12, { one: 'a.L', two: 't.2', loop: 't.1' }, 2],
  over: [13, { a1: 'kettle.L', a2: 'oven.L', b1: 'mixer.L', b2: 'fridge.L' }],
  guard: [15, { red: 'a.L', black: 'a.N' }, 1],
  cut: [16, { red: 'a.L', engine: 'c.1', loop: 'c.2' }, 1],
  nostop: [17, { red: 'a.L', loop1: 'q.in', loop2: 'p.in' }, 1],
  back: [18, { yellow: 'm.U', red: 'm.V', blue: 'm.W' }],
};

async function open(
  name,
  {
    lang = 'en',
    done = 0,
    view = { width: 390, height: 844 },
    // words and buttons keep their places with half the dots, and the picture is drawn four times faster
    scale = shots ? 1 : 0.5,
    touch = false,
    text = 1,
    motion = !!process.env.MOTION,
  } = {},
) {
  const ctx = await browser.getStore().newContext({
    viewport: view,
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
    ignoreHTTPSErrors: true,
    reducedMotion: motion ? 'no-preference' : 'reduce',
  });
  await ctx.addInitScript(
    ([l, d]) => {
      if (!localStorage.getItem('current.lang')) {
        localStorage.setItem('current.lang', l);
        localStorage.setItem('current.version', '2');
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
      await page.waitForTimeout(motion ? 1500 : 120);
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
    /** Open a level from the list, from wherever we are. */
    level: async (n) => {
      if (!(await page.locator('[data-level]').count())) {
        if (await page.locator('#retry').count()) await page.click('#retry');
        if (await page.locator('#back').count()) await page.click('#back');
        if (await page.locator('#map').count()) await page.click('#map');
      }
      await page.click(`[data-level="${n}"]`);
      await page.waitForSelector('#points button');
      await page.waitForTimeout(120);
    },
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
            (!e.closest('.nights, .rows, .tile') && (r.top < -1 || r.bottom > innerHeight + 1))
          )
            out.push(`${e.textContent} ${Math.round(r.left)} to ${Math.round(r.right)}`);
        }
        for (const e of document.querySelectorAll('.calls strong, .calls small'))
          if (box(e).right > e.parentElement.getBoundingClientRect().right + 1)
            out.push(`${e.textContent} is too wide for its card`);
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
    /** Power on, press what has to be pressed, and wait for the end. */
    run: async (r, presses = 0) => {
      await g.power();
      for (let i = 0; i < presses; i++) {
        await g.press();
        await page.waitForSelector('#press', { state: 'detached' });
      }
      await g.ends(r);
    },
    /** Wire the board of this level correctly. */
    solve: async (level) => {
      await g.fill(RIGHT[level]);
      await g.run('win', PRESSES[level]);
    },
    ends: async (r) => {
      await page.waitForSelector(r === 'win' ? '.won #next' : `.lost.${r} #retry`, { timeout: 10000 });
    },
  };
  return g;
}
const small = (text) => ({ width: text > 1 ? 360 : 320, height: text > 1 ? 740 : 568 }),
  flat = { width: 844, height: 390 };
/** Notes everything that does not fit: on the smallest phone, sideways, and with the large text many people set on their phone. */
async function check(g, sel, bad, text) {
  for (const v of [flat, small(text)]) {
    await g.page.setViewportSize(v);
    await g.page.waitForTimeout(50);
    await g.shot(`${bad.at}-${v.width}`, 50);
    bad.push(...(await g.outside(sel)).map((x) => `${g.name} ${bad.at} ${v.width}: ${x}`));
  }
}
/** The first screen, the list of levels and the settings. */
async function sheets(lang, text = 1) {
  const bad = [],
    g = await open(`sheets-${lang}${text > 1 ? '-large' : ''}`, { lang, done: 12, view: small(text), text });
  bad.at = 'lobby';
  await check(g, '.logo span, #play, #play small, .side, .side span, .safe', bad, text);
  await g.page.click('#map');
  bad.at = 'levels';
  await check(g, 'header h2, .total, .nights h3, .tile strong, .tile em, .calls, .calls strong, .calls small', bad, text);
  await g.page.click('#back');
  await g.page.click('#settings');
  bad.at = 'settings';
  await check(g, 'header h2, .row span', bad, text);
  assert.deepEqual([...bad], []);
  return g;
}
/** What each mistake says: the first or the second half of them. */
async function endings(lang, part, text = 1) {
  const bad = [],
    g = await open(`ends-${lang}${part}${text > 1 ? '-large' : ''}`, { lang, done: 20, view: small(text), text });
  for (const [r, [level, map, presses]] of Object.entries(ENDS).slice(part * 8, part * 8 + 8)) {
    bad.at = r;
    await g.level(level);
    await g.fill(map);
    await g.run(r, presses);
    await check(g, '.slam, .why, .go, .side', bad, text);
  }
  assert.deepEqual([...bad], []);
  return g;
}
/** Five levels in a row, as a player does them. Task, button, press and win of each one must fit the phone. */
async function walk(lang, from, text = 1) {
  const g = await open(`walk-${lang}${from}`, { lang, done: from, view: small(text), text }),
    bad = [];
  await g.play();
  for (let i = from; i < from + 5; i++) {
    bad.at = `level${i + 1}`;
    await check(g, '.job small, .job h2, .job p', bad, text);
    await g.fill(RIGHT[i]);
    await check(g, '.go', bad, text);
    await g.power();
    for (let k = 0; k < (PRESSES[i] ?? 0); k++) {
      await g.page.waitForSelector('#press', { timeout: 8000 });
      bad.at = `press${i + 1}`;
      if (!k) await check(g, '.job small, .job h2, .job p', bad, text);
      await g.press();
      await g.page.waitForSelector('#press', { state: 'detached' });
    }
    await g.ends('win');
    bad.at = `won${i + 1}`;
    await check(g, '.slam, .why, .why strong, .sum, .go, .side', bad, text);
    await g.page.click('#next');
    if (i % 10 < 9) await g.page.waitForSelector('#points button');
    await g.page.waitForTimeout(100);
  }
  assert.deepEqual([...bad], []);
  if (from % 10) assert.equal(await g.page.getAttribute('#lamps', 'data-lit'), '10'); // ten levels end with a party
  await g.shot('party');
  return g;
}
/** Repair calls: every board arrives with a mistake inside; power is offered only after something was changed. */
async function repairs(from, to, lang) {
  const g = await open(`repairs${from}`, { lang, done: 20 });
  await g.page.evaluate((n) => localStorage.setItem('current.calls', n), String(from));
  await g.page.reload();
  await g.play(); // all levels are done: Play answers the next call
  for (let i = from; i < to; i++) {
    const place = LEVELS.findIndex((l) => l.id === call(i, 20).level.id);
    assert.equal(await g.page.locator('#power').count(), 0, `call ${i}`);
    assert.match(await g.page.textContent('.job small'), new RegExp(` ${i + 1}$`));
    await g.shot(i);
    await g.fill(place ? RIGHT[place] : { red: 'a.L', black: 'a.N' });
    await g.run('win', PRESSES[place]);
    assert.equal(await g.page.locator('.stars .on').count(), 3);
    await g.page.click('#next');
    await g.page.waitForSelector('#points button');
    await g.page.waitForTimeout(100);
  }
  assert.equal(await g.page.evaluate(() => localStorage.getItem('current.calls')), String(to));
  await g.page.click('#back');
  await g.page.click('#map');
  assert.match(await g.page.textContent('.total'), /^30$/);
  return g;
}
/** After each mistake the player can go on: the wrong wires come out, and the level can be won with a star less. */
async function again(ends) {
  const g = await open(ends[0], { done: 20 });
  for (const r of ends) {
    const [level, map, presses] = ENDS[r];
    await g.level(level);
    await g.fill(map);
    await g.run(r, presses);
    await g.shot(r, 700);
    await g.page.click('#retry');
    assert.equal(await g.page.locator('#power').count(), 0, r);
    await g.solve(level);
    assert.equal(await g.page.locator('.stars .on').count(), 2);
  }
  return g;
}
const tests = {
  walkTa0: () => walk('ta', 0),
  walkTa5: () => walk('ta', 5),
  walkTa10: () => walk('ta', 10, 1.3),
  walkTa15: () => walk('ta', 15, 1.3),
  walkHi0: () => walk('hi', 0),
  walkHi5: () => walk('hi', 5),
  walkHi10: () => walk('hi', 10, 1.3),
  walkHi15: () => walk('hi', 15, 1.3),
  walkEn0: () => walk('en', 0, 1.3),
  walkEn5: () => walk('en', 5, 1.3),
  walkEn10: () => walk('en', 10),
  walkEn15: () => walk('en', 15),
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
  async lesson() {
    // with everything moving, as on most phones: the lesson keeps its full size
    const g = await open('lesson', { done: 15, motion: true });
    await g.play();
    await g.fill(RIGHT[15]);
    await g.run('win', 1);
    await g.page.waitForTimeout(1500);
    await g.shot('won');
    assert.equal(await g.page.evaluate(() => getComputedStyle(document.querySelector('.why p')).fontSize), '21px');
    return g;
  },
  again: () => again(['pop', 'half', 'over', 'guard']),
  againToo: () => again(['cut', 'nostop', 'back', 'zap']),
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
  sheetsTa: () => sheets('ta'),
  endsTa0: () => endings('ta', 0),
  endsTa1: () => endings('ta', 1),
  sheetsTaLarge: () => sheets('ta', 1.3),
  endsTa0Large: () => endings('ta', 0, 1.3),
  endsTa1Large: () => endings('ta', 1, 1.3),
  sheetsHi: () => sheets('hi'),
  endsHi0: () => endings('hi', 0),
  endsHi1: () => endings('hi', 1),
  sheetsHiLarge: () => sheets('hi', 1.3),
  endsHi0Large: () => endings('hi', 0, 1.3),
  endsHi1Large: () => endings('hi', 1, 1.3),
  sheetsEn: () => sheets('en'),
  endsEn0: () => endings('en', 0),
  endsEn1: () => endings('en', 1),
  sheetsEnLarge: () => sheets('en', 1.3),
  endsEn0Large: () => endings('en', 0, 1.3),
  endsEn1Large: () => endings('en', 1, 1.3),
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
  repairs: () => repairs(0, 10, 'hi'),
  moreRepairs: () => repairs(10, 20, 'ta'),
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
    assert.equal(await g.page.locator('.tile').count(), 20);
    assert.equal(await g.page.locator('.tile[disabled]').count(), 16);
    assert.ok(await g.page.locator('#calls').isEnabled()); // three levels are done: people begin to call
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
const queue = Object.entries(tests).filter(([name]) => !only.length || only.includes(name));
await Promise.all(
  Array.from({ length: Math.min(queue.length, Number(process.env.JOBS ?? 2)) }, async () => {
    browser.enterWith(await launch());
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next;
      try {
        const g = await run();
        assert.deepEqual(g.errors, []);
        await g.page.context().close();
        console.log('ok  ', name);
      } catch (e) {
        failed++;
        console.log('FAIL', name, e.message.slice(0, 1200));
      }
    }
    await browser.getStore().close();
  }),
);
process.exit(failed ? 1 : 0);
export {};

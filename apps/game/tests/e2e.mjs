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
  { LEVELS } = await src.ssrLoadModule('/src/levels.ts'),
  { ALL, placesBefore } = await src.ssrLoadModule('/src/path.ts'),
  { guesses, GUESSABLE, SETS } = await src.ssrLoadModule('/src/guess.ts'),
  hud = await src.ssrLoadModule('/src/hud.ts'),
  { GIFTS, Night } = await src.ssrLoadModule('/src/night.ts'),
  { progress } = await src.ssrLoadModule('/src/progress.ts'),
  { WORDS } = await src.ssrLoadModule('/src/words.ts');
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
const EVERY = LEVELS.map((_, i) => i),
  number = (id) => LEVELS.findIndex((l) => l.id === id),
  places = (step) =>
    placesBefore(step)
      .map(number)
      .sort((a, b) => a - b);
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
    /** So many steps of the path are finished, each without a star. */ done = 0,
    /** What an older version of the game has left on the phone. */ old = null,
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
    ([l, kept]) => {
      if (!localStorage.getItem('current.lang')) {
        localStorage.setItem('current.lang', l);
        for (const [k, v] of Object.entries(kept)) localStorage.setItem(`current.${k}`, v);
      }
    },
    [lang, old ?? { version: '3', stars: JSON.stringify(Object.fromEntries(ALL.slice(0, done).map((x) => [x, 0]))) }],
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
    motion,
    shot: async (n, ms = 350) => {
      if (shots) {
        await page.waitForTimeout(ms);
        await page.screenshot({ path: `${shots}/${name}-${n}.png` });
      }
    },
    /** Start the next step: from the party of an idea at once, otherwise from the list of levels. */
    play: async () => {
      if (await page.locator('.shout').count()) await page.click('#play');
      else {
        await page.click('#map');
        await page.click('#learn');
      }
      await g.ready();
    },
    ready: async () => {
      await page.waitForSelector('#points button, [data-guess]');
      await page.waitForTimeout(motion ? 1500 : 150);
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
    /** Open a step from the list, from wherever we are. */
    step: async (id) => {
      if (!(await page.locator('[data-step]').count())) {
        if (await page.locator('#retry').count()) await page.click('#retry');
        if (await page.locator('#back').count()) await page.click('#back');
        if (await page.locator('#map').count()) await page.click('#map');
      }
      await page.click(`[data-step="${id}"]`);
      await g.ready();
    },
    level: (n) => g.step(`wire.${LEVELS[n].id}`),
    /** Everything in an experiment has an invisible button on it, so that is where fingers go. */
    at: (mark) => mid(`[data-mark="${mark}"]`),
    tap: async (mark) => {
      await page.mouse.click(...(await g.at(mark)));
      await page.waitForTimeout(motion ? 420 : 90);
    },
    /** Draw a wire from post to post. */
    wire: async (from, to) => {
      const [a, b] = [await g.at(`post ${from}`), await g.at(`post ${to}`)];
      await page.mouse.move(...a);
      await page.mouse.down();
      for (const u of [0.3, 0.7, 1]) await page.mouse.move(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u);
      await page.mouse.up();
      await page.waitForTimeout(motion ? 500 : 90);
    },
    /** The keyboard's way to press a mark. */
    key: async (mark) => {
      await page.focus(`[data-mark="${mark}"]`);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(motion ? 420 : 90);
    },
    /** How many steps of this experiment are done. */
    dots: (n) => page.waitForFunction((n) => document.querySelectorAll('.dots .done').length === n, n, { timeout: 30000 }),
    /** Do an experiment as the hand would show it. */
    lab: async (id) => {
      await HANDS[id](g);
      await page.waitForSelector('.won.lab #next', { timeout: 40000 }); // a busy computer draws slowly, and then everything moves slowly
    },
    /** Take the right card three times, or a wrong one in the first `wrong` rounds. */
    guess: async (set, wrong = 0, look) => {
      for (let i = 0; i < 3; i++) {
        const card = i < wrong ? set[i].choices.find((c) => c !== set[i].truth) : set[i].truth;
        await page.click(`[data-guess="${card}"]`);
        await page.waitForSelector(i < wrong ? '.told.lost #next' : '.told.won #next', { timeout: 12000 });
        await look?.(i);
        if (i < 2) {
          await page.click('#next');
          await page.waitForSelector('[data-guess]:enabled');
          await page.waitForTimeout(120);
        }
      }
    } /** Words that leave the screen, touch the button, or do not fit in it. */,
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
        for (const e of document.querySelectorAll('.tile strong, .tile em'))
          if (box(e).right > e.closest('.tile').getBoundingClientRect().right + 2)
            out.push(`${e.textContent} runs out of its tile`);
        for (const e of document.querySelectorAll('.side span'))
          if (box(e).right > e.closest('button').getBoundingClientRect().right - 4)
            out.push(`${e.textContent} is too wide for its button`);
        for (const e of document.querySelectorAll('.cards span, .tag'))
          if (
            box(e).bottom > e.closest('button, .tag').getBoundingClientRect().bottom + 1 ||
            box(e).width > e.closest('button, .tag').clientWidth
          )
            out.push(`${e.textContent} does not fit its card`);
        // the line at the top must not run into the buttons beside the title
        const title = one('.job h2, header h2');
        for (const e of title ? document.querySelectorAll('.corner .chip, .total') : []) {
          const a = box(title),
            b = e.getBoundingClientRect(),
            air = a.height / 5; // a line is taller than its letters
          if (a.right > b.left + 1 && a.left < b.right - 1 && a.bottom - air > b.top && a.top + air < b.bottom)
            out.push(`${title.textContent} touches a button`);
        }
        for (const e of document.querySelectorAll('.choice button, .rank'))
          if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)
            out.push(`${e.textContent} does not fit its box`);
        const last = one('.town .msg > :last-child')?.getBoundingClientRect(),
          under = one('.choice, .foot .pair')?.getBoundingClientRect();
        if (last && under && last.bottom > under.top + 0.5) out.push('the words touch the button');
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
/** Every experiment, done with real taps and drags. Written by hand, without asking the game for the answer. */
const HANDS = {
  async glow(g) {
    await g.wire('+', 'm1');
    await g.wire('-', 'm0');
    await g.dots(1);
    await g.tap('wire 0');
    await g.dots(2);
    await g.wire('m1', '+');
  },
  async through(g) {
    for (const t of ['spoon', 'comb', 'bangle', 'stick', 'key', 'glass', 'pin', 'eraser']) {
      await g.key(`thing ${t}`);
      await g.page.waitForTimeout(g.motion ? 900 : 260);
    }
  },
  async bell(g) {
    await g.wire('+', 'b1');
    await g.wire('b0', 'a1');
    await g.wire('a0', '-');
    await g.dots(1);
    await g.tap('part b');
  },
  async birds(g) {
    for (const i of [1, 3, 4]) await g.tap(`bird ${i}`); // the bat, the crow at the pole, the stork
    await g.page.click('[data-do="power"]');
  },
  async danger(g) {
    for (const d of ['socket', 'shirt', 'plugs', 'rod', 'joint']) await g.tap(`danger ${d}`);
  },
  async two(g) {
    await g.wire('+', 'b1');
    await g.wire('b0', 'a1');
    await g.wire('-', 'a0');
    await g.dots(1);
    await g.tap('wire 1');
    await g.wire('b1', 'a1');
    await g.wire('a0', 'b0');
    await g.dots(2);
    await g.tap('part a');
  },
  async fuse(g) {
    await g.wire('+', 'b1');
    await g.wire('b0', 'a1');
    await g.wire('-', 'a0');
    await g.dots(1);
    await g.wire('b0', 'b1');
    await g.dots(2);
    await g.tap('wire 3');
    await g.dots(3);
    await g.tap('part a');
  },
  async hungry(g) {
    const all = ['led', 'fan', 'tv', 'mixer', 'iron', 'kettle'];
    for (const m of all) await g.tap(`machine ${m}`);
    await g.dots(1);
    for (const m of all.slice(0, 5)) await g.tap(`machine ${m}`);
  },
  async break(g) {
    // half, half, and half again
    let low = 0,
      high = 9;
    for (let n = 1; high - low > 1; n++) {
      const post = (low + high) >> 1;
      await g.tap(`post ${post}`);
      await g.page.waitForFunction((n) => document.querySelectorAll('.tag').length === n, n, { timeout: 8000 });
      if (
        await g.page
          .locator('.tag')
          .last()
          .evaluate((e) => e.classList.contains('on'))
      )
        low = post;
      else high = post;
    }
    await g.dots(1);
    await g.tap(`piece ${low}`);
  },
  async dynamo(g) {
    // round and round with a finger, until the game says it is enough
    const [x, y] = await g.at('turn'),
      r = 90;
    await g.page.mouse.move(x, y - r);
    await g.page.mouse.down();
    // by the clock, so that a busy computer does not turn it slower. But never half a turn at once, or it would seem to go back
    const from = Date.now();
    let a = 0,
      was = from;
    while (Date.now() < from + 60000 && !(await g.page.locator('.won').count()))
      for (let i = 0; i < 8; i++) {
        const now = Date.now();
        a += Math.min(2.5, ((now - was) / 1000) * 2 * Math.PI * 1.5);
        was = now;
        await g.page.mouse.move(x + r * Math.sin(a), y - r * Math.cos(a));
        await g.page.waitForTimeout(16);
      }
    await g.page.mouse.up();
  },
  async magnet(g) {
    const button = '[data-do="magnet"]',
      pause = () => g.page.waitForTimeout(g.motion ? 900 : 200);
    for (const s of ['nut', 'spanner', 'gear', 'can']) {
      if (!(await g.page.locator(`[data-mark="scrap ${s}"]`).count())) continue; // it came along with another one
      await g.key(`scrap ${s}`);
      await pause();
      await g.page.click(button);
      await pause();
      await g.key('box');
      await pause();
      await g.page.click(button);
      await pause();
    }
  },
  async hands(g) {
    await g.wire('+', 'd1');
    await g.wire('d0', 'c1');
    await g.wire('c0', 'm0');
    await g.wire('-', 'm1');
    await g.dots(1);
    await g.tap('part c');
    await g.tap('part d');
  },
  async winch(g) {
    await g.wire('+', 'm0');
    await g.wire('-', 'm1');
    await g.dots(1);
    await g.tap('wire 1');
    await g.tap('wire 0');
    await g.wire('+', 'm1');
    await g.wire('-', 'm0');
  },
};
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
    g = await open(`sheets-${lang}${text > 1 ? '-large' : ''}`, { lang, done: 21, view: small(text), text });
  bad.at = 'lobby';
  await check(g, '.logo span, #play, #play small, .side, .side span, .safe', bad, text);
  await g.page.click('#map');
  bad.at = 'levels';
  await check(
    g,
    'header h2, .total, .nights h3, .tile strong, .tile em, .calls, .calls strong, .calls small, #learn, #learn small',
    bad,
    text,
  );
  await g.page.click('#back');
  await g.page.click('#bench');
  await g.ready();
  bad.at = 'bench';
  await check(g, '.job h2, .job p, .strip button', bad, text);
  await g.page.click('#secrets');
  bad.at = 'secrets';
  await check(g, 'header h2, .total, .row span', bad, text);
  await g.page.click('#back');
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
    g = await open(`ends-${lang}${part}${text > 1 ? '-large' : ''}`, { lang, done: 40, view: small(text), text });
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
/** Two ideas in a row, as a player does them. Every task, button, card and lesson must fit the phone. */
async function walk(lang, from, text = 1) {
  const g = await open(`walk-${lang}${from}`, { lang, done: from, view: small(text), text }),
    bad = [],
    lesson = '.slam, .why, .why strong, .go, .side';
  await g.play();
  for (let i = from; i < from + 8; i++) {
    const [kind, id] = ALL[i].split('.'),
      say = (part) => {
        bad.at = `${i + 1}-${id}${part}`;
      };
    say('');
    assert.match(await g.page.textContent('.job small'), new RegExp(` ${i + 1}$`));
    await check(g, '.job small, .job h2, .job p, .foot button, .count', bad, text);
    if (kind === 'lab') await g.lab(id);
    else if (kind === 'guess') {
      await g.guess(guesses(Number(id), SETS[Number(id)]), 0, async (k) => {
        say(`-truth${k}`);
        await check(g, lesson, bad, text);
      });
    } else {
      const place = kind === 'wire' ? number(id) : number(call(Number(id), places(ALL[i])).level.id);
      await g.fill(place || kind === 'wire' ? RIGHT[place] : { red: 'a.L', black: 'a.N' });
      await check(g, '.go', bad, text);
      await g.power();
      for (let k = 0; k < (PRESSES[place] ?? 0); k++) {
        await g.page.waitForSelector('#press', { timeout: 8000 });
        say(`-press${k}`);
        if (!k) await check(g, '.job small, .job h2, .job p', bad, text);
        await g.press();
        await g.page.waitForSelector('#press', { state: 'detached' });
      }
      await g.ends('win');
    }
    assert.equal(await g.page.locator('.stars .on').count(), 3, ALL[i]);
    say('-won');
    await check(g, `${lesson}${kind === 'wire' ? ', .sum' : kind === 'lab' ? ', .home' : ''}`, bad, text);
    await g.page.click('#next');
    await g.page.waitForSelector('#play, #points button, [data-guess]');
    if (i % 4 === 3) {
      // an idea is finished: back to the house, where one more lamp burns
      assert.equal(await g.page.getAttribute('#lamps', 'data-lit'), String((i + 1) / 4));
      say('-party');
      await check(g, '.shout, .go', bad, text);
      if (i < from + 7) await g.play();
    } else await g.ready();
  }
  assert.deepEqual([...bad], []);
  await g.shot('party');
  return g;
}
/** Repair calls: every board arrives with a mistake inside; power is offered only after something was changed. */
async function repairs(from, to, lang) {
  const g = await open(`repairs${from}`, { lang, done: 40 });
  await g.page.evaluate((n) => localStorage.setItem('current.calls', n), String(from));
  await g.page.reload();
  await g.page.click('#map');
  await g.page.click('#calls'); // who comes for the calls gets one after the other
  await g.ready();
  for (let i = from; i < to; i++) {
    const place = LEVELS.findIndex((l) => l.id === call(i, EVERY).level.id);
    assert.equal(await g.page.locator('#power').count(), 0, `call ${i}`);
    assert.match(await g.page.textContent('.job small'), new RegExp(` ${i + 1}$`));
    await g.shot(i);
    await g.fill(place ? RIGHT[place] : { red: 'a.L', black: 'a.N' });
    await g.run('win', PRESSES[place]);
    assert.equal(await g.page.locator('.stars .on').count(), 3);
    await g.page.click('#next');
    await g.ready();
  }
  assert.equal(await g.page.evaluate(() => localStorage.getItem('current.calls')), String(to));
  await g.page.click('#back');
  assert.match(await g.page.textContent('.total'), /^30$/);
  return g;
}
/** After each mistake the player can go on: the wrong wires come out, and the level can be won with a star less. */
async function again(ends) {
  const g = await open(ends[0], { done: 40 });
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
// ---------- POWER CUT! ----------
/** The top of a pole on the screen. */
const pole = (g, i) =>
  g.page.evaluate((i) => {
    const s = document.querySelector(`[data-pole="${i}"]`),
      m = new DOMMatrix(getComputedStyle(s).transform);
    return [m.e, m.f + 6 + parseFloat(s.style.getPropertyValue('--up'))];
  }, i);
const houses = (g, is) => g.page.locator(`[data-is="${is}"]`).count();
/** Swipe from pole to pole. */
async function swipe(g, line) {
  const at = [];
  for (const i of line) at.push(await pole(g, i));
  await g.page.mouse.move(...at[0]);
  await g.page.mouse.down();
  for (const p of at.slice(1)) await g.page.mouse.move(...p, { steps: 4 });
  await g.page.mouse.up();
}
/** The night game's words that only come after minutes of play, put on the screen as the game would do it. */
async function nights(lang, text = 1) {
  const g = await open(`nights-${lang}${text > 1 ? '-large' : ''}`, { lang, view: small(text), text }),
    bad = [];
  const put = (kind, html) =>
    g.page.evaluate(([k, h]) => Object.assign(document.querySelector('#ui'), { className: k, innerHTML: h }), [kind, html]);
  await g.page.click('#play');
  await g.page.waitForSelector('.news:not([hidden])');
  bad.at = 'street';
  await check(g, '#score, .hearts, .night, .news, .coil', bad, text);
  await g.page.click('#back');
  await g.page.waitForSelector('#play');
  const night = new Night(5);
  night.score = 123456;
  night.n = 11;
  for (let i = 0; i < GIFTS.length; i += 2) {
    progress.lang = lang;
    const html = hud.gifts(night, GIFTS.slice(i, i + 2));
    bad.at = `gifts${i}`;
    await put('town morning', html);
    await check(g, '.slam, .shout, .choice button', bad, text);
  }
  for (const [i, why] of Object.values(WORDS[lang].night.why).entries()) {
    progress.lang = lang;
    Object.assign(progress.night, { best: 234567, lights: [10, 60, 200, 700, 2500][i], plays: 3 });
    const html = hud.over(night, why.replace('{w}', '4,230').replace('{h}', '12'), i % 2 === 0, 5);
    bad.at = `over${i}`;
    await put(`town over ${i % 2 ? '' : 'best'}`, html);
    await check(g, '.slam, .end .sum, .of, .why, .rank, .go, .side', bad, text);
  }
  assert.deepEqual([...bad], []);
  return g;
}
const tests = {
  nightsTa: () => nights('ta'),
  nightsTaLarge: () => nights('ta', 1.3),
  nightsHi: () => nights('hi'),
  nightsHiLarge: () => nights('hi', 1.3),
  nightsEn: () => nights('en'),
  nightsEnLarge: () => nights('en', 1.3),
  async powerCut() {
    // the first game of all: nobody is in a hurry until the first line is laid
    const g = await open('powerCut', { motion: true });
    await g.page.click('#play');
    await g.page.waitForSelector('.news:not([hidden])');
    await g.page.waitForTimeout(1500);
    assert.equal(await houses(g, 'dark'), 3);
    assert.equal(await g.page.textContent('#left'), '4');
    await swipe(g, [0, 4, 3, 6]);
    assert.equal(await g.page.textContent('#left'), '1');
    await g.page.waitForFunction(() => document.querySelectorAll('[data-is="lit"]').length === 3, null, { timeout: 9000 });
    await g.shot('lit', 900);
    // the sun rises, and there are two gifts
    await g.page.waitForSelector('[data-gift]', { timeout: 60000 });
    assert.equal(await g.page.locator('[data-gift]').count(), 2);
    await g.shot('gifts', 500);
    await g.page.click('[data-gift] >> nth=0');
    await g.page.waitForFunction(() => / 2$/.test(document.querySelector('#shout small')?.textContent ?? ''), null, {
      timeout: 15000,
    });
    // the second night is not played: three houses give up, and the game says why
    await g.page.waitForSelector('#again', { timeout: 90000 });
    assert.match(await g.page.textContent('.why'), /candle/);
    await g.shot('over', 900);
    const score = Number((await g.page.textContent('.end .sum')).replace(/\D/g, ''));
    assert.ok(score > 600, `${score}`); // 100 + 200 + 300 for one line to three houses
    assert.equal(await g.page.evaluate(() => localStorage.getItem('current.night.best')), String(score));
    await g.page.click('#again');
    await g.page.waitForFunction(() => document.querySelector('#score')?.textContent === '0');
    await g.page.click('#back');
    await g.page.waitForSelector('#play small');
    assert.ok((await g.page.textContent('#play small')).replace(/\D/g, '').includes(String(score)));
    return g;
  },
  async swipes() {
    // a real finger: a fast swipe that misses a pole, a line that is taken back while it is drawn, a tap on a wire, and the keyboard
    const g = await open('swipes', { lang: 'ta', view: { width: 360, height: 640 }, touch: true }),
      cdp = await g.page.context().newCDPSession(g.page),
      send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] }),
      left = () => g.page.textContent('#left');
    await g.page.tap('#play');
    await g.page.waitForSelector('.news:not([hidden])');
    const [s, a, b, c] = [await pole(g, 0), await pole(g, 4), await pole(g, 3), await pole(g, 6)],
      wires = (n) => g.page.waitForFunction((n) => document.querySelector('#left').textContent === n, n, { timeout: 5000 });
    await send('touchStart', s);
    for (const p of [a, b]) await send('touchMove', p);
    await wires('2');
    for (const p of [a, s]) await send('touchMove', p);
    await wires('4'); // all the way back: nothing is laid
    await send('touchEnd');
    assert.equal(await houses(g, 'lit'), 0);
    await send('touchStart', s);
    await send('touchMove', a);
    await send('touchEnd');
    await g.page.waitForSelector('[data-pole="4"][data-is="lit"]', { state: 'attached' });
    assert.equal(await left(), '3');
    await g.page.touchscreen.tap((s[0] + a[0]) / 2, (s[1] + a[1]) / 2 + 6);
    await g.page.waitForSelector('[data-pole="4"][data-is="dark"]', { state: 'attached' });
    assert.equal(await left(), '4');
    for (const i of [0, 4]) {
      await g.page.focus(`[data-pole="${i}"] button`);
      await g.page.keyboard.press('Enter');
    }
    await g.page.waitForSelector('[data-pole="4"][data-is="lit"]', { state: 'attached' });
    await send('touchStart', s);
    await send('touchMove', c); // one jump over everything in between
    await send('touchEnd');
    await g.page.waitForSelector('[data-pole="6"][data-is="lit"]', { state: 'attached' });
    return g;
  },
  ...Object.fromEntries(
    ['ta', 'hi', 'en'].flatMap((lang, i) =>
      [0, 8, 16, 24, 32].map((from, k) => [
        `walk${lang[0].toUpperCase()}${lang[1]}${from}`,
        // every part of the path is seen with large letters in one language at least
        () => walk(lang, from, (i + k) % 3 ? 1 : 1.3),
      ]),
    ),
  ),
  async turned() {
    // the phone is turned and turned back: what one can touch is at its new place at once, not some pictures later
    const g = await open('turned', { lang: 'en', done: 20 });
    await g.play();
    const before = await g.at('machine iron');
    await g.page.setViewportSize(flat);
    await g.page.waitForTimeout(400);
    await g.page.evaluate(() =>
      addEventListener('resize', () => {
        const b = document.querySelector('[data-mark="machine iron"]').getBoundingClientRect();
        window.seen = [b.x + b.width / 2, b.y + b.height / 2];
      }),
    );
    await g.page.setViewportSize({ width: 390, height: 844 });
    await g.page.waitForFunction(() => window.seen);
    const seen = await g.page.evaluate(() => window.seen);
    assert.ok(Math.hypot(seen[0] - before[0], seen[1] - before[1]) < 2, `${seen} instead of ${before}`);
    await g.tap('machine iron');
    assert.equal(await g.page.locator('.tag').count(), 1);
    return g;
  },
  async mistakes() {
    // each mistake shows its own ending, and only wrong wires come out
    const g = await open('oops', { done: 3 });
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
    const g = await open('lesson', { done: 33, motion: true });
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
    const g = await open('touch', { lang: 'ta', done: 23, view: { width: 360, height: 640 }, touch: true }),
      cdp = await g.page.context().newCDPSession(g.page);
    const mid = async (s) => {
        const b = await g.page.locator(s).boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      },
      send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    await g.page.tap('#map');
    await g.page.tap('#learn');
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
  async twoThumbs() {
    // real touches on the practice board: draw the wires, then hold both buttons at the same time
    const g = await open('thumbs', { lang: 'hi', done: 34, view: { width: 360, height: 640 }, touch: true }),
      cdp = await g.page.context().newCDPSession(g.page),
      send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }),
      at = async (mark, id = 1) => {
        const [x, y] = await g.at(mark);
        return { x, y, id };
      };
    await g.page.tap('#map');
    await g.page.tap('#learn');
    await g.ready();
    for (const [from, to] of [
      ['+', 'd1'],
      ['d0', 'c1'],
      ['c0', 'm0'],
      ['-', 'm1'],
    ]) {
      const a = await at(`post ${from}`),
        b = await at(`post ${to}`);
      await send('touchStart', [a]);
      for (const u of [0.3, 0.7, 1]) await send('touchMove', [{ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, id: 1 }]);
      await send('touchEnd', []);
      await g.page.waitForTimeout(90);
    }
    await g.dots(1);
    const c = await at('part c', 1),
      d = await at('part d', 2);
    await send('touchStart', [c]);
    await g.page.waitForTimeout(1500); // one hand alone, however long: nothing moves
    assert.equal(await g.page.locator('.won').count(), 0);
    await send('touchStart', [c, d]);
    await g.page.waitForSelector('.won.lab #next', { timeout: 12000 });
    await send('touchEnd', []);
    return g;
  },
  async realLever() {
    // the breaker's own lever switches the power on, but only when every terminal has a wire
    const g = await open('lever', { done: 3 });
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
    // one star less for each mistake; a finished step can be played again for a better result, and the path stays where it was
    const g = await open('stars', { done: 5 }),
      on = (id) => g.page.locator(`[data-step="${id}"] .stars .on`).count();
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
    assert.equal(await g.page.locator('.tile').count(), 40);
    assert.equal(await g.page.locator('.tile[disabled]').count(), 33);
    assert.ok(await g.page.locator('#calls').isEnabled()); // three places are wired: people begin to call
    assert.equal(await g.page.locator('.tile.now b').textContent(), '7');
    assert.equal(await on('wire.tv'), 2);
    assert.match(await g.page.textContent('.total'), /^2$/);
    await g.shot('levels');
    await g.step('wire.tv');
    assert.match(await g.page.textContent('.job small'), / 6$/);
    await g.fill(RIGHT[2]);
    await g.power();
    await g.ends('win');
    await g.page.click('#next'); // on to the next step, which is the one still open
    await g.ready();
    assert.match(await g.page.textContent('.job small'), / 7$/);
    await g.page.click('#back'); // back to the list, because the step was opened there
    assert.equal(await on('wire.tv'), 3);
    await g.page.reload();
    await g.page.click('#map');
    assert.match(await g.page.textContent('#learn small'), / 7$/);
    assert.equal(await on('wire.tv'), 3);
    return g; // and the phone remembers it
  },
  async moving() {
    // the same with everything moving, as on most phones: heavy wheels, flying birds, wires that swing
    const g = await open('moving', { done: 40, motion: true });
    for (const id of ['glow', 'birds', 'magnet']) {
      await g.step(`lab.${id}`);
      await g.lab(id);
      await g.shot(id);
      assert.equal(await g.page.locator('.stars .on').count(), 3, id);
      await g.page.click('#map');
    }
    return g;
  },
  async movingToo() {
    const g = await open('movingToo', { done: 40, motion: true });
    for (const id of ['winch', 'break', 'dynamo']) {
      await g.step(`lab.${id}`);
      await g.lab(id);
      await g.shot(id);
      await g.page.click('#map');
    }
    return g;
  },
  async slips() {
    // what goes wrong in an experiment is shown and explained, and costs a star
    const g = await open('slips', { done: 40 }),
      note = () => g.page.waitForSelector('.job p.note', { timeout: 6000 });
    await g.step('lab.glow');
    await g.wire('+', '-'); // a short circuit: the wire gets hot and comes off by itself
    await note();
    await g.page.waitForSelector('[data-mark^="wire"]', { state: 'detached' });
    await g.lab('glow');
    assert.equal(await g.page.locator('.stars .on').count(), 2);
    await g.page.click('#map');
    await g.step('lab.birds');
    await g.tap('bird 0'); // this one was safe
    await note();
    await g.page.click('[data-do="power"]'); // and three are still in danger
    await g.page.waitForSelector('.won.lab #next', { timeout: 15000 });
    assert.equal(await g.page.locator('.stars .on').count(), 1);
    await g.page.click('#map');
    await g.step('lab.bell');
    await g.wire('+', 'a1');
    await g.wire('-', 'a0'); // it rings, but without the button
    await note();
    await g.dots(0);
    return g;
  },
  async guessing() {
    // a wrong guess is no drama: the truth is shown, and the next board comes
    const g = await open('guessing', { done: 2 });
    await g.play();
    await g.guess(guesses(0, SETS[0]), 2);
    assert.equal(await g.page.locator('.stars .on').count(), 1);
    await g.page.click('#next');
    await g.ready();
    assert.match(await g.page.textContent('.job small'), / 4$/);
    return g;
  },
  async endless() {
    // after the path: a repair, three guesses, a repair, and so on
    const g = await open('endless', { done: 40, lang: 'ta' }),
      place = number(call(0, EVERY).level.id);
    await g.play();
    await g.fill(place ? RIGHT[place] : { red: 'a.L', black: 'a.N' });
    await g.run('win', PRESSES[place]);
    await g.page.click('#next');
    await g.ready();
    await g.guess(guesses(SETS.length, GUESSABLE));
    await g.page.click('#next');
    await g.ready();
    assert.match(await g.page.textContent('.job small'), / 2$/);
    assert.equal(await g.page.evaluate(() => `${localStorage['current.calls']} ${localStorage['current.guesses']}`), '1 1');
    return g;
  },
  async bench() {
    // the own board: parts, wires, discoveries, and everything can be taken away again
    const g = await open('bench', { done: 1 }),
      found = () => g.page.textContent('#secrets b');
    await g.page.click('#bench');
    await g.ready();
    for (const k of ['bulb', 'led', 'bulb', 'switch']) await g.page.click(`[data-add="${k}"]`);
    await g.page.waitForSelector('[data-mark="part d"]');
    await g.page.click('[data-add="bell"]'); // there is no fifth place
    await g.page.waitForSelector('.job p.note');
    await g.wire('+', 'a1');
    await g.wire('-', 'a0');
    assert.equal(await found(), '1'); // full light
    await g.wire('+', 'c1');
    await g.wire('-', 'c0');
    assert.equal(await found(), '2'); // two lamps side by side
    await g.wire('+', 'b1');
    await g.wire('-', 'b0');
    assert.equal(await found(), '3'); // the LED the wrong way round
    await g.shot('board');
    await g.page.click('#secrets');
    assert.equal(await g.page.locator('.got').count(), 3);
    await g.page.click('#back');
    await g.page.click('[data-out="b"]');
    await g.page.waitForSelector('[data-mark="post b0"]', { state: 'detached' });
    assert.equal(await g.page.locator('[data-mark^="wire"]').count(), 4);
    await g.page.click('#clear');
    await g.page.waitForSelector('[data-mark^="wire"]', { state: 'detached' });
    assert.equal(await g.page.locator('[data-out]').count(), 0);
    await g.page.reload();
    await g.page.click('#bench');
    assert.equal(await found(), '3');
    return g;
  },
  async oldProgress() {
    // nobody loses a level or a star when the new game comes
    const g = await open('old', { old: { version: '2', done: '20', stars: '{"0":3,"4":2,"19":1}', calls: '4', extra: '9' } });
    await g.page.click('#map');
    assert.match(await g.page.textContent('#learn small'), / 1$/); // the first experiment is new
    assert.equal(await g.page.locator('.tile.lit').count(), 20);
    assert.equal(await g.page.locator('.tile[disabled]').count(), 0);
    assert.equal(await g.page.locator('[data-step="wire.wash"] .stars .on').count(), 2);
    assert.match(await g.page.textContent('.total'), /^15$/);
    assert.equal(await g.page.textContent('.calls b'), '4');
    return g;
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
    assert.equal(Object.keys(JSON.parse(await at('stars'))).length, 7);
    await g.page.click('#restart');
    await g.page.click('#yes');
    await g.page.waitForSelector('#play');
    assert.equal(await at('stars'), '{}');
    await g.page.click('#map');
    assert.match(await g.page.textContent('#learn small'), /1$/);
    return g;
  },
  async phoneBack() {
    // the phone's back button leaves the level, not the game
    const g = await open('back', { done: 3 });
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
      while (!document.querySelector('#learn')) await new Promise(requestAnimationFrame);
      document.querySelector('#learn').click();
    });
    await g.page.waitForTimeout(600);
    assert.ok(await g.page.locator('#points button').count());
    await g.page.click('#back'); // to the list it was opened from
    await g.page.waitForSelector('#learn', { timeout: 4000 });
    await g.page.click('#back');
    await g.page.waitForSelector('#play', { timeout: 4000 });
    // the same for a night
    await g.page.click('#play');
    await g.page.waitForSelector('#score');
    await g.page.evaluate(() => history.back());
    await g.page.waitForSelector('#play', { timeout: 4000 });
    return g;
  },
  async battery() {
    // when nothing moves, nothing is drawn; the phone may also take the graphics away and give them back
    const g = await open('battery', { done: 3 });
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
    const g = await open('taps', { lang: 'hi', done: 3 });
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

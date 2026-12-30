import './plan.css';
import sample from '../../../../data/samples/2bhk.json';
import samplePipes from '../../../../data/samples/2bhk-plumbing.json';
import tax from '../../../../data/tax/gst-v1.json';
import type { Lang } from '../ui/text';
import { compute, computeHouse, load, type House, type Net, type Water, type Line, type Price, type Result, type Warning } from './calc';
import { addItem, addPump, addRoom, bounds, empty, fillRoom, inTrade, item, moveItem, moveRoom, nameRooms, remove, room, roomAt, rooms, sizeRoom, sizeText, stepSize, type Design, type Kind, type Room, type Trade, type Use } from './doc';
import { PLAN_WORDS, type PlanWords } from './words';

interface Host { ui: HTMLElement; lang: Lang; store: { get<V>(k: string, d: V): V; set(k: string, v: unknown): void }; speak(text: string): void; back(): void }
type Tab = 'draw' | 'list' | 'checks';
const NETS: Net[] = ['drain', 'cold', 'hot', 'rise'];

/** Drawing symbols. The same ones appear on the plan and on the buttons, so the buttons are the legend. */
const SYMBOL: Record<Kind, string> = {
  db: '<rect x="-10" y="-7" width="20" height="14"/><path d="M-10 7L10-7V7z" fill="currentColor"/>', switchboard: '<rect x="-10" y="-6" width="20" height="12" fill="currentColor"/><path d="M-3.500-6V6M3.500-6V6" stroke="#fff" stroke-width="1.500"/>',
  light: '<circle r="8.500"/><path d="M-6-6L6 6M6-6L-6 6"/>', fan: '<circle r="2.200" fill="currentColor"/><path d="M0-2C-5-5-4-11 1-11S4-5 0-2zM1.700 1C7 0 11 4 8.500 8S1.500 5.500 1.700 1zM-1.700 1C-2 6-7 9-9.500 5.500S-6-1-1.700 1z"/>',
  exhaust: '<rect x="-9" y="-9" width="18" height="18"/><path d="M0 0C-6-2-5-7 0-7S3-2 0 0C6 2 5 7 0 7S-3 2 0 0z"/>', tv: '<rect x="-11" y="-7" width="22" height="13"/><path d="M-5 10H5"/>',
  socket6: '<path d="M-8 4a8 8 0 0116 0zM0-4v-6"/>', socket16: '<path d="M-8 4a8 8 0 0116 0z" fill="currentColor"/><path d="M0-4v-6"/>', ac: '<rect x="-12" y="-7" width="24" height="10"/><path d="M-7 7v3M0 7v3M7 7v3M-8-1H8"/>',
  geyser: '<rect x="-7" y="-10" width="14" height="17" rx="5"/><path d="M-3 7v4M3 7v4"/>', fridge: '<rect x="-7" y="-11" width="14" height="22"/><path d="M-7-3H7M-4-7v2M-4 0v4"/>', washing_machine: '<rect x="-9" y="-10" width="18" height="20"/><circle cy="2" r="5"/><path d="M-6-7h4"/>',
  microwave: '<rect x="-11" y="-7" width="22" height="14"/><rect x="-8" y="-4" width="11" height="8"/><path d="M7-3v.01M7 1v.01"/>', oven: '<rect x="-9" y="-9" width="18" height="18"/><path d="M-9-4H9M-5 0H5"/>', induction: '<rect x="-11" y="-8" width="22" height="16"/><circle r="5"/><circle r="2"/>', pump: '<circle r="8"/><path d="M-3-4l7 4-7 4zM8 0h4"/>',
  wc: '<path d="M-7-11H7v6H-7z"/><path d="M-6-3H6C8 5 4 11 0 11S-8 5-6-3z"/>', basin: '<path d="M-10-8H10V-1C10 6 5 9 0 9S-10 6-10-1z"/><path d="M0-8v5"/><circle cy="3" r="1.500" fill="currentColor"/>',
  shower: '<path d="M-8-1a8 8 0 0116 0zM0-9v-2M-6 3v2M0 3v3M6 3v2M-3 7v2M3 7v2"/>', kitchen_sink: '<rect x="-11" y="-8" width="22" height="16"/><rect x="-8" y="-4" width="10" height="9"/><path d="M5-3v8M8-3v8M-3-8v3"/>',
  tap: '<path d="M-10-3H3C7-3 8 0 8 4H3C3 2 2 2 0 2H-10zM-3-3v-5M-8-8H2M5 8v2"/>', tank: '<path d="M-9-6V8C-9 11 9 11 9 8V-6"/><ellipse cy="-6" rx="9" ry="3.500"/><path d="M-9 0C-9 3 9 3 9 0"/>', stack: '<circle r="8.500"/><circle r="5"/><path d="M0-3v5M-2.500 0L0 3 2.500 0"/>',
};
const KINDS: Kind[] = ['light', 'fan', 'switchboard', 'socket6', 'socket16', 'ac', 'geyser', 'exhaust', 'tv', 'fridge', 'washing_machine', 'microwave', 'oven', 'induction', 'pump', 'db'];
const WATER_KINDS: Kind[] = ['wc', 'basin', 'shower', 'kitchen_sink', 'tap', 'geyser', 'washing_machine', 'tank', 'pump', 'stack'];
/** The ready house with both trades in one drawing, and a pump to fill the roof tank. */
const ready = (): Design => {
  const d = structuredClone(sample) as unknown as Design, shared = ['geyser', 'washing_machine'];
  for (const c of d.components) if (c.type === 'geyser') c.reliefValve = true;
  d.components.push(...(samplePipes.items as unknown as Design['components']).filter((c) => !shared.includes(c.type))); d.water = { people: samplePipes.people, daysBetweenSupply: samplePipes.daysBetweenSupply }; return addPump(d);
};
const USES: Use[] = ['hall', 'bedroom', 'kitchen', 'bath', 'passage', 'other'];
const ICON = { back: 'M15 5l-7 7 7 7', speak: 'M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 010 7M19 6a9 9 0 010 12', undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 010 8h-2', whole: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', fill: 'M12 5v14M5 12h14', show: 'M12 21s7-7 7-12a7 7 0 10-14 0c0 5 7 12 7 12zM12 11.500v-.01', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', draw: 'M4 20V6h9v14zM13 11h7v9H4', wiring: 'M13 2L5 13h6l-1 9 9-12h-6z', water: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z', list: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', bill: 'M7 4h10M7 8.500h10M7 13h3a4.500 4.500 0 000-9M7 13l7 8', go: 'M9 5l7 7-7 7', checks: 'M4 12.500l5.500 5.500L20 6' };
const icon = (n: keyof typeof ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const symbol = (k: Kind) => `<svg viewBox="-13 -13 26 26" aria-hidden="true">${SYMBOL[k]}</svg>`;

export function openPlan(host: Host) {
  const { ui, store } = host, w = PLAN_WORDS[host.lang];
  const t = (k: keyof PlanWords, v: Record<string, string | number> = {}) => w[k].replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? ''));
  const rupees = (v: string | number) => '₹ ' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  let d: Design = empty(), past: Design[] = [], tab: Tab = 'draw', picked: string | null = null, place: Kind | null = null, open: string | null = null;
  let feet: boolean = store.get('feet', true), prices: Record<string, Price> = store.get('prices', {}), trade: Trade = store.get('trade', 'wiring');
  /** The full bill shows both trades at once. */
  let whole = false, both: House | null = null;
  const wageKey = (x: Trade) => (x === 'water' ? 'labourWater' : 'labour'), wage = (x: Trade = trade) => store.get<string | null>(wageKey(x), null);
  let result: Result | null = null, fresh = false, state: 'loading' | 'ok' | 'offline' | 'failed' = 'loading', rev = 0;
  let lit = new Set<string>(), view: { x: number; y: number; s: number } | null = null;
  const $ = <E extends Element = HTMLElement>(s: string) => ui.querySelector<E>(s)!;
  const press = (s: string, f: (b: HTMLElement) => void) => ui.querySelectorAll<HTMLElement>(s).forEach((b) => { b.onclick = () => f(b); });

  // ---------- changing the drawing ----------
  function change(next: Design, remember = true) {
    if (remember) past = [...past.slice(-60), d];
    d = nameRooms(next, (u) => t(u)); lit = new Set(); store.set('plan', d); calculate();
  }
  let wait = 0;
  const results = (): Result[] => whole ? (both ? [both.wiring, both.water] : []) : result ? [result] : [];
  const planned = (x: Trade) => d.components.some((c) => inTrade(c.type, x) && !['db', 'tank', 'stack'].includes(c.type));
  function calculate() {
    fresh = false; clearTimeout(wait); const mine = ++rev;
    if (whole ? !planned('wiring') && !planned('water') : !planned(trade)) { result = both = null; state = 'ok'; return; }
    wait = window.setTimeout(async () => {
      try {
        const now = new Date(), asOf = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const settings = (x: Trade) => ({ asOf, ...(wage(x) ? { labour: { ratePerPoint: wage(x) } } : {}) });
        const r = whole ? null : await compute(trade, d, prices, settings(trade)), h = whole ? await computeHouse(d, prices, { wiring: settings('wiring'), water: settings('water') }) : null;
        if (mine !== rev) return; result = r; both = h; fresh = true; state = 'ok';
      } catch (e) { if (mine !== rev) return; result = both = null; state = navigator.onLine === false || !(await load().then(() => true, () => false)) ? 'offline' : 'failed'; console.warn(String(e)); }
      if (alive()) { drawSheet(); if (whole || tab !== 'draw' || wide()) drawPanel(); }
    }, 120);
  }
  const alive = () => !!ui.querySelector('.plan'), wide = () => matchMedia('(min-aspect-ratio: 1/1)').matches;
  /** A person's name for an item: "Light, Bedroom 1". */
  const label = (id: string | number): string => { const c = item(d, String(id)); return c ? `${t(c.type)}, ${room(d, c.room)?.name ?? ''}` : room(d, String(id))?.name ?? (String(id).includes('.') ? specName(String(id)) : String(id)); };

  // ---------- the drawing ----------
  const box = () => $('.sheet').getBoundingClientRect();
  function fit() {
    const b = bounds(d), r = box(), pad = 46, s = Math.min((r.width - pad - 18) / b.w, (r.height - pad - 18) / b.d);
    view = { s, x: b.x - (r.width + pad - 18 - b.w * s) / 2 / s, y: b.y - (r.height + pad - 18 - b.d * s) / 2 / s };
  }
  function drawSheet() {
    const el = $<SVGSVGElement>('.sheet'); if (!el) return; if (!view) fit(); keepNodes();
    const v = view!, X = (x: number) => +((x - v.x) * v.s).toFixed(1), Y = (y: number) => +((y - v.y) * v.s).toFixed(1), b = bounds(d);
    const run = (net: string, list: { id: string; from: string; to: string }[]) => list.map((s) => { const [p, q] = [s.from, s.to].map((n) => nodes.get(net + n)!); return p.x === q.x && p.y === q.y ? '' : `<path d="M${X(p.x)} ${Y(p.y)}L${X(q.x)} ${Y(q.y)}"${lit.has(s.id) ? ' class="lit"' : ''}/>`; }).join('');
    const wires = results().map((r) => r.trade === 'wiring' ? run('', r.routes.segments) : NETS.map((n) => `<g class="${n}">${run(n, r.networks[n].segments)}</g>`).join('')).join(''), here = (c: { type: Kind }) => whole || inTrade(c.type, trade);
    const dim = (x1: number, y1: number, x2: number, y2: number, mm: number) => { const up = x1 === x2; return `<path d="M${x1} ${y1}L${x2} ${y2}M${up ? x1 - 5 : x1} ${up ? y1 : y1 - 5}l${up ? 10 : 0} ${up ? 0 : 10}M${up ? x2 - 5 : x2} ${up ? y2 : y2 - 5}l${up ? 10 : 0} ${up ? 0 : 10}"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}"${up ? ` transform="rotate(-90 ${x1} ${(y1 + y2) / 2})"` : ''}>${sizeText(mm, feet)}</text>`; };
    const at = room(d, picked ?? '');
    el.innerHTML = `<defs><pattern id="tile" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M9 0H0V9" fill="none" stroke="#c4d6d3" stroke-width="1"/></pattern><pattern id="paper" x="${X(0)}" y="${Y(0)}" width="${500 * v.s}" height="${500 * v.s}" patternUnits="userSpaceOnUse"><path d="M${500 * v.s} 0H0V${500 * v.s}" fill="none" stroke="#cbd6cd" stroke-width="1"/></pattern></defs><rect width="100%" height="100%" fill="url(#paper)" stroke="none"/>
      <g class="rooms">${rooms(d).map((r) => `<rect x="${X(r.x)}" y="${Y(r.y)}" width="${(r.w * v.s).toFixed(1)}" height="${(r.d * v.s).toFixed(1)}" class="${r.use} ${r.id === picked ? 'picked' : ''} ${lit.has(r.id) ? 'lit' : ''}"${r.use === 'bath' ? ' style="fill:url(#tile)"' : ''}/>`).join('')}</g>
      <g class="walls" style="stroke-width:${Math.max(3, Math.min(9, 150 * v.s))}">${rooms(d).map((r) => `<rect x="${X(r.x)}" y="${Y(r.y)}" width="${(r.w * v.s).toFixed(1)}" height="${(r.d * v.s).toFixed(1)}"/>`).join('')}</g>
      <g class="wires ${fresh ? '' : 'old'} ${lit.size ? 'some' : ''}">${wires}</g>
      <g class="names">${rooms(d).map((r) => name(r, X(r.x + r.w / 2), Y(r.y + r.d * freeRow(r)) + 5, r.w * v.s)).join('')}</g>
      <g class="items">${[...d.components].sort((a, b) => +here(a) - +here(b)).map((c) => `<g transform="translate(${X(c.x)} ${Y(c.y)}) scale(${Math.max(0.62, Math.min(1.25, v.s * 20))})" class="${c.type} ${here(c) ? '' : 'faint'} ${c.id === picked ? 'picked' : ''} ${lit.has(c.id) ? 'lit' : ''}"><circle r="14" class="pad"/>${SYMBOL[c.type]}</g>`).join('')}</g>
      ${rooms(d).length ? `<g class="dims">${at ? dim(X(at.x), Y(at.y) - 16, X(at.x + at.w), Y(at.y) - 16, at.w) + dim(X(at.x) - 16, Y(at.y), X(at.x) - 16, Y(at.y + at.d), at.d) : dim(X(b.x), Y(b.y) - 22, X(b.x + b.w), Y(b.y) - 22, b.w) + dim(X(b.x) - 22, Y(b.y), X(b.x) - 22, Y(b.y + b.d), b.d)}</g>` : ''}`;
  }
  /** The emptiest height in the room for its name, so it does not sit on a light. */
  const freeRow = (r: Room) => { const own = d.components.filter((c) => c.room === r.id && Math.abs(c.x - r.x - r.w / 2) < r.w * 0.42), gap = (f: number) => Math.min(1, ...own.map((c) => Math.abs((c.y - r.y) / r.d - f))); return [0.66, 0.34, 0.5, 0.78, 0.22, 0.86, 0.14].filter((f) => Math.min(f, 1 - f) * r.d * view!.s > 13 || f === 0.5).reduce((a, b) => (gap(b) > gap(a) + 0.04 ? b : a), 0.5); };
  const name = (r: Room, x: number, y: number, width: number) => { const size = Math.min(17, Math.max(9, (width - 12) / (r.name.length * 0.62))); return `<text x="${x}" y="${y}" style="font-size:${size.toFixed(1)}px">${r.name}</text>`; };
  let nodes = new Map<string, { x: number; y: number }>(), nodesOf: Result | House | null = null;
  const keepNodes = () => { const now = whole ? both : result; if (nodesOf !== now) { nodesOf = now; nodes = new Map(results().flatMap((r) => r.trade === 'wiring' ? r.routes.nodes.map((n) => [n.id, n] as const) : NETS.flatMap((k) => r.networks[k].nodes.map((n) => [k + n.id, n] as const)))); } };

  function touch() {
    const el = $<SVGSVGElement>('.sheet'), fingers = new Map<number, { x: number; y: number }>();
    let from: { x: number; y: number; mm: { x: number; y: number }; id: string | null; kind: 'item' | 'room' | 'sheet'; was: Design; off: { x: number; y: number } } | null = null, moved = false, gap = 0;
    const mm = (e: { x: number; y: number }) => ({ x: view!.x + e.x / view!.s, y: view!.y + e.y / view!.s });
    const at = (e: PointerEvent) => { const r = box(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const near = (p: { x: number; y: number }) => { const m = mm(p); return d.components.filter((c) => inTrade(c.type, trade)).map((c) => ({ c, far: Math.hypot(c.x - m.x, c.y - m.y) * view!.s })).filter((x) => x.far < 26).sort((a, b) => a.far - b.far - (a.c.id === picked ? 12 : 0) + (b.c.id === picked ? 12 : 0))[0]?.c; };
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId); const p = at(e), m = mm(p); fingers.set(e.pointerId, p); moved = false;
      if (fingers.size === 2) { const [a, b] = [...fingers.values()]; gap = Math.hypot(a.x - b.x, a.y - b.y); if (from && from.kind !== 'sheet') d = from.was; from = null; return; }
      const still = place || whole, c = still ? undefined : near(p), r = still ? undefined : roomAt(d, m.x, m.y), hold = !c && r && r.id === picked;
      from = { ...p, mm: m, id: c?.id ?? r?.id ?? null, kind: c ? 'item' : hold ? 'room' : 'sheet', was: d, off: c ? { x: c.x - m.x, y: c.y - m.y } : r ? { x: r.x - m.x, y: r.y - m.y } : { x: 0, y: 0 } };
    };
    el.onpointermove = (e) => {
      if (!fingers.has(e.pointerId)) return; const p = at(e), old = fingers.get(e.pointerId)!; fingers.set(e.pointerId, p);
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()], now = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (gap) zoom(mid, now / gap); gap = now; pan((p.x - old.x) / 2, (p.y - old.y) / 2); return drawSheet();
      }
      if (!from) return; if (!moved && Math.hypot(p.x - from.x, p.y - from.y) < 7) return; moved = true;
      const m = mm(p);
      if (from.kind === 'sheet') { pan(p.x - old.x, p.y - old.y); $('#whole').hidden = false; }
      else { const x = m.x + from.off.x, y = m.y + from.off.y; d = from.kind === 'item' ? moveItem(from.was, from.id!, x, y) : moveRoom(from.was, from.id!, x, y); fresh = false; picked = from.id; }
      drawSheet();
    };
    el.onpointerup = el.onpointercancel = (e) => {
      const p = fingers.get(e.pointerId); fingers.delete(e.pointerId); gap = 0; if (!from || !p) return; const f = from; from = null;
      if (moved && f.kind !== 'sheet') { const next = d; d = f.was; change(next); return draw(); }
      if (moved || whole || e.type === 'pointercancel') return;
      if (place) { const made = addItem(d, place, f.mm.x, f.mm.y); if (made) { change(made.d); lit = new Set([made.id]); } return draw(); }
      picked = f.id === picked && f.kind !== 'item' ? null : f.id; lit = new Set(); draw(); host.speak(tip());
    };
    el.onwheel = (e) => { e.preventDefault(); const r = box(); zoom({ x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-e.deltaY / 500)); $('#whole').hidden = false; drawSheet(); };
    function pan(x: number, y: number) { view!.x -= x / view!.s; view!.y -= y / view!.s; }
    function zoom(p: { x: number; y: number }, k: number) { const m = mm(p); view!.s = Math.min(0.4, Math.max(0.01, view!.s * k)); view!.x = m.x - p.x / view!.s; view!.y = m.y - p.y / view!.s; }
  }

  // ---------- the panel ----------
  const tip = () => place ? t('tipPlace', { n: t(place) }) : !rooms(d).length ? t('tipEmpty') : room(d, picked ?? '') ? t('tipRoom') : item(d, picked ?? '') ? t('tipItem') : t('tipStart');
  function drawPanel() {
    const p = $('.panel'); if (!p) return; const top = p.scrollTop;
    p.innerHTML = whole ? fullBill() : tab === 'draw' ? palette() : tab === 'list' ? bill() : checks(); p.scrollTop = top;
    const size = (w: number, h: number) => { change(sizeRoom(d, picked!, w, h)); draw(); };
    press('[data-add]', (b) => { const made = addRoom(d, b.dataset.add as Use); picked = made.id; place = null; change(made.d); fit(); draw(); });
    press('[data-put]', (b) => { place = place === b.dataset.put ? null : b.dataset.put as Kind; picked = null; draw(); host.speak(tip()); });
    press('[data-step]', (b) => { const [k, dir] = b.dataset.step!.split(','), r = room(d, picked!)!, n = +dir as 1 | -1; if (k === 'w') size(stepSize(r.w, n, feet), r.d); else size(r.w, stepSize(r.d, n, feet)); });
    press('#fill', () => { change(fillRoom(d, picked!)); draw(); });
    press('#bin', () => { change(remove(d, picked!)); picked = null; draw(); });
    press('#done', () => { picked = null; draw(); });
    press('[data-line]', (b) => { open = open === b.dataset.line ? null : b.dataset.line!; drawPanel(); });
    press('[data-show]', (b) => show(result!.boq.find((l) => l.specId === b.dataset.show)!.sources.map((s) => s.element)));
    press('[data-price]', (b) => askPrice(b.dataset.price!));
    press('[data-find]', (b) => show(b.dataset.find!.split(' ')));
    press('#relief', () => { const next = structuredClone(d), c = item(next, picked!)!; c.reliefValve = !c.reliefValve; change(next); draw(); });
    press('[data-count]', (b) => { const [k, n] = b.dataset.count!.split(',') as ['people' | 'daysBetweenSupply', string], next = structuredClone(d), was = house(); next.water = { ...was, [k]: Math.max(1, Math.min(30, was[k] + +n)) }; change(next); drawPanel(); });
    press('#labour', () => askLabour(trade)); press('#copy', () => void copyList(listText())); press('#copybill', () => void copyList(billText())); press('#addpump', () => { change(addPump(d)); drawPanel(); });
    press('[data-wage]', (b) => askLabour(b.dataset.wage as Trade)); press('[data-to]', (b) => { const [x, to] = b.dataset.to!.split(',') as [Trade, Tab]; look(x, false, to); }); press('#retry', () => { state = 'loading'; calculate(); drawPanel(); });
  }
  function palette() {
    const r = room(d, picked ?? ''), c = item(d, picked ?? '');
    const step = (k: 'w' | 'd', word: string, mm: number) => `<div class="step"><button data-step="${k},-1" aria-label="${word} −">−</button><span>${word}<b>${sizeText(mm, feet)}</b></span><button data-step="${k},1" aria-label="${word} +">+</button></div>`;
    if (r) return `<h2>${r.name}</h2><div class="steps">${step('w', t('width'), r.w)}${step('d', t('depth'), r.d)}</div><button class="fill" id="fill">${icon('fill')}${t('fill')}</button><div class="acts"><button id="bin">${icon('bin')}${t('bin')}</button><button id="done">${icon('checks')}${t('done')}</button></div>`;
    if (c) return `<h2>${label(c.id)}</h2>${trade === 'water' && c.type === 'geyser' ? `<button class="fill" id="relief" aria-pressed="${!!c.reliefValve}">${icon(c.reliefValve ? 'checks' : 'fill')}${t(c.reliefValve ? 'reliefOn' : 'reliefOff')}</button>` : ''}${c.board && trade === 'wiring' ? `<p>${label(c.board)}</p>` : ''}<div class="acts"><button id="bin">${icon('bin')}${t('bin')}</button><button id="done">${icon('checks')}${t('done')}</button></div>`;
    return `<div class="strip">${USES.map((u) => `<button data-add="${u}"><i class="${u}"></i>${t(u)}</button>`).join('')}</div>${rooms(d).length ? `<div class="strip">${(trade === 'water' ? WATER_KINDS : KINDS).map((k) => `<button data-put="${k}" aria-pressed="${place === k}">${symbol(k)}${t(k)}</button>`).join('')}</div>` : ''}`;
  }
  const house = () => ({ people: d.water?.people ?? 5, daysBetweenSupply: d.water?.daysBetweenSupply ?? 1 });
  /** Catalogue names in the user's language, built from the spec id. */
  function specName(id: string): string {
    const l = results().flatMap((r) => r.boq).find((x) => x.specId === id), p = id.split('.'), n = id.match(/(\d+)(?:a|m|way)?(?:\.|$)/)?.[1] ?? '';
    const size = p.at(-1)!.replace('x', ' × '), made = p.find((x) => ['cpvc', 'upvc', 'swr'].includes(x)), thing = `t_${p.filter((x) => x !== made).slice(0, -1).join('_')}` as keyof PlanWords;
    if (p[0] === 'pump') return t('pump');
    if (p[0] === 'tank') return t('s_tank', { a: Number(size).toLocaleString('en-IN') });
    if (thing in w) return `${w[thing]}, ${made ? `${t(`m_${made}` as 'm_cpvc')} ` : ''}${size} mm`;
    if (p[0] === 'wire') return t('s_wire', { a: p[3].replace('_', '.'), c: t(p[4] as 'red') });
    if (p[0] === 'conduit' || p[0] === 'coupler') return t(`s_${p[0]}`, { a: p[2] });
    if (p[0] === 'switch') return t(p[2] === '2way' ? 's_switch2' : 's_switch', { a: n });
    if (p[0] === 'box') return p[1] === 'junction' ? t('s_junction') : t('s_boxm', { a: n });
    if (p[0] === 'mcb' || p[0] === 'rccb') return t(`s_${p[0]}`, { a: p.at(-1)! });
    if (p[0] === 'plate') return t('s_platem', { a: n });
    return p[0] === 'db' ? t('s_db', { a: n }) : p[0] === 'socket' ? t('s_socket', { a: n }) : p[0] === 'regulator' ? t('s_regulator') : l?.category ?? id;
  }
  /** How many to buy. The pump also carries the two numbers the shop must match. */
  const many = (l: Line) => l.category === 'pump' && result?.trade === 'water' && result.pump ? `${l.packs}, ${t('perMinute', { n: result.pump.ask.litresPerMinute })}, ${t('lift', { n: result.pump.ask.headM })}` : l.category === 'wire' ? t(l.packs === '1' ? 'coil' : 'coils', { n: l.packs, p: l.packSize }) : l.unit === 'm' ? t(l.packs === '1' ? 'length' : 'lengths', { n: l.packs, p: l.packSize }) : l.packs;
  const GROUPS: [keyof PlanWords, string[]][] = [['wires', ['wire']], ['pipes', ['conduit', 'coupler', 'junction_box']], ['board', ['db', 'mcb', 'rccb']], ['plates', ['switch', 'socket', 'regulator']], ['boxes', ['box', 'plate']]];
  const WATER_GROUPS: typeof GROUPS = [['supplyPipes', ['supply_pipe']], ['drainPipes', ['drain_pipe']], ['joints', ['elbow', 'tee', 'coupler', 'reducer']], ['valves', ['valve', 'connection']], ['traps', ['trap', 'access', 'vent']], ['tankPump', ['tank', 'pump']]];
  const busy = () => state === 'loading' ? `<p class="note">${t('loading')}</p><div class="run"></div>` : state === 'ok' ? `<p class="note">${t(trade === 'water' && !whole ? 'nothingWater' : 'nothing')}</p>` : `<p class="note">${t(state)}</p><div class="acts"><button id="retry">${t('retry')}</button></div>`;
  function bill() {
    if (!result) return busy(); const m = result.totals, r = result, labour = wage();
    return `<div class="sum"><span>${t(m.incomplete ? 'soFar' : 'total')}</span><b>${m.materialTotal === null ? '₹ –' : rupees(m.materialTotal)}</b>${m.missingPrices.length ? `<em>${t('noPrice', { n: m.missingPrices.length })}</em>` : ''}${m.gstTotal !== null ? `<small>${t('withGst', { n: rupees(m.gstTotal) })}</small>` : ''}</div>
      ${(r.trade === 'water' ? WATER_GROUPS : GROUPS).map(([g, cats]) => { const ls = r.boq.filter((l) => cats.includes(l.category)); return ls.length ? `<h3>${t(g)}</h3>${ls.map(line).join('')}` : ''; }).join('')}
      <h3>${t(r.trade === 'water' ? 'workWater' : 'work')}</h3><div class="line"><button class="what" id="labour"><b>${t('points', { n: r.summary.points })}</b><span>${labour ? `${rupees(labour)} ${t('perPoint')}` : t('price')}</span></button><strong>${m.labourAmount ? rupees(m.labourAmount) : ''}</strong></div>${m.labourAmount && m.projectTotal ? `<div class="line grand"><span>${t('grand')}${m.incomplete ? `, ${t('noPrice', { n: m.missingPrices.length })}` : ''}</span><strong>${rupees(m.projectTotal)}</strong></div>` : ''}
      <div class="acts"><button id="copy">${icon('copy')}${t('copy')}</button></div><p class="note">${t(r.trade === 'water' ? 'excludesWater' : 'excludes')}</p><p class="note">${t(r.trade === 'water' ? 'honestWater' : 'honest')}</p>`;
  }
  function line(l: Line) {
    const m = (v: string) => `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${l.unit === 'm' ? 'm' : ''}`, less = (a: string, b: string) => String(Number(a) - Number(b));
    const why = l.unit === 'm' ? `<dl><dt>${t('onPlan')}</dt><dd>${m(l.theoretical)}</dd>${l.installation !== l.theoretical ? `<dt>${t('ends')}</dt><dd>+ ${m(less(l.installation, l.theoretical))}</dd>` : ''}<dt>${t('extra')}</dt><dd>+ ${m(less(l.required, l.installation))}</dd><dt>${t('need')}</dt><dd><b>${m(l.required)}</b></dd><dt>${t('buy')}</dt><dd>${m(l.purchased)}</dd><dt>${t('left')}</dt><dd>${m(l.leftover)}</dd></dl>` : '';
    return `<div class="line ${open === l.specId ? 'open' : ''}"><button class="what" data-line="${l.specId}" aria-expanded="${open === l.specId}">${l.category === 'wire' ? `<i class="coil ${l.specId.split('.').pop()}"></i>` : ''}<b>${specName(l.specId)}</b><span>${many(l)}</span></button><button class="cost" data-price="${l.specId}">${l.amount !== null ? rupees(l.amount) : t('price')}</button>${open === l.specId ? `<div class="why">${why}<button data-show="${l.specId}">${icon('show')}${t('show')}</button></div>` : ''}</div>`;
  }
  /** The pump's own message is the card at the top, and prices belong to the bill. */
  const found = (r: Result) => r.warnings.filter((x) => x.key !== 'price_missing' && x.key !== 'pump_to_choose');
  function checks() {
    if (!result) return busy(); const r = result, ws = found(r);
    const text = (x: Warning) => { const k = `w_${x.key}` as keyof PlanWords; return k in w ? t(k, Object.fromEntries(Object.entries(x.params).map(([a, b]) => [a, ['item', 'point', 'board', 'room', 'a', 'b', 'stack'].includes(a) ? label(b) : b]))) : x.message; };
    const unknown = /unknown|not_measured|not_checked|tank_weight/, bad = ws.filter((x) => x.severity !== 'information'), un = ws.filter((x) => x.severity === 'information' && unknown.test(x.key)), fact = ws.filter((x) => x.severity === 'information' && !unknown.test(x.key));
    const row = (x: Warning) => { const go = x.elements.filter((e) => item(d, e) || room(d, e) || (r.trade === 'wiring' ? r.circuits.some((c) => c.id === e) : NETS.some((n) => r.networks[n].segments.some((s) => s.id === e)))); return go.length ? `<button class="say1 ${x.severity}" data-find="${go.join(' ')}">${text(x)}${icon('show')}</button>` : `<p class="say1 ${x.severity}">${text(x)}</p>`; };
    if (r.trade === 'water') return `${tankCard(r)}${bad.length ? `<h3>${t('looks')}</h3>${bad.map(row).join('')}` : `<p class="note big">${t('noProblem')}</p>`}
      <h3>${t('pressure')}</h3><div class="ways taps">${r.fixtures.filter((f) => item(d, f.id)).map((f) => `<button data-find="${f.id}" class="${f.status}">${symbol(item(d, f.id)!.type)}<span>${label(f.id)}</span><i style="--k:${f.kPa ? Math.min(100, Number(f.kPa) * 2) : 0}%"></i><em>${f.headM === null ? '–' : t('metresHigh', { n: Number(f.headM).toFixed(1) })}</em></button>`).join('')}</div>
      <h3>${t('notChecked')}</h3>${un.map(row).join('')}<p class="say1">${t('w_clearance')}</p>${fact.length ? `<h3>${t('fact')}</h3>${fact.map(row).join('')}` : ''}<p class="note">${t('honestWater')}</p>`;
    return `${bad.length ? `<h3>${t('looks')}</h3>${bad.map(row).join('')}` : `<p class="note big">${t('noProblem')}</p>`}
      ${un.length ? `<h3>${t('notChecked')}</h3>${un.map(row).join('')}` : ''}<h3>${t('board')}</h3><div class="ways">${r.circuits.map((c) => `<button data-find="${[c.id, ...c.points].join(' ')}"><span class="mcb on"></span><b>${c.breakerA ?? '–'} A</b><span>${[...new Set(c.points.map((p) => t(item(d, p)?.type ?? 'light')))].slice(0, 3).join(', ')}<small>${[...new Set(c.points.map((p) => room(d, item(d, p)?.room ?? '')?.name))].join(', ')}</small></span><em>${c.wireMm2 ?? '–'} sq mm</em></button>`).join('')}</div>
      <p class="note">${t('load')}: <b>${(Number(r.load.demandW) / 1000).toFixed(1)} kW, ${Math.round(Number(r.load.currentA))} A</b></p>${fact.length ? `<h3>${t('fact')}</h3>${fact.map(row).join('')}` : ''}<p class="note">${t('honest')}</p>`;
  }
  /** People and supply days are the only questions. The engine works out the litres and what the pump must do. */
  function tankCard(r: Water) {
    const n = (v: string | number | null) => (v === null ? '–' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })), h = house(), pump = r.pump;
    const step = (k: 'people' | 'daysBetweenSupply', word: string, v: string) => `<div class="step"><button data-count="${k},-1" aria-label="${word} −">−</button><span>${word}<b>${v}</b></span><button data-count="${k},1" aria-label="${word} +">+</button></div>`;
    const roof = '<path class="fillup" d="M50 22V48C50 53 96 53 96 48V22z"/><path d="M49 13V48C49 54 97 54 97 48V13"/><ellipse cx="73" cy="12" rx="24" ry="5.500"/><path d="M49 25C49 31 97 31 97 25M49 37C49 43 97 43 97 37"/>';
    // A cut through the house: water goes from the ground tank, through the pump, up to the roof tank.
    const cut = `<svg class="cut" viewBox="0 0 116 224" aria-hidden="true">${roof}<path d="M36 56H112M36 62H112M42 62V166M106 62V166"/><path class="soil" d="M2 166H114M8 166l-5 7M22 166l-5 7"/><rect class="fillup" x="30" y="184" width="76" height="32"/><path d="M30 172H106V217H30z"/>
      <path class="rise" d="M52 208V158M46 146H22V6H62V16"/><circle cx="52" cy="150" r="9" class="pumpdot"/><path d="M48 145l8 5-8 5z" fill="currentColor"/><path class="rise" d="M15 78l7-9 7 9"/></svg>`;
    return `<div class="tankcard ${pump ? 'tall' : ''}">${pump ? cut : `<svg viewBox="45 4 56 52" aria-hidden="true">${roof}</svg>`}<div><p><b>${n(r.demand.tankLitres)} L</b><span>${t('tankOn')}</span></p>${pump ? `<p><b>${t('perMinute', { n: pump.ask.litresPerMinute })}</b><b>${t('lift', { n: pump.ask.headM })}</b><span>${t('askPump')}</span></p>` : ''}${Number(r.demand.sumpLitres) > 0 ? `<p><b>${n(r.demand.sumpLitres)} L</b><span>${t('sump')}</span></p>` : ''}</div></div>
      <p class="note use">${t('daily', { n: n(r.demand.dailyLitres), p: n(r.demand.litresPerPerson) })}</p><div class="steps">${step('people', t('people'), String(h.people))}${step('daysBetweenSupply', t('every'), t(h.daysBetweenSupply === 1 ? 'day1' : 'dayN', { n: h.daysBetweenSupply }))}</div>${d.components.some((c) => c.type === 'pump') ? '' : `<button class="fill" id="addpump">${icon('fill')}${t('addPump')}</button>`}`;
  }
  /** One bill for the house. Every figure comes from the engine; this only lays them out. */
  function fullBill() {
    if (!both) return busy(); const b = both.bill, money = (v: string | null) => (v === null ? '₹ –' : rupees(v));
    const part = (x: Trade) => {
      const p = b.trades[x], r = both![x], fix = found(r).filter((q) => q.severity !== 'information').length;
      const head = `<div class="trade"><h3>${icon(x)}${t(x)}</h3><strong>${planned(x) ? money(p.total) : ''}</strong></div>`;
      if (!planned(x)) return `${head}<button class="row" data-to="${x},draw"><span>${t('nothingYet')}</span>${icon('go')}</button>`;
      return `${head}${fix ? `<button class="row fix" data-to="${x},checks"><span>${t('fixFirst', { n: fix })}</span>${icon('go')}</button>` : ''}
        <button class="row" data-to="${x},list"><span>${t('material')}${p.missingPrices.length ? `<small>${t('noPrice', { n: p.missingPrices.length })}</small>` : ''}</span><b>${!r.boq.length ? '–' : p.materialTotal === null ? t('price') : rupees(p.materialTotal)}</b>${icon('go')}</button>
        <button class="row" data-wage="${x}"><span>${t(x === 'water' ? 'workWater' : 'work')}<small>${t('points', { n: r.summary.points })}${wage(x) ? `, ${rupees(wage(x)!)} ${t('perPoint')}` : ''}</small></span><b>${p.labourAmount === null ? t('price') : rupees(p.labourAmount)}</b>${icon('go')}</button>`;
    };
    return `<div class="sum"><span>${t(b.incomplete ? 'sofarHouse' : 'billTotal')}</span><b>${money(b.total)}</b>${b.missingPrices.length ? `<em>${t('noPrice', { n: b.missingPrices.length })}</em>` : ''}${b.gstTotal !== null ? `<small>${t('gstInside', { n: rupees(b.gstTotal) })}</small>` : ''}</div>
      ${part('wiring')}${part('water')}<div class="line grand"><span>${t(b.incomplete ? 'sofarHouse' : 'billTotal')}</span><strong>${money(b.total)}</strong></div>
      <div class="acts"><button id="copybill">${icon('copy')}${t('copyBill')}</button></div><p class="note">${t('excludes')}</p><p class="note">${t('excludesWater')}</p><p class="note">${t('honestBoth')}</p>`;
  }
  /** Light up on the plan whatever a number or a warning is made of: nets, circuits, rooms or items. */
  function show(ids: string[]) {
    lit = new Set(ids); const r = result;
    if (r?.trade === 'water') for (const id of ids) for (const n of NETS) { const s = r.networks[n].segments.find((x) => x.id === id); s?.fixtures.forEach((f) => lit.add(f)); }
    if (r?.trade === 'wiring') for (const id of ids) {
      for (const n of r.nets) if (n.id === id || n.circuit === id) { n.segments.forEach((s) => lit.add(s)); n.elements.forEach((e) => lit.add(e)); }
      const seg = r.routes.segments.find((s) => id === s.id || s.conduits.some((c) => c.id === id)); if (seg) lit.add(seg.id);
    }
    picked = null; place = null; if (!wide()) tab = 'draw'; const keep = lit; fit(); draw(); lit = keep; drawSheet();
  }

  // ---------- prices ----------
  function sheetCard(title: string, sub: string, value: string, extra: string, buttons: [string, () => void][]) {
    const v = document.createElement('div'); v.className = 'veil'; v.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-label="${title}"><h2>${title}</h2><p>${sub}</p><label class="money"><span>₹</span><input id="amount" inputmode="decimal" autocomplete="off" aria-label="${t('rupees')}" value="${value}"></label>${extra}</form>`;
    const f = v.firstElementChild as HTMLFormElement; f.onsubmit = (e) => { e.preventDefault(); };
    buttons.forEach(([word, go], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = word; if (i < buttons.length - 1) b.className = 'main'; b.onclick = go; f.append(b); });
    v.onclick = (e) => { if (e.target === v) v.remove(); }; document.body.append(v); v.querySelector('input')!.focus(); return v;
  }
  /** Money stays as the text that was typed; only the engine does arithmetic on it. */
  const typed = (v: HTMLElement, id = '#amount') => { const x = v.querySelector<HTMLInputElement>(id)!.value.replace(/[,\s₹]/g, ''); return /^\d+(\.\d{1,2})?$/.test(x) ? x : null; };
  const wrong = (v: HTMLElement) => { v.querySelector('.money')!.classList.add('wrong'); v.querySelector('input')!.focus(); };
  const repriced = () => { store.set('prices', prices); calculate(); drawPanel(); };
  function askPrice(id: string) {
    const l = result!.boq.find((x) => x.specId === id)!, old = prices[id], group = (tax.categories as Record<string, string>)[l.category] ?? 'other', rate = old?.gstRate ?? tax.rates[group as 'wire'].rate;
    const save = (inclusive: boolean) => () => {
      const price = typed(v), pc = typed(v, '#rate'); if (price === null || pc === null || Number(price) === 0) return wrong(v);
      const now = new Date(); prices = { ...prices, [id]: { price, per: 'pack', taxInclusive: inclusive, gstRate: percent(pc), source: 'user', date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` } }; v.remove(); repriced();
    };
    const one = l.category === 'wire' ? `, ${t('coil', { n: 1, p: l.packSize })}` : l.unit === 'm' ? `, ${t('length', { n: 1, p: l.packSize })}` : '';
    const v = sheetCard(specName(id), t('priceOf') + one, old?.price ?? '', `<label class="rate">${t('gst')} <input id="rate" inputmode="decimal" value="${+(Number(rate) * 100).toFixed(2)}"> %</label>`, [[t('gstIn'), save(true)], [t('gstOut'), save(false)], [old ? t('clear') : t('back'), () => { if (old) { const { [id]: _, ...rest } = prices; prices = rest; repriced(); } v.remove(); }]]);
  }
  /** "18" becomes "0.18" by moving the point, not by dividing floats. */
  const percent = (s: string) => { const [a, b = ''] = s.split('.'), x = a.padStart(3, '0'); return `${x.slice(0, -2)}.${x.slice(-2)}${b}`; };
  function askLabour(x: Trade) {
    const old = wage(x), v = sheetCard(t(x === 'water' ? 'workWater' : 'work'), t('perPoint'), old ?? '', '', [[t('done'), () => { const n = typed(v); if (n === null || Number(n) === 0) return wrong(v); store.set(wageKey(x), n); v.remove(); repriced(); }], [old ? t('clear') : t('back'), () => { if (old) { store.set(wageKey(x), null); repriced(); } v.remove(); }]]);
  }
  const listText = () => {
    const r = result!; return [`GharSim, ${t(trade)}, ${t('list')}`, '', ...r.boq.map((l) => `${specName(l.specId)}: ${many(l)}`), '', t(trade === 'water' ? 'excludesWater' : 'excludes'), t(trade === 'water' ? 'honestWater' : 'honest')].join('\n');
  };
  const billText = () => {
    const b = both!.bill, row = (word: string, v: string | null) => `${word}: ${v === null ? t('noPriceYet') : rupees(v)}`;
    return [`GharSim, ${t('fullBill')}`, '', ...(['wiring', 'water'] as Trade[]).flatMap((x) => { const p = b.trades[x]; return [t(x), row(t('material'), p.materialTotal), row(t(x === 'water' ? 'workWater' : 'work'), p.labourAmount), ...(p.missingPrices.length ? [t('noPrice', { n: p.missingPrices.length })] : []), '']; }),
      row(t(b.incomplete ? 'sofarHouse' : 'billTotal'), b.total), '', t('excludes'), t('excludesWater'), t('honestBoth')].join('\n');
  };
  async function copyList(text: string) {
    const b = $('#copy, #copybill');
    try { await navigator.clipboard.writeText(text); b.textContent = t('copied'); } catch { b.textContent = t('copyFail'); }
  }

  // ---------- the page ----------
  /** Show one trade, or both with the full bill. */
  function look(x: Trade, all: boolean, to: Tab = tab) {
    trade = x; whole = all; tab = to; if (!all) store.set('trade', trade);
    picked = place = open = null; lit = new Set(); result = both = null; state = 'loading'; calculate(); draw(); const p = $('.panel'); if (p) p.scrollTop = 0;
  }
  function draw() {
    if (!alive()) {
      ui.innerHTML = `<div class="page plan"><div class="say"><button class="icon" id="back" aria-label="${t('back')}">${icon('back')}</button><p aria-live="polite"></p><button class="icon" id="speak" aria-label="${t('say')}">${icon('speak')}</button></div>
        <div class="trades">${(['wiring', 'water'] as Trade[]).map((x) => `<button data-trade="${x}">${icon(x)}${t(x)}</button>`).join('')}<button data-trade="house">${icon('bill')}${t('fullBill')}</button></div>
        <div class="desk"><svg class="sheet" role="img" aria-label="${t('draw')}"></svg><div class="over"><button id="unit"></button><button id="undo" aria-label="${t('undo')}">${icon('undo')}</button><button id="whole" aria-label="${t('whole')}" hidden>${icon('whole')}</button></div></div>
        <div class="panel"></div><nav class="tabs">${(['draw', 'list', 'checks'] as Tab[]).map((x) => `<button data-tab="${x}">${icon(x)}${t(x)}</button>`).join('')}</nav></div>`;
      press('#back', () => { if (whole) return look(trade, false, wide() ? tab : 'draw'); if (tab !== 'draw' && !wide()) { tab = 'draw'; return draw(); } window.removeEventListener('resize', again); begin(); });
      press('#speak', () => host.speak(tip()));
      press('#unit', () => { feet = !feet; store.set('feet', feet); draw(); });
      press('#undo', () => { const was = past.pop(); if (was) { change(was, false); picked = null; draw(); } });
      press('#whole', () => { fit(); $('#whole').hidden = true; drawSheet(); });
      press('[data-trade]', (b) => { const x = b.dataset.trade as Trade | 'house'; if (x === (whole ? 'house' : trade)) return; look(x === 'house' ? trade : x, x === 'house'); host.speak(t(x === 'house' ? 'fullBill' : x)); });
      press('[data-tab]', (b) => { tab = b.dataset.tab as Tab; open = null; place = null; draw(); $('.panel').scrollTop = 0; });
      touch(); window.addEventListener('resize', again);
    }
    const page = $('.plan'); page.dataset.tab = whole ? 'bill' : tab; page.dataset.trade = whole ? 'house' : trade; $('.say p').textContent = whole ? t('fullBill') : tab === 'draw' ? tip() : t(tab);
    $('#unit').textContent = feet ? t('unit') : 'm'; $<HTMLButtonElement>('#undo').disabled = !past.length;
    ui.querySelectorAll<HTMLElement>('.trades button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.trade === (whole ? 'house' : trade))));
    ui.querySelectorAll<HTMLElement>('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    drawPanel(); if ((tab === 'draw' && !whole) || wide()) { if ($('#whole').hidden) fit(); drawSheet(); }
  }
  const again = () => { if (!alive()) return window.removeEventListener('resize', again); fit(); draw(); };
  function begin() {
    const saved: Design | null = store.get('plan', null);
    ui.innerHTML = `<div class="page plan starts"><div class="say"><button class="icon" id="home" aria-label="${t('back')}">${icon('back')}</button><p>${t('startTitle')}</p></div>
      ${saved && rooms(saved).length ? `<button data-s="keep">${small(saved)}<h2>${t('keep')}</h2></button>` : ''}<button data-s="sample">${small(ready())}<h2>${t('sample')}</h2></button><button data-s="blank"><svg viewBox="0 0 100 60"></svg><h2>${t('blank')}</h2></button></div>`;
    press('#home', host.back);
    press('[data-s]', (b) => { ui.innerHTML = ''; past = []; picked = place = null; tab = 'draw'; whole = false; view = null; state = 'loading'; change(b.dataset.s === 'keep' ? saved! : b.dataset.s === 'sample' ? ready() : empty(), false); draw(); host.speak(tip()); });
    void load().catch(() => {});
  }
  const small = (x: Design) => { const b = bounds(x); return `<svg viewBox="${b.x - 100} ${b.y - 100} ${b.w + 200} ${b.d + 200}">${rooms(x).map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/>`).join('')}${x.components.filter((c) => c.type === 'light').map((c) => `<circle cx="${c.x}" cy="${c.y}" r="190"/>`).join('')}</svg>`; };
  begin();
}

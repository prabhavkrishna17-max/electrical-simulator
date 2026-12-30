import { version } from 'pyodide/package.json';
import parameters from '../../../../data/parameters/electrical-v1.json';
import catalogue from '../../../../data/catalogue/electrical-v1.json';
import pipes from '../../../../data/parameters/plumbing-v1.json';
import fittings from '../../../../data/catalogue/plumbing-v1.json';
import { forTrade, type Design, type Trade } from './doc';

/**
 * Runs the one calculation library (packages/core, plain Python) on the phone itself, so no server is needed
 * and the numbers are the same ones the Python tests check. This file never calculates anything.
 */
const SOURCES = import.meta.glob<string>('../../../../packages/core/gharsim_core/*.py', { query: '?raw', import: 'default', eager: true });

export interface Price { price: string; per: 'pack'; taxInclusive: boolean; gstRate: string; source: string; date: string }
export interface Line { specId: string; category: string; unit: string; theoretical: string; ends: number | null; installation: string; required: string; packSize: string; packs: string; purchased: string; leftover: string; price: Price | null; amount: string | null; sources: { element: string; quantity: string }[] }
export interface Warning { key: string; severity: 'information' | 'warning' | 'critical'; params: Record<string, string | number>; message: string; elements: string[] }
interface Node { id: string; x: number; y: number; z: number; floor: string; components: string[] }
interface Money {
  boq: Line[]; warnings: Warning[]; notCovered: string[];
  totals: { incomplete: boolean; missingPrices: string[]; materialExTax: string | null; gstTotal: string | null; materialTotal: string | null; labourAmount: string | null; projectTotal: string | null };
}
export interface Wiring extends Money {
  trade: 'wiring'; summary: { points: number; circuits: number; wireMetres: string; conduitMetres: string };
  load: { connectedW: string; demandW: string; currentA: string };
  circuits: { id: string; points: string[]; rooms: string[]; connectedW: string; breakerA: number | null; wireMm2: string | null; voltageDropPercent: string | null; lengthMm: number }[];
  routes: { nodes: Node[]; segments: { id: string; from: string; to: string; lengthMm: number; circuits: string[]; conduits: { id: string; sizeMm: number | null }[] }[] };
  nets: { id: string; circuit: string; elements: string[]; segments: string[] }[];
}
export type Net = 'cold' | 'hot' | 'drain' | 'rise';
export interface Water extends Money {
  trade: 'water'; summary: { fixtures: number; points: number; coldMetres: string; hotMetres: string; drainMetres: string };
  demand: { litresPerPerson: string; dailyLitres: string; storageLitres: string; tankLitres: string | number | null; sumpLitres: string | number | null; tankWaterKg: string | null };
  /** What to ask the shop for. The engine never picks a pump. */
  pump: { id: string; ask: { litresPerMinute: string; headM: string } } | null;
  networks: Record<Net, { nodes: Node[]; segments: { id: string; from: string; to: string; lengthMm: number; sizeMm: number | null; fixtures: string[] }[] }>;
  fixtures: { id: string; type: string; room: string; headM: string | null; kPa: string | null; neededKPa: string | null; status: string }[];
}
export type Result = Wiring | Water;
export interface Part { materialTotal: string | null; labourAmount: string | null; gstTotal: string | null; total: string | null; incomplete: boolean; incompleteReasons: string[]; missingPrices: string[] }
export interface House { wiring: Wiring; water: Water; bill: Omit<Part, 'missingPrices'> & { missingPrices: { trade: Trade; specId: string }[]; trades: Record<Trade, Part> } }
interface Py { FS: { mkdirTree(p: string): void; writeFile(p: string, s: string): void }; runPython(code: string): Run }
type Run = (request: string) => string;

let ready: Promise<Record<Trade | 'house', Run>> | null = null;
/** Our own copy when the host has one, then the public copies of the same version. */
async function* homes() {
  const own = new URL('./py/', location.href).href;
  try { if (location.protocol !== 'file:' && /javascript/.test((await fetch(own + 'pyodide.mjs', { method: 'HEAD' })).headers.get('content-type') ?? '')) yield own; } catch { /* no copy here */ }
  yield `https://cdn.jsdelivr.net/pyodide/v${version}/full/`; yield `https://cdn.jsdelivr.net/npm/pyodide@${version}/`;
}
async function python(): Promise<Py> {
  let why: unknown;
  for await (const at of homes()) try {
    const { loadPyodide } = await import(/* @vite-ignore */ at + 'pyodide.mjs') as { loadPyodide(o: { indexURL: string }): Promise<Py> };
    return await loadPyodide({ indexURL: at });
  } catch (e) { why = e; }
  throw why;
}
export function load() {
  ready ??= (async () => {
    const py = await python(); py.FS.mkdirTree('/lib/gharsim_core');
    for (const [path, code] of Object.entries(SOURCES)) py.FS.writeFile(`/lib/gharsim_core/${path.split('/').pop()}`, code);
    return { wiring: py.runPython("import sys; sys.path.insert(0, '/lib')\nfrom gharsim_core import compute_house_json, compute_json, compute_plumbing_json\ncompute_json"), water: py.runPython('compute_plumbing_json'), house: py.runPython('compute_house_json') };
  })();
  ready.catch(() => { ready = null; });
  return ready;
}
type Prices = Record<string, Price>;
const ask = (trade: Trade, design: Design, prices: Prices, settings: object) => ({ design: forTrade(design, trade), ...(trade === 'water' ? { parameters: pipes, catalogue: fittings } : { parameters, catalogue }), settings, prices });
async function run<R>(name: Trade | 'house', request: object): Promise<R> {
  const out = JSON.parse((await load())[name](JSON.stringify(request))) as R & { error?: { message: string } };
  if (out.error) throw new Error(out.error.message);
  return out;
}
export async function compute(trade: Trade, design: Design, prices: Prices, settings: object): Promise<Result> {
  const out = await run<Result>(trade, ask(trade, design, prices, settings)); out.trade = trade; return out;
}
/** Both trades from the same drawing in one go, with the bill the engine adds up from them. */
export async function computeHouse(design: Design, prices: Prices, settings: Record<Trade, object>): Promise<House> {
  const out = await run<House>('house', { wiring: ask('wiring', design, prices, settings.wiring), water: ask('water', design, prices, settings.water) });
  out.wiring.trade = 'wiring'; out.water.trade = 'water'; return out;
}

import { version } from 'pyodide/package.json';
import parameters from '../../../../data/parameters/electrical-v1.json';
import catalogue from '../../../../data/catalogue/electrical-v1.json';
import type { Design } from './doc';

/**
 * Runs the one calculation library (packages/core, plain Python) on the phone itself, so no server is needed
 * and the numbers are the same ones the Python tests check. This file never calculates anything.
 */
const SOURCES = import.meta.glob<string>('../../../../packages/core/gharsim_core/*.py', { query: '?raw', import: 'default', eager: true });

export interface Price { price: string; per: 'pack'; taxInclusive: boolean; gstRate: string; source: string; date: string }
export interface Line { specId: string; category: string; unit: string; theoretical: string; ends: number | null; installation: string; required: string; packSize: string; packs: string; purchased: string; leftover: string; price: Price | null; amount: string | null; sources: { element: string; quantity: string }[] }
export interface Warning { key: string; severity: 'information' | 'warning' | 'critical'; params: Record<string, string | number>; message: string; elements: string[] }
export interface Result {
  summary: { points: number; circuits: number; wireMetres: string; conduitMetres: string };
  load: { connectedW: string; demandW: string; currentA: string };
  circuits: { id: string; points: string[]; rooms: string[]; connectedW: string; breakerA: number | null; wireMm2: string | null; voltageDropPercent: string | null; lengthMm: number }[];
  routes: { nodes: { id: string; x: number; y: number; z: number; floor: string; components: string[] }[]; segments: { id: string; from: string; to: string; lengthMm: number; circuits: string[]; conduits: { id: string; sizeMm: number | null }[] }[] };
  nets: { id: string; circuit: string; elements: string[]; segments: string[] }[];
  boq: Line[]; warnings: Warning[]; notCovered: string[];
  totals: { incomplete: boolean; missingPrices: string[]; materialExTax: string | null; gstTotal: string | null; materialTotal: string | null; labourAmount: string | null; projectTotal: string | null };
}
interface Py { FS: { mkdirTree(p: string): void; writeFile(p: string, s: string): void }; runPython(code: string): (request: string) => string }

let ready: Promise<(request: string) => string> | null = null;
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
    return py.runPython("import sys; sys.path.insert(0, '/lib')\nfrom gharsim_core import compute_json\ncompute_json");
  })();
  ready.catch(() => { ready = null; });
  return ready;
}
export async function compute(design: Design, prices: Record<string, Price>, settings: object): Promise<Result> {
  const out = JSON.parse((await load())(JSON.stringify({ design, parameters, catalogue, settings, prices }))) as Result & { error?: { message: string } };
  if (out.error) throw new Error(out.error.message);
  return out;
}

/**
 * Steady-state circuit solver (nodal analysis).
 * Works in RMS magnitudes with resistive loads, so there is no reactive power.
 * Node "0" is earth potential, where the transformer neutral is also earthed.
 */
export interface Branch {
  id: string;
  a: string;
  b: string;
  ohms: number;
  /** Voltage source in series, positive towards b. */
  emf?: number;
}
export interface Solution {
  volts: Record<string, number>;
  /** Current from a to b through each branch. */
  amps: Record<string, number>;
}
export const EARTH = '0';

export function solve(branches: Branch[], leak: number): Solution {
  const index = new Map<string, number>();
  for (const { a, b, ohms, id } of branches) {
    if (!(ohms > 0)) throw new Error(`Branch ${id} needs a positive resistance`);
    for (const n of [a, b]) if (n !== EARTH && !index.has(n)) index.set(n, index.size);
  }
  const n = index.size;
  const m = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (let i = 0; i < n; i++) m[i][i] = leak;
  for (const { a, b, ohms, emf = 0 } of branches) {
    const g = 1 / ohms, i = index.get(a), j = index.get(b);
    if (i !== undefined) { m[i][i] += g; m[i][n] -= emf * g; if (j !== undefined) m[i][j] -= g; }
    if (j !== undefined) { m[j][j] += g; m[j][n] += emf * g; if (i !== undefined) m[j][i] -= g; }
  }
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c] / m[c][c];
      if (f) for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r][n];
    for (let k = r + 1; k < n; k++) s -= m[r][k] * x[k];
    x[r] = s / m[r][r];
  }
  const volts: Record<string, number> = { [EARTH]: 0 };
  for (const [name, i] of index) volts[name] = x[i];
  const amps: Record<string, number> = {};
  for (const { id, a, b, ohms, emf = 0 } of branches) amps[id] = (volts[a] - volts[b] + emf) / ohms;
  return { volts, amps };
}

import { P } from '../../../../packages/circuit/parameters';
import { deviceOf, type Device } from './types';

/** Height of the wall chase that all wires run along, in mm. */
export const TRUNK_Y = 2600;
/** Loop between two terminals inside one box. */
const LOOP_MM = 100;

/** Physical wire length in whole millimetres, including a tail at each end. */
export function wireMm(devices: Device[], a: string, b: string): number {
  const [da, dbv] = [a, b].map((t) => devices.find((d) => d.id === deviceOf(t))!);
  const tails = 2 * P.wireTailMm;
  if (da === dbv) return LOOP_MM + tails;
  return TRUNK_Y - da.y + Math.abs(da.x - dbv.x) + (TRUNK_Y - dbv.y) + tails;
}

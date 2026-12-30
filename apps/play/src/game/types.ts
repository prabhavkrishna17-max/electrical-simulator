export type Colour = 'red' | 'black' | 'green';
export type ApplianceId = 'iron' | 'kettle' | 'badKettle';
interface Base { id: string; /** Millimetres from room centre and floor. */ x: number; y: number }
export type Device = Base & (
  | { type: 'db' }
  | { type: 'board'; ways: string[]; /** Ways that are not a plain on/off switch. */ kinds?: Record<string, 'regulator' | 'twoWay'> }
  | { type: 'lamp'; watts: number }
  | { type: 'socket' }
  | { type: 'fan'; watts: number }
);
/** Terminal ids look like "db.L", "board.s1i", "lamp1.a". */
export interface Wire { id: number; a: string; b: string; colour: Colour; /** Copper snapped inside the insulation: looks fine, carries nothing. */ broken?: boolean }
export interface Setup {
  wires: Wire[];
  switches: Record<string, boolean>;
  plugged: Record<string, ApplianceId | null>;
  power: boolean;
  /** Regulator positions, 1 (slow) to 5 (full). */
  dial?: Record<string, number>;
  /** A fan whose insulation has failed, used to prove its earth. */
  leaky?: string;
  /** How tight each screw is, from 0 (just touching) to 1. Screws not listed are tight. */
  tight?: Record<string, number>;
}
export type Goal =
  | { kind: 'lampOn'; lamp: string }
  | { kind: 'switched'; lamp: string; by: string }
  | { kind: 'twoWay'; lamp: string; by: [string, string] }
  | { kind: 'fan'; fan: string; by: string; dial: string }
  | { kind: 'socket'; socket: string };
export interface Level {
  id: string;
  devices: Device[];
  /** Wires already there when the job starts. */
  prewired: [string, string, Colour][];
  /** Faults and appliances already there when the job starts. */
  tight?: Setup['tight'];
  plugged?: Setup['plugged'];
  goals: Goal[];
  /** One good solution. Used for hints and the wire target, never for judging. */
  guide: [string, string][];
  showHints?: boolean;
}
export const deviceOf = (terminal: string) => terminal.split('.')[0];
export function terminalsOf(d: Device): string[] {
  const t = d.type === 'board' ? d.ways.flatMap((w) => (d.kinds?.[w] === 'twoWay' ? ['1', 'c', '2'] : ['i', 'o']).map((x) => w + x))
    : d.type === 'lamp' ? ['a', 'b'] : d.type === 'fan' ? ['a', 'b', 'E'] : ['L', 'N', 'E'];
  return t.map((x) => `${d.id}.${x}`);
}
/** Rockers the player presses, without the regulators. */
export const switchesOf = (devices: Device[]) => devices.flatMap((d) => (d.type === 'board' ? d.ways.filter((w) => d.kinds?.[w] !== 'regulator') : []));
export const dialsOf = (devices: Device[]) => devices.flatMap((d) => (d.type === 'board' ? d.ways.filter((w) => d.kinds?.[w] === 'regulator') : []));
/** The board that holds a way. */
export const boardOf = (devices: Device[], way: string) => devices.find((d) => d.type === 'board' && d.ways.includes(way))!.id;
export const STEPS = 5;

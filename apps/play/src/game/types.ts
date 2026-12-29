export type Colour = 'red' | 'black' | 'green';
export type ApplianceId = 'iron' | 'kettle' | 'badKettle';
interface Base { id: string; /** Millimetres from room centre and floor. */ x: number; y: number }
export type Device = Base & (
  | { type: 'db' }
  | { type: 'board'; ways: string[] }
  | { type: 'lamp'; watts: number }
  | { type: 'socket' }
);
/** Terminal ids look like "db.L", "board.s1i", "lamp1.a". */
export interface Wire { id: number; a: string; b: string; colour: Colour; /** Copper snapped inside the insulation: looks fine, carries nothing. */ broken?: boolean }
export interface Setup {
  wires: Wire[];
  switches: Record<string, boolean>;
  plugged: Record<string, ApplianceId | null>;
  power: boolean;
  /** How tight each screw is, from 0 (just touching) to 1. Screws not listed are tight. */
  tight?: Record<string, number>;
}
export type Goal =
  | { kind: 'lampOn'; lamp: string }
  | { kind: 'switched'; lamp: string; by: string }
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
  const t = d.type === 'board' ? d.ways.flatMap((w) => [w + 'i', w + 'o'])
    : d.type === 'lamp' ? ['a', 'b'] : ['L', 'N', 'E'];
  return t.map((x) => `${d.id}.${x}`);
}

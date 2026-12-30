import type { Lab } from './labs';
import type { Place } from './levels';

/** What a step is: a real job, an experiment, a round of guessing, or a repair. */
export type Step = `wire.${Place}` | `lab.${Lab}` | `guess.${number}` | `repair.${number}`;
export interface Chapter {
  id: Idea;
  steps: Step[];
}
export const IDEAS = ['loop', 'open', 'shock', 'share', 'much', 'hungry', 'fault', 'make', 'control', 'motor'] as const;
export type Idea = (typeof IDEAS)[number];
const STEPS: Record<Idea, Step[]> = {
  loop: ['lab.glow', 'wire.bulb', 'guess.0', 'wire.fan'],
  open: ['lab.through', 'wire.tv', 'lab.bell', 'wire.street'],
  shock: ['lab.birds', 'wire.wash', 'lab.danger', 'wire.pump'],
  share: ['lab.two', 'wire.lights', 'guess.1', 'wire.temple'],
  much: ['lab.fuse', 'wire.sound', 'repair.0', 'wire.cooler'],
  hungry: ['lab.hungry', 'wire.tea', 'guess.2', 'wire.wheel'],
  fault: ['lab.break', 'wire.farm', 'repair.1', 'wire.stairs'],
  make: ['lab.dynamo', 'wire.lorry', 'guess.3', 'wire.clinic'],
  control: ['lab.magnet', 'wire.bath', 'lab.hands', 'wire.factory'],
  motor: ['lab.winch', 'wire.mill', 'guess.4', 'wire.stadium'],
};
/** Ten ideas with four steps each. First it is tried out by hand, then it is needed for a real job, twice. */
export const PATH: Chapter[] = IDEAS.map((id) => ({ id, steps: STEPS[id] }));
export const ALL: Step[] = PATH.flatMap((c) => c.steps);
export const split = (s: Step) => {
  const dot = s.indexOf('.');
  return { kind: s.slice(0, dot) as 'wire' | 'lab' | 'guess' | 'repair', id: s.slice(dot + 1) };
};
export const chapterOf = (s: Step) => PATH.findIndex((c) => c.steps.includes(s));
/** The places a player has wired before this step. */
export const placesBefore = (s: Step) =>
  ALL.slice(0, ALL.indexOf(s)).flatMap((x) => (x.startsWith('wire.') ? [split(x).id as Place] : []));

import { expect, it } from 'vitest';
import { LEVELS, ORDERS, remix, type Level, type Placed } from '../src/levels';
import { blocks, gap, makeLying, putAll, settle } from '../src/lay';

/** Every way to put the plugs into the holes, some of them left loose. */
function* every(l: Level, i = 0, placed: Placed = {}): Generator<Placed> {
  if (i === l.plugs.length) {
    yield { ...placed };
    return;
  }
  if (placed[l.plugs[i].id]) {
    yield* every(l, i + 1, placed);
    return;
  }
  yield* every(l, i + 1, placed);
  for (const h of l.holes)
    if (!Object.values(placed).includes(h.id)) yield* every(l, i + 1, { ...placed, [l.plugs[i].id]: h.id });
}
it('no wire ever passes through another wire or a part, in any wiring of any board', () => {
  const bad: string[] = [];
  let n = 0,
    top = 0;
  for (const base of LEVELS)
    for (let night = 0; night < ORDERS(base.id); night++) {
      const l = remix(base, night),
        given = base.id === 'bulb' ? {} : l.given,
        ws = makeLying(l),
        bs = blocks(l);
      for (const placed of every(l, 0, given)) {
        putAll(l, ws, placed, 0.12);
        settle(ws, bs);
        n++;
        for (const w of ws)
          for (const p of w.pts) {
            top = Math.max(top, p.z);
            for (const b of bs)
              if (
                b.hole &&
                b.hole !== w.hole &&
                b.hole !== l.plugs.find((q) => q.id === w.id)!.from &&
                p.x > b.x0 &&
                p.x < b.x1 &&
                p.y > b.y0 &&
                p.y < b.y1 &&
                p.z < b.top
              )
                bad.push(`${l.id} ${night} ${JSON.stringify(placed)} ${w.id} goes through ${b.hole}`);
          }
        for (let i = 0; i < ws.length; i++)
          for (let j = 0; j < i; j++) {
            const g = gap(ws[i], ws[j]);
            if (g.best < 0.93)
              bad.push(
                `${l.id} ${night} ${JSON.stringify(placed)} ${ws[i].id}/${ws[j].id} ${g.best.toFixed(2)} at ${g.at.toArray().map((x) => x.toFixed(2))}`,
              );
          }
      }
    }
  expect(bad.slice(0, 10)).toEqual([]);
  expect(n).toBeGreaterThan(2000);
  expect(top).toBeLessThan(1.4); // nor does one fly over the board
}, 60000);

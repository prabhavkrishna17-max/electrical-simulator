import { describe, expect, it } from 'vitest';
import sample from '../../../data/samples/2bhk.json';
import { addItem, addPump, addRoom, bounds, empty, fillRoom, forTrade, item, moveItem, moveRoom, remove, room, rooms, sizeRoom, sizeText, stepSize, type Design } from '../src/plan/doc';

const house = sample as unknown as Design;
const whole = (d: Design) => [...rooms(d).flatMap((r) => [r.x, r.y, r.w, r.d]), ...d.components.flatMap((c) => [c.x, c.y])].every(Number.isInteger);
const inside = (d: Design) => d.components.every((c) => { const r = room(d, c.room)!; return c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.d; });

describe('drawing the house', () => {
  it('never changes the drawing it was given, so undo is exact', () => { const was = JSON.stringify(house); moveRoom(house, 'bed1', 99, 99); fillRoom(house, 'bed1'); remove(house, 'hall'); expect(JSON.stringify(house)).toBe(was); });
  it('a room snaps to its neighbour and takes its fittings along', () => {
    let { d } = addRoom(empty(), 'hall'); d = fillRoom(d, 'hall_1'); const b = addRoom(d, 'bedroom'); d = fillRoom(b.d, b.id);
    const before = item(d, 'fan_2')!, moved = moveRoom(d, b.id, 4510, 130);
    expect(room(moved, b.id)).toMatchObject({ x: 4500, y: 0 }); expect(item(moved, 'fan_2')!.x - before.x).toBe(room(moved, b.id)!.x - room(d, b.id)!.x);
    expect(inside(moved) && whole(moved)).toBe(true);
  });
  it('making a room bigger keeps the things on its far wall on that wall', () => {
    const d = sizeRoom(fillRoom(addRoom(empty(), 'bedroom').d, 'bedroom_1'), 'bedroom_1', 5000, 3600);
    expect(item(d, 'ac_1')!.x).toBe(5000); expect(inside(sizeRoom(d, 'bedroom_1', 1000, 1000))).toBe(true);
  });
  it('sockets go to the wall, lights stay on the ceiling', () => {
    expect(item(addItem(house, 'socket6', 300, 2000)!.d, 'socket6_1')).toMatchObject({ x: 0, y: 2000, room: 'hall' });
    expect(item(addItem(house, 'light', 1020, 2010)!.d, 'light_1')).toMatchObject({ x: 1000, y: 2000 });
  });
  it('a new point is switched from its own room, and finds another board when that one goes', () => {
    const { d, id } = addItem(house, 'light', 5000, 1000)!; expect(item(d, id)!.board).toBe('sb_bed1');
    const gone = remove(d, 'sb_bed1'); expect(item(gone, id)!.board).toBeTruthy(); expect(item(gone, id)!.board).not.toBe('sb_bed1');
  });
  it('there is only ever one main board', () => expect(addItem(house, 'db', 100, 100)!.d.components.filter((c) => c.type === 'db')).toHaveLength(1));
  it('a filled bathroom has no switchboard or main board inside', () => {
    const d = fillRoom(addRoom(fillRoom(addRoom(empty(), 'bedroom').d, 'bedroom_1'), 'bath').d, 'bath_1');
    expect(d.components.filter((c) => c.room === 'bath_1').map((c) => c.type).sort()).toEqual(['basin', 'exhaust', 'geyser', 'light', 'shower', 'stack', 'tank', 'wc']); expect(item(d, 'light_2')!.board).toBe('switchboard_1');
  });
  it('each trade gets only its own parts, and the geyser goes to both', () => {
    let { d } = addRoom(empty(), 'bath'); d = fillRoom(d, 'bath_1'); d.water = { people: 4, daysBetweenSupply: 2 };
    const wiring = forTrade(d, 'wiring') as Design, water = forTrade(d, 'water') as Design & { plumbing: { people: number; items: { type: string; reliefValve?: boolean }[] } };
    expect(wiring.components.map((c) => c.type).sort()).toEqual(['exhaust', 'geyser', 'light']); expect('water' in wiring).toBe(false);
    expect(water.plumbing.items.map((c) => c.type).sort()).toEqual(['basin', 'geyser', 'shower', 'stack', 'tank', 'wc']); expect(water.plumbing.people).toBe(4); expect(water.components).toEqual([]);
    expect(water.plumbing.items.find((c) => c.type === 'geyser')!.reliefValve).toBe(false);
  });
  it('the pump lands on an outside wall near the roof tank, clear of everything, and belongs to both trades', () => {
    const tank = addItem(house, 'tank', 9000, 4200)!.d, d = addPump(tank), pump = item(d, 'pump_1')!, b = bounds(d);
    expect(pump.x === b.x || pump.x === b.x + b.w || pump.y === b.y || pump.y === b.y + b.d).toBe(true); expect(room(d, pump.room)!.use).not.toBe('bath');
    expect(d.components.every((c) => c === pump || Math.abs(c.x - pump.x) + Math.abs(c.y - pump.y) >= 400)).toBe(true); expect(inside(d) && whole(d)).toBe(true);
    expect((forTrade(d, 'wiring') as Design).components.filter((c) => c.type === 'pump')).toHaveLength(1);
    expect((forTrade(d, 'water') as { plumbing: { items: { id: string; type: string }[] } }).plumbing.items.find((c) => c.id === 'pump_1')!.type).toBe('sump_pump');
    expect(addPump(d).components.filter((c) => c.type === 'pump')).toHaveLength(1); expect(fillRoom(d, pump.room).components.filter((c) => c.type === 'pump')).toHaveLength(1);
  });
  it('an older plan with two pumps still works: the water side takes the first', () => {
    const d = structuredClone(house); d.components.push({ id: 'pump_1', type: 'pump', floor: 'g', room: 'hall', x: 0, y: 0 }, { id: 'pump_2', type: 'pump', floor: 'g', room: 'hall', x: 0, y: 900 });
    expect((forTrade(d, 'water') as { plumbing: { items: { id: string }[] } }).plumbing.items.filter((c) => /pump/.test(c.id)).map((c) => c.id)).toEqual(['pump_1']);
  });
  it('a house has one roof tank, however often it is placed', () => expect(addItem(addItem(house, 'tank', 5000, 4000)!.d, 'tank', 1000, 1000)!.d.components.filter((c) => c.type === 'tank')).toHaveLength(1));
  it('dragging far outside keeps the item in the nearest room', () => expect(inside(moveItem(house, 'sb_hall', -9000, 90000))).toBe(true));
  it('reads sizes in feet: 3600 mm is 11 ft 10 in, one step up is 12 ft 0 in = 3658 mm', () => {
    expect(sizeText(3600, true)).toBe('11′ 10″'); expect(stepSize(3600, 1, true)).toBe(3658); expect(stepSize(3658, 1, true)).toBe(3810); expect(stepSize(3505, 1, true)).toBe(3658); expect(stepSize(3658, -1, true)).toBe(3505); expect(sizeText(3658, true)).toBe('12′ 0″'); expect(sizeText(3600, false)).toBe('3.6 m');
  });
  it('knows the outside size', () => expect(bounds(house)).toEqual({ x: 0, y: 0, w: 9900, d: 8400 }));
});

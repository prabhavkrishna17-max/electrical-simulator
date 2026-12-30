import type { Device, Level } from './types';

const db: Device = { id: 'db', type: 'db', x: -800, y: 1700 };
const board1: Device = { id: 'board', type: 'board', ways: ['s1'], x: 0, y: 1250 };
const board2: Device = { id: 'board', type: 'board', ways: ['s1', 's2'], x: 0, y: 1250 };
const lamp1: Device = { id: 'lamp1', type: 'lamp', watts: 60, x: -380, y: 2150 };
const lamp2: Device = { id: 'lamp2', type: 'lamp', watts: 60, x: 380, y: 2150 };
const socket1: Device = { id: 'socket1', type: 'socket', x: 420, y: 1000 };
const socket2: Device = { id: 'socket2', type: 'socket', x: 800, y: 1000 };

const fanBoard: Device = { id: 'board', type: 'board', ways: ['s1', 'r1'], kinds: { r1: 'regulator' }, x: 0, y: 1250 };
const fan: Device = { id: 'fan', type: 'fan', watts: 75, x: 150, y: 2380 };
const boardA: Device = { id: 'boardA', type: 'board', ways: ['s1'], kinds: { s1: 'twoWay' }, x: -260, y: 1250 };
const boardB: Device = { id: 'boardB', type: 'board', ways: ['s2'], kinds: { s2: 'twoWay' }, x: 780, y: 1250 };

export const LEVELS: Level[] = [
  {
    id: 'first-light', devices: [db, lamp2], prewired: [], showHints: true,
    goals: [{ kind: 'lampOn', lamp: 'lamp2' }],
    guide: [['db.L', 'lamp2.a'], ['db.N', 'lamp2.b']],
  },
  {
    id: 'add-switch', devices: [db, board1, lamp2], prewired: [],
    goals: [{ kind: 'switched', lamp: 'lamp2', by: 's1' }],
    guide: [['db.L', 'board.s1i'], ['board.s1o', 'lamp2.a'], ['db.N', 'lamp2.b']],
  },
  {
    id: 'hidden-danger', devices: [db, board1, lamp2],
    prewired: [['db.L', 'lamp2.a', 'red'], ['lamp2.b', 'board.s1i', 'black'], ['board.s1o', 'db.N', 'black']],
    goals: [{ kind: 'switched', lamp: 'lamp2', by: 's1' }],
    guide: [['db.L', 'board.s1i'], ['board.s1o', 'lamp2.a'], ['db.N', 'lamp2.b']],
  },
  {
    id: 'two-lights', devices: [db, board2, lamp1, lamp2], prewired: [],
    goals: [{ kind: 'switched', lamp: 'lamp1', by: 's1' }, { kind: 'switched', lamp: 'lamp2', by: 's2' }],
    guide: [['db.L', 'board.s1i'], ['board.s1i', 'board.s2i'], ['board.s1o', 'lamp1.a'], ['board.s2o', 'lamp2.a'],
      ['db.N', 'lamp1.b'], ['lamp1.b', 'lamp2.b']],
  },
  {
    id: 'safe-socket', devices: [db, socket1], prewired: [],
    goals: [{ kind: 'socket', socket: 'socket1' }],
    guide: [['db.L', 'socket1.L'], ['db.N', 'socket1.N'], ['db.E', 'socket1.E']],
  },
  {
    id: 'burning-smell', devices: [db, socket1], prewired: [['db.L', 'socket1.L', 'red'], ['db.N', 'socket1.N', 'black'], ['db.E', 'socket1.E', 'green']],
    tight: { 'socket1.L': 0.1 }, plugged: { socket1: 'iron' },
    goals: [{ kind: 'socket', socket: 'socket1' }],
    guide: [['db.L', 'socket1.L'], ['db.N', 'socket1.N'], ['db.E', 'socket1.E']],
  },
  {
    id: 'fan-speed', devices: [db, fanBoard, fan], prewired: [],
    goals: [{ kind: 'fan', fan: 'fan', by: 's1', dial: 'r1' }],
    guide: [['db.L', 'board.s1i'], ['board.s1o', 'board.r1i'], ['board.r1o', 'fan.a'], ['db.N', 'fan.b'], ['db.E', 'fan.E']],
  },
  {
    id: 'two-way', devices: [db, boardA, boardB, lamp2], prewired: [],
    goals: [{ kind: 'twoWay', lamp: 'lamp2', by: ['s1', 's2'] }],
    guide: [['db.L', 'boardA.s1c'], ['boardA.s11', 'boardB.s21'], ['boardA.s12', 'boardB.s22'], ['boardB.s2c', 'lamp2.a'], ['db.N', 'lamp2.b']],
  },
  { id: 'free', devices: [db, board2, lamp1, lamp2, socket1, socket2], prewired: [], goals: [], guide: [] },
];

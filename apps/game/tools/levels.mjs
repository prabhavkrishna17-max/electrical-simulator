// Writes the boards for the renderer: node tools/levels.mjs > render/levels.json
import { createServer } from 'vite';
const v = await createServer({
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true, fs: { allow: ['../..'] } },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
});
const { LEVELS, remix, ORDERS, BOARD } = await v.ssrLoadModule('/src/levels.ts');
const { mouths } = await v.ssrLoadModule('/src/lay.ts');
/** The first ten boards: terminals in two orders, perhaps one switch. */
const plain = (l) => ({
  switched: l.plates.length > 0,
  orders: [0, 1].map((n) =>
    remix(l, n)
      .holes.filter((h) => !h.small)
      .sort((a, b) => a.at[0] - b.at[0])
      .map((h) => [h.want, h.at[0]]),
  ),
  high: l.plugs.filter((p) => p.exit === 'above').map((p) => [p.colour, ...p.base]),
});
/** The other boards: every part where it stands. */
const full = (l) => ({
  box: l.box,
  side: l.side,
  plates: l.plates,
  up: l.plugs.filter((p) => p.exit === 'box' && p.base[1] === BOARD.box.h).map((p) => p.base[0]),
  mouths: mouths(l)
    .map((m) => {
      const h = l.holes.find((x) => x.id === m.id);
      const c = h
        ? h.want
        : l.plugs.find((p) => p.from === m.id).exit === 'row'
          ? 'X'
          : l.plugs.find((p) => p.from === m.id).colour;
      return { id: m.id, want: c, at: m.at, small: !!m.small, label: h ? h.label : l.id === 'temple' ? '1' : undefined };
    })
    .sort((a, b) => a.at[0] - b.at[0]),
});
console.log(
  JSON.stringify({ board: BOARD, levels: Object.fromEntries(LEVELS.map((l) => [l.id, ORDERS(l.id) > 1 ? plain(l) : full(l)])) }),
);
await v.close();

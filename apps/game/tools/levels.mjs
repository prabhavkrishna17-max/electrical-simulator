// Writes the boards for the renderer: node tools/levels.mjs > render/levels.json
import { createServer } from 'vite';
const v = await createServer({
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true, fs: { allow: ['../..'] } },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
});
const { LEVELS, remix, BOARD } = await v.ssrLoadModule('/src/circuit.ts');
console.log(
  JSON.stringify({
    board: BOARD,
    levels: Object.fromEntries(
      LEVELS.map((l) => [
        l.id,
        {
          switched: l.switched,
          orders: [0, 1].map((n) =>
            remix(l, n)
              .holes.filter((h) => h.id !== 's.in')
              .sort((a, b) => a.at[0] - b.at[0])
              .map((h) => [h.want, h.at[0]]),
          ),
          high: l.plugs.filter((p) => p.from.startsWith('b.')).map((p) => [p.colour, ...p.base]),
        },
      ]),
    ),
  }),
);
await v.close();

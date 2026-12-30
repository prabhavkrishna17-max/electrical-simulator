import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The page is one big file. With the program at its end, the phone can show the opening picture while the rest still arrives. */
const programLast: Plugin = {
  name: 'program-last',
  enforce: 'post',
  generateBundle(_, files) {
    for (const f of Object.values(files))
      if (f.type === 'asset' && f.fileName.endsWith('.html')) {
        const html = String(f.source),
          from = html.indexOf('<script type="module"'),
          to = html.indexOf('</script>', from) + 9;
        if (from > 0 && from < html.indexOf('<body')) {
          const end = html.lastIndexOf('</body>');
          f.source = html.slice(0, from) + html.slice(to, end) + html.slice(from, to) + '\n' + html.slice(end);
        }
      }
  },
};

export default defineConfig({
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version ?? '') },
  base: './',
  plugins: [viteSingleFile(), programLast],
  server: { fs: { allow: ['../..'] } },
  build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 1500 },
});

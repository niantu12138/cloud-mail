// Local compilation only. Never loads a Wrangler config or connects to an account.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.js'],
  outfile: 'build/index.js',
  bundle: true,
  format: 'esm',
  keepNames: true,
  target: 'es2024',
  supported: { 'import-source': true },
  conditions: ['workerd', 'worker', 'browser'],
  sourcemap: true,
  loader: { '.js': 'jsx', '.mjs': 'jsx', '.cjs': 'jsx' },
  define: {
    'process.env.NODE_ENV': '"production"',
    'global.process.env.NODE_ENV': '"production"',
    'globalThis.process.env.NODE_ENV': '"production"',
    'navigator.userAgent': '"Cloudflare-Workers"',
  },
});

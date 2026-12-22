import { build } from 'esbuild'
import pkg from '../package.json' with { type: 'json' }

// The browser receives one factory. React comes from DSH's own module table.
await build({
  entryPoints: ['src/client/index.ts'],
  outfile: 'lib/client.js',
  bundle: true,
  platform: 'browser',
  target: 'es2023',
  format: 'cjs',
  external: ['react', 'react/*'],
  define: { __TABFLOW_VERSION__: JSON.stringify(pkg.version) },
  banner: { js: `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory(require){const module={exports:{}};` },
  footer: { js: 'return module.exports;}});' },
})

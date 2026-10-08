import { build } from 'esbuild';
for (const name of ['api', 'console', 'jobs', 'brief'])
  await build({
    entryPoints: ['workers/' + name + '/src/index.ts'],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2023',
    external: ['cloudflare:workers', 'node:*'],
    outdir: 'workers/' + name + '/dist',
  });
console.log('All four Worker bundles built.');

import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname } from 'node:path';
const put = async (p, text) => {
  await mkdir(dirname(p), { recursive: true });
  try {
    await access(p);
  } catch {
    await writeFile(p, text);
  }
};
const json = (p, value) => put(p, JSON.stringify(value, null, 2) + '\n');
const packages = [
  'schema',
  'tenant-db',
  'core',
  'auth',
  'audit',
  'vault',
  'net',
  'collection-gate',
  'connectors',
  'metrics',
  'quality',
  'decisions',
  'tools',
  'model-gateway',
  'approvals',
  'copy-lint',
  'usage',
  'presence',
  'reports',
  'lifecycle',
  'brief',
  'ui',
  'test-utils',
];
for (const name of packages) {
  await json(`packages/${name}/package.json`, {
    name: `@hushline/${name}`,
    private: true,
    version: '0.1.0',
    type: 'module',
    exports: './src/index.ts',
  });
  await json(`packages/${name}/tsconfig.json`, {
    extends: '../../tsconfig.base.json',
    include: ['src'],
  });
  await put(`packages/${name}/src/index.ts`, `export const PACKAGE = '${name}';\n`);
}
for (const worker of ['api', 'console', 'jobs', 'brief']) {
  await json(`workers/${worker}/package.json`, {
    name: `@hushline/${worker}-worker`,
    private: true,
    version: '0.1.0',
    type: 'module',
  });
  await json(`workers/${worker}/tsconfig.json`, {
    extends: '../../tsconfig.base.json',
    compilerOptions: { types: ['@cloudflare/workers-types'] },
    include: ['src', 'test'],
  });
  await put(
    `workers/${worker}/src/env.ts`,
    "export interface BaseEnv { BRAND: 'hushline' | 'creator'; ENVIRONMENT: 'local' | 'staging' | 'production'; }\n",
  );
  await put(
    `workers/${worker}/src/index.ts`,
    `import { Hono } from 'hono';\nimport type { BaseEnv } from './env';\nconst app = new Hono<{ Bindings: BaseEnv }>();\napp.get('/health', (c) => c.json({ ok: true, worker: '${worker}', version: '0.1.0' }));\nexport default app;\n`,
  );
  await put(
    `workers/${worker}/test/health.test.ts`,
    `import { it, expect } from 'vitest';\nimport app from '../src/index';\nit('GET /health returns ok for ${worker}', async () => { const res = await app.request('/health'); expect(res.status).toBe(200); expect(await res.json()).toEqual({ok:true,worker:'${worker}',version:'0.1.0'}); });\n`,
  );
  const config = {
    name: `hushline-${worker}-REPLACE_AT_PROVISIONING`,
    main: 'src/index.ts',
    compatibility_date: '2026-10-08',
    compatibility_flags: ['nodejs_compat'],
    workers_dev: false,
    vars: { BRAND: 'hushline', ENVIRONMENT: 'staging' },
    d1_databases: [
      {
        binding: worker === 'brief' ? 'BRIEF_DB' : 'CONTROL_DB',
        database_name: 'REPLACE_AT_PROVISIONING',
        database_id: 'REPLACE_AT_PROVISIONING',
      },
    ],
  };
  await json(`workers/${worker}/wrangler.base.jsonc`, config);
  await json(`infra/wrangler/${worker}.base.jsonc`, {
    ...config,
    main: `../../workers/${worker}/src/index.ts`,
  });
}
for (const app of ['web', 'console']) {
  await json(`apps/${app}/package.json`, {
    name: `@hushline/${app === 'console' ? 'console-app' : 'web'}`,
    private: true,
    version: '0.1.0',
    type: 'module',
    scripts: {
      dev: `vite --host 127.0.0.1 --port ${app === 'web' ? 5173 : 5174}`,
      build: 'vite build',
    },
    dependencies: { react: 'workspace:*' },
  });
  // Runtime dependencies are installed centrally; apps resolve through the root.
  await writeFile(
    `apps/${app}/package.json`,
    JSON.stringify(
      {
        name: `@hushline/${app === 'console' ? 'console-app' : 'web'}`,
        private: true,
        version: '0.1.0',
        type: 'module',
        scripts: {
          dev: `vite --host 127.0.0.1 --port ${app === 'web' ? 5173 : 5174}`,
          build: 'vite build',
        },
      },
      null,
      2,
    ) + '\n',
  );
  await json(`apps/${app}/tsconfig.json`, {
    extends: '../../tsconfig.base.json',
    include: ['src', 'vite.config.ts'],
  });
  await put(
    `apps/${app}/vite.config.ts`,
    `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nexport default defineConfig({ plugins:[react()], server:{ proxy:{ '/api':'http://127.0.0.1:8787', '/staff':'http://127.0.0.1:8788' } } });\n`,
  );
  await put(
    `apps/${app}/index.html`,
    '<!doctype html>\n<html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/><meta name="color-scheme" content="light"/><title>Hushline Management</title></head><body><div id="root"></div><script type="module" src="/src/index.tsx"></script></body></html>\n',
  );
}
for (const folder of ['control', 'tenant', 'audit', 'brief', 'agg'])
  await put(`infra/migrations/${folder}/.gitkeep`, '');
await put('infra/tenants/.gitkeep', '');
await put('docs/runbooks/.gitkeep', '');
await put(
  'tests/README.md',
  '# Cross-cutting verification\n\nSynthetic isolation, security, migrations, workflow and boundary tests. Worker integration tests run in workerd. Never use client data.\n',
);

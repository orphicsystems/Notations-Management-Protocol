import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
export async function sourceFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true }))
    if (!['node_modules', 'dist', '.git', '.wrangler'].includes(e.name)) {
      const p = join(dir, e.name);
      if (e.isDirectory()) out.push(...(await sourceFiles(p)));
      else if (/\.(ts|tsx|js|mjs)$/.test(p)) out.push(p);
    }
  return out;
}
export function bindingViolations(file: string, text: string): string[] {
  const p = file.replaceAll('\\', '/');
  if (
    p.includes('packages/tenant-db/') ||
    p.includes('/test/') ||
    p.endsWith('.test.ts') ||
    p.includes('test-utils/')
  )
    return [];
  const failures: string[] = [];
  if (
    /\b(?:env|bindings)\s*(?:\.\s*(?:RATE_LIMITER|CONTROL_DB|AUDIT_DB|BRIEF_DB|TENANT_R2\w*|TDB_\w*|VEC_\w*)|\[\s*['"](?:RATE_LIMITER|CONTROL_DB|AUDIT_DB|BRIEF_DB|TENANT_R2\w*|TDB_\w*|VEC_\w*)['"]\s*\])/g.test(
      text,
    )
  )
    failures.push('storage binding access');
  if (/\.(?:prepare|batch)\(/.test(text) && /\bD1Database\b/.test(text))
    failures.push('raw D1 access');
  if (!p.includes('packages/net/') && /(?:\bglobalThis\.)?\bfetch\s*\(/.test(text))
    failures.push('raw fetch');
  return failures;
}
export async function checkBindings() {
  const failures: string[] = [];
  for (const file of [...(await sourceFiles('packages')), ...(await sourceFiles('workers'))]) {
    for (const v of bindingViolations(file, await readFile(file, 'utf8')))
      failures.push(file + ': ' + v);
  }
  if (failures.length) throw new Error(failures.join('\n'));
}
if (process.argv[1]?.endsWith('check-binding-access.ts')) {
  await checkBindings();
  console.log('Storage and network boundaries passed.');
}

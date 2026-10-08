import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copy } from '../packages/ui/src/copy/en';
import { lintCopy } from '../packages/copy-lint/src/index';
import { registry } from '../packages/tools/src/registry';
import { definitionSchema } from '../packages/metrics/src/index';
export function checkSecretText(text: string) {
  return (
    /(?:VAULT_KEK_V\d+|SESSION_HMAC_KEY|CSRF_KEY)\s*[=:]\s*["']?[A-Za-z0-9+/]{40,}={0,2}/.test(
      text,
    ) ||
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text) ||
    /gh[pousr]_[A-Za-z0-9]{30,}/.test(text)
  );
}
function allStrings(o: unknown): string[] {
  return typeof o === 'string'
    ? [o]
    : o && typeof o === 'object'
      ? Object.values(o).flatMap(allStrings)
      : [];
}
const mode = process.argv[2];
if (mode === 'copy') {
  const findings = [...allStrings(copy), ...registry.map((tool) => tool.description)].flatMap((s) =>
    lintCopy(s),
  );
  if (findings.length) throw new Error(JSON.stringify(findings));
  console.log('Copy catalog passed.');
} else if (mode === 'metrics') {
  const lock = JSON.parse(
    await readFile('packages/schema/metrics/published.lock.json', 'utf8'),
  ) as Record<string, string>;
  for (const [file, hash] of Object.entries(lock)) {
    const text = await readFile('packages/schema/metrics/' + file, 'utf8');
    definitionSchema.parse(JSON.parse(text));
    if (createHash('sha256').update(text).digest('hex') !== hash)
      throw new Error('Published metric modified: ' + file);
  }
  const files = (await readdir('packages/schema/metrics')).filter((n) => /@\d+\.json$/.test(n));
  if (files.length !== Object.keys(lock).length) throw new Error('Unpublished metric');
  console.log(files.length + ' immutable metric definitions passed.');
} else if (mode === 'secrets') {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  })
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  for (const file of new Set(files)) {
    if (/\.(?:png|zip|jpg|woff2)$/.test(file)) continue;
    const text = await readFile(file, 'utf8');
    if (checkSecretText(text)) throw new Error('Secret-shaped content in ' + file);
  }
  console.log('Working tree secret scan passed; CI also runs Gitleaks over history.');
}

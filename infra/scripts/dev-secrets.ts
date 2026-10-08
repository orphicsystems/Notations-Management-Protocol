import { randomBytes } from 'node:crypto';
import { writeFile, readFile } from 'node:fs/promises';
let content: string;
try {
  content = await readFile('.dev.vars', 'utf8');
} catch {
  content =
    [
      'VAULT_KEK_V1=' + btoa(String.fromCharCode(...randomBytes(32))),
      'SESSION_HMAC_KEY=' + btoa(String.fromCharCode(...randomBytes(32))),
      'CSRF_KEY=' + btoa(String.fromCharCode(...randomBytes(32))),
    ].join('\n') + '\n';
  await writeFile('.dev.vars', content, { mode: 0o600 });
}
for (const worker of ['api', 'console', 'jobs', 'brief']) {
  const file = 'workers/' + worker + '/.dev.vars';
  let previous: string | null = null;
  try {
    previous = await readFile(file, 'utf8');
  } catch {
    /* First local setup. */
  }
  if (previous !== null && previous !== content)
    throw new Error('Local key mismatch in ' + worker + '. Resolve manually before continuing.');
  if (previous === null) await writeFile(file, content, { mode: 0o600 });
  console.log(worker + ': local secrets ready (values not displayed)');
}

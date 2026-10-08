import { mkdir, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { definitions } from '../packages/metrics/src/index';
const dir = 'packages/schema/metrics';
await mkdir(dir, { recursive: true });
try {
  await access(dir + '/published.lock.json');
  throw new Error('Registry already published; add a new version instead.');
} catch (e) {
  if (!(e instanceof Error && 'code' in e && e.code === 'ENOENT')) throw e;
}
const lock: Record<string, string> = {};
for (const d of definitions) {
  const file = d.id + '@' + d.version + '.json',
    text = JSON.stringify(d, null, 2) + '\n';
  await writeFile(dir + '/' + file, text);
  lock[file] = createHash('sha256').update(text).digest('hex');
}
await writeFile(dir + '/published.lock.json', JSON.stringify(lock, null, 2) + '\n');

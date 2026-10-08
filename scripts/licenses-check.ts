import { readFile, realpath } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';

export function licenseAllowed(license: string, runtime = false) {
  const allowed = new Set([
    'MIT',
    'Apache-2.0',
    'ISC',
    '0BSD',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'CC0-1.0',
    'CC-BY-4.0',
    'BlueOak-1.0.0',
    'Unlicense',
    'Python-2.0',
    'PSF-2.0',
    'Zlib',
  ]);
  if (!runtime) allowed.add('MPL-2.0');
  return license
    .replace(/[()]/g, '')
    .trim()
    .split(/\s+OR\s+/)
    .some((branch) => branch.split(/\s+AND\s+/).every((id) => allowed.has(id)));
}
type Manifest = {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};
const checked = new Set<string>(),
  failures = new Set<string>();
async function locate(from: string, name: string) {
  let parent = from;
  while (true) {
    const candidate = join(parent, 'node_modules', name);
    try {
      await readFile(join(candidate, 'package.json'), 'utf8');
      return candidate;
    } catch {
      /* Continue module resolution up the tree. */
    }
    const next = dirname(parent);
    if (next === parent) throw new Error('Dependency not installed: ' + name);
    parent = next;
  }
}
async function inspect(dir: string, runtime: boolean) {
  dir = await realpath(dir);
  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as Manifest;
  const key = pkg.name + '@' + pkg.version + (runtime ? ':runtime' : ':tool');
  if (checked.has(key)) return;
  checked.add(key);
  if (!pkg.license || !licenseAllowed(pkg.license, runtime)) failures.add(key + ' ' + pkg.license);
  for (const name of new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.optionalDependencies ?? {}),
  ])) {
    let child: string;
    try {
      child = await locate(dir, name);
    } catch {
      if (!pkg.optionalDependencies?.[name])
        failures.add('Unresolved dependency ' + name + ' from ' + pkg.name);
      continue;
    }
    await inspect(child, runtime);
  }
}
if (process.argv[1]?.endsWith('licenses-check.ts')) {
  const root = JSON.parse(await readFile('package.json', 'utf8')) as Manifest;
  for (const [name] of Object.entries(root.dependencies ?? {}))
    await inspect(await locate(resolve('.'), name), true);
  for (const [name] of Object.entries(root.devDependencies ?? {}))
    await inspect(await locate(resolve('.'), name), false);
  if (failures.size) throw new Error('License review required:\n' + [...failures].join('\n'));
  console.log(
    checked.size +
      ' reachable dependency licenses passed, including runtime transitive dependencies.',
  );
}

import { zipSync, strToU8 } from 'fflate';
import { sha256, canonical } from '../../core/src/index';
export function escapeCsvCell(value: string) {
  const safe = /^[=+\-@\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export async function exportTables(
  tables: Record<string, Record<string, unknown>[]>,
  schema: string,
) {
  const files: Record<string, Uint8Array> = {
    'schema.sql': strToU8(schema),
    'README.txt': strToU8(
      'Business data export. Credentials and connector tokens are excluded. All record versions are retained.',
    ),
  };
  for (const [name, rows] of Object.entries(tables)) {
    if (/token|credential|secret|passkey|session/.test(name)) continue;
    files['tables/' + name + '.jsonl'] = strToU8(rows.map(canonical).join('\n'));
    const columns = [...new Set(rows.flatMap(Object.keys))];
    files['tables/' + name + '.csv'] = strToU8(
      [
        columns.map(escapeCsvCell).join(','),
        ...rows.map((r) => columns.map((c) => escapeCsvCell(String(r[c] ?? ''))).join(',')),
      ].join('\r\n'),
    );
  }
  const manifest = {
    created_at: new Date().toISOString(),
    files: await Promise.all(
      Object.entries(files).map(async ([path, bytes]) => ({
        path,
        bytes: bytes.length,
        sha256: await sha256(bytes),
      })),
    ),
  };
  files['manifest.json'] = strToU8(canonical(manifest));
  return { bytes: zipSync(files), manifest, manifestSha256: await sha256(canonical(manifest)) };
}

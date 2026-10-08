import { DatabaseSync } from 'node:sqlite';
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export async function applyMigrations(db: DatabaseSync, target: string, dir = 'infra/migrations') {
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_version(version TEXT PRIMARY KEY,checksum TEXT NOT NULL,applied_at TEXT NOT NULL)',
  );
  const applied: string[] = [],
    skipped: string[] = [];
  for (const file of (await readdir(dir + '/' + target)).filter((n) => n.endsWith('.sql')).sort()) {
    const original = await readFile(dir + '/' + target + '/' + file, 'utf8'),
      checksum = createHash('sha256').update(original).digest('hex');
    const previous = db.prepare('SELECT checksum FROM schema_version WHERE version=?').get(file);
    if (previous) {
      if (previous.checksum !== checksum) throw new Error('checksum_mismatch');
      skipped.push(file);
      continue;
    }
    const sql = original.replace(/CREATE TABLE schema_version[^;]+;/, '');
    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO schema_version VALUES(?,?,?)').run(
        file,
        checksum,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
      applied.push(file);
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return { applied, skipped };
}

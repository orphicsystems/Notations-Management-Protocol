import { it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { applyMigrations } from '../../infra/scripts/migrate';
it('applies all targets to fresh databases', async () => {
  for (const target of ['control', 'tenant', 'audit', 'brief']) {
    const db = new DatabaseSync(':memory:');
    try {
      expect((await applyMigrations(db, target)).applied).toEqual(
        {
          control: ['0001_init.sql', '0002_mcp_flags.sql', '0003_tier_policy.sql'],
          tenant: ['0001_init.sql', '0002_tool_contract.sql'],
          audit: ['0001_init.sql'],
          brief: ['0001_init.sql'],
        }[target],
      );
    } finally {
      db.close();
    }
  }
});
it('second run over 25 tenant databases changes nothing', async () => {
  for (let n = 0; n < 25; n++) {
    const db = new DatabaseSync(':memory:');
    try {
      await applyMigrations(db, 'tenant');
      const before = db.prepare('SELECT sql FROM sqlite_master ORDER BY name').all();
      expect((await applyMigrations(db, 'tenant')).applied).toEqual([]);
      expect(db.prepare('SELECT sql FROM sqlite_master ORDER BY name').all()).toEqual(before);
    } finally {
      db.close();
    }
  }
});
it('edited migration file halts with checksum_mismatch', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    await applyMigrations(db, 'tenant');
    db.prepare('UPDATE schema_version SET checksum=?').run('changed');
    await expect(applyMigrations(db, 'tenant')).rejects.toThrow('checksum_mismatch');
  } finally {
    db.close();
  }
});
it('audit_event rejects UPDATE and DELETE', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    await applyMigrations(db, 'audit');
    db.exec(
      "INSERT INTO audit_event VALUES('aud_x','chain',1,'usr_x','test',NULL,'allowed','req_x','{}','2026-10-08','zero','hash')",
    );
    expect(() => db.exec("UPDATE audit_event SET action='edited'")).toThrow('append-only');
    expect(() => db.exec('DELETE FROM audit_event')).toThrow('append-only');
  } finally {
    db.close();
  }
});

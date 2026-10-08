import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
it('tool migration preserves every legacy invocation and leaves unknown actor attribution empty', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(readFileSync('infra/migrations/tenant/0001_init.sql', 'utf8'));
    db.prepare('INSERT INTO tool_invocation VALUES(?,?,?,?,?,?,?,?)').run(
      'tool_legacy',
      'ten_demo_a',
      'getMoneyNumber',
      '1',
      'usr_synthetic',
      'hash',
      'ok',
      '2026-10-08T00:00:00.000Z',
    );
    const before = db
      .prepare(
        'SELECT id,tenant_id,tool_name,tool_version,actor_id,input_sha256,outcome,created_at FROM tool_invocation',
      )
      .get();
    db.exec(readFileSync('infra/migrations/tenant/0002_tool_contract.sql', 'utf8'));
    expect(
      db
        .prepare(
          'SELECT id,tenant_id,tool_name,tool_version,actor_id,input_sha256,outcome,created_at FROM tool_invocation',
        )
        .get(),
    ).toEqual(before);
    expect(db.prepare('SELECT channel,actor_type FROM tool_invocation').get()).toEqual({
      channel: 'http',
      actor_type: null,
    });
  } finally {
    db.close();
  }
});

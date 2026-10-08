CREATE TABLE schema_version (version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL);
CREATE TABLE audit_event (id TEXT PRIMARY KEY, chain_id TEXT NOT NULL, seq INTEGER NOT NULL, actor_id TEXT NOT NULL, action TEXT NOT NULL, object_id TEXT, outcome TEXT NOT NULL, request_id TEXT NOT NULL, details_json TEXT NOT NULL, occurred_at TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL, UNIQUE(chain_id,seq));
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_event BEGIN SELECT RAISE(ABORT,'append-only'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_event BEGIN SELECT RAISE(ABORT,'append-only'); END;

-- Declaration only: no MCP endpoint, OAuth grant or enablement is introduced.
INSERT OR IGNORE INTO feature_flag(key,value_json,updated_at) VALUES
('mcp_brief_enabled','false','2026-10-08T00:00:00.000Z'),
('mcp_client_global','false','2026-10-08T00:00:00.000Z'),
('client_mcp_ruling','false','2026-10-08T00:00:00.000Z');
CREATE TABLE tenant_feature_flag (
 tenant_id TEXT NOT NULL REFERENCES tenant(id),
 key TEXT NOT NULL CHECK(key='mcp_client_enabled'),
 value_json TEXT NOT NULL DEFAULT 'false' CHECK(value_json IN ('true','false')),
 updated_at TEXT NOT NULL,
 PRIMARY KEY(tenant_id,key)
);

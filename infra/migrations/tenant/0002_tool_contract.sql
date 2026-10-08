-- Forward-only: existing invocations retain their values and gain the HTTP default.
ALTER TABLE tool_invocation ADD COLUMN channel TEXT NOT NULL DEFAULT 'http' CHECK(channel IN ('http','console','mcp'));
ALTER TABLE tool_invocation ADD COLUMN actor_type TEXT CHECK(actor_type IN ('client','staff','system','job','agent_tool','mcp_client'));
ALTER TABLE tool_invocation ADD COLUMN error_code TEXT;
ALTER TABLE tool_invocation ADD COLUMN grant_id TEXT;
ALTER TABLE tool_invocation ADD COLUMN request_id TEXT;
ALTER TABLE outbound_draft ADD COLUMN created_by_kind TEXT CHECK(created_by_kind IN ('client','operator','founder','agent_tool','mcp_client'));
CREATE INDEX tool_invocation_time ON tool_invocation(tenant_id,created_at);
CREATE TRIGGER tool_invocation_no_update BEFORE UPDATE ON tool_invocation BEGIN SELECT RAISE(ABORT,'append-only'); END;
CREATE TRIGGER tool_invocation_no_delete BEFORE DELETE ON tool_invocation BEGIN SELECT RAISE(ABORT,'append-only'); END;
CREATE TRIGGER tool_invocation_valid_outcome BEFORE INSERT ON tool_invocation WHEN NEW.outcome NOT IN ('ok','rejected','rate_limited','ceiling') BEGIN SELECT RAISE(ABORT,'invalid tool outcome'); END;

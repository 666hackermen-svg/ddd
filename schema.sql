CREATE TABLE IF NOT EXISTS devices (
  id             TEXT PRIMARY KEY,
  exe_name       TEXT NOT NULL,
  hostname       TEXT NOT NULL DEFAULT '',
  version        TEXT NOT NULL DEFAULT '',
  secret_enc     TEXT NOT NULL,
  state          TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'revoked')),
  exec_status    JSONB NOT NULL DEFAULT '{}'::jsonb,
  registered_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_heartbeat TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS enrollment_tokens (
  token_hash  TEXT PRIMARY KEY,
  label       TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  device_id   TEXT REFERENCES devices(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS commands (
  id           TEXT PRIMARY KEY,
  device_id    TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('TERMINATE', 'REVOKE', 'REACTIVATE', 'STATUS')),
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'delivered', 'acked', 'rejected', 'expired')),
  issued_by    TEXT NOT NULL,
  issued_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  delivered_at TIMESTAMPTZ,
  acked_at     TIMESTAMPTZ,
  result       JSONB
);
CREATE INDEX IF NOT EXISTS commands_device_idx ON commands (device_id, status);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor       TEXT NOT NULL,
  action      TEXT NOT NULL,
  device_id   TEXT,
  ip          TEXT,
  details     JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS audit_logs_time_idx ON audit_logs (occurred_at DESC);

CREATE TABLE IF NOT EXISTS request_nonces (
  device_id TEXT NOT NULL,
  nonce     TEXT NOT NULL,
  seen_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, nonce)
);

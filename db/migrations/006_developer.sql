-- Developer screen: alag session (app ke login se alag) aur ghalat code par lock
CREATE TABLE IF NOT EXISTS dev_sessions (
  token      TEXT PRIMARY KEY,
  code_tag   TEXT NOT NULL,  -- code badle to purane session khud khatam
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS dev_guard (
  id           INT PRIMARY KEY CHECK (id = 1),
  fails        INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ
);
INSERT INTO dev_guard(id) VALUES (1) ON CONFLICT DO NOTHING;

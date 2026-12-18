-- Hojohborolo (Kernel 1.0) — Initial PostgreSQL Schema
-- Compatible with both Supabase Cloud (RLS + Realtime) and standalone PostgreSQL 16.

-- 1. Finalist Teams (Public read-only metadata)
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  team_number INTEGER UNIQUE NOT NULL CHECK (team_number BETWEEN 1 AND 20),
  name TEXT NOT NULL,
  project_title TEXT NOT NULL DEFAULT '',
  has_presented BOOLEAN NOT NULL DEFAULT FALSE,
  presented_at TIMESTAMPTZ
);

-- 2. Whitelisted Accounts (Private — zero anon/authenticated RLS policies)
CREATE TABLE IF NOT EXISTS accounts (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('admin', 'team')),
  display_name TEXT NOT NULL,
  team_id TEXT UNIQUE REFERENCES teams(id) ON DELETE CASCADE,
  access_code TEXT NOT NULL,
  CHECK (
    (role = 'admin' AND team_id IS NULL)
    OR (role = 'team' AND team_id IS NOT NULL)
  )
);

-- 3. Live Stage State (Single row id = 1, public read-only)
CREATE TABLE IF NOT EXISTS stage_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  phase TEXT NOT NULL DEFAULT 'idle' CHECK (phase IN ('idle', 'presenting', 'voting', 'closed')),
  current_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  timer_duration_ms INTEGER NOT NULL DEFAULT 180000,
  timer_ends_at TIMESTAMPTZ,
  remaining_ms_when_paused INTEGER,
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  auto_open_voting BOOLEAN NOT NULL DEFAULT TRUE,
  leaderboard_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO stage_state (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 4. Votes (Private — zero anon/authenticated RLS policies)
-- Enforces 1 vote per team and 1 vote per admin per presenting team,
-- strict score ranges (0..10 for teams, 0..30 for admins), and no self-voting.
CREATE TABLE IF NOT EXISTS votes (
  id BIGSERIAL PRIMARY KEY,
  target_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  voter_role TEXT NOT NULL CHECK (voter_role IN ('admin', 'team')),
  voter_team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
  voter_email TEXT NOT NULL,
  score INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (target_team_id, voter_key),
  CHECK (
    (
      voter_role = 'team'
      AND score BETWEEN 0 AND 10
      AND voter_team_id IS NOT NULL
      AND voter_team_id <> target_team_id
    )
    OR (
      voter_role = 'admin'
      AND score BETWEEN 0 AND 30
      AND voter_team_id IS NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_votes_target_team_id ON votes (target_team_id);

-- 5. Team Vote Progress (Public counts ONLY — exposes zero scores or voter identities)
CREATE TABLE IF NOT EXISTS team_vote_progress (
  team_id TEXT PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  peer_votes_count INTEGER NOT NULL DEFAULT 0,
  admin_votes_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Trigger to keep team_vote_progress synchronized on any vote change
CREATE OR REPLACE FUNCTION sync_team_vote_progress()
RETURNS TRIGGER AS $$
DECLARE
  v_target_team_id TEXT;
  v_peer_count INTEGER;
  v_admin_count INTEGER;
BEGIN
  v_target_team_id := COALESCE(NEW.target_team_id, OLD.target_team_id);

  SELECT
    COUNT(*) FILTER (WHERE voter_role = 'team')::INTEGER,
    COUNT(*) FILTER (WHERE voter_role = 'admin')::INTEGER
  INTO v_peer_count, v_admin_count
  FROM votes
  WHERE target_team_id = v_target_team_id;

  INSERT INTO team_vote_progress (team_id, peer_votes_count, admin_votes_count, updated_at)
  VALUES (v_target_team_id, COALESCE(v_peer_count, 0), COALESCE(v_admin_count, 0), NOW())
  ON CONFLICT (team_id) DO UPDATE
  SET
    peer_votes_count = EXCLUDED.peer_votes_count,
    admin_votes_count = EXCLUDED.admin_votes_count,
    updated_at = NOW();

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_team_vote_progress ON votes;
CREATE TRIGGER trg_sync_team_vote_progress
AFTER INSERT OR UPDATE OR DELETE ON votes
FOR EACH ROW
EXECUTE FUNCTION sync_team_vote_progress();

-- 7. Row Level Security (Supabase Cloud + Safe on vanilla Postgres)
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE stage_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_vote_progress ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT SELECT ON teams, stage_state, team_vote_progress TO anon, authenticated;
    REVOKE ALL ON accounts, votes FROM anon, authenticated;

    DROP POLICY IF EXISTS "Public read teams" ON teams;
    CREATE POLICY "Public read teams" ON teams FOR SELECT TO anon, authenticated USING (true);

    DROP POLICY IF EXISTS "Public read stage_state" ON stage_state;
    CREATE POLICY "Public read stage_state" ON stage_state FOR SELECT TO anon, authenticated USING (true);

    DROP POLICY IF EXISTS "Public read team_vote_progress" ON team_vote_progress;
    CREATE POLICY "Public read team_vote_progress" ON team_vote_progress FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;

-- 8. Supabase Realtime Publication (skipped cleanly on standalone Postgres)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE stage_state;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE team_vote_progress;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE teams;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- Durable, explicitly consented personal GitHub installation grants.
-- No Git credentials, source, report evidence or repository names are retained here.
CREATE TABLE IF NOT EXISTS ship_check_repository_monitoring (
  project_id uuid PRIMARY KEY REFERENCES ship_check_technology_monitoring(project_id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES ship_check_accounts(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider='github'),
  host text NOT NULL CHECK (host='github.com'),
  installation_id bigint NOT NULL CHECK (installation_id>0),
  repository_id bigint NOT NULL CHECK (repository_id>0),
  owner_id bigint NOT NULL CHECK (owner_id>0),
  branch text NOT NULL CHECK (length(branch) BETWEEN 1 AND 255),
  consented_at timestamptz NOT NULL DEFAULT now(),
  last_commit text CHECK(last_commit ~ '^[a-f0-9]{40}$'),
  last_checked_at timestamptz,
  last_scanned_at timestamptz,
  next_check_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','paused-billing','paused-access','retry')),
  failure_count integer NOT NULL DEFAULT 0 CHECK(failure_count>=0),
  lease_id uuid,
  lease_until timestamptz
);
CREATE INDEX IF NOT EXISTS ship_check_repository_monitoring_due
 ON ship_check_repository_monitoring(next_check_at) WHERE state IN ('active','retry','paused-billing');

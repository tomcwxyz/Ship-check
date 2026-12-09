-- Free private checks: atomic, account-scoped daily quota. No repository data.
CREATE TABLE IF NOT EXISTS ship_check_private_scan_quota (
  account_id uuid PRIMARY KEY REFERENCES ship_check_accounts(id) ON DELETE CASCADE,
  quota_day date NOT NULL,
  scan_count integer NOT NULL CHECK (scan_count BETWEEN 1 AND 3)
);

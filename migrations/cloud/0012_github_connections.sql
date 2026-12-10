-- Account-bound GitHub OAuth credentials, encrypted by the application.
CREATE TABLE IF NOT EXISTS ship_check_github_connections (
 account_id uuid PRIMARY KEY REFERENCES ship_check_accounts(id) ON DELETE CASCADE,
 encrypted_credentials text NOT NULL CHECK(length(encrypted_credentials) BETWEEN 1 AND 3500),
 updated_at timestamptz NOT NULL DEFAULT now()
);

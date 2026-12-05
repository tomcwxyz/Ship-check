-- Preview-only billing records. Never grant live entitlements from test Stripe data.
CREATE TABLE ship_check_billing_preview (
  account_id uuid PRIMARY KEY REFERENCES ship_check_accounts(id) ON DELETE CASCADE,
  stripe_customer_id text UNIQUE NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  subscription_status text NOT NULL DEFAULT 'none',
  subscription_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE ship_check_billing_preview IS 'Stripe test-mode mapping only; not a production entitlement source.';

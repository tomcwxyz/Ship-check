import type { CloudHistoryDatabase } from "@ship-check/adapters";
import { previewConfig } from "./billingPreview";
export const subscriptionRequired = "A £5/month Cloud Monitoring subscription is required (Stripe test mode; no real charge).";
export async function hasCloudSubscription(db: CloudHistoryDatabase, accountId: string): Promise<boolean> {
  if (!previewConfig()) return false;
  const result = await db.query<{ entitled: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM ship_check_billing_preview WHERE account_id=$1
    AND subscription_status='active' AND subscription_id IS NOT NULL
  ) AS entitled`, [accountId]);
  return result.rows[0]?.entitled === true;
}

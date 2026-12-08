import type { CloudHistoryDatabase } from "@ship-check/adapters";
import { liveConfig } from "./billingLive";
export const subscriptionRequired = "A Cloud Monitoring subscription is required. Start a seven-day free trial, then £5/month.";
export async function cloudSubscriptionStatus(db: CloudHistoryDatabase, accountId: string): Promise<string> {
  const result=await db.query<{complimentary:boolean;status:string|null}>(`SELECT EXISTS (SELECT 1 FROM ship_check_complimentary_access WHERE account_id=$1) AS complimentary,
    (SELECT CASE WHEN subscription_status='trialing' AND trial_end<=now() THEN 'expired' ELSE subscription_status END FROM ship_check_billing_live WHERE account_id=$1 AND subscription_id IS NOT NULL) AS status`,[accountId]);
  const row=result.rows[0];
  if(row?.complimentary) return "complimentary";
  if(!liveConfig()) return "none";
  return row?.status??"none";
}
export async function hasCloudSubscription(db:CloudHistoryDatabase,accountId:string):Promise<boolean>{
  return ["complimentary","active","trialing"].includes(await cloudSubscriptionStatus(db,accountId));
}

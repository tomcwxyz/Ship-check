import type {CloudHistoryDatabase} from "@ship-check/adapters";
export async function claimPrivateScan(db:CloudHistoryDatabase,accountId:string):Promise<boolean>{
  const result=await db.query<{scan_count:number}>(
    `INSERT INTO ship_check_private_scan_quota(account_id,quota_day,scan_count)
       VALUES($1,(now() AT TIME ZONE 'UTC')::date,1)
     ON CONFLICT(account_id) DO UPDATE SET
       quota_day=EXCLUDED.quota_day,
       scan_count=CASE WHEN ship_check_private_scan_quota.quota_day=EXCLUDED.quota_day
         THEN ship_check_private_scan_quota.scan_count+1 ELSE 1 END
     WHERE ship_check_private_scan_quota.quota_day<>EXCLUDED.quota_day
       OR ship_check_private_scan_quota.scan_count<3
     RETURNING scan_count`,[accountId]);
  return result.rows.length===1;
}

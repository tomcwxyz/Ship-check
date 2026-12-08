import { cloudDatabase, cloudRuntime, cloudTechnologyRateLimit } from "../../../../lib/cloudRuntime";
import { verifiedIdentity, subjectHash } from "../../../../lib/neonAuth";
import { liveConfig, isMonthlyPrice, stripeLiveRequest, checkoutUrl } from "../../../../lib/billingLive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {"cache-control":"no-store"};
const fail = (status:number,error:string) => Response.json({error},{status,headers});

export async function POST(request:Request) {
  const config=liveConfig();
  if(!config) return fail(503,"Billing is temporarily unavailable.");
  const origin=new URL(request.url).origin;
  if(request.headers.get("origin")!==origin) return fail(403,"Origin not authorised.");
  const operation=new URL(request.url).searchParams.get("action");
  if(operation!=="checkout"&&operation!=="portal") return fail(400,"Unsupported action.");
  try {
    if(!(await cloudTechnologyRateLimit(request)).allowed) return fail(429,"Too many requests.");
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity) return fail(401,"Sign in to continue.");
    const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subjectHash(identity.id)});
    const complimentary=await cloudDatabase().query<{allowed:boolean}>("SELECT EXISTS (SELECT 1 FROM ship_check_complimentary_access WHERE account_id=$1) AS allowed",[account.id]);
    if(complimentary.rows[0]?.allowed) return fail(409,"Your complimentary access does not require payment.");
    const url=await cloudDatabase().transaction(async tx=>{
      // Serialize checkout creation per account, including across Vercel instances.
      await tx.query("SELECT id FROM ship_check_accounts WHERE id=$1 FOR UPDATE",[account.id]);
      let customer=(await tx.query<{stripe_customer_id:string}>("SELECT stripe_customer_id FROM ship_check_billing_live WHERE account_id=$1",[account.id])).rows[0]?.stripe_customer_id;
      if(!customer) {
        if(operation==="portal") throw new Error("No billing account.");
        const created=await stripeLiveRequest(config,"customers",{"metadata[ship_check_account]":account.id},"ship-check-live-customer-"+account.id);
        if(typeof created.id!=="string" || !/^cus_[A-Za-z0-9]+$/.test(created.id) || created.livemode!==true) throw new Error("Invalid customer.");
        customer=created.id;
        await tx.query("INSERT INTO ship_check_billing_live(account_id,stripe_customer_id) VALUES($1,$2)",[account.id,customer]);
      }
      const customerId=customer;
      const portal=async()=>checkoutUrl((await stripeLiveRequest(config,"billing_portal/sessions",{customer:customerId,return_url:origin+"/dashboard"})).url,"billing.stripe.com");
      if(operation==="portal") return portal();
      const price=await stripeLiveRequest(config,"prices/"+config.price);
      if(!isMonthlyPrice(price,config.price)) throw new Error("Incorrect live price.");
      const subscriptions=await stripeLiveRequest(config,"subscriptions?"+new URLSearchParams({customer,status:"all",limit:"100"}));
      if(!Array.isArray(subscriptions.data)||subscriptions.has_more!==false) throw new Error("Cannot confirm subscriptions.");
      if(subscriptions.data.some(s=>!["canceled","incomplete_expired"].includes(String(s.status)))) return portal();
      const sessions=await stripeLiveRequest(config,"checkout/sessions?"+new URLSearchParams({customer,status:"open",limit:"100"}));
      if(!Array.isArray(sessions.data)||sessions.has_more!==false) throw new Error("Cannot confirm checkout sessions.");
      const open=sessions.data.find(s=>s.mode==="subscription");
      if(open) return checkoutUrl(open.url,"checkout.stripe.com");
      const checkout=await stripeLiveRequest(config,"checkout/sessions",{
        mode:"subscription",customer,client_reference_id:account.id,
        "line_items[0][price]":config.price,"line_items[0][quantity]":"1",
        success_url:origin+"/dashboard?billing=returned",cancel_url:origin+"/dashboard",
        "subscription_data[metadata][ship_check_account]":account.id,
        payment_method_collection:"always",
        ...(subscriptions.data.length===0 ? {"subscription_data[trial_period_days]":"7"} : {})
      },"ship-check-live-checkout-"+account.id+"-"+Math.floor(Date.now()/60000));
      return checkoutUrl(checkout.url,"checkout.stripe.com");
    });
    return Response.json({url},{headers});
  } catch {
    return fail(503,"Billing could not complete.");
  }
}

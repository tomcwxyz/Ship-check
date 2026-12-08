import { cloudDatabase } from "../../../../../lib/cloudRuntime";
import { liveConfig, verifyLiveWebhook, stripeLiveRequest } from "../../../../../lib/billingLive";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"cache-control":"no-store"};

export async function POST(request:Request){
  const config=liveConfig();
  if(!config) return Response.json({error:"Disabled"},{status:503,headers});
  const reader=request.body?.getReader();
  if(!reader) return Response.json({error:"Invalid body"},{status:400,headers});
  const chunks:Uint8Array[]=[];let bytes=0;
  try {
    while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;
      if(bytes>256_000){await reader.cancel();return Response.json({error:"Too large"},{status:413,headers});}chunks.push(value);}
  } finally {reader.releaseLock();}
  const raw=Buffer.concat(chunks);
  if(!verifyLiveWebhook(raw,request.headers.get("stripe-signature")??"",config.webhook)) return Response.json({error:"Invalid signature"},{status:400,headers});
  let event:{livemode?:boolean;type?:string;data?:{object?:{customer?:string}}};
  try{event=JSON.parse(raw.toString("utf8"));}catch{return Response.json({error:"Invalid event"},{status:400,headers});}
  if(!event||event.livemode!==true) return Response.json({error:"Not a live event"},{status:400,headers});
  if(!["checkout.session.completed","customer.subscription.created","customer.subscription.updated","customer.subscription.deleted","invoice.paid","invoice.payment_failed"].includes(event.type??"")) return Response.json({received:true},{headers});
  const customer=event.data?.object?.customer;
  if(typeof customer!=="string"||!/^cus_[A-Za-z0-9]+$/.test(customer)) return Response.json({received:true},{headers});
  try{
    await cloudDatabase().transaction(async tx=>{
      const row=(await tx.query<{account_id:string}>("SELECT account_id FROM ship_check_billing_live WHERE stripe_customer_id=$1",[customer])).rows[0];
      if(!row)return;
      await tx.query("SELECT id FROM ship_check_accounts WHERE id=$1 FOR UPDATE",[row.account_id]);
      // Read current Stripe state rather than trusting event delivery order.
      const list=await stripeLiveRequest(config,"subscriptions?"+new URLSearchParams({customer,status:"all",limit:"100"}));
      if(!Array.isArray(list.data)||list.has_more!==false) throw new Error("Incomplete subscription list.");
      const relevant=list.data.filter(s=>s.livemode===true&&s.items?.data?.some((i:{price?:{id?:string}})=>i.price?.id===config.price));
      const active=relevant.find(s=>s.status==="active"||s.status==="trialing");
      const current=active??relevant[0];
      await tx.query("UPDATE ship_check_billing_live SET subscription_status=$2,subscription_id=$3,trial_end=CASE WHEN $4::bigint IS NULL THEN NULL ELSE to_timestamp($4::bigint) END,updated_at=now() WHERE account_id=$1",[row.account_id,current?.status??"none",current?.id??null,current?.trial_end??null]);
    });
    return Response.json({received:true},{headers});
  }catch{return Response.json({error:"Reconciliation failed"},{status:503,headers});}
}

import { createHmac, timingSafeEqual } from "node:crypto";

export const MONTHLY_PRICE_PENCE = 500;
export const MONITORED_PROJECT_ALLOWANCE = 20;

export function previewConfig(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL_ENV === "production" || env.SHIP_CHECK_BILLING_PREVIEW !== "1") return null;
  const key = env.SHIP_CHECK_STRIPE_TEST_KEY;
  const price = env.SHIP_CHECK_STRIPE_TEST_PRICE;
  const webhook = env.SHIP_CHECK_STRIPE_TEST_WEBHOOK;
  if (!key?.startsWith("sk_test_") || !price || !/^price_[A-Za-z0-9]+$/.test(price) || !webhook?.startsWith("whsec_")) return null;
  return {key,price,webhook};
}

export function isMonthlyPrice(value: unknown, expected: string): boolean {
  if (!value || typeof value !== "object") return false;
  const p = value as { id?:string; active?:boolean; livemode?:boolean; currency?:string; unit_amount?:number; recurring?:{interval?:string;interval_count?:number;usage_type?:string}; billing_scheme?:string };
  return p.id === expected && p.active === true && p.livemode === false && p.currency === "gbp" &&
    p.unit_amount === MONTHLY_PRICE_PENCE && p.billing_scheme === "per_unit" &&
    p.recurring?.interval === "month" && p.recurring.interval_count === 1 && p.recurring.usage_type === "licensed";
}

export function verifyTestWebhook(raw: Buffer, signature: string, secret: string, now = Date.now()): boolean {
  const parts = signature.split(",");
  const times = parts.filter(x => x.startsWith("t=")).map(x => x.slice(2));
  if (times.length !== 1 || !/^\d{1,12}$/.test(times[0] ?? "")) return false;
  const stamp = Number(times[0]);
  if (Math.abs(now / 1000 - stamp) > 300) return false;
  const expected = createHmac("sha256",secret).update(times[0]+".").update(raw).digest();
  return parts.filter(x => x.startsWith("v1=")).some(x => {
    const hex = x.slice(3);
    return /^[a-f0-9]{64}$/i.test(hex) && timingSafeEqual(expected,Buffer.from(hex,"hex"));
  });
}

export type PreviewConfig = NonNullable<ReturnType<typeof previewConfig>>;
export async function stripeTestRequest(config:PreviewConfig,path:string,form?:Record<string,string>,idempotencyKey?:string) {
  const response = await fetch("https://api.stripe.com/v1/"+path, {
    method:form ? "POST" : "GET",
    headers:{authorization:"Bearer "+config.key,"stripe-version":"2024-06-20",
      ...(form ? {"content-type":"application/x-www-form-urlencoded"} : {}),
      ...(idempotencyKey ? {"idempotency-key":idempotencyKey} : {})},
    ...(form ? {body:new URLSearchParams(form)} : {}),
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Stripe test request failed.");
  return await response.json() as Record<string,unknown>;
}

export function checkoutUrl(value: unknown, host: string): string {
  if(typeof value !== "string") throw new Error("Missing Stripe URL.");
  const url = new URL(value);
  if(url.protocol !== "https:" || url.hostname !== host || url.port || url.username || url.password) throw new Error("Invalid Stripe URL.");
  return url.href;
}

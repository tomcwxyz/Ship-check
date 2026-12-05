import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { previewConfig, isMonthlyPrice, verifyTestWebhook, checkoutUrl } from "./billingPreview";
const env={SHIP_CHECK_BILLING_PREVIEW:"1",SHIP_CHECK_STRIPE_TEST_KEY:"sk_test_example",SHIP_CHECK_STRIPE_TEST_PRICE:"price_example",SHIP_CHECK_STRIPE_TEST_WEBHOOK:"whsec_example"};
describe("billing preview safety",()=>{
  it("requires explicit opt-in and never accepts a live key",()=>{
    expect(previewConfig({...env,VERCEL_ENV:"production"})?.price).toBe("price_example");
    expect(previewConfig({...env,VERCEL_ENV:"production",SHIP_CHECK_BILLING_PREVIEW:"0"})).toBeNull();
    expect(previewConfig({...env,SHIP_CHECK_STRIPE_TEST_KEY:"sk_live_example"})).toBeNull();
    expect(previewConfig(env)?.price).toBe("price_example");
    expect(previewConfig({...env,SHIP_CHECK_BILLING_PREVIEW:"0"})).toBeNull();
  });
  it("requires a test GBP 500p licensed monthly price",()=>{
    const price={id:"price_example",active:true,livemode:false,currency:"gbp",unit_amount:500,billing_scheme:"per_unit",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}};
    expect(isMonthlyPrice(price,price.id)).toBe(true);
    expect(isMonthlyPrice({...price,unit_amount:600},price.id)).toBe(false);
    expect(isMonthlyPrice({...price,livemode:true},price.id)).toBe(false);
    expect(isMonthlyPrice({...price,currency:"usd"},price.id)).toBe(false);
  });
  it("rejects tampered and stale webhook bodies",()=>{
    const stamp=1700000000,raw=Buffer.from('{"livemode":false}');
    const signature="t="+stamp+",v1="+createHmac("sha256","secret").update(stamp+".").update(raw).digest("hex");
    expect(verifyTestWebhook(raw,signature,"secret",stamp*1000)).toBe(true);
    expect(verifyTestWebhook(Buffer.from("{}"),signature,"secret",stamp*1000)).toBe(false);
    expect(verifyTestWebhook(raw,signature,"secret",(stamp+301)*1000)).toBe(false);
  });
  it("does not redirect to arbitrary hosts",()=>{
    expect(checkoutUrl("https://checkout.stripe.com/c/pay/test","checkout.stripe.com")).toContain("checkout.stripe.com");
    expect(()=>checkoutUrl("https://checkout.stripe.com.evil.example/","checkout.stripe.com")).toThrow();
  });
});

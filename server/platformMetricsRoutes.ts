import type { Express } from "express";
import { createPlatformTrafficHandler } from "./platformTrafficRoutes.js";

// Fail closed on a broken cursor or excessive scan rather than silently reporting
// a partial total. Avoid retrieving expanded customer PII for revenue reports.
export async function collectStripePages<T extends {id:string}>(load:(cursor?:string)=>Promise<{data:T[];has_more:boolean}>,first?:{data:T[];has_more:boolean}) {
 const rows:T[]=[];const seen=new Set<string>();let cursor:string|undefined;
 for(let page=0;page<1000;page++){
  const result=page===0&&first?first:await load(cursor);
  for(const row of result.data){if(seen.has(row.id))throw Error("STRIPE_PAGINATION_DUPLICATE");seen.add(row.id);rows.push(row);}
  if(!result.has_more)return rows;
  const next=result.data.at(-1)?.id;if(!next||next===cursor)throw Error("STRIPE_PAGINATION_STALLED");cursor=next;
 }
 throw Error("STRIPE_PAGINATION_LIMIT");
}
export function listActiveSubscriptions(stripe:any){
 return collectStripePages<any>(cursor=>stripe.subscriptions.list({status:"active",limit:100,...(cursor?{starting_after:cursor}:{})}));
}
export function listSubscriptionItems(stripe:any,sub:any){
 return collectStripePages<any>(cursor=>stripe.subscriptionItems.list({subscription:sub.id,limit:100,...(cursor?{starting_after:cursor}:{})}),sub.items);
}
export function registerPlatformMetricsRoutes({app,authenticate,superAdminOnly,supabaseAdmin,getStripe,safeErrorMessage}:{app:Express;authenticate:any;superAdminOnly:any;supabaseAdmin:any;getStripe:()=>Promise<any>;safeErrorMessage:(error:unknown)=>string}){
  app.get(
    "/api/platform/ai-usage",
    authenticate,
    superAdminOnly,
    async (_req, res) => {
      try {
        const { data, error } = await supabaseAdmin
          .from("settings")
          .select("content")
          .eq("id", "ai_metrics")
          .maybeSingle();
        if (error) throw error;
        res.json({
          success: true,
          data: data?.content || { totalGenerations: 0, estimatedCost: 0 },
        });
      } catch (error: any) {
        res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get(
    "/api/platform/traffic-metrics",
    authenticate,
    superAdminOnly,
    createPlatformTrafficHandler(supabaseAdmin, safeErrorMessage),
  );

  app.get(
    "/api/platform/mrr-metrics",
    authenticate,
    superAdminOnly,
    async (_req, res) => {
      try {
        const stripe = await getStripe();

        const subscriptions = { data: await listActiveSubscriptions(stripe) };

        let mrr = 0;
        let activeCustomers = 0;
        let chartData: any[] = [];

        // Simplified MRR calculation: Sum of all active subscription items
        for (const sub of subscriptions.data) {
          const items = await listSubscriptionItems(stripe, sub);
          items.forEach((item: any) => {
            if (String(item.price.currency || "").toLowerCase() !== "usd") throw new Error("MRR_CURRENCY_UNSUPPORTED");
            const amount = item.price.unit_amount || 0;
            const quantity = item.quantity || 1;
            const interval = item.price.recurring?.interval;
            const intervalCount = item.price.recurring?.interval_count || 1;

            let monthlyAmount = (amount * quantity) / 100; // to dollars

            if (interval === "year") {
              monthlyAmount = monthlyAmount / (12 * intervalCount);
            } else if (interval === "week") {
              monthlyAmount = monthlyAmount * 52 / (12 * intervalCount);
            } else if (interval === "day") {
              monthlyAmount = monthlyAmount * 365 / (12 * intervalCount);
            } else if (interval === "month" && intervalCount > 1) {
              monthlyAmount = monthlyAmount / intervalCount;
            }

            mrr += monthlyAmount;
          });
          activeCustomers++;
        }

        chartData = [{ name: new Date().toLocaleString("en", { month: "short" }), mrr: Math.round(mrr), subscriptions: activeCustomers }];

        res.json({
          success: true,
          data: {
            mrr: Math.round(mrr),
            activeCustomers,
            averageRevenuePerUser:
              activeCustomers > 0 ? Math.round(mrr / activeCustomers) : 0,
            growthRate: null,
            hasGrowthData: false,
            chartData,
            isLive: true,
          },
        });
      } catch (error: any) {
        // Fallback: Calculate metrics from the actual business database when Stripe is not configured
        // CRITICAL: We use supabaseAdmin here to bypass RLS and get platform-wide metrics for the Super Admin
        try {
          const { data: activeBusinesses, error: businessError } = await supabaseAdmin
            .from("businesses")
            .select("plan, subscription_status, commercial_product_slug, commercial_market")
            .eq("status", "active");

          const { data: currentPrices, error: priceError } = await supabaseAdmin
            .from("commercial_market_prices")
            .select("product_id, market, monthly_price, commercial_products!inner(slug)")
            .eq("active", true);
          if (businessError || priceError) throw businessError || priceError;
          const currentPriceMap: Record<string, number> = {};
          (currentPrices || []).forEach((entry: any) => {
            const slug = entry.commercial_products?.slug;
            if (slug && entry.market && Number(entry.monthly_price) > 0) currentPriceMap[`${slug}:${entry.market}`] = Number(entry.monthly_price);
          });

          // Get plan pricing from settings or default constants
          const { data: plansData, error: planError } = await supabaseAdmin
            .from("settings")
            .select("content")
            .eq("id", "plans")
            .maybeSingle();

          if (planError) throw planError;
          const planDefinitions = plansData?.content?.pricing || [];

          // Create a lookup for numeric prices
          const priceMap: Record<string, number> = {};
          planDefinitions.forEach((p: any) => {
            const numericPrice = parseInt(p.price.replace(/[^0-9]/g, "")) || 0;
            priceMap[p.id] = numericPrice;
          });

          let calculatedMrr = 0;
          let activeCustomersCount = 0;

          (activeBusinesses || []).forEach((biz) => {
            if (biz.subscription_status === "active") {
              calculatedMrr += biz.commercial_product_slug
                ? currentPriceMap[`${biz.commercial_product_slug}:${biz.commercial_market || "INTL"}`] || 0
                : priceMap[biz.plan] || 0;
              activeCustomersCount++;
            }
          });
          const chartData = [{ name: new Date().toLocaleString("en", { month: "short" }), mrr: calculatedMrr, subscriptions: activeCustomersCount }];

          res.json({
            success: true,
            data: {
              mrr: calculatedMrr,
              activeCustomers: activeCustomersCount,
              averageRevenuePerUser:
                activeCustomersCount > 0
                  ? Math.round(calculatedMrr / activeCustomersCount)
                  : 0,
              growthRate: 0,
              hasGrowthData: false,
              chartData,
              isLive: false,
              source: "database",
            },
          });
        } catch (fallbackError) {
          console.error("Final fallback failed:", fallbackError);
          res.status(503).json({ success:false, error:"Revenue metrics temporarily unavailable" });
        }
      }
    },
  );

}

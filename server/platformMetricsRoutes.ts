import type { Express } from "express";
import { createPlatformTrafficHandler } from "./platformTrafficRoutes.js";

export type MrrCurrencyTotal = { currency: string; amount: number };

export function summarizeMrr(
  entries: MrrCurrencyTotal[],
  activeCustomers: number,
  unresolvedCustomers = 0,
) {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    const currency = String(entry.currency || "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency) || !Number.isFinite(entry.amount) || entry.amount < 0) {
      unresolvedCustomers += 1;
      continue;
    }
    totals.set(currency, (totals.get(currency) || 0) + entry.amount);
  }
  const mrrByCurrency = [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }));
  const isComparable = mrrByCurrency.length <= 1 && unresolvedCustomers === 0;
  const currency = mrrByCurrency.length === 1 ? mrrByCurrency[0].currency : null;
  const mrr = isComparable
    ? Math.round(mrrByCurrency.reduce((sum, row) => sum + row.amount, 0) * 100) / 100
    : null;
  return {
    mrr,
    currency,
    mrrByCurrency,
    unresolvedCustomers,
    averageRevenuePerUser: mrr === null ? null : activeCustomers > 0 ? Math.round((mrr / activeCustomers) * 100) / 100 : 0,
  };
}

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
        const entries: MrrCurrencyTotal[] = [];
        let activeCustomers = 0;
        let unresolvedCustomers = 0;

        // Keep MRR in its original Stripe currency. Never add MYR, SGD, GBP and
        // USD together or silently label a mixed-currency total as USD.
        for (const sub of subscriptions.data) {
          const items = await listSubscriptionItems(stripe, sub);
          let customerHasUnresolvedItem = items.length === 0;
          for (const item of items) {
            const currency = String(item.price?.currency || "").trim().toUpperCase();
            const amount = item.price?.unit_amount;
            const quantity = item.quantity || 1;
            const interval = item.price?.recurring?.interval;
            const intervalCount = Number(item.price?.recurring?.interval_count || 1);
            if (!/^[A-Z]{3}$/.test(currency) || amount === null || amount === undefined ||
                !Number.isFinite(Number(amount)) || !Number.isFinite(quantity) || quantity < 0 ||
                !Number.isInteger(intervalCount) || intervalCount < 1) {
              customerHasUnresolvedItem = true;
              continue;
            }
            let monthlyAmount = (Number(amount) * quantity) / 100;
            if (interval === "year") monthlyAmount /= 12 * intervalCount;
            else if (interval === "week") monthlyAmount *= 52 / (12 * intervalCount);
            else if (interval === "day") monthlyAmount *= 365 / (12 * intervalCount);
            else if (interval === "month") monthlyAmount /= intervalCount;
            else {
              customerHasUnresolvedItem = true;
              continue;
            }
            entries.push({ currency, amount: monthlyAmount });
          }
          activeCustomers++;
          if (customerHasUnresolvedItem) unresolvedCustomers++;
        }

        const summary = summarizeMrr(entries, activeCustomers, unresolvedCustomers);
        const chartData = summary.mrr === null ? [] : [{
          name: new Date().toLocaleString("en", { month: "short" }),
          mrr: summary.mrr,
          currency: summary.currency,
          subscriptions: activeCustomers,
        }];
        res.json({
          success: true,
          data: {
            ...summary,
            activeCustomers,
            growthRate: null,
            hasGrowthData: false,
            chartData,
            isLive: true,
            source: "stripe",
          },
        });
      } catch (error: any) {
        // The database fallback is currency-aware too. Unsupported or missing
        // currency is reported as unresolved rather than counted as USD.
        try {
          const { data: activeBusinesses, error: businessError } = await supabaseAdmin
            .from("businesses")
            .select("plan, subscription_status, commercial_product_slug, commercial_market, commercial_currency")
            .eq("status", "active");

          const { data: currentPrices, error: priceError } = await supabaseAdmin
            .from("commercial_market_prices")
            .select("product_id, market, currency, monthly_price, commercial_products!inner(slug)")
            .eq("active", true);
          if (businessError || priceError) throw businessError || priceError;

          const marketCurrency: Record<string, string> = { MY: "MYR", SG: "SGD", GB: "GBP", INTL: "USD" };
          const currentPriceMap: Record<string, { amount: number | null; currency: string }> = {};
          (currentPrices || []).forEach((entry: any) => {
            const slug = entry.commercial_products?.slug;
            if (slug && entry.market) {
              const amount = entry.monthly_price === null || entry.monthly_price === undefined
                ? null
                : Number(entry.monthly_price);
              currentPriceMap[`${slug}:${entry.market}`] = {
                amount: amount !== null && Number.isFinite(amount) && amount >= 0 ? amount : null,
                currency: String(entry.currency || "").trim().toUpperCase(),
              };
            }
          });

          const { data: plansData, error: planError } = await supabaseAdmin
            .from("settings")
            .select("content")
            .eq("id", "plans")
            .maybeSingle();
          if (planError) throw planError;
          const planDefinitions = Array.isArray(plansData?.content?.pricing) ? plansData.content.pricing : [];
          const priceMap: Record<string, number> = {};
          planDefinitions.forEach((plan: any) => {
            const rawPrice = String(plan?.price ?? "").replace(/[^0-9.]/g, "");
            const amount = Number(rawPrice);
            if (plan?.id && Number.isFinite(amount) && amount >= 0) priceMap[plan.id] = amount;
          });

          const entries: MrrCurrencyTotal[] = [];
          let activeCustomers = 0;
          let unresolvedCustomers = 0;
          (activeBusinesses || []).forEach((business: any) => {
            if (business.subscription_status !== "active") return;
            activeCustomers++;
            let amount: number | undefined;
            let currency = String(business.commercial_currency || marketCurrency[business.commercial_market || ""] || "").toUpperCase();
            if (business.commercial_product_slug) {
              const price = currentPriceMap[`${business.commercial_product_slug}:${business.commercial_market || "INTL"}`];
              if (price) {
                amount = price.amount === null ? undefined : price.amount;
                currency = price.currency || currency;
              }
            } else {
              amount = priceMap[business.plan];
            }
            if (amount === undefined || !Number.isFinite(amount) || amount < 0 || !/^[A-Z]{3}$/.test(currency)) {
              unresolvedCustomers++;
              return;
            }
            entries.push({ currency, amount });
          });

          const summary = summarizeMrr(entries, activeCustomers, unresolvedCustomers);
          const chartData = summary.mrr === null ? [] : [{
            name: new Date().toLocaleString("en", { month: "short" }),
            mrr: summary.mrr,
            currency: summary.currency,
            subscriptions: activeCustomers,
          }];
          res.json({
            success: true,
            data: {
              ...summary,
              activeCustomers,
              growthRate: null,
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

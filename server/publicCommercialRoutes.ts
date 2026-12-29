import {defaults, rateKey, validRates} from "../src/lib/serviceRates.js";
import type { Express } from "express";
import { getMinimumTermMonths } from "../src/lib/commercialPricing.js";

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  rateLimit: any;
  refreshLaunchFlags: () => Promise<unknown>;
  resolveOtcWaiver: (businessId?: string | null) => Promise<"global" | "customer" | null>;
  commercialCurrencyForMarket: (market: string) => string;
};

export function registerPublicCommercialRoutes({
  app, supabaseAdmin, rateLimit, refreshLaunchFlags, resolveOtcWaiver,
  commercialCurrencyForMarket,
}: Dependencies) {
  app.get("/api/public/service-rates", rateLimit({windowMs:60000,max:90,keyPrefix:"service-rates"}), async (_req,res) => {
    res.setHeader("Cache-Control","no-store");
    if (process.env.E2E_TEST === "true") return res.json({rates:defaults});
    const {data,error} = await supabaseAdmin.from("owner_workspace_records")
      .select("live:data->live").eq("workspace","studio").eq("record_type","catalogue_item")
      .eq("record_key",rateKey).maybeSingle();
    if (error || (data && !validRates(data.live))) return res.status(503).json({error:"Service rates unavailable"});
    return res.json({rates:data ? data.live : defaults});
  });
  app.get("/api/public/pricing", rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "public-pricing" }), async (_req, res) => {
    // All published offer prices come from the verified international USD catalogue.
    const market = "INTL" as const;
    if (process.env.E2E_TEST === "true") {
      return res.json({ market, currency: "USD", products: [] });
    }
    await refreshLaunchFlags();
    // Waiver verification and catalogue lookup are independent. Keep prices
    // uncached and fail closed, but avoid serial database round trips.
    const waiverRequest = Promise.resolve().then(() => resolveOtcWaiver());
    const catalogueRequest = supabaseAdmin
      .from("commercial_products")
      .select("id,slug,name,description,product_type,sales_motion,includes_product_slug,commercial_market_prices!inner(market,currency,monthly_price,setup_fee,annual_price,billing_interval,active,stripe_monthly_price_id,stripe_annual_price_id,stripe_setup_price_id,stripe_one_time_price_id,recurring_monthly_price,recurring_setup_fee,recurring_annual_price,minimum_term_months,recurring_config_status,recurring_stripe_monthly_price_id,recurring_stripe_annual_price_id,recurring_stripe_setup_price_id)")
      .eq("active", true)
      // Custom Website is quote-led but still belongs in the public catalogue
      // so acquisition pages can route visitors to the correct consultation path.
      .in("slug", ["personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"])
      .eq("commercial_market_prices.market", market)
      .eq("commercial_market_prices.active", true)
      .order("sort_order", { ascending: true });
    const [waiver, catalogue] = await Promise.allSettled([waiverRequest, catalogueRequest]);
    if (waiver.status === "rejected") return res.status(503).json({error:"Current setup fee could not be verified."});
    if (catalogue.status === "rejected" || catalogue.value.error) return res.status(503).json({ error: "Commercial pricing is temporarily unavailable" });
    const globalWaiver = waiver.value;
    const { data } = catalogue.value;
    const products = (data || []).map((product: any) => {
      const price = Array.isArray(product.commercial_market_prices) ? product.commercial_market_prices[0] : product.commercial_market_prices;
      const dynamicCheckoutAvailable = price?.recurring_config_status === "live" && Number(price?.recurring_monthly_price || 0) > 0;
      // Keep draft markets consultation-led even though the catalogue stores
      // one product-level sales motion. Malaysia is the only market currently
      // allowed to expose a self-service recurring checkout.
      const publicSalesMotion = product.sales_motion === "quote"
        ? "quote"
        : dynamicCheckoutAvailable
          ? product.sales_motion
          : "proposal";
      return {
        id: product.id,
        slug: product.slug,
        name: product.name,
        description: product.description,
        productType: product.product_type,
        salesMotion: publicSalesMotion,
        includesProductSlug: product.includes_product_slug,
        price: price ? {
          market,
          currency: price.currency,
          // Public catalogue is recurring-only. Legacy one-time values remain in
          // the database for historical customers, but are never rendered or
          // selected for a new public checkout.
          monthlyPrice: price.recurring_monthly_price === null || price.recurring_monthly_price === undefined ? null : Number(price.recurring_monthly_price),
          standardSetupFee: Number(price.recurring_setup_fee || 0),
          otcWaiver: globalWaiver,
          setupFee: globalWaiver ? 0 : Number(price.recurring_setup_fee || 0),
          annualPrice: price.recurring_annual_price === null || price.recurring_annual_price === undefined ? null : Number(price.recurring_annual_price),
          billingInterval: "month",
          minimumTermMonths: getMinimumTermMonths({ minimumTermMonths: price.minimum_term_months }),
          catalogueMode: "otc_mrc",
          recurringConfigStatus: price.recurring_config_status || "draft",
          recurringConfigured: Boolean(dynamicCheckoutAvailable || (
            price.recurring_config_status === "live" &&
            price.recurring_stripe_monthly_price_id &&
            price.recurring_stripe_setup_price_id
          )),
          oneTimeConfigured: Boolean(price.stripe_one_time_price_id),
          monthlyConfigured: Boolean(dynamicCheckoutAvailable || (price.recurring_config_status === "live" && price.recurring_stripe_monthly_price_id)),
          dynamicCheckoutAvailable: Boolean(dynamicCheckoutAvailable),
          annualConfigured: Boolean(price.recurring_config_status === "live" && price.recurring_stripe_annual_price_id),
        } : null,
      };
    });
    res.setHeader("Cache-Control", "no-store");
    return res.json({ market, currency: commercialCurrencyForMarket(market), products });
  });

  app.get("/api/public/geo-pricing", rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "public-geo-pricing" }), async (req, res) => {
    const countryCode = String(req.headers["x-vercel-ip-country"] || "US").toUpperCase().slice(0, 2);
    const market = "INTL" as const;
    let detectedCountryName = countryCode === "US" ? "Global" : countryCode;
    try {
      detectedCountryName = new Intl.DisplayNames(["en"], { type: "region" }).of(countryCode) || detectedCountryName;
    } catch {
      // A readable fallback is already set.
    }
    const { data } = await supabaseAdmin
      .from("geo_pricing")
      .select("discount_percentage,country_name,stripe_coupon_id")
      .eq("country_code", countryCode)
      .eq("is_enabled", true)
      .maybeSingle();
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.json({
      countryCode,
      market,
      currency: commercialCurrencyForMarket(market),
      countryName: data?.country_name || detectedCountryName,
      discountPercentage: Number(data?.discount_percentage || 0),
      couponId: data?.stripe_coupon_id || null,
    });
  });

}

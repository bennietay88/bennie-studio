import { COMMERCIAL_FALLBACK_PRODUCTS, type CommercialMarket, type CommercialProduct } from "./commercialPricing.js";

type Payload = { products?: Array<Omit<CommercialProduct, "prices"> & { price?: CommercialProduct["prices"][number] | null }> };
export function createPublicPricingLoader(fetcher: typeof fetch = (input, init) => fetch(input, init), timeoutMs = 8000) {
  const pending = new Map<CommercialMarket, Promise<CommercialProduct[]>>();
  return (market: CommercialMarket): Promise<CommercialProduct[]> => {
    const existing = pending.get(market);
    if (existing) return existing;
    const read = async () => {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout>;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Live pricing is taking too long to load."));
        }, timeoutMs);
      });
      const response = Promise.resolve().then(async () => {
        const result = await fetcher("/api/public/pricing?market=" + encodeURIComponent(market), { cache: "no-store", signal: controller.signal });
        if (!result.ok) throw new Error("Live pricing is temporarily unavailable.");
        const payload = await result.json() as Payload;
        if (!Array.isArray(payload.products) || payload.products.length === 0) throw new Error("Live pricing is temporarily unavailable.");
        const products = payload.products.map(product => ({
          ...product,
          prices: product.price?.market === market && product.price.currency === "USD" ? [product.price] : [],
        })) as CommercialProduct[];
        if (products.some(product => product.salesMotion === "self_serve" && product.prices.length === 0)) {
          throw new Error("Verified live pricing is not available yet.");
        }
        return products;
      });
      try {
        return await Promise.race([response, timeout]);
      } finally {
        clearTimeout(timer!);
      }
    };
    const request = (async () => {
      let lastError: unknown;
      // One bounded retry lets a cold or transient API failure recover before
      // the public plan cards fall back to the unavailable state.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await read();
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError instanceof Error ? lastError : new Error("Live pricing is temporarily unavailable.");
    })().finally(() => { pending.delete(market); });
    pending.set(market, request);
    return request;
  };
}
export const loadPublicCommercialPricing = createPublicPricingLoader();

/** Missing or incomplete public rows must never resurrect historical fallback amounts. */
export function completeVerifiedPublicCatalogue(products: CommercialProduct[]): CommercialProduct[] {
  return COMMERCIAL_FALLBACK_PRODUCTS.map(fallback=>{
    const verified=products.find(p=>p.slug===fallback.slug);
    if(!verified)return {...fallback,prices:[]};
    return {...verified,prices:verified.prices.filter(price=>price.market==="INTL"&&price.currency==="USD"&&(
      verified.salesMotion==="quote"||(
        typeof price.monthlyPrice==="number"&&Number.isFinite(price.monthlyPrice)&&price.monthlyPrice>0&&
        typeof price.setupFee==="number"&&Number.isFinite(price.setupFee)&&price.setupFee>=0&&
        typeof price.minimumTermMonths==="number"&&Number.isInteger(price.minimumTermMonths)&&price.minimumTermMonths>=0
      )
    ))};
  });
}

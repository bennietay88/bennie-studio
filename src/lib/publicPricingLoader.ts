import type { CommercialMarket, CommercialProduct } from "./commercialPricing.js";

type Payload = { products?: Array<Omit<CommercialProduct, "prices"> & { price?: CommercialProduct["prices"][number] | null }> };
export function createPublicPricingLoader(fetcher: typeof fetch = (input, init) => fetch(input, init), timeoutMs = 8000) {
  const pending = new Map<CommercialMarket, Promise<CommercialProduct[]>>();
  return (market: CommercialMarket): Promise<CommercialProduct[]> => {
    const existing = pending.get(market);
    if (existing) return existing;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error("Live pricing is taking too long to load."));
        controller.abort();
      }, timeoutMs);
    });
    const read = Promise.resolve().then(async () => {
      const response = await fetcher("/api/public/pricing?market=" + encodeURIComponent(market), { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Live pricing is temporarily unavailable.");
      const payload = await response.json() as Payload;
      if (!Array.isArray(payload.products) || payload.products.length === 0) throw new Error("Live pricing is temporarily unavailable.");
      return payload.products.map(product => ({
        ...product,
        prices: product.price?.market === market && product.price.currency === "USD" ? [product.price] : [],
      })) as CommercialProduct[];
    });
    const request = Promise.race([read, timeout]).finally(() => { clearTimeout(timer); pending.delete(market); });
    pending.set(market, request);
    return request;
  };
}
export const loadPublicCommercialPricing = createPublicPricingLoader();

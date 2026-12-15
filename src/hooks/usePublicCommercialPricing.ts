import React from "react";
import { loadPublicCommercialPricing, completeVerifiedPublicCatalogue } from "../lib/publicPricingLoader";
import {
  COMMERCIAL_FALLBACK_PRODUCTS,
  type CommercialMarket,
  type CommercialProduct,
} from "../lib/commercialPricing";

type PricingState = {
  market: CommercialMarket | null;
  products: CommercialProduct[];
  loading: boolean;
  error: string | null;
};

// Never display stale amounts from another pricing request. New-customer pricing is USD-only.
// If pricing cannot be verified, show package descriptions without any amounts.
const unpricedProducts = (): CommercialProduct[] =>
  COMMERCIAL_FALLBACK_PRODUCTS.map((product) => ({ ...product, prices: [] }));

export function usePublicCommercialPricing(_market: CommercialMarket) {
  // Every public and newly issued commercial price uses the verified USD book.
  const market: CommercialMarket = "INTL";
  const [state, setState] = React.useState<PricingState>({
    market: null,
    products: unpricedProducts(),
    loading: true,
    error: null,
  });

  React.useEffect(() => {
    let active = true;
    setState({ market, products: unpricedProducts(), loading: true, error: null });
    // Concurrent subscribers share a bounded request; unmounting one subscriber
    // must not cancel another subscriber's verified pricing response.
    loadPublicCommercialPricing(market).then(products => {
      if (active) setState({ market, products: completeVerifiedPublicCatalogue(products), loading: false, error: null });
    }).catch((error: unknown) => {
      if (active) setState({ market, products: unpricedProducts(), loading: false,
        error: error instanceof Error ? error.message : "Live pricing is temporarily unavailable." });
    });
    return () => { active = false; };
  }, [market]);

  // Verified USD pricing takes effect during render, *before* the fetch effect runs.
  const marketMatches = state.market === market;
  return {
    products: marketMatches ? state.products : unpricedProducts(),
    loading: !marketMatches || state.loading,
    error: marketMatches ? state.error : null,
  };
}

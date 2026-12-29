import { customServiceGroups, type CustomServiceId } from "./customServiceCatalogue.js";

export const rateKey = "studio-service-rates-v1";
export const offers = customServiceGroups.flatMap(group => group.services);
export type Rate = { usd: number; myr: number | null; max: number | null };
export type Rates = Record<CustomServiceId, Rate>;
export const defaults = Object.fromEntries(offers.map(({id, prices}) =>
  [id, {usd: prices.INTL.from!, myr: prices.MY.from ?? null, max: prices.MY.to ?? null}]
)) as Rates;

export function validRates(input: unknown): input is Rates {
  const money = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 10000000;
  if (!input || typeof input !== "object" || Object.keys(input).length !== offers.length) return false;
  return offers.every(({id}) => {
    const row = (input as Rates)[id];
    return !!row && Object.keys(row).length === 3 && money(row.usd)
      && (row.myr === null || money(row.myr))
      && (row.max === null || (row.myr !== null && money(row.max) && row.max > row.myr));
  });
}

export function nextRateState(current: any, action: string, input: unknown) {
  const live = current?.live ?? defaults;
  if (!validRates(live)) throw new Error("Invalid published rates");
  if (action === "draft" && validRates(input)) return {live, draft: input};
  if (action === "published" && validRates(current?.draft)) return {live: current.draft as Rates, draft: null};
  throw new Error("Save a valid draft before publishing");
}

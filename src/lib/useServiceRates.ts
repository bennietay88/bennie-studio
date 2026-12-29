import {useEffect, useState} from "react";
import {mainProjectServices, quickJobServices, formatCustomServicePrice, type CustomService} from "./customServiceCatalogue";
import {defaults, validRates, type Rates} from "./serviceRates";

let pending: Promise<Rates> | undefined;
export const ratesChanged = "studio-rates-published";
function load() {
  return pending ??= fetch("/api/public/service-rates", {cache:"no-store", signal:AbortSignal.timeout(8000)})
    .then(async response => {
      if (!response.ok) throw Error("Pricing unavailable");
      const result = await response.json();
      if (!validRates(result.rates)) throw Error("Invalid published rates");
      return result.rates as Rates;
    }).finally(() => {pending = undefined;});
}
export function useServiceRates() {
  const [rates, setRates] = useState<Rates | null>(defaults);
  useEffect(() => {
    let active = true;
    const update = () => load().then(data => { if(active) setRates(data); })
      .catch(() => { if(active) setRates(null); });
    void update();
    window.addEventListener(ratesChanged, update);
    window.addEventListener("focus", update);
    return () => {
      active = false;
      window.removeEventListener(ratesChanged, update);
      window.removeEventListener("focus", update);
    };
  }, []);
  const min = (items: CustomService[]) => rates
    ? "$" + Math.min(...items.map(item => rates[item.id].usd)).toLocaleString("en-US")
    : "an agreed quote in";
  return {
    projects:min(mainProjectServices), tasks:min(quickJobServices),
    format:(item:CustomService) => rates ? formatCustomServicePrice({
      ...item, prices:{...item.prices, INTL:{from:rates[item.id].usd}}
    },"INTL") : "Request a quote in"
  };
}

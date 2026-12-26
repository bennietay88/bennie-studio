/** Approved custom-project starting budgets in Malaysian ringgit (MYR).
 * These are non-binding starting budgets for written quotations, not checkout prices.
 */
export const projectOffers = {
 brand:{id:"brand",name:"Brand Website",price:3800,displayPrice:"RM 3,800",summary:"A business website with a considered visual direction, content structure and clear enquiry journey.",includes:["Brand-led visual direction","Content architecture and copy refinement","Desktop and mobile design review","Scoped revisions and handover"]},
 growth:{id:"growth",name:"Growth Website",price:5800,displayPrice:"RM 5,800",summary:"A deeper business website with room for service categories, credibility content and customer journeys.",includes:["Expanded information architecture","Additional service or audience pages","Analytics and conversion planning","Defined project milestones"]},
 "online-store":{id:"online-store",name:"Online Store",price:7800,displayPrice:"RM 7,800",summary:"A more tailored ecommerce experience planned around products, browsing, payment and fulfilment.",includes:["Catalogue and shopping-flow planning","Payment and fulfilment requirements review","Responsive commerce experience","Launch checks and owner handover"]}
} as const;
export type ProjectOfferId=keyof typeof projectOffers;
export function isProjectOfferId(value:unknown):value is ProjectOfferId{
 return value==="brand"||value==="growth"||value==="online-store";
}
export const projectOfferList=Object.values(projectOffers);

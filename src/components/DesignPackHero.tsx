import React from "react";
import type { WebsiteSection } from "../types";
import { ArrowRight } from "lucide-react";
import { resolveAccessibleThemeColors } from "../lib/colorContrast";
import "./DesignPackHero.css";

export const PACK_HERO_COMPOSITIONS: Record<string,string> = {
  conversion_local:"conversion", editorial_authority:"editorial", organic_human:"organic",
  luxury_editorial:"cinematic", swiss_minimal:"minimal", enterprise_corporate:"enterprise",
  technology_product:"product", bold_creative:"bold", clinical_authority:"clinical",
  creative_portfolio:"portfolio", hospitality_editorial:"hospitality", product_showcase:"collection",
};

type Props={packId:string;section:WebsiteSection;businessName:string;descriptor:string;primaryColor:string;secondaryColor:string;displayFont?:string;onAction:()=>void;onImageError:(event:React.SyntheticEvent<HTMLImageElement>)=>void};
export function DesignPackHero({packId,section,businessName,descriptor,primaryColor,secondaryColor,displayFont,onAction,onImageError}:Props){
 const layout=PACK_HERO_COMPOSITIONS[packId];
 const {headline,subheadline,ctaText,imageUrl,imageAlt}=section.content||{};
 const colors=resolveAccessibleThemeColors(primaryColor,secondaryColor);
 const image=typeof imageUrl==="string"&&imageUrl.trim();
 const palette={"--pack-primary":colors.primarySurface,"--pack-on-primary":colors.primaryForeground,"--pack-ink":colors.primaryInk,"--pack-paper":colors.secondarySurface,"--pack-on-paper":colors.secondaryForeground,"--pack-display":displayFont||"inherit"} as React.CSSProperties;
 const dark=["cinematic","enterprise","bold"].includes(layout);
 return <section id="hero" data-pack-hero={layout} data-pack-image={image?"present":"none"} className={"bt-pack-hero bt-pack-"+layout+(image?" has-photo":" no-photo")} style={palette}>
   <div className="bt-pack-shell">
     <div className="bt-pack-copy">
       {descriptor && <p className="bt-pack-kicker">{descriptor}</p>}
       <h1>{headline||businessName}</h1>
       {subheadline&&<p className="bt-pack-intro">{subheadline}</p>}
       <button type="button" data-pack-cta className="bt-pack-action" onClick={onAction} style={{backgroundColor:dark?"#ffffff":colors.primarySurface,color:dark?"#111827":colors.primaryForeground,whiteSpace:"nowrap",flexWrap:"nowrap",width:"max-content",maxWidth:"100%"}}>{ctaText||"Get in touch"}<ArrowRight aria-hidden="true" size={18} style={{flexShrink:0}}/></button>
     </div>
     {image?<figure className="bt-pack-visual"><img src={image} alt={imageAlt||"Business illustration"} loading="eager" fetchPriority="high" referrerPolicy="no-referrer" onError={onImageError}/></figure>:null}
   </div>
 </section>;
}

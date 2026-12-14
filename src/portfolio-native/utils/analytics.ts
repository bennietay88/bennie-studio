import {trackPublicEvent} from "../../lib/publicTracking";
// Use existing consent-aware first-party analytics; never collect demo form choices.
export function trackEvent(event:string,metadata:Record<string,unknown>={}){trackPublicEvent({eventType:event,label:"Portfolio demonstration",metadata:{project:metadata.project,action:metadata.action,mode:metadata.mode}});}

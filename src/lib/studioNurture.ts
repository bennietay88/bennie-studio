export const STUDIO_NURTURE_NAME="Studio permission-based resource nurture";
export const STUDIO_NURTURE_ID="c4a71282-cc29-44de-b4f5-ae2ea14c067b";
export function isStudioNurture(sequence:any){return sequence?.id===STUDIO_NURTURE_ID||sequence?.name===STUDIO_NURTURE_NAME||sequence?.settings?.studioPermissionNurture===true;}
export const STUDIO_NURTURE_STEPS=[
 {order:1,delayHours:0,subject:"Your website planning checklist",body:"Hello {{first_name}},\n\nHere is a practical website planning checklist: clarify the main service, identify who needs it, organise your proof and make the next enquiry step easy to find on mobile. Start with the page your customers use most.\n\nBennie Studio"},
 {order:2,delayHours:72,subject:"A useful website review exercise",body:"Hello {{first_name}},\n\nReview your site on a phone. Can a visitor understand your service, locate your contact details and complete an enquiry without guessing? Note one improvement and prioritise it before adding more features.\n\nBennie Studio"},
 {order:3,delayHours:96,subject:"Planning your next website improvement",body:"Hello {{first_name}},\n\nIf a redesign or improvement is already on your agenda, list your goals, current limitations, budget and preferred launch date. We can discuss a scoped proposal if you would like one. Reply only if useful to you.\n\nBennie Studio"}
] as const;

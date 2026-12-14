/** Reply-only drafts. Operator selects and edits after reading the actual inbound reply. */
export const SALES_REPLY_DRAFTS=[
 {id:"pricing",label:"Pricing question",body:"Thanks for asking. The setup cost depends on the scope, and ongoing management is quoted separately. I can prepare a written breakdown for you before you decide. Which services and pages matter most?"},
 {id:"budget",label:"Budget objection",body:"I understand budget matters. We can discuss a smaller initial scope instead of building more than you need. What would you most like the website to accomplish?"},
 {id:"existing",label:"Already has a website or agency",body:"That makes sense. I don't want to duplicate work that is already serving you well. If you have a particular improvement in mind, I'm happy to discuss just that."},
 {id:"timing",label:"Not now",body:"Understood. I won't keep following up without an agreed time. If you'd like me to check in later, let me know when would be convenient."},
 {id:"preview",label:"Interested in a free preview",body:"Thanks for your interest. I can prepare a free clickable concept for discussion, without a commitment. Is there a particular service or customer enquiry you want the concept to focus on?"},
 {id:"close",label:"Ready to review an offer",body:"If the proposed direction suits you, the next step is to agree the scope, setup cost and ongoing management in writing. I can send those details for your review and approval before we start."}
] as const;

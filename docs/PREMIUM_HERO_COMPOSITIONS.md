# Premium hero composition packages

Bennie Studio now has a premium hero composition entitlement named `premium_hero_compositions`.

## Composition library

- **Arch Frame** — portrait image with an architectural arch crop and a soft brand-colour glow.
- **Diagonal Cut** — cinematic split composition with a diagonal image mask and layered dark gradient.
- **Gradient Statement** — typography-led full-width hero with layered radial gradients and subtle geometric rings.
- **Asymmetric Floating Image** — overlapping tilted image frames, brand-colour backing plate and floating business label.

All compositions use the existing hero section content (headline, subheadline, image, image alt text and CTA). The image remains the original uploaded asset; masks and framing are CSS presentation only. The layouts are responsive and retain a readable content order on mobile.

## Package administration

There are two supported entitlement paths:

1. **Plan-level enablement:** Super Admin opens Plan Management and enables **Premium Hero Composition Studio** under Feature Gating for each plan that should include the package.
2. **Per-business override:** Super Admin/Admin opens the business edit panel and enables **Premium Hero Composition Studio** under Custom Capabilities for a specific business. This is an explicit grant and does not alter the commercial plan.

The Website Editor only offers the premium variants when the current account is entitled. The public renderer supports saved premium variants independently of the visitor's authentication state; this is necessary because public website visitors are not signed into the owner's dashboard. The composition itself is a presentation feature, not an authorization boundary for business data or operations.

## Rollout

The entitlement is off by default unless enabled in the plan catalogue or granted to a business. No migration is required because the existing plan `enabled_features` and business `custom_enabled_features` fields are used. Existing hero variants remain available.

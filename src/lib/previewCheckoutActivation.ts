function stripeReference(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value) return String((value as { id?: unknown }).id || "");
  return "";
}

/**
 * A collected Stripe Checkout Session is not enough to begin onboarding:
 * the webhook must also have linked the same customer and subscription to
 * the pending business and activated its subscription record.
 */
type CheckoutSessionReferences = {
  customer?: unknown;
  subscription?: unknown;
};

export function isBusinessReadyForPaidPreviewCheckoutClaim(
  business: Record<string, unknown> | null | undefined,
  session: CheckoutSessionReferences | null | undefined,
): boolean {
  if (!business || !session) return false;
  const status = String(business.subscription_status || "").toLowerCase();
  const expectedCustomer = stripeReference(session.customer);
  const expectedSubscription = stripeReference(session.subscription);
  return business.status === "active"
    && (status === "active" || status === "trialing")
    && Boolean(expectedCustomer && expectedSubscription)
    && business.stripe_customer_id === expectedCustomer
    && business.stripe_subscription_id === expectedSubscription;
}

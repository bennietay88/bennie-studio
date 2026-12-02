import { z } from "zod";

const BUSINESS_ID = z.string().uuid();
const MAX_TOPUP_CREDITS = 1_000_000;

type CheckoutSession = {
  id?: unknown;
  metadata?: Record<string, string | undefined> | null;
  payment_status?: string | null;
  payment_intent?: string | { id?: string } | null;
  amount_total?: number | null;
  currency?: string | null;
};

type LineItems = {
  data?: Array<{ price?: { id?: string | null } | null; quantity?: number | null }>;
  has_more?: boolean;
};

/** Applies a paid legacy top-up through the transactional, idempotent ledger RPC. */
export async function applyStripeCreditTopup(
  db: any,
  session: CheckoutSession,
  stripeEventId: string,
  listLineItems: (sessionId: string) => Promise<LineItems>,
) {
  const businessId = String(session.metadata?.businessId || "");
  if (!BUSINESS_ID.safeParse(businessId).success) throw new Error("CREDIT_TOPUP_BUSINESS_INVALID");

  const sessionId = String(session.id || "");
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) throw new Error("CREDIT_TOPUP_SESSION_INVALID");
  if (!/^evt_[A-Za-z0-9_]{10,200}$/.test(stripeEventId)) throw new Error("CREDIT_TOPUP_EVENT_INVALID");

  // Delayed payment methods are fulfilled by checkout.session.async_payment_succeeded.
  if (session.payment_status !== "paid") return { granted: false, pendingPayment: true };

  if (!Number.isSafeInteger(session.amount_total) || Number(session.amount_total) <= 0) throw new Error("CREDIT_TOPUP_PAYMENT_INVALID");
  const items = await listLineItems(sessionId);
  if (items.has_more || !Array.isArray(items.data) || items.data.length !== 1) {
    throw new Error("CREDIT_TOPUP_LINE_ITEMS_INVALID");
  }
  if (items.data[0]?.quantity !== 1) throw new Error("CREDIT_TOPUP_QUANTITY_INVALID");
  const priceId = String(items.data[0]?.price?.id || "");
  if (!priceId) throw new Error("CREDIT_TOPUP_PRICE_INVALID");

  const { data: settings, error: settingsError } = await db.from("settings")
    .select("content").eq("id", "credit_bundles").maybeSingle();
  if (settingsError) throw settingsError;
  const bundles = Array.isArray(settings?.content?.bundles) ? settings.content.bundles : [];
  const bundle = bundles.find((candidate: any) => candidate?.priceId === priceId);
  // No fallback to an unconfigured Stripe price. The signed checkout snapshot
  // binds the selected amount and owner; older ambiguous sessions need review.
  if (!bundle) throw new Error("CREDIT_TOPUP_PRICE_UNCONFIGURED");
  const credits = Number(bundle.amount);
  if (!Number.isSafeInteger(credits) || credits < 1 || credits > MAX_TOPUP_CREDITS) {
    throw new Error("CREDIT_TOPUP_AMOUNT_INVALID");
  }
  if (session.metadata?.creditPriceId && (session.metadata.creditPriceId !== priceId || Number(session.metadata.credits) !== credits)) {
    throw new Error("CREDIT_TOPUP_SNAPSHOT_MISMATCH");
  }

  const paymentIntentId = typeof session.payment_intent === "string"
    ? session.payment_intent
    : String(session.payment_intent?.id || "") || null;
  const { data, error } = await db.rpc("grant_ai_credit_topup", {
    p_business_id: businessId,
    p_credits: credits,
    p_stripe_event_id: stripeEventId,
    p_checkout_session_id: sessionId,
    p_payment_intent_id: paymentIntentId,
    p_metadata: { priceId, amountTotal: session.amount_total ?? null, currency: session.currency || null, ...(session.metadata?.creditOwnerId ? {ownerId:session.metadata.creditOwnerId} : {}) },
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (!result || result.success !== true) throw new Error("CREDIT_TOPUP_GRANT_FAILED");

  // The checkout handler owns the canonical finance receipt. The credit RPC
  // owns the source-linked entitlement ledger; no nonexistent history table.
  return { granted: result.duplicate !== true, duplicate: result.duplicate === true, credits, result };
}

type BusinessVisibility = {
  admin_notes?: string | null;
  subscription_status?: string | null;
  owner_id?: string | null;
};

/** Administrative list eligibility only; never use as an authorization check. */
export function isAdministrativeBusinessVisible(business: BusinessVisibility): boolean {
  const notes = String(business.admin_notes || "");
  const isPreviewArtifact = /(?:shareable public|private prospect) preview generated/i.test(notes);
  const isUnactivatedCheckout = business.subscription_status === "incomplete"
    && !business.owner_id && /created from public pricing checkout/i.test(notes);
  return !isPreviewArtifact && !isUnactivatedCheckout;
}

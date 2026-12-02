# Outreach permission preflight repair

The previous introduction fix (#55) restored draft preparation, not unconditional dispatch. Follow-up UI had presented unverified drafts as dispatch-ready, only to receive a server rejection.

- Both dialogs now distinguish draft preparation from dispatch eligibility, show missing evidence before sending, retain per-recipient external evidence attachment and keep known withdrawals blocked.
- Existing opt-in records with an incomplete CRM projection can be repaired by importing the actual original evidence at the same timestamp. Same-time withdrawal, newer records, complete records and suppression remain protected. The write also guards against a concurrent change of the consent flag.
- No consent is inferred from prior outbound history or public contact details. No provider permission guard, suppression, timing, duplicate or unsubscribe rule removed.
- No prospect records or emails changed during this code change. Regression verification required before release.

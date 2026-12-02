-- Run read-only; owner balances are user allowances, not automatically
-- interchangeable with legacy business counters or historical top-ups.
SELECT count(*) AS businesses FROM public.businesses;
SELECT count(*) AS owner_balance_mismatches FROM public.businesses b JOIN public.ai_credit_balances a ON a.user_id=b.owner_id
 WHERE coalesce(b.ai_credits,0)-coalesce(b.ai_credits_used,0) IS DISTINCT FROM a.credits_remaining;
SELECT count(*) AS owners_without_balance FROM public.businesses b WHERE b.owner_id IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM public.ai_credit_balances a WHERE a.user_id=b.owner_id);
SELECT event_type,count(*) AS records FROM public.ai_credit_ledger GROUP BY event_type ORDER BY event_type;

-- Historical credit pack records use top_up (not topup).
SELECT count(*) AS paid_top_up_ledger_rows FROM public.ai_credit_ledger WHERE event_type IN ('top_up','topup');
SELECT status,event_type,count(*) AS records FROM public.stripe_webhook_events GROUP BY status,event_type ORDER BY status,event_type;
SELECT count(*) AS missing_finance_receipts FROM public.ai_credit_ledger l WHERE l.event_type IN ('top_up','topup') AND l.stripe_checkout_session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.finance_transactions f WHERE f.source_type='STRIPE_PAYMENT' AND f.source_id=l.stripe_checkout_session_id);

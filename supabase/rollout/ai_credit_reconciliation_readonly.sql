-- Run read-only; owner balances are user allowances, not automatically
-- interchangeable with legacy business counters or historical top-ups.
SELECT count(*) AS businesses FROM public.businesses;
SELECT count(*) AS owner_balance_mismatches FROM public.businesses b JOIN public.ai_credit_balances a ON a.user_id=b.owner_id
 WHERE coalesce(b.ai_credits,0)-coalesce(b.ai_credits_used,0) IS DISTINCT FROM a.credits_remaining;
SELECT count(*) AS owners_without_balance FROM public.businesses b WHERE b.owner_id IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM public.ai_credit_balances a WHERE a.user_id=b.owner_id);
SELECT event_type,count(*) AS records FROM public.ai_credit_ledger GROUP BY event_type ORDER BY event_type;

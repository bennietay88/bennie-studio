# Historical manual outreach restoration

Baseline: a99d75b6e08ba8da49b2974f2f584885ea5bc24b (Architecture V2 checkpoint). The explicit operator-reviewed intro and due staged follow-up path previously distinguished missing CRM consent from recorded withdrawal. The recent unconditional server and transport checks and introduction UI filter changed that behavior.

Restore only the historical manual scope, keeping actual opt-outs blocked even if external evidence is supplied, optional original external evidence, verified site finding checks, duplicate and timing rules, authorization, suppression and automation gates. The production sales_messages trigger already contains this narrowly scoped service-role exception; no database migration required. Keep current Resend transport selection, provider enforcement, quotas and unsubscribe headers unchanged. Operators remain responsible for actual recipient eligibility and provider terms. No live messages sent or consent fields modified.

Regression coverage uses a mock transport only. Full CI and production acceptance remain required before release.

## Invariant for future releases

Preview-led Day 0/4/10 is a scheduling and copy policy, not a recipient-consent policy. Do not add an unconditional CRM consent gate to the historical authenticated, operator-reviewed introduction and due staged follow-up paths. Known withdrawal, suppression, recipient validity, duplicate prevention, explicit send action, verified evidence claims, staff authorization and provider requirements remain enforced. Automated and experiment campaign eligibility is unchanged. The regression test must exercise the new cadence with missing CRM consent and known withdrawal separately.

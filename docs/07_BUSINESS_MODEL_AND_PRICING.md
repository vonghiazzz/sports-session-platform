# Sports Session Platform — CR-13A Business Model & Pricing Decision Framework

Status: **DESIGN_COMPLETE / BILLING_NOT_AUTHORIZED**

Last updated: 2026-12-03

## 1. Purpose

CR-13A defines how to evaluate monetization after a controlled pilot without implementing billing.

This document does **not** create subscriptions, quotas, payment collection, invoices, entitlements, payment-provider integration or access enforcement.

Current dependencies:

- CR-11A cost model: merged and verified;
- CR-12A pilot-readiness package: complete;
- real multi-Host pilot: blocked by `DEFERRED_EOP_INTEGRATION`;
- actual Supabase/domain/monitoring/backup monthly costs: still unknown;
- pilot Host satisfaction, time saved and feature-request evidence: not measured yet.

Therefore no price can be declared profitable from current evidence.

## 2. Non-negotiable commercial gates

Before paid access is implemented:

- [ ] EOP/IAM tenant boundaries are integrated and verified for multi-Host use.
- [ ] CR-11 required provider/account monthly costs are known.
- [ ] Pilot usage provides real sessions/Host distribution rather than assumptions.
- [ ] Host feedback provides willingness-to-pay/value evidence.
- [ ] Retention/deletion policy is defined for the promised operating model.
- [ ] Backup/recovery evidence matches any commercial reliability promise.
- [ ] Billing/tax/payment-provider requirements are separately reviewed.
- [ ] No unresolved P0/P1 security, data-integrity or core-session blocker remains.
- [ ] Billing implementation receives separate explicit authorization.

## 3. Candidate business models

### A. Controlled free trial / pilot access

Use case:
- validate workflow, onboarding and value before charging.

Advantages:
- lowest adoption friction;
- maximizes qualitative feedback;
- appropriate while product/security evidence is still being collected.

Risks:
- no revenue signal;
- can attract usage that is not representative of paying Hosts;
- must not be mistaken for authorization to open an unbounded multi-Host pilot.

Decision:
- **allowed only as an explicitly authorized controlled evaluation** under CR-12A rules;
- not a permanent commercial tier yet.

### B. Pay per Session

Concept:
- Host pays for each Session created/consumed.

Advantages:
- directly aligns charge with usage;
- easy for low-frequency Hosts to understand;
- avoids paying in inactive months.

Risks:
- revenue is volatile;
- creates friction before each Session or top-up;
- requires precise consumption/refund/idempotency rules;
- payment/enforcement complexity arrives early.

Required evidence:
- actual Sessions/Host distribution;
- support burden;
- acceptable per-Session willingness to pay;
- complete cost model.

Status: **DESIGN OPTION ONLY**.

### C. Prepaid Session credits

Concept:
- Host buys a credit pack; one or more credits are consumed per defined billable Session action.

Advantages:
- predictable prepaid revenue;
- flexible for irregular usage;
- easier to separate purchase from Session-day operation.

Risks:
- requires a durable credit ledger;
- needs expiry/refund/adjustment/idempotency policy;
- increases accounting/support complexity;
- must define exactly what consumes a credit.

Status: **DESIGN OPTION ONLY**. No credit ledger exists or is authorized.

### D. Monthly tiers

Candidate monthly price hypotheses already used by CR-11A:

- 99,000 VND;
- 199,000 VND;
- 299,000 VND.

These are **scenario prices, not approved commercial packages**.

Advantages:
- simple recurring pricing;
- predictable Host budgeting and revenue;
- easier to communicate than per-action billing.

Risks:
- included usage can be mispriced before real pilot data exists;
- high-usage Hosts can create cost/support concentration;
- low-usage Hosts may perceive poor value.

Status: **PRICE HYPOTHESES ONLY**.

## 4. Do not invent package quotas

CR-13A deliberately does not hard-code claims such as:

- 99k = 20 Sessions;
- 199k = 50 Sessions;
- 299k = N Sessions.

Those may be evaluated later, but the current repository has no measured pilot distribution proving the right entitlement.

When pilot data exists, candidate limits should be tested against:

- median Sessions/Host/month;
- p75 and p90 usage;
- average players/Session;
- support time per active Host;
- infrastructure cost per Host/Session/player-entry from complete CR-11 inputs;
- Host willingness to pay;
- seasonal usage.

Any proposed quota remains a commercial hypothesis until validated.

## 5. Pricing decision matrix

| Model | Best fit | Revenue predictability | Host friction | Billing complexity | Current readiness |
|---|---|---:|---:|---:|---|
| Controlled free evaluation | learning/feedback | none | low | low | preparation complete; launch still explicit |
| Pay per Session | irregular/light users | low-medium | medium-high | medium | design only |
| Prepaid credits | irregular but recurring users | medium | medium | high | design only |
| Monthly tiers | stable recurring Hosts | high | low after signup | medium | price hypotheses only |
| Monthly + overage/credits hybrid | mixed usage at scale | high | medium | high | defer until pilot evidence |

## 6. Measurement required before choosing a model

### Existing quantitative inputs

From CR-10A / current authoritative telemetry:

- Sessions total/completed;
- participant entries;
- average players per Session;
- completed Matches;
- completed-Session duration;
- TurnCall total/acknowledged with ACK caveat;
- closed Finance ledgers;
- outstanding settlement amount.

From CR-11A:

- verified Vercel/Render plan facts;
- explicit monthly provider/account costs once supplied;
- cost/Host;
- cost/Session;
- cost/player-entry;
- package revenue and break-even Hosts.

### Still required from a deliberate pilot

- actual Sessions/Host/month distribution;
- Host willingness to pay;
- self-reported time saved;
- support effort per Host;
- most-used workflows;
- feature requests/blockers;
- churn/return intent across repeated evaluation periods.

Do not infer these qualitative/commercial signals from operational telemetry.

## 7. Unit-economics rules

Use the CR-11A script rather than duplicating a separate cost engine.

Rules:

1. If any required provider/account cost is unknown, the complete break-even report remains unavailable.
2. Do not convert unknown cost to zero.
3. Package revenue is not profit.
4. Add any future payment fees/support allocation only when verified or explicitly modeled as an assumption.
5. Separate actuals from assumptions in every report.
6. A package must not be approved solely because its modeled revenue exceeds currently known zero-cost services.

Core formulas already implemented by CR-11A include:

- monthly revenue = Hosts × package price;
- monthly margin = revenue − modeled monthly infrastructure cost;
- cost/Host;
- cost/Session;
- cost/player-entry;
- break-even Hosts = ceiling(monthly cost / package price), when the model is complete.

## 8. Recommended validation sequence

This is a **sequence recommendation**, not a billing rollout:

1. Finish controlled pilot preparation — COMPLETE via CR-12A.
2. Obtain explicit authorization for a limited evaluation; do not auto-launch.
3. Measure real usage and qualitative value.
4. Complete missing CR-11 provider/account cost inputs.
5. Run 99k/199k/299k monthly scenarios with real usage assumptions.
6. Compare monthly tiers against pay-per-Session and credits.
7. Test candidate entitlement limits using usage percentiles; do not guess them.
8. Choose one commercial model and document why alternatives were rejected.
9. Only then design billing ledger/payment/enforcement as a separate CR with security review.

## 9. Preliminary product direction

Until evidence changes, the lowest-risk direction is:

- use **controlled free evaluation** for learning;
- treat **monthly 99k/199k/299k** as the primary pricing hypotheses to validate because they are simple for Hosts and already supported by the CR-11 scenario model;
- keep **pay-per-Session** as a low-frequency alternative;
- defer **credit ledger / monthly-overage hybrid** because it adds persistence and accounting complexity before demand is proven.

This is not a final price decision and does not authorize package entitlements.

## 10. Commercial GO/NO-GO

### CR-13A design is COMPLETE when

- candidate models are compared;
- price hypotheses are clearly separated from approved offers;
- unknown costs remain unknown;
- package quotas remain uncommitted until measured;
- commercial/security/pilot gates are explicit;
- billing implementation remains out of scope.

### Paid launch remains NO-GO while any of these is true

- multi-Host tenant isolation is unverified;
- required provider costs are unknown for the chosen economic decision;
- no real pilot value/usage evidence exists;
- retention/recovery promises are undefined;
- P0/P1 blockers remain;
- billing implementation has not been explicitly authorized.

## 11. Current decision

- CR-13A pricing/business-model design: **COMPLETE**.
- Final pricing: **NOT APPROVED**.
- 99k/199k/299k: **VALIDATION HYPOTHESES**.
- Session quotas: **TBD FROM PILOT DATA**.
- Billing/payment gateway: **NOT IMPLEMENTED / NOT AUTHORIZED**.
- Real multi-Host paid pilot: **BLOCKED — DEFERRED_EOP_INTEGRATION**.
- Unknown provider costs: **UNKNOWN, NOT ZERO**.

Next work should gather missing evidence rather than implement billing.

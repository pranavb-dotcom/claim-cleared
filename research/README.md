# Research notes: why health claims get rejected or cut

## Market numbers

| Figure | Source |
|---|---|
| 3.26 crore health claims processed in 2024-25; 87% settled, 8% repudiated, ~5% pending | IRDAI Annual Report 2024-25, via Insurance Business Asia |
| 29.51 lakh claims (7.92%) repudiated, worth ~₹11,412 crore; a further ₹18,521 crore disallowed under policy terms | IRDAI Annual Report 2024-25, via Outlook Money |
| Health insurance complaints up 41% to 1,37,361 in FY25 | IRDAI Annual Report, via CAalley / Business Today |
| IRDAI holds no data on why claims are denied | Parliamentary reply, via Insurance Business Asia |
| 4 in 10 policyholders who claimed report rejection or partial settlement (54,000 respondents, 323 districts) | LocalCircles survey, 2026, via Outlook Money |
| 95% of health complaints to the Insurance Ombudsman in 2023-24 were about claim rejections | Council for Insurance Ombudsmen Annual Report 2023-24, via Outlook Money |
| Complaints resolved with the insurer took a median 27 days; Ombudsman about 6 months; courts nearly 3 years | Insurance Samadhan, 2026 |

## Coded disputes

`claim_disputes_coded.csv` holds 21 decisions from Insurance Ombudsman award books (cioins.co.in) and consumer commission orders reported in the press (2017–2026). Each is coded by the reason the insurer gave and the outcome, with a source link.

**Method.** I searched for decided cases by rejection reason (non-disclosure, waiting period, room rent, 24-hour rule, consumables and sub-limits) and kept only cases where both the insurer's reason and the outcome were stated. Cases where the outcome was unclear were left out.

**Results.**

| Reason | Cases | Policyholder won | Insurer upheld |
|---|---|---|---|
| Non-disclosure of pre-existing disease | 9 | 9 | 0 |
| Waiting period | 4 | 2 | 2 |
| Room rent limit | 3 | 1 | 2 |
| Unexplained deductions | 2 | 2 | 0 |
| Sub-limit | 1 | 1 | 0 |
| Less than 24 hours in hospital | 1 | 1 | 0 |
| Pre/post hospitalisation | 1 | 1 | 0 |
| **Total** | **21** | **17** | **4** |

**What it means for the product.**

- All 4 cases the insurer won were rules plainly written in the policy (waiting periods, room rent limits). The fix is to show these rules before admission → policy summary and estimator.
- Non-disclosure rejections were overturned every time, usually because the insurer couldn't prove the condition existed or that it was linked to the claim. The fix is to help people challenge them → rejection helper.
- Ten of the 21 disputes turned on rules a policyholder could have read in advance: waiting periods, room rent, sub-limits, the 24-hour rule and pre/post hospitalisation.

**Limits.** This is a small sample, and it is biased: news outlets report policyholder wins more often, and Ombudsman award books are selective. Use it to understand patterns, not to estimate win rates.

## Rules the engine implements

- **Proportionate deduction** applies only to "associated medical expenses". Pharmacy and consumables, implants and medical devices, and diagnostics are excluded from that definition, and ICU charges cannot be cut proportionately. No proportionate deduction is allowed in hospitals that don't bill differently by room category. (IRDAI guidelines, 2020, carried into the Master Circular on Health Insurance, 29 May 2024.)
- **Escalation.** Insurer's grievance officer first. The Insurance Ombudsman takes a complaint after the insurer rejects it or fails to reply within a month, if filed within one year and for claims up to ₹50 lakh (Insurance Ombudsman Rules, 2017, as amended in 2023; cioins.co.in).

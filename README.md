# Claim Cleared

**Know what your health policy pays before you're in hospital.**

Claim Cleared reads an Indian health insurance policy and turns it into something a normal person can use. It lists the rules that quietly cut claims, estimates what a hospital bill will really cost you, answers questions with the exact clause, and helps you push back when a claim is rejected.

[Live demo](https://claim-cleared.vercel.app) · [Research notes](research/README.md) · [Sample policy (PDF)](public/sample-policy.pdf)

![Landing page](docs/1_landing.png)

---

## The problem

Health insurance in India is growing fast, but people find out what their policy doesn't cover at the hospital billing counter.

- In 2024-25, insurers processed **3.26 crore** health claims. About **8%** were rejected outright, and another **₹18,521 crore** was cut from claims under policy terms like room rent limits, caps and exclusions (IRDAI Annual Report 2024-25).
- Health insurance complaints rose **41%** in FY25 to 1,37,361 (IRDAI).
- In a 2026 LocalCircles survey of 54,000 people, **4 in 10** policyholders who claimed said their claim was rejected or only partly paid.

Policy documents run to 30+ pages of legal text. The rules that decide your payout, such as room rent limits, proportionate deduction, waiting periods, co-pays and sub-limits, are scattered across them.

## What the research showed

I coded **21 publicly reported Insurance Ombudsman and consumer commission decisions** by the reason the insurer gave and the outcome ([data](research/claim_disputes_coded.csv)).

| Insurer's reason | Cases | Policyholder won |
|---|---|---|
| Pre-existing disease not disclosed | 9 | 9 |
| Waiting period not over | 4 | 2 |
| Room rent limit / proportionate deduction | 3 | 1 |
| Unexplained deductions | 2 | 2 |
| Sub-limit, under-24-hours, pre/post hospitalisation | 3 | 3 |

Two findings shaped the product:

1. **Every case the policyholder lost was a rule written in their own policy**: a waiting period or a room rent limit. Nobody had read it to them in time. That led to the **before** features: the policy summary and the bill estimator.
2. **Most rejections that were challenged were overturned.** Insurers lost when they couldn't prove non-disclosure or explain a deduction. But the process is slow and intimidating. That led to the **after** feature: the rejection helper.

Reported cases lean towards policyholder wins, so these are signals, not odds. More in [research/README.md](research/README.md).

## What it does

**1. Your policy, in plain words.** The 16 rules that decide what gets paid, each linked to its section and page, with the three most likely to cost you money at the top.

![Policy summary](docs/2_policy.png)

**2. Estimate a hospital bill.** Enter a quote (or start from a typical appendix surgery, cataract, knee replacement or dengue bill). See what the policy pays, what you pay, and which rule takes each rupee. The calculation follows IRDAI's rules on proportionate deduction: it applies only to doctor, surgery, OT and nursing charges, never to medicines, implants, diagnostics or ICU, and not at all in hospitals with flat pricing.

![Estimator](docs/3_estimate.png)

**3. Ask a question.** "Is my mother's cataract surgery covered?" Answers come only from your policy and quote the section they rely on. English or Hindi.

![Ask](docs/4_ask.png)

**4. Claim rejected?** Pick the reason the insurer gave. See what it means, what to check, what to ask for, and how similar disputes went. Get ready-to-send letters for the insurer's grievance officer, IRDAI's Bima Bharosa portal and the Insurance Ombudsman.

![Rejection helper](docs/5_appeal.png)

## How it works

```
PDF ──► LLM: Gemini or Claude (reads policy into a fixed schema, every field with a cited clause)
            │
            ▼
       PolicyFacts ──► Claim engine (plain TypeScript, no AI) ──► estimate + reasons
            │
            └──► Ask: the LLM answers from the PDF, citing sections
```

Design decisions:

- **AI reads, code calculates.** The model's only job is to turn a policy into structured facts. The money maths is deterministic code with unit tests, so an estimate is exact, explainable and the same every time.
- **Every rule carries its source.** Each extracted value has a section, page and short quote. The UI shows it in one tap, so users can check the policy instead of trusting the app.
- **Unclear beats wrong.** If the policy doesn't state a rule, the model marks it "unclear" rather than guessing from other policies.
- **Letters are templates, not generated text.** Complaint letters must not invent facts, so they're filled from what the user types.
- **Private by default.** The uploaded PDF is never stored by the app. Complaint details never leave the browser. The free Gemini tier may use inputs to improve Google's products, so the upload screen asks users to share the policy wording, not personal pages.
- **Works without a key.** With no API key, the app runs in demo mode on a fictional sample policy, so anyone can try every feature.

Stack: Next.js (App Router, TypeScript), Google Gemini API (free tier, PDF input + JSON output) with Anthropic Claude as an alternative provider, Zod, Vitest.

## Quality checks

| Check | Command | Result |
|---|---|---|
| Claim engine unit tests (proportionate deduction, ICU, waiting periods, portability, co-pay, caps, deductible) | `npm test` | 14/14 passing |
| Gemini provider tests with a fake API (JSON parsing, schema validation, retry, model fallback, overload retry, error messages) | `npm test` | 11/11 passing |
| Every citation in the sample policy is on the cited page of the PDF | `python3 scripts/check_citations.py` | 17/17 |
| AI extraction accuracy on the sample policy, field by field | `npm run eval` (needs a Gemini or Anthropic key) | _run and fill in_ |

## Run it locally

```bash
git clone https://github.com/<your-username>/claim-cleared.git
cd claim-cleared
npm install
cp .env.example .env.local   # add a free Gemini API key to turn on uploads and Ask
npm run dev                  # http://localhost:3000
```

Without a key, everything works on the sample policy.

## Deploy

1. Push to GitHub.
2. Import the repo at [vercel.com/new](https://vercel.com/new).
3. Add the environment variable `GEMINI_API_KEY`, using a free key from [aistudio.google.com](https://aistudio.google.com/apikey). Optional: without it the site runs in demo mode. `ANTHROPIC_API_KEY` also works if you prefer Claude.

## Limitations and next steps

- Built for Indian retail indemnity health policies. Group (employer) policies and top-ups vary more.
- Scanned PDFs work only as well as the model can read them.
- Estimates use the policy's rules, not the insurer's internal pricing lists, so a real settlement can differ.
- Next: user testing with 15–20 policyholders, Hindi interface, comparing two policies side by side, and reading a hospital's final bill directly.

## Disclaimer

Claim Cleared explains what a policy says. It is not legal, medical or financial advice, and it is not affiliated with any insurer or IRDAI. The sample policy and insurer are fictional.

## Author

Sai Pranav Bhagavatula, IIT Bombay. MIT licence.

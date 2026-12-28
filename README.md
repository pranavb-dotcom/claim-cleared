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

Upload the policy as a PDF, or as up to 10 photos of its pages, schedule or card. It's remembered on your device only, so next time there's nothing to upload.

**1. Your policy in 30 seconds.** A plain verdict ("Basic cover: several rules can cut what you're paid") with the catches listed, then the dates each waiting period ends for you, who in the family is covered and who pays a co-payment, and do's and don'ts written from your own policy. Below that, all 16 rules, each linked to its section and page. The start date and family members are filled in from the policy schedule automatically.

![Policy summary](docs/2_policy.png)

**2. At the hospital.** Four steps for the moment that matters: tell the insurer (with a tap-to-call helpline), choose a room within your limit, ask for cashless treatment, and collect the right paperwork, with a calendar reminder for the document deadline. One tap sends all of it to family on WhatsApp, or prints it as a one-page card for the admission desk.

![At the hospital](docs/6_hospital.png)

**3. Estimate a hospital bill.** Upload a photo of the hospital's estimate and the amounts fill in by themselves, or start from a typical bill. Pick which family member is the patient. See what the policy pays, what you pay, and which rule takes each rupee. The calculation follows IRDAI's rules on proportionate deduction: it applies only to doctor, surgery, OT and nursing charges, never to medicines, implants, diagnostics or ICU, and not at all in hospitals with flat pricing.

![Estimator](docs/3_estimate.png)

**4. Ask a question.** "Is my mother's cataract surgery covered?" Answers come only from your policy, quote the section they rely on, and agree with the estimator because both use the same extracted rules. English, Hindi or Hinglish.

![Ask](docs/4_ask.png)

**5. Claim rejected?** Pick the reason the insurer gave. See what it means, what to check, what to ask for, and how similar disputes went. Get ready-to-send letters for the insurer's grievance officer, IRDAI's Bima Bharosa portal and the Insurance Ombudsman, plus calendar reminders for the 30-day and one-year Ombudsman deadlines.

![Rejection helper](docs/5_appeal.png)

## How it works

```
PDF or photos ──► LLM: Gemini or Claude (reads policy into a fixed schema, every field with a cited clause)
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
- **Plain code for anything that must be right every time.** The verdict, the tips, the key dates, the family message and the hospital card are all built from the extracted rules by code, not written by the AI, and a rule the policy doesn't state clearly is never used in them.
- **Private by default.** Uploads are never stored on the server. The policy is remembered only in the user's own browser (IndexedDB), and can be forgotten in one tap. Complaint details never leave the browser. The free Gemini tier may use inputs to improve Google's products, so the upload screen asks users to share the policy wording, not personal pages.
- **Works without a key.** With no API key, the app runs in demo mode on a fictional sample policy, so anyone can try every feature.

Stack: Next.js (App Router, TypeScript), Google Gemini API (free tier, PDF input + JSON output) with Anthropic Claude as an alternative provider, Zod, Vitest.

## Quality checks

| Check | Command | Result |
|---|---|---|
| Claim engine (proportionate deduction, ICU, waiting periods, portability, co-pay, caps, deductible, unclear rules) | `npm test` | 16/16 passing |
| Tips and key dates | `npm test` | 6/6 passing |
| AI providers with a fake API (JSON parsing, schema validation, retry, photos, bill reading, model fallback, overload retry) | `npm test` | 16/16 passing |
| Verdict, family message, calendar files, schedule and bill clean-up, upload checks | `npm test` | 20/20 passing |
| API routes with a fake AI (uploads, questions, estimates, errors) | `npm test` | 10/10 passing |
| Every citation in the sample policy is on the cited page of the PDF | `python3 scripts/check_citations.py` | 17/17 |
| Browser run-through of every feature, in demo mode and with a fake AI (upload, remember, ask, read estimate, share, print, reminders, phone layout) | Playwright | 41/41 |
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
- Next: user testing with 15–20 policyholders, a Hindi interface, checking a final bill and settlement letter for wrongful deductions, a verified library of popular policies, and comparing two policies side by side.

## Disclaimer

Claim Cleared explains what a policy says. It is not legal, medical or financial advice, and it is not affiliated with any insurer or IRDAI. The sample policy and insurer are fictional.

## Author

Sai Pranav Bhagavatula, IIT Bombay. MIT licence.

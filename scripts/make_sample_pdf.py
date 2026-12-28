"""Builds public/sample-policy.pdf, the fictional policy used by the demo.

Page breaks are fixed so that the page numbers cited in lib/sample-policy.ts stay correct:
schedule p1, section 3.1-3.5 p2, 3.6-4.3 p3, section 5 p4, section 6 p5, annexures p6.
Run: python3 scripts/make_sample_pdf.py
"""
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle

OUT = Path(__file__).resolve().parent.parent / "public" / "sample-policy.pdf"

ss = getSampleStyleSheet()
H = ParagraphStyle("H", parent=ss["Heading2"], fontSize=12.5, spaceBefore=10, spaceAfter=4)
T = ParagraphStyle("T", parent=ss["Title"], fontSize=17, spaceAfter=4)
B = ParagraphStyle("B", parent=ss["BodyText"], fontSize=9.6, leading=13.2, spaceAfter=5)
S = ParagraphStyle("S", parent=B, fontSize=8.4, textColor=colors.HexColor("#555555"))

def p(text, style=B):
    return Paragraph(text, style)

def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(colors.HexColor("#777777"))
    canvas.drawString(18 * mm, 10 * mm, "Arogya Shield Basic - Policy Wording. FICTIONAL DOCUMENT FOR DEMONSTRATION. Not an insurance product.")
    canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc.page}")
    canvas.restoreState()

story = []

# ---- Page 1: Schedule
story += [
    p("Sample General Insurance Co. (fictional)", S),
    p("Arogya Shield Basic: Policy Wording and Schedule", T),
    p("<b>This is a made-up policy created to demonstrate the Claim Cleared app. The insurer and product do not exist.</b> Its structure follows the standard layout of Indian retail health policies.", S),
    Spacer(1, 6),
    p("Policy Schedule", H),
]
sched = [
    ["Policy number", "ASB-2024-000123"],
    ["Date of first inception", "01/04/2024 (continuous cover since this date)"],
    ["Insured persons (age)", "Self (34), Spouse (32), Father (63)"],
    ["Claims helpline (24x7)", "1800 000 0000 (sample number)"],
    ["Policy type", "Individual / Family Floater indemnity health insurance"],
    ["Sum Insured (per policy year, floater)", "Rs 5,00,000"],
    ["Deductible", "Deductible: Nil"],
    ["Co-payment", "10% for Insured Persons aged 60 years or above (see Section 3.6)"],
    ["Room rent", "Up to 1% of Sum Insured per day (see Section 3.1)"],
    ["Add-ons opted", "None"],
    ["Policy period", "One year, renewable for life"],
]
sched[5][1] = "Sum Insured (per policy year, floater): Rs 5,00,000"
t = Table(sched, colWidths=[62 * mm, 108 * mm])
t.setStyle(TableStyle([
    ("FONT", (0, 0), (-1, -1), "Helvetica", 9.4),
    ("FONT", (0, 0), (0, -1), "Helvetica-Bold", 9.4),
    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#bbbbbb")),
    ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f1ec")),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
]))
story += [t, Spacer(1, 8),
    p("1. Preamble", H),
    p("This Policy is a contract between the Policyholder and the Company. The Company will pay for medical expenses incurred by an Insured Person for Hospitalisation during the Policy Period, subject to the terms, conditions, limits and exclusions of this Policy."),
    p("2. Key definitions", H),
    p("<b>2.1 Hospitalisation</b> means admission in a Hospital for a minimum period of 24 consecutive in-patient care hours, except for Day Care Treatment."),
    p("<b>2.2 Pre-Existing Disease</b> means any condition, ailment, injury or disease that was diagnosed by a physician, or for which medical advice or treatment was recommended or received, within 36 months before the first policy issued by the Company."),
    p("<b>2.3 Associated Medical Expenses</b> means expenses for doctor and surgeon fees, operation theatre, nursing and other hospital services that vary with the room category. They do not include the cost of pharmacy and consumables, implants and medical devices, diagnostics, or ICU charges."),
    p("<b>2.4 Continuous coverage</b> means uninterrupted cover with the Company, including cover ported from another Indian insurer without a break, as allowed under IRDAI portability rules."),
    PageBreak(),
]

# ---- Page 2: Section 3.1 - 3.5
story += [
    p("3. What is covered", H),
    p("<b>3.1 In-patient Hospitalisation.</b> The Company will pay reasonable and customary medical expenses for Hospitalisation, as follows:"),
    p("(a) Room, boarding and nursing expenses up to 1% of the Sum Insured per day."),
    p("(b) Intensive Care Unit expenses up to 2% of the Sum Insured per day."),
    p("(c) Surgeon, anaesthetist, consultant and specialist fees; operation theatre charges; medicines, drugs, blood and oxygen; diagnostic tests; implants and medical devices fitted during surgery."),
    p("<b>3.2 Proportionate deduction.</b> If the Insured Person occupies a room with a rent higher than the eligible limit, Associated Medical Expenses shall be paid in the same proportion as the eligible room rent bears to the actual room rent. Proportionate deduction shall not be applied to pharmacy and consumables, implants, medical devices, diagnostics or ICU charges, and shall not be applied in a Hospital that does not follow differential billing based on room category."),
    p("<b>3.3 Pre-hospitalisation.</b> Medical expenses incurred up to 30 days before the date of admission, if they relate to the same condition for which the Company accepts the Hospitalisation claim."),
    p("<b>3.4 Post-hospitalisation.</b> Medical expenses incurred up to 60 days after the date of discharge, if they relate to the same condition."),
    p("<b>3.5 Sub-limits.</b> Notwithstanding the Sum Insured, the Company's liability for the following treatments is limited as below, inclusive of all associated expenses: Cataract: up to Rs 40,000 per eye. Knee or hip replacement: up to Rs 1,50,000 per joint."),
    p("Example (for illustration only): an Insured Person with a room limit of Rs 5,000 per day stays in a room costing Rs 8,000 per day. The eligible ratio is 5,000 / 8,000 = 62.5%. Surgeon fees of Rs 60,000 are paid at Rs 37,500. Medicines and diagnostics are paid in full.", S),
    PageBreak(),
]

# ---- Page 3: 3.6 - 4.3
story += [
    p("<b>3.6 Co-payment.</b> A co-payment of 10% applies to every admissible claim for an Insured Person aged 60 years or above at the time of admission. The co-payment is applied after all other limits and deductions."),
    p("<b>3.7 Day Care Treatment.</b> Day Care Treatment listed in Annexure I is covered even if hospitalisation is less than 24 hours."),
    p("<b>3.8 Ambulance.</b> Road ambulance charges up to Rs 2,000 per Hospitalisation."),
    p("4. Waiting periods", H),
    p("<b>4.1 Initial waiting period.</b> Expenses for any illness contracted within 30 days from the first policy commencement date are excluded, except claims arising from an Accident. This does not apply on renewal or to ported cover."),
    p("<b>4.2 Pre-Existing Diseases.</b> Expenses related to Pre-Existing Diseases are excluded until the expiry of 36 months of continuous coverage after the date of inception of the first policy with the Company, provided the disease was declared in the proposal form and accepted by the Company."),
    p("<b>4.3 Specified diseases and procedures.</b> The following treatments are covered only after 24 months of continuous coverage, unless they arise from an Accident or a cancer: Cataract; Knee or hip replacement; Hernia; Kidney or gall bladder stones; Piles or fistula; Sinus surgery; Hysterectomy (non-cancer); Varicose veins."),
    p("<b>4.4 Moratorium.</b> After 60 continuous months of coverage, no policy or claim shall be contested on grounds of non-disclosure or misrepresentation, except for established fraud."),
    PageBreak(),
]

# ---- Page 4: Exclusions
excl = [
    "5.1 Outpatient (OPD) treatment, unless listed as Day Care Treatment.",
    "5.2 Cosmetic or plastic surgery, unless required after an Accident, burn or cancer.",
    "5.3 Dental treatment, unless requiring Hospitalisation after an Accident.",
    "5.4 Surgical treatment of obesity, unless the Insured Person is 18 or older, has a BMI of 40 or more, and conservative treatment has failed.",
    "5.5 Spectacles, contact lenses and hearing aids.",
    "5.6 Intentional self-inflicted injury.",
    "5.7 Treatment for alcoholism or drug abuse.",
    "5.8 Expenses for childbirth, including caesarean section, and pregnancy are excluded, except ectopic pregnancy.",
    "5.9 Experimental or unproven treatment.",
    "5.10 Treatment outside India.",
    "5.11 Admission primarily for diagnostics or evaluation without active treatment.",
    "5.12 Items listed in Annexure II (non-medical items such as gloves, masks, PPE kits) are not payable.",
]
story += [p("5. Exclusions", H), p("The Company shall not be liable to make any payment under this Policy for the following:")]
story += [p(x) for x in excl]
story += [PageBreak()]

# ---- Page 5: Claims and grievances
story += [
    p("6. Claims procedure", H),
    p("<b>6.1 Notice.</b> Planned hospitalisation must be notified at least 48 hours before admission and emergency hospitalisation within 24 hours of admission. Claim documents must be submitted within 30 days of discharge. The Company may condone delay for genuine reasons."),
    p("<b>6.2 Cashless.</b> Cashless treatment is available at network hospitals. The Company will decide on a pre-authorisation request within one hour and on the final discharge request within three hours."),
    p("<b>6.3 Documents.</b> Claim form; discharge summary; final itemised bill and receipts; pharmacy bills with prescriptions; investigation reports; KYC documents; cancelled cheque for reimbursement; FIR or medico-legal certificate where applicable."),
    p("<b>6.4 Settlement.</b> The Company shall settle or reject a claim within 15 days of receiving the last necessary document, with written reasons for any rejection or deduction."),
    p("7. Grievance redressal", H),
    p("If you are unhappy with any decision, write to the Grievance Redressal Officer of the Company. If the grievance is not resolved, or you receive no reply within one month, you may register a complaint on the IRDAI Bima Bharosa portal or approach the Insurance Ombudsman for your area under the Insurance Ombudsman Rules, 2017."),
    PageBreak(),
]

# ---- Page 6: Annexures
story += [
    p("Annexure I: Day Care Treatments (extract)", H),
    p("Cataract surgery; chemotherapy; radiotherapy; dialysis; lithotripsy; tonsillectomy; coronary angiography; endoscopic procedures; arthroscopic knee procedures; and other procedures that need less than 24 hours of hospitalisation due to technological advancement."),
    p("Annexure II: Non-medical items not payable (extract)", H),
    p("Gloves; masks; PPE kits; caps and shoe covers; disposable razors; admission kits; baby food; toiletries; attendant charges; registration and documentation charges; television and telephone charges."),
]

OUT.parent.mkdir(parents=True, exist_ok=True)
doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                        title="Arogya Shield Basic (fictional sample policy)", author="Claim Cleared demo")
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print("wrote", OUT)

"""Checks that every quote cited in lib/sample-policy.ts appears on the cited page of
public/sample-policy.pdf. Needs pdftotext (poppler). Run: python3 scripts/check_citations.py"""
import re, subprocess, sys
txt = subprocess.run(["pdftotext", "-layout", "public/sample-policy.pdf", "-"], capture_output=True, text=True, check=True).stdout
pages = txt.split("\f")
src = open("lib/sample-policy.ts").read()
cites = set(re.findall(r'section: "([^"]+)",\s*page: (\d+),\s*quote:\s*"([^"]+)"', src, re.S))
norm = lambda s: re.sub(r"\s+", " ", s)
bad = [(s, p, q) for s, p, q in cites if norm(q) not in norm(pages[int(p) - 1])]
for s, p, q in bad:
    print(f"MISSING  section {s}, page {p}: {q[:80]}")
print(f"{len(cites) - len(bad)}/{len(cites)} citations found on the cited page")
sys.exit(1 if bad else 0)

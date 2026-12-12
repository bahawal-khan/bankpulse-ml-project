"""Builds BankPulse_Knowledge_Base.pdf from kb_content.py.  Run:  python knowledge/build_kb_pdf.py"""
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from xml.sax.saxutils import escape
import kb_content as kb

out = Path(__file__).with_name("BankPulse_Knowledge_Base.pdf")
ss = getSampleStyleSheet()
title = ParagraphStyle("t", parent=ss["Title"], fontSize=22, spaceAfter=6)
sub = ParagraphStyle("s", parent=ss["Normal"], fontSize=10, textColor="#555555", spaceAfter=18)
h1 = ParagraphStyle("h", parent=ss["Heading1"], fontSize=15, spaceBefore=14, spaceAfter=6)
body = ParagraphStyle("b", parent=ss["Normal"], fontSize=10.5, leading=15, spaceAfter=7)
doc = SimpleDocTemplate(str(out), pagesize=A4, leftMargin=2.2*cm, rightMargin=2.2*cm, topMargin=2*cm, bottomMargin=2*cm,
                        title=kb.TITLE, author="BankPulse group")
story = [Paragraph(escape(kb.TITLE), title), Paragraph(escape(kb.SUBTITLE), sub)]
for heading, paras in kb.SECTIONS:
    story.append(Paragraph(escape(heading), h1))
    for p in paras:
        story.append(Paragraph(escape(p), body))
doc.build(story)
print("wrote", out, out.stat().st_size, "bytes")

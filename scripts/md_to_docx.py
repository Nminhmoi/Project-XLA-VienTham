#!/usr/bin/env python3
"""Chuyển bản báo cáo Markdown (docs/BaoCao_DoAn.md) sang .docx.

Không cần pandoc. Hỗ trợ các thành phần dùng trong báo cáo:
tiêu đề 1–3, đoạn văn, in đậm/nghiêng/mã, danh sách, bảng Markdown,
ảnh (kèm chú thích in nghiêng), khối mã, công thức $$...$$.

    python scripts/md_to_docx.py
    python scripts/md_to_docx.py --src docs/BaoCao_DoAn.md --out docs/BaoCao_DoAn.docx
"""

import argparse
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]

GREEK = {
    "rho": "ρ", "mu": "μ", "sigma": "σ", "Delta": "Δ",
    "times": "×", "cdot": "·", "le": "≤", "ge": "≥", "approx": "≈",
}


def latex_to_text(s):
    """Chuyển công thức LaTeX đơn giản sang chữ thường (không cần MathType)."""
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\mathrm\{([^}]*)\}", r"\1", s)
    # \frac{a}{b} -> (a)/(b), lặp để xử lý phân số lồng nhau
    for _ in range(4):
        s = re.sub(r"\\frac\{([^{}]*)\}\{([^{}]*)\}", r"(\1)/(\2)", s)
    s = re.sub(r"\\([A-Za-z]+)", lambda m: GREEK.get(m.group(1), m.group(1)), s)
    s = s.replace("{", "").replace("}", "").replace("\\", "")
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def set_base_style(doc):
    st = doc.styles["Normal"]
    st.font.name = "Times New Roman"
    st.font.size = Pt(13)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    st.paragraph_format.space_after = Pt(6)
    st.paragraph_format.line_spacing = 1.3
    for name, size in (("Heading 1", 18), ("Heading 2", 15), ("Heading 3", 13.5)):
        h = doc.styles[name]
        h.font.name = "Times New Roman"
        h.font.size = Pt(size)
        h.font.bold = True
        h.font.color.rgb = None
        h.element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")


INLINE_RE = re.compile(r"(\*\*.+?\*\*|`.+?`|\*[^*\n]+?\*)")


def add_inline(par, text):
    for part in INLINE_RE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            par.add_run(part[2:-2]).bold = True
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            run = par.add_run(part[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt(11)
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            par.add_run(part[1:-1]).italic = True
        else:
            par.add_run(part)


def split_row(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def is_sep_row(cells):
    return all(re.fullmatch(r":?-{2,}:?", c) for c in cells if c)


def add_table(doc, rows):
    header = split_row(rows[0])
    aligns = []
    body_rows = rows[1:]
    if body_rows and is_sep_row(split_row(body_rows[0])):
        for c in split_row(body_rows[0]):
            if c.startswith(":") and c.endswith(":"):
                aligns.append(WD_ALIGN_PARAGRAPH.CENTER)
            elif c.endswith(":"):
                aligns.append(WD_ALIGN_PARAGRAPH.RIGHT)
            else:
                aligns.append(WD_ALIGN_PARAGRAPH.LEFT)
        body_rows = body_rows[1:]
    aligns += [WD_ALIGN_PARAGRAPH.LEFT] * (len(header) - len(aligns))

    table = doc.add_table(rows=1, cols=len(header))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    # Lặp lại dòng tiêu đề và không tách đôi một dòng khi bảng sang trang
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:tblHeader"))
    for row in table.rows:
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
    for i, text in enumerate(header):
        cell = table.rows[0].cells[i]
        cell.text = ""
        par = cell.paragraphs[0]
        par.alignment = aligns[i]
        add_inline(par, text)
        for run in par.runs:
            run.bold = True
    for line in body_rows:
        cells = split_row(line)
        row = table.add_row()
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        for i in range(len(header)):
            par = row.cells[i].paragraphs[0]
            par.alignment = aligns[i]
            add_inline(par, cells[i] if i < len(cells) else "")
    # Giữ cả bảng trên một trang: mọi dòng (trừ dòng cuối) dính với dòng sau
    for row in table.rows[:-1]:
        for cell in row.cells:
            for par in cell.paragraphs:
                par.paragraph_format.keep_with_next = True
    doc.add_paragraph()


def add_picture(doc, src, caption, md_dir):
    path = (md_dir / src).resolve()
    if not path.exists():
        doc.add_paragraph(f"[Thiếu hình: {src}]")
        return
    par = doc.add_paragraph()
    par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    par.paragraph_format.keep_with_next = True
    par.add_run().add_picture(str(path), width=Cm(15.5))
    if caption:
        cap = doc.add_paragraph()
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = cap.add_run(caption)
        run.italic = True
        run.font.size = Pt(11)


def build(src: Path, out: Path):
    md_dir = src.parent
    lines = src.read_text(encoding="utf-8").splitlines()
    doc = Document()
    set_base_style(doc)

    i = 0
    title_done = False
    # Trang bìa lấy 2 dòng đầu (# ... và ## ...)
    if lines and lines[0].startswith("# "):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(lines[0][2:].strip().upper())
        r.bold = True
        r.font.size = Pt(22)
        i = 1
        if i < len(lines) and lines[i].startswith("## "):
            p2 = doc.add_paragraph()
            p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r2 = p2.add_run(lines[i][3:].strip())
            r2.bold = True
            r2.font.size = Pt(14)
            i += 1
        title_done = True

    meta = []
    while i < len(lines) and (lines[i].startswith("- ") or not lines[i].strip()):
        if lines[i].startswith("- "):
            meta.append(lines[i][2:].strip())
        i += 1
    for m in meta:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        add_inline(p, m)
    if title_done:
        doc.add_page_break()

    pending_caption = ""
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # khối mã
        if stripped.startswith("```"):
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                par = doc.add_paragraph()
                run = par.add_run(lines[i].rstrip())
                run.font.name = "Consolas"
                run.font.size = Pt(9.5)
                par.paragraph_format.space_after = Pt(0)
                par.paragraph_format.line_spacing = 1.0
                i += 1
            i += 1
            doc.add_paragraph()
            continue

        # công thức $$...$$
        if stripped.startswith("$$"):
            formula = stripped
            while not formula.rstrip().endswith("$$") or len(formula.strip()) <= 4:
                i += 1
                formula += " " + lines[i].strip()
            text = latex_to_text(formula.strip().strip("$"))
            text = re.sub(r"\\tag\{([^}]*)\}", r"  (\1)", text)
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(text)
            r.italic = True
            i += 1
            continue

        # bảng
        if stripped.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(lines[i].strip())
                i += 1
            add_table(doc, rows)
            continue

        # ảnh + chú thích (dòng ngay sau ảnh bắt đầu bằng *)
        m = re.match(r"!\[[^\]]*\]\(([^)]+)\)", stripped)
        if m:
            caption = ""
            if i + 1 < len(lines) and lines[i + 1].strip().startswith("*"):
                caption = lines[i + 1].strip().strip("*")
                i += 1
            add_picture(doc, m.group(1), caption, md_dir)
            i += 1
            continue

        if not stripped:
            i += 1
            continue

        if stripped.startswith("### "):
            doc.add_heading(stripped[4:], level=3)
        elif stripped.startswith("## "):
            doc.add_heading(stripped[3:], level=2)
        elif stripped.startswith("# "):
            doc.add_heading(stripped[2:], level=1)
        elif stripped.startswith("> "):
            p = doc.add_paragraph()
            add_inline(p, stripped[2:])
            for r in p.runs:
                r.italic = True
        elif re.match(r"^\d+\.\s", stripped):
            p = doc.add_paragraph(style="List Number")
            add_inline(p, re.sub(r"^\d+\.\s", "", stripped))
        elif stripped.startswith("- "):
            p = doc.add_paragraph(style="List Bullet")
            add_inline(p, stripped[2:])
        elif stripped == "---":
            doc.add_paragraph()
        else:
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            add_inline(p, stripped)
        i += 1

    doc.save(out)
    print(f"Đã ghi {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="docs/BaoCao_DoAn.md")
    ap.add_argument("--out", default="docs/BaoCao_DoAn.docx")
    args = ap.parse_args()
    src = (ROOT / args.src) if not Path(args.src).is_absolute() else Path(args.src)
    out = (ROOT / args.out) if not Path(args.out).is_absolute() else Path(args.out)
    build(src, out)


if __name__ == "__main__":
    main()

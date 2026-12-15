"""Server-side PDF reports built from stored data (fpdf2, core fonts). Text only: no screenshots of data."""
from __future__ import annotations

from datetime import datetime, timezone

from fpdf import FPDF
from fpdf.fonts import FontFace
from sqlalchemy.orm import Session

from . import services as svc
from .models import NotebookEntry, Source

INK = (16, 24, 38)
MUTED = (96, 110, 130)
ACCENT = (22, 139, 255)
RULE = (214, 222, 232)
HEAD = FontFace(emphasis="BOLD", color=INK, fill_color=(236, 241, 248))

# Core PDF fonts only cover Latin-1; map the symbols AERION uses instead of shipping a font file.
_MAP = str.maketrans({"ṁ": "mdot", "\u0307": "", "Δ": "delta-", "—": "-", "–": "-", "→": "->", "≈": "~", "≤": "<=", "≥": ">=", "×": "x",
                      "‘": "'", "’": "'", "“": '"', "”": '"', "…": "...", "₀": "0", "η": "eta", "√": "sqrt",
                      "⁻": "-", "¹": "1", "•": "-", "−": "-"})


def t(s: object) -> str:
    return str(s).translate(_MAP).encode("latin-1", "replace").decode("latin-1")


class Report(FPDF):
    def __init__(self, title: str, kind: str, landscape: bool = False):
        super().__init__(orientation="L" if landscape else "P", format="A4")
        self.doc_title, self.kind = title, kind
        self.stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        self.set_margins(16, 16, 16)
        self.set_auto_page_break(True, 18)
        self.set_title(t(title))
        self.set_creator("AERION")
        self.add_page()
        self.set_font("Helvetica", "B", 8)
        self.set_text_color(*ACCENT)
        self.cell(0, 5, t(f"AERION  /  {kind}"), new_x="LMARGIN", new_y="NEXT")
        self.set_font("Helvetica", "B", 18)
        self.set_text_color(*INK)
        self.multi_cell(0, 8, t(title), new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(*ACCENT)
        self.set_line_width(0.6)
        self.line(self.l_margin, self.get_y() + 1, self.l_margin + 24, self.get_y() + 1)
        self.ln(4)

    def footer(self):
        self.set_y(-12)
        self.set_font("Helvetica", "", 7)
        self.set_text_color(*MUTED)
        self.cell(0, 4, t(f"Generated {self.stamp} from the AERION database. Educational use; not for flight planning or "
                          f"hardware decisions."), align="L")
        self.cell(0, 4, f"{self.page_no()}/{{nb}}", align="R")

    def h2(self, text: str):
        if self.get_y() > self.h - 40:
            self.add_page()
        self.ln(3)
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(*INK)
        self.cell(0, 6, t(text), new_x="LMARGIN", new_y="NEXT")
        self.ln(1)

    def para(self, text: str, size: float = 9, color=INK, style: str = ""):
        self.set_font("Helvetica", style, size)
        self.set_text_color(*color)
        self.multi_cell(0, size * 0.5, t(text), new_x="LMARGIN", new_y="NEXT")
        self.ln(1)

    def bullets(self, items: list[str], size: float = 9):
        for it in items:
            self.para(f"- {it}", size)

    def meta(self, pairs: list[tuple[str, str]]):
        self.set_font("Helvetica", "", 9)
        for k, v in pairs:
            self.set_text_color(*MUTED)
            self.cell(38, 5, t(k))
            self.set_text_color(*INK)
            self.multi_cell(0, 5, t(v), new_x="LMARGIN", new_y="NEXT")

    def grid(self, header: list[str], rows: list[list[str]], widths: tuple[float, ...] | None = None, size: float = 8):
        self.set_font("Helvetica", "", size)
        self.set_text_color(*INK)
        self.set_draw_color(*RULE)
        self.set_line_width(0.2)
        with self.table(col_widths=widths, headings_style=HEAD, line_height=size * 0.5 + 0.6, text_align="LEFT",
                        borders_layout="HORIZONTAL_LINES", padding=1.2) as tb:
            for r in [header, *rows]:
                row = tb.row()
                for c in r:
                    row.cell(t(c))
        self.ln(2)

    def bytes(self) -> bytes:
        return bytes(self.output())


def _unit(u: str | None) -> str:
    return "" if u in (None, "", "—", "-", "1") else f" {u}"


def _value(v: dict) -> str:
    return f"{v['bound'] or ''}{svc.fmt(v['value'])}{_unit(v['unit'])}"


def _sources(pdf: Report, rows: list[dict]):
    pdf.h2("Sources")
    for s in rows:
        date = f", published {s['publication_date']}" if s.get("publication_date") else ""
        pdf.para(f"[{s['id']}] {s['title']}. {s['organization']} ({s['source_type']}{date}). {s['url']} "
                 f"Accessed {s['access_date']}.", 8)


def system_pdf(session: Session, slug: str) -> bytes:
    d = svc.system_detail(session, slug, record_view=False)
    if d is None:
        raise LookupError(f"Unknown system: {slug}")
    pdf = Report(d["name"], "System profile")
    first = str(d["first_operational"]) if d["first_operational"] else "not recorded"
    pdf.meta([("Manufacturer", d["manufacturer"]), ("Country", d["country"] or "not recorded"),
              ("Family", f"{d['family_label']} / {d['category_label']}"), ("Engine type", d["engine_type"]),
              ("Status", d["status_label"]), ("First operational", first),
              ("Propellants", d["propellants"] or "not applicable"), ("Record origin", d["origin"]),
              ("Last verified", d["last_verified"] or "not recorded")])
    if d["description"]:
        pdf.h2("Description")
        pdf.para(d["description"])
    pdf.h2("Specifications")
    pdf.para("Each value keeps its unit, condition, value kind (published, measured, reported, calculated, estimated), "
             "confidence grade and source.", 8, MUTED)
    pdf.grid(["Parameter", "Condition", "Value", "Original", "Kind", "Grade", "Source"],
             [[s["label"] + (f" ({s['operating_point']})" if s["operating_point"] else ""), s["condition_label"],
               _value(s), f"{svc.fmt(s['original_value'])}{_unit(s['original_unit'])}" if s["original_value"] is not None else "",
               s["kind"], s["confidence"], s["source_id"] or "none"] for s in d["specs"]],
             (34, 26, 26, 26, 18, 12, 40))
    if d["derived"]:
        pdf.h2("Calculated by AERION")
        pdf.grid(["Quantity", "Value", "Formula", "Assumptions"],
                 [[x["label"], f"{svc.fmt(x['value'])}{_unit(x['unit'])}", x["formula"], "; ".join(x["assumptions"])]
                  for x in d["derived"]], (48, 26, 40, 64))
    pdf.h2("Missing data")
    pdf.para(", ".join(m["label"] for m in d["missing"]) or "None of the core parameters for this family are missing.")
    if d["discrepancies"]:
        pdf.h2("Discrepancies between sources")
        pdf.bullets([f"{x['label']} ({x['condition_label'].lower()}{', ' + x['operating_point'] if x['operating_point'] else ''}): "
                     f"sources differ by {x['spread_pct']}%. Both values are kept above." for x in d["discrepancies"]])
    if d["limitations"]:
        pdf.h2("Limitations")
        pdf.para(d["limitations"])
    _sources(pdf, d["sources"])
    pdf.h2("Confidence method")
    pdf.bullets([f"{k}: {v}" for k, v in d["confidence_rules"].items()], 8)
    return pdf.bytes()


def comparison_pdf(session: Session, slugs: list[str]) -> bytes:
    c = svc.compare(session, slugs)
    names = {s["slug"]: s["name"] for s in c["systems"]}
    pdf = Report(" vs ".join(names.values()), "Comparison report", landscape=len(names) > 3)
    pdf.para("No winner is named. Values are compared only within one row (same parameter and condition); weigh "
             "confidence grades and value kinds before drawing conclusions.", 9, MUTED)
    pdf.h2("Systems")
    pdf.grid(["System", "Manufacturer", "Family", "Status", "First operational"],
             [[s["name"], s["manufacturer"], s["category_label"], s["status_label"], str(s["first_operational"] or "")]
              for s in c["systems"]])
    pdf.h2("Specifications")
    rows = []
    for r in c["rows"]:
        rows.append([r["label"], r["condition_label"]] + [
            "; ".join(f"{_value(v)} ({v['kind']}, {v['confidence']})" for v in r["cells"][slug]) or "not available"
            for slug in names])
    usable = pdf.epw - 60
    pdf.grid(["Parameter", "Condition", *names.values()], rows, (34, 26, *[usable / len(names)] * len(names)), 7.5)
    derived = [[names[slug], x["label"], f"{svc.fmt(x['value'])}{_unit(x['unit'])}", x["formula"]]
               for slug, ds in c["derived"].items() for x in ds]
    if derived:
        pdf.h2("Calculated by AERION")
        pdf.grid(["System", "Quantity", "Value", "Formula"], derived)
    if c["notes"]:
        pdf.h2("Assumptions and limitations")
        pdf.bullets(c["notes"])
    pdf.h2("Missing data")
    pdf.bullets([f"{g['name']}: {', '.join(g['missing']) or 'none of the core parameters'}" for g in c["gaps"]])
    ids = sorted({v["source_id"] for r in c["rows"] for vals in r["cells"].values() for v in vals if v["source_id"]})
    _sources(pdf, [svc.source_dict(session.get(Source, i)) for i in ids])
    return pdf.bytes()


def notebook_pdf(e: NotebookEntry) -> bytes:
    pdf = Report(e.title, "Engineering Notebook")
    meta = [("Updated", svc.iso(e.updated_at)[:16].replace("T", " ") + " UTC")]
    if e.tags:
        meta.append(("Tags", ", ".join(e.tags)))
    if e.systems:
        meta.append(("Records", ", ".join(e.systems)))
    if e.papers:
        meta.append(("Papers", ", ".join(e.papers)))
    if e.attachment:
        meta.append(("Attached", f"{e.attachment['kind']}: {e.attachment.get('label') or e.attachment['ref'][:60]}"))
    pdf.meta(meta)
    pdf.ln(2)
    for line in (e.body or "").splitlines():
        s = line.rstrip()
        if s.startswith("#"):
            pdf.h2(s.lstrip("#").strip())
        elif s.startswith(("- ", "* ")):
            pdf.para(f"- {s[2:]}")
        elif s:
            pdf.para(s.replace("**", "").replace("`", ""))
        else:
            pdf.ln(2)
    return pdf.bytes()

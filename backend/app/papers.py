"""Research papers recorded from their NASA Technical Reports Server catalogue pages.

Every field below was read from the catalogue page on the date in `verified`; nothing is inferred.
Authors are listed as the catalogue gives them. Topics and systems are AERION's own tagging."""
from __future__ import annotations

from sqlalchemy.orm import Session

from .models import Paper

VERIFIED = "2026-12-15"
NTRS = "https://ntrs.nasa.gov/citations/"

PAPERS = [
    dict(id="ntrs-20140016766", title="End-of-Test Performance and Wear Characterization of NASA's Evolutionary Xenon Thruster (NEXT) Long-Duration Test",
         authors=["Rohit Shastry", "Daniel A. Herman", "George C. Soulas", "Michael J. Patterson"], year=2014,
         venue="AIAA/ASME/SAE/ASEE Joint Propulsion Conference, Cleveland, OH, 28-30 July 2014", doc_type="Conference paper",
         report_number="GRC-E-DAA-TN16314", topics=["ion"], systems=["next-c"]),
    dict(id="ntrs-20050175679", title="Overview With Results and Lessons Learned of the X-43A Mach 10 Flight",
         authors=["Laurie A. Marshall", "Catherine Bahm", "Griffin P. Corpening", "Robert Sherrill"], year=2005,
         venue="AIAA/CIRA 13th International Space Planes and Hypersonic Systems and Technologies Conference, Capua, Italy, May 2005",
         doc_type="Preprint", report_number=None, topics=["scramjet"], systems=["x-43a"]),
    dict(id="ntrs-20120015333", title="Mechanical and Combustion Performance of Multi-Walled Carbon Nanotubes as an Additive to Paraffin-Based Solid Fuels for Hybrid Rockets",
         authors=["Daniel B. Larson", "Eric Boyer", "Trevor Wachs", "Kenneth K. Kuo", "Joseph H. Koo", "George Story"], year=2012,
         venue="9th International Symposium on Special Topics in Chemical Propulsion, Quebec City, Canada, July 2012", doc_type="Conference paper",
         report_number="M11-1187", topics=["hybrid_rocket"], systems=[]),
    dict(id="ntrs-20020046693", title="Space Shuttle Main Engine: Thirty Years of Innovation",
         authors=["F. H. Jue", "George Hopson"], year=2002,
         venue="6th Propulsion for Space Transportation Symposium, Versailles, France, May 2002", doc_type="Preprint",
         report_number=None, topics=["liquid_rocket"], systems=["rs-25"]),
    dict(id="ntrs-20150008246", title="RL10 Engine Ability to Transition from Atlas to Shuttle/Centaur Program",
         authors=["Joseph F. Baumeister"], year=2015,
         venue="AIAA/ASME/SAE/ASEE Joint Propulsion Conference, Cleveland, OH, July 2014 (published as NASA TM, April 2015)",
         doc_type="Technical memorandum", report_number=None, topics=["liquid_rocket"], systems=["rl10b-2"]),
    dict(id="ntrs-19940019157", title="Performance evaluation of the Russian SPT-100 thruster at NASA LeRC",
         authors=["John M. Sankovic", "John A. Hamley", "Thomas W. Haag"], year=1994,
         venue="IEPC Conference, Seattle, WA, September 1993", doc_type="Conference paper", report_number=None,
         topics=["hall"], systems=["spt-100"]),
    dict(id="ntrs-20100027316", title="Rocketdyne - F-1 Saturn V First Stage Engine",
         authors=["Robert Biggs"], year=2009, venue="Remembering the Giants: Apollo Rocket Propulsion Development",
         doc_type="Conference paper", report_number=None, topics=["liquid_rocket"], systems=["f-1"]),
    dict(id="ntrs-19930088026", title="Design of Combustor for Long-range Ram-jet Engine and Performance of Rectangular Analog",
         authors=["Warren D. Rayle", "Richard G. Koch"], year=1954, venue="NACA Research Memorandum", doc_type="Report",
         report_number="NACA-RM-E53K13", topics=["ramjet"], systems=[]),
]


def ensure_papers(session: Session) -> int:
    """Insert curated papers that are missing; never overwrite a stored row. Returns how many were added."""
    have = {p for (p,) in session.query(Paper.id).all()}
    added = 0
    for p in PAPERS:
        if p["id"] in have:
            continue
        session.add(Paper(**p, url=NTRS + p["id"].removeprefix("ntrs-"), verified=VERIFIED, origin="seed"))
        added += 1
    session.commit()
    return added

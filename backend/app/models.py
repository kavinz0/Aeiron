from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


class Source(Base):
    __tablename__ = "sources"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    title: Mapped[str] = mapped_column(String(300))
    organization: Mapped[str] = mapped_column(String(160))
    url: Mapped[str] = mapped_column(String(500))
    source_type: Mapped[str] = mapped_column(String(30))  # agency|manufacturer|regulator|university|encyclopedia|press
    publication_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    access_date: Mapped[str] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    origin: Mapped[str] = mapped_column(String(10), default="seed")  # seed|user


class System(Base):
    __tablename__ = "systems"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160), index=True)
    manufacturer: Mapped[str | None] = mapped_column(String(160), nullable=True)
    country: Mapped[str | None] = mapped_column(String(80), nullable=True)
    family: Mapped[str] = mapped_column(String(30))  # chemical_rocket|electric|air_breathing
    category: Mapped[str] = mapped_column(String(30), index=True)
    engine_type: Mapped[str | None] = mapped_column(String(160), nullable=True)
    application: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="flight_proven")
    first_operational: Mapped[str | None] = mapped_column(String(20), nullable=True)
    first_operational_note: Mapped[str | None] = mapped_column(String(160), nullable=True)
    first_operational_source: Mapped[str | None] = mapped_column(ForeignKey("sources.id"), nullable=True)
    propellants: Mapped[str | None] = mapped_column(String(120), nullable=True)
    cycle: Mapped[str | None] = mapped_column(String(120), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    limitations: Mapped[str | None] = mapped_column(Text, nullable=True)
    origin: Mapped[str] = mapped_column(String(10), default="seed")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    last_verified: Mapped[str | None] = mapped_column(String(20), nullable=True)
    specs: Mapped[list["Spec"]] = relationship(back_populates="system", cascade="all, delete-orphan",
                                               order_by="Spec.id")


class Spec(Base):
    __tablename__ = "specs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    system_id: Mapped[int] = mapped_column(ForeignKey("systems.id", ondelete="CASCADE"), index=True)
    parameter: Mapped[str] = mapped_column(String(40), index=True)
    value: Mapped[float] = mapped_column(Float)  # SI
    unit: Mapped[str] = mapped_column(String(20))  # SI unit
    original_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    original_unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    condition: Mapped[str] = mapped_column(String(30), default="unspecified")  # condition class
    condition_note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    operating_point: Mapped[str | None] = mapped_column(String(40), nullable=True)
    kind: Mapped[str] = mapped_column(String(20))  # published|reported|measured|calculated|estimated|simulated
    bound: Mapped[str | None] = mapped_column(String(4), nullable=True)  # "<=", ">=", "~"
    uncertainty: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id"), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)  # source itself flags doubt
    system: Mapped[System] = relationship(back_populates="specs")
    source: Mapped[Source | None] = relationship()


class SavedComparison(Base):
    __tablename__ = "comparisons"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    slugs: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Activity(Base):
    __tablename__ = "activity"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    action: Mapped[str] = mapped_column(String(20))  # viewed|compared|imported|seeded
    subject: Mapped[str] = mapped_column(String(200))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class SeedMeta(Base):
    __tablename__ = "seed_meta"
    __table_args__ = (UniqueConstraint("key"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(40))
    value: Mapped[str] = mapped_column(String(200))


class Favorite(Base):
    __tablename__ = "favorites"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    system_id: Mapped[int] = mapped_column(ForeignKey("systems.id", ondelete="CASCADE"), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Paper(Base):
    """A research paper or report, recorded from its catalogue page. Never generated."""
    __tablename__ = "papers"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    title: Mapped[str] = mapped_column(String(400))
    authors: Mapped[list] = mapped_column(JSON)
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    venue: Mapped[str | None] = mapped_column(String(300), nullable=True)
    doc_type: Mapped[str] = mapped_column(String(40))
    url: Mapped[str] = mapped_column(String(500))
    report_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    topics: Mapped[list] = mapped_column(JSON)  # category keys
    systems: Mapped[list] = mapped_column(JSON)  # system slugs it concerns
    verified: Mapped[str] = mapped_column(String(20))  # date the catalogue page was checked
    origin: Mapped[str] = mapped_column(String(10), default="seed")


class PaperNote(Base):
    __tablename__ = "paper_notes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    paper_id: Mapped[str] = mapped_column(ForeignKey("papers.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Collection(Base):
    __tablename__ = "collections"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    paper_ids: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class NotebookEntry(Base):
    """A user's engineering note: markdown text plus links to records, papers and a saved scenario, mission or comparison."""
    __tablename__ = "notebook_entries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[list] = mapped_column(JSON, default=list)
    systems: Mapped[list] = mapped_column(JSON, default=list)  # system slugs
    papers: Mapped[list] = mapped_column(JSON, default=list)  # paper ids
    attachment: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # {kind, ref, label}
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

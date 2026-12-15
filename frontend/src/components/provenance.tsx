"use client";
import type { Grade, Kind } from "@/lib/types";
import { cx } from "./ui";

// The signature detail: every value carries a mark for how it is known.
export const KIND_LABEL: Record<Kind, string> = {
  published: "Published by the developer, operator or regulator",
  measured: "Measured in a documented test",
  reported: "Reported by a secondary source",
  calculated: "Calculated by AERION from stored values",
  estimated: "Estimated or approximate",
  simulated: "Output of a model or simulation",
};

export function KindMark({ kind, size = 9, className }: { kind: Kind; size?: number; className?: string }) {
  const s = size, h = s / 2, sw = 1.4;
  const shape = {
    published: <rect x={1} y={1} width={s - 2} height={s - 2} fill="currentColor" />,
    measured: <circle cx={h} cy={h} r={h - 1} fill="currentColor" />,
    reported: <rect x={1.2} y={1.2} width={s - 2.4} height={s - 2.4} fill="none" stroke="currentColor" strokeWidth={sw} />,
    calculated: <path d={`M${h} 0.8 L${s - 0.8} ${h} L${h} ${s - 0.8} L0.8 ${h}Z`} fill="none" stroke="currentColor" strokeWidth={sw} />,
    estimated: <path d={`M${h} 1 L${s - 0.8} ${s - 1} L0.8 ${s - 1}Z`} fill="none" stroke="currentColor" strokeWidth={sw} />,
    simulated: <circle cx={h} cy={h} r={h - 1.2} fill="none" stroke="currentColor" strokeWidth={sw} strokeDasharray="1.6 1.4" />,
  }[kind];
  const color = kind === "calculated" ? "text-cyan" : kind === "estimated" || kind === "simulated" ? "text-amber" : "text-text-2";
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} role="img" aria-label={KIND_LABEL[kind]} className={cx("inline-block shrink-0", color, className)}>
      <title>{KIND_LABEL[kind]}</title>
      {shape}
    </svg>
  );
}

export const GRADE_TEXT: Record<Grade, string> = {
  A: "Primary source, condition stated", B: "Primary source with a caveat, or university reference",
  C: "Secondary compilation", D: "Estimated, simulated or flagged by its own source",
};

export function GradeBadge({ grade }: { grade: Grade | null }) {
  if (!grade) return <span className="text-text-3">–</span>;
  return (
    <span
      title={`Confidence ${grade}: ${GRADE_TEXT[grade]}`}
      className={cx(
        "num inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border px-1 text-[11px]",
        grade === "A" && "border-line-strong text-text",
        grade === "B" && "border-line-strong text-text-2",
        grade === "C" && "border-line text-text-3",
        grade === "D" && "border-amber/40 text-amber",
      )}
    >{grade}<span className="sr-only">: {GRADE_TEXT[grade]}</span></span>
  );
}

export function KindLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-text-2">
      {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5"><KindMark kind={k} /><span className="capitalize">{k}</span></li>
      ))}
    </ul>
  );
}

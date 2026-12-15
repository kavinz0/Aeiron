"use client";
import Link from "next/link";
import type { SystemSummary } from "@/lib/types";
import { GradeBadge } from "./provenance";
import { Dot, FAMILY_COLOR } from "./ui";
import { Value } from "./value";

export function SpecsInline({ s }: { s: SystemSummary }) {
  const h = s.headline;
  const items = [h.thrust && ["Thrust", h.thrust], h.isp && ["Isp", h.isp], h.power && !h.thrust && ["Power", h.power]].filter(Boolean) as [string, NonNullable<typeof h.thrust>][];
  if (!items.length) return <span className="text-[12px] text-text-3">No performance values published</span>;
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
      {items.map(([k, v]) => <span key={k} className="flex items-baseline gap-1.5"><span className="text-text-3">{k}</span><Value v={v} /></span>)}
    </span>
  );
}

export function SystemRow({ s, meta }: { s: SystemSummary; meta?: React.ReactNode }) {
  return (
    <li>
      <Link href={`/database/${s.slug}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 rounded-[var(--radius-control)] px-3 py-2.5 transition-colors hover:bg-surface-2 sm:grid-cols-[minmax(160px,1.1fr)_minmax(0,1.6fr)_auto]">
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium text-text">{s.name}</span>
          <span className="flex items-center gap-1.5 truncate text-[12px] text-text-3"><Dot color={FAMILY_COLOR[s.family]} /><span className="truncate">{s.category_label}{s.manufacturer && `, ${s.manufacturer}`}</span></span>
        </span>
        <span className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:row-start-1"><SpecsInline s={s} /></span>
        <span className="col-start-2 row-start-1 flex items-center gap-3 text-[12px] text-text-3 sm:col-start-3">
          {meta}<GradeBadge grade={s.confidence.overall} />
        </span>
      </Link>
    </li>
  );
}

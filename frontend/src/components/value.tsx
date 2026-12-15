"use client";
import { useCallback } from "react";
import { useSettings } from "@/lib/settings";
import type { Headline, Spec } from "@/lib/types";
import { autoUnit, convert, formatNumber, QUANTITY_OF_SI } from "@/lib/units";
import { KindMark } from "./provenance";
import { cx } from "./ui";

export function useDisplay() {
  const { settings } = useSettings();
  const units = settings.units;
  return useCallback((si: number, siUnit: string) => {
    const q = QUANTITY_OF_SI[siUnit];
    const pref = q ? units[q] : undefined;
    const unit = !pref || pref === "auto" ? autoUnit(si, siUnit) : pref;
    if (siUnit === "-") return { value: si, unit: "", text: formatNumber(si) };
    const v = convert(si, siUnit, unit);
    return { value: v, unit, text: formatNumber(v) };
  }, [units]);
}

export function Value({ v, className, mark = true, unitClass }: {
  v: Pick<Spec, "value" | "unit" | "kind" | "bound"> | Headline; className?: string; mark?: boolean; unitClass?: string;
}) {
  const d = useDisplay()(v.value, v.unit);
  const bound = v.bound === "<=" ? "≤ " : v.bound === ">=" ? "≥ " : v.bound === "~" ? "≈ " : "";
  return (
    <span className={cx("inline-flex items-baseline gap-1.5 whitespace-nowrap", className)}>
      {mark && <KindMark kind={v.kind} className="relative -top-px self-center" />}
      <span className="num text-text">{bound}{d.text}</span>
      {d.unit && <span className={cx("num text-text-3", unitClass)}>{d.unit}</span>}
    </span>
  );
}

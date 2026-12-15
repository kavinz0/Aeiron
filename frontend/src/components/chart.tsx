"use client";
import { useEffect, useRef, useState } from "react";
import { cx } from "./ui";

type PlotlyT = typeof import("plotly.js-basic-dist-min").default;
let plotlyPromise: Promise<PlotlyT> | null = null;
const loadPlotly = () => (plotlyPromise ??= import("plotly.js-basic-dist-min").then((m) => m.default));

export const AXIS = {
  gridcolor: "rgba(196,212,232,0.07)", zerolinecolor: "rgba(196,212,232,0.12)", linecolor: "rgba(196,212,232,0.15)",
  tickfont: { family: "Geist Mono, ui-monospace, monospace", size: 11, color: "#7f90a6" },
  title: { font: { size: 12, color: "#a4b3c7" }, standoff: 8 }, automargin: true, exponentformat: "SI" as const,
};

export function baseLayout(extra: Record<string, unknown> = {}) {
  return {
    paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
    font: { family: "Geist, ui-sans-serif, system-ui, sans-serif", color: "#a4b3c7", size: 12 },
    margin: { l: 56, r: 16, t: 12, b: 48 },
    hoverlabel: { bgcolor: "#101f32", bordercolor: "rgba(164,179,199,0.22)", font: { color: "#f2f6fc", size: 12, family: "Geist, ui-sans-serif, sans-serif" }, align: "left" },
    legend: { orientation: "h", x: 0, y: 1.02, yanchor: "bottom", font: { size: 12, color: "#a4b3c7" }, bgcolor: "rgba(0,0,0,0)" },
    dragmode: "zoom", hovermode: "closest",
    modebar: { bgcolor: "rgba(0,0,0,0)", color: "#7f90a6", activecolor: "#f2f6fc" },
    ...extra,
  };
}

export function Chart({ data, layout, height = 380, label, className, filename = "aerion-chart" }: {
  data: unknown[]; layout: Record<string, unknown>; height?: number; label: string; className?: string; filename?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    loadPlotly().then((P) => {
      if (!alive || !el.current) return;
      return P.react(el.current, data, { ...layout, height, autosize: true }, {
        responsive: true, displaylogo: false, scrollZoom: false,
        modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
        toImageButtonOptions: { format: "png", filename, scale: 2 },
      }).then(() => alive && setReady(true));
    }).catch(() => alive && setError("The chart library failed to load. Check your connection and reload."));
    return () => { alive = false; };
  }, [data, layout, height, filename]);
  useEffect(() => () => { const node = el.current; if (node) loadPlotly().then((P) => P.purge(node)); }, []);
  if (error) return <p role="alert" className="text-[13px] text-danger">{error}</p>;
  return (
    <div className={cx("relative", className)} style={{ minHeight: height }}>
      {!ready && <div className="skeleton absolute inset-0" aria-hidden />}
      {/* Plotly adds its own classes to the plot node, so React must never re-render its className */}
      <div role="img" aria-label={label} className={cx("w-full transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}>
        <div ref={el} className="w-full" />
      </div>
    </div>
  );
}

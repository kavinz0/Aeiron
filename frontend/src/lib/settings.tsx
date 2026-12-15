"use client";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CHOICES, type Quantity } from "./units";

export interface Settings {
  units: Record<Quantity, string | "auto">;
  motion: "system" | "reduce" | "full";
  quality: "high" | "balanced" | "low" | "static";
  contrast: "standard" | "high";
  landing: string;
  chartScale: "log" | "linear";
  showOriginal: boolean;
  railExpanded: boolean;
}
export const DEFAULTS: Settings = {
  units: { force: "auto", mass: "kg", power: "auto", pressure: "MPa" },
  motion: "system", quality: "high", contrast: "standard", landing: "/", chartScale: "log", showOriginal: true,
  railExpanded: true,
};
const KEY = "aerion.settings.v1";

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const s = JSON.parse(raw);
    const units = { ...DEFAULTS.units, ...s.units };
    for (const q of Object.keys(units) as Quantity[]) if (units[q] !== "auto" && !CHOICES[q].includes(units[q])) units[q] = DEFAULTS.units[q];
    return { ...DEFAULTS, ...s, units };
  } catch { return DEFAULTS; }
}

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => void; reducedMotion: boolean } | null>(null);

function useSystemReducedMotion() {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia("(prefers-reduced-motion: reduce)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
  useEffect(() => setSettings(read()), []);
  const sys = useSystemReducedMotion();
  const reducedMotion = settings.motion === "reduce" || (settings.motion === "system" && sys);
  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion ? "reduce" : "full";
    document.documentElement.dataset.contrast = settings.contrast;
  }, [reducedMotion, settings.contrast]);
  const value = useMemo(() => ({
    settings, reducedMotion,
    update: (p: Partial<Settings>) => setSettings((s) => {
      const next = { ...s, ...p };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    }),
  }), [settings, reducedMotion]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSettings outside SettingsProvider");
  return c;
}

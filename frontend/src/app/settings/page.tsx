"use client";
import { NAV } from "@/components/shell";
import { Button, cx, inputBase, PageHeader, Segmented } from "@/components/ui";
import { DEFAULTS, type Settings, useSettings } from "@/lib/settings";
import { CHOICES, type Quantity } from "@/lib/units";

function Row({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 border-b border-line py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center">
      <div><p className="text-[13px] text-text">{title}</p>{help && <p className="mt-0.5 max-w-[52ch] text-[12px] text-text-3">{help}</p>}</div>
      <div className="flex flex-wrap md:justify-end">{children}</div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`g-${title}`} className="rounded-[var(--radius-panel)] border border-line bg-surface px-4">
      <h2 id={`g-${title}`} className="border-b border-line py-3 text-[13px] font-medium text-text">{title}</h2>
      {children}
    </section>
  );
}

const Q_LABEL: Record<Quantity, string> = { force: "Force and thrust", mass: "Mass", power: "Power", pressure: "Pressure" };

export default function SettingsPage() {
  const { settings: s, update, reducedMotion } = useSettings();
  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => update({ [k]: v } as Partial<Settings>);
  return (
    <div className="mx-auto max-w-[880px] space-y-6">
      <PageHeader title="Settings" lede="Stored in this browser only. Data is always kept in SI units; these choices change how it is shown."
        actions={<Button variant="ghost" onClick={() => update(DEFAULTS)}>Reset to defaults</Button>} />

      <Group title="Units">
        {(Object.keys(CHOICES) as Quantity[]).map((q) => (
          <Row key={q} title={Q_LABEL[q]} help={q === "force" ? "Automatic picks mN for thrusters and kN or MN for rockets, so every figure stays readable." : q === "power" ? "Automatic switches between W, kW and MW." : undefined}>
            <Segmented label={Q_LABEL[q]} value={s.units[q]} onChange={(v) => update({ units: { ...s.units, [q]: v } })}
              options={[...(q === "force" || q === "power" ? [{ value: "auto", label: "Auto" }] : []), ...CHOICES[q].map((u) => ({ value: u, label: u }))]} />
          </Row>
        ))}
        <Row title="Show values as published" help="Adds a column with the figure and unit exactly as the source printed them.">
          <Segmented label="Show values as published" value={s.showOriginal ? "on" : "off"} onChange={(v) => update({ showOriginal: v === "on" })} options={[{ value: "on", label: "Show" }, { value: "off", label: "Hide" }]} />
        </Row>
      </Group>

      <Group title="Charts">
        <Row title="Default axis scale" help="Logarithmic suits thrust, which spans eight orders of magnitude across families. Each chart can still be switched.">
          <Segmented label="Default axis scale" value={s.chartScale} onChange={set("chartScale")} options={[{ value: "log", label: "Logarithmic" }, { value: "linear", label: "Linear" }]} />
        </Row>
      </Group>

      <Group title="Motion and 3D">
        <Row title="Motion" help={`Follow system is currently ${reducedMotion ? "reducing" : "allowing"} motion.`}>
          <Segmented label="Motion" value={s.motion} onChange={set("motion")} options={[{ value: "system", label: "Follow system" }, { value: "reduce", label: "Reduce" }, { value: "full", label: "Full" }]} />
        </Row>
        <Row title="3D quality" help="Lower settings drop shadows, reflections and pixel density. Static shows the component list instead of a live model, which also saves battery.">
          <Segmented label="3D quality" value={s.quality} onChange={set("quality")} options={[{ value: "high", label: "High" }, { value: "balanced", label: "Balanced" }, { value: "low", label: "Low" }, { value: "static", label: "Static" }]} />
        </Row>
      </Group>

      <Group title="Display">
        <Row title="Theme" help="Aerion ships one dark theme tuned for long reading sessions. High contrast raises text and border contrast.">
          <Segmented label="Contrast" value={s.contrast} onChange={set("contrast")} options={[{ value: "standard", label: "Standard" }, { value: "high", label: "High contrast" }]} />
        </Row>
        <Row title="Start page" help="Where Aerion opens in a new session.">
          <label className="sr-only" htmlFor="landing">Start page</label>
          <select id="landing" value={s.landing} onChange={(e) => update({ landing: e.target.value })} className={cx(inputBase, "w-full md:w-60")}>
            {NAV.filter((n) => n.href !== "/settings").map((n) => <option key={n.href} value={n.href}>{n.label}</option>)}
          </select>
        </Row>
        <Row title="Navigation rail" help="Collapsed shows icons only.">
          <Segmented label="Navigation rail" value={s.railExpanded ? "wide" : "narrow"} onChange={(v) => update({ railExpanded: v === "wide" })} options={[{ value: "wide", label: "Expanded" }, { value: "narrow", label: "Collapsed" }]} />
        </Row>
      </Group>
    </div>
  );
}

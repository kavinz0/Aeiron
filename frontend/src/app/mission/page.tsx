import type { Metadata } from "next";
import { MissionLab } from "@/components/mission-lab";
import { PageHeader } from "@/components/ui";
import AsteroidBeltPlanet from "@/components/ui/asteroid-belt-planet";

export const metadata: Metadata = { title: "Mission Design Lab" };

// Illustration only: the lab itself models two-body Earth orbits.
const PLANET = { ink: "#c9d4e3", background: "#050a14", center: [0.64, 0.52] as [number, number], size: 1.1, rocks: 3600, exposure: 0.92 };

export default function Page() {
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Mission Design Lab" lede="Size a single-stage mission step by step: Δv from orbital mechanics, propellant from the rocket equation, burn time from thrust. Every number shows how it was computed. Educational, not for flight planning." />
      <AsteroidBeltPlanet height="clamp(180px, 24vw, 320px)" params={PLANET} shatter={false}
        className="mb-6 rounded-[var(--radius-panel)] border border-line" aria-label="Illustration of a cratered planet with an orbiting belt of rocks" />
      <MissionLab />
    </div>
  );
}

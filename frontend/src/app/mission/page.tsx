import type { Metadata } from "next";
import { MissionLab } from "@/components/mission-lab";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mission Design Lab" };

export default function Page() {
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Mission Design Lab" lede="Size a single-stage mission step by step: Δv from orbital mechanics, propellant from the rocket equation, burn time from thrust. Every number shows how it was computed. Educational, not for flight planning." />
      <MissionLab />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mission Design Lab" };

export default function Page() {
  return (
    <>
      <PageHeader title="Mission Design Lab" lede="Plan a mission step by step. Pick a mission type, set payload and destination, compare propulsion options, and compute Δv, propellant mass and burn time with stated assumptions." />
      <Empty title="Not built yet" action={<Link href="/analysis#calculator" className="text-[13px] text-accent-ink hover:underline">Use the calculator in Performance Analysis meanwhile</Link>}>
        This section is scheduled for phase 6 of the current build plan. Nothing here is simulated or filled with sample data.
      </Empty>
    </>
  );
}

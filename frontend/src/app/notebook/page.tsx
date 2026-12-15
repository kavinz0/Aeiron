import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Engineering Notebook" };

export default function Page() {
  return (
    <>
      <PageHeader title="Engineering Notebook" lede="Keep notes, calculations, comparisons and mission results together in projects that persist between sessions." />
      <Empty title="Not built yet" action={<Link href="/analysis#calculator" className="text-[13px] text-accent-ink hover:underline">Use the calculator in Performance Analysis meanwhile</Link>}>
        This section is scheduled for phase 8 of the current build plan. Nothing here is simulated or filled with sample data.
      </Empty>
    </>
  );
}

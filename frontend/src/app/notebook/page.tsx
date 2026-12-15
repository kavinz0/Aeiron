import type { Metadata } from "next";
import { Suspense } from "react";
import { Notebook } from "@/components/notebook";
import { LoadingBlock, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Engineering Notebook" };

export default function Page() {
  return (
    <>
      <PageHeader title="Engineering Notebook" lede="Your notes, with links to records, papers and the scenarios, mission plans and comparisons they came from. Stored in the AERION database." />
      <Suspense fallback={<LoadingBlock rows={6} label="Loading notebook" />}><Notebook /></Suspense>
    </>
  );
}

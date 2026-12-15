"use client";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef } from "react";
import { useSettings } from "@/lib/settings";
import type { ModelDef } from "@/three/catalog";
import { cx } from "./ui";

export const Viewer = dynamic(() => import("@/three/Viewer"), {
  ssr: false,
  loading: () => (
    <div role="status" className="grid h-full min-h-[320px] place-items-center bg-bg">
      <div className="flex flex-col items-center gap-3 text-[12px] text-text-3">
        <div className="relative h-px w-40 overflow-hidden bg-line"><div className="skeleton absolute inset-0" /></div>
        Preparing 3D view
      </div>
    </div>
  ),
});

/** Same information as the 3D markers, for keyboard, screen readers and WebGL-less devices. */
export function ComponentList({ def, selected, onSelect }: { def: ModelDef; selected: string | null; onSelect: (id: string | null) => void }) {
  return (
    <ol className="flex flex-col gap-0.5" aria-label={`${def.name} components, ${def.flowNote.toLowerCase()}`}>
      {def.components.map((c, i) => (
        <li key={c.id}>
          <button
            onClick={() => onSelect(selected === c.id ? null : c.id)} aria-pressed={selected === c.id}
            className={cx(
              "flex h-9 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-control)] px-2.5 text-left text-[13px] transition-colors",
              selected === c.id ? "bg-accent-soft text-text shadow-[inset_0_0_0_1px_rgb(76_141_255/0.35)]" : "text-text-2 hover:bg-surface-2 hover:text-text",
            )}
          >
            <span className="num grid size-5 place-items-center rounded-full border border-line-strong text-[10px] text-text-3">{i + 1}</span>
            {c.name}
          </button>
        </li>
      ))}
    </ol>
  );
}

export function ComponentPanel({ def, id, onClose, names, brief }: { def: ModelDef; id: string | null; onClose?: () => void; names?: Record<string, string>; brief?: boolean }) {
  const c = def.components.find((x) => x.id === id);
  const ref = useRef<HTMLDivElement>(null);
  const { reducedMotion } = useSettings();
  useGSAP(() => {
    if (!c || reducedMotion) return;
    gsap.fromTo(ref.current!.children, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.28, stagger: 0.04, ease: "power2.out" });
  }, { dependencies: [id, reducedMotion], scope: ref });
  if (!c) {
    return (
      <div className="text-[13px] text-text-2">
        <p className="text-text">{def.name}</p>
        {!brief && <p className="mt-2 max-w-[60ch]">{def.summary}</p>}
        <p className="mt-3 text-[12px] text-text-3">Select a numbered marker or a component to inspect it. {def.flowNote}.</p>
      </div>
    );
  }
  const n = def.components.indexOf(c) + 1;
  return (
    <div ref={ref} className="flex flex-col gap-3 text-[13px]" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[16px] font-medium text-text"><span className="num mr-2 text-text-3">{n}</span>{c.name}</h3>
        {onClose && <button onClick={onClose} className="cursor-pointer text-[12px] text-text-3 hover:text-text">Close</button>}
      </div>
      <div><p className="text-[12px] text-text-3">What it does</p><p className="mt-0.5 text-text-2">{c.role}</p></div>
      <div><p className="text-[12px] text-text-3">Engineering principle</p><p className="mt-0.5 text-text-2">{c.principle}</p></div>
      {!brief && c.watch && <div><p className="text-[12px] text-text-3">In the data</p><p className="mt-0.5 text-text-2">{c.watch}</p></div>}
      {!brief && <div>
        <p className="text-[12px] text-text-3">Sourced records</p>
        <p className="mt-1 flex flex-wrap gap-1.5">
          {def.related.map((s) => (
            <Link key={s} href={`/database/${s}`} className="rounded-[5px] border border-line px-2 py-0.5 text-[12px] text-text-2 transition-colors hover:border-line-strong hover:text-text">{names?.[s] ?? s}</Link>
          ))}
        </p>
      </div>}
    </div>
  );
}

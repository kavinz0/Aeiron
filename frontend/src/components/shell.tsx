"use client";
import { BookOpen, ChartScatter, Columns3, Database, Gauge, Menu, PanelLeftClose, PanelLeftOpen, Rotate3d, Search, Settings, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSettings } from "@/lib/settings";
import { cx } from "./ui";

export const NAV = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/explorer", label: "Propulsion Explorer", icon: Rotate3d },
  { href: "/database", label: "Engine Database", icon: Database },
  { href: "/compare", label: "Compare Systems", icon: Columns3 },
  { href: "/analysis", label: "Performance Analysis", icon: TrendingUp },
  { href: "/library", label: "Research Library", icon: BookOpen },
  { href: "/intelligence", label: "Data Intelligence", icon: ChartScatter },
  { href: "/settings", label: "Settings", icon: Settings },
];

function active(path: string, href: string) { return href === "/" ? path === "/" : path === href || path.startsWith(href + "/"); }

export function Mark({ size = 20 }: { size?: number }) {
  // A bell-nozzle contour: the shape every rocket engine in the dataset ends in.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <path d="M9 3h6M10 3v4c0 2-1 3-2.5 5S4 17 4 21M14 3v4c0 2 1 3 2.5 5S20 17 20 21" />
      <path d="M4 21h16" strokeOpacity={0.45} />
    </svg>
  );
}

function NavList({ expanded, onNavigate }: { expanded: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <ul className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const on = active(path, href);
        return (
          <li key={href}>
            <Link
              href={href} onClick={onNavigate} aria-current={on ? "page" : undefined}
              title={expanded ? undefined : label}
              className={cx(
                "group flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-2.5 text-[13px] transition-colors duration-150",
                on ? "bg-surface-2 text-text shadow-[inset_0_0_0_1px_var(--line)]" : "text-text-2 hover:bg-surface hover:text-text",
              )}
            >
              <Icon size={17} strokeWidth={1.5} aria-hidden className={on ? "text-accent-ink" : "text-text-3 group-hover:text-text-2"} />
              <span className={cx("truncate", !expanded && "sr-only")}>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.focus(); }
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form role="search" className="relative w-full max-w-[360px]"
      onSubmit={(e) => { e.preventDefault(); router.push(`/database${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`); ref.current?.blur(); }}>
      <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-3" />
      <input
        ref={ref} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search propulsion systems"
        placeholder="Search systems, makers, propellants"
        className="h-8 w-full rounded-[var(--radius-control)] border border-line bg-surface pr-12 pl-9 text-[13px] text-text placeholder:text-text-3 transition-colors hover:border-line-strong focus:border-accent focus:outline-none"
      />
      <kbd className="num pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-line-strong px-1.5 text-[10px] text-text-3 sm:block">⌘K</kbd>
    </form>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { settings, update } = useSettings();
  const expanded = settings.railExpanded;
  const [drawer, setDrawer] = useState(false);
  const path = usePathname();
  const current = NAV.find((n) => active(path, n.href));
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-surface-3 focus:px-3 focus:py-2">Skip to content</a>
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-rail transition-[width] duration-200 ease-[var(--ease-out)] lg:flex",
          expanded ? "w-[232px]" : "w-[60px]",
        )}
      >
        <div className="flex h-14 items-center gap-2.5 px-4 text-text">
          <Mark />
          <span className={cx("text-[15px] font-medium tracking-[0.02em]", !expanded && "sr-only")}>Aerion</span>
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5 pt-2"><NavList expanded={expanded} /></nav>
        <div className="border-t border-line p-2.5">
          <button
            onClick={() => update({ railExpanded: !expanded })}
            className="flex h-9 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-control)] px-2.5 text-[12px] text-text-3 transition-colors hover:bg-surface hover:text-text"
            aria-label={expanded ? "Collapse navigation" : "Expand navigation"}
          >
            {expanded ? <PanelLeftClose size={17} strokeWidth={1.5} aria-hidden /> : <PanelLeftOpen size={17} strokeWidth={1.5} aria-hidden />}
            {expanded && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[264px] flex-col border-r border-line bg-rail">
            <div className="flex h-14 items-center justify-between px-4">
              <span className="flex items-center gap-2.5"><Mark /><span className="text-[15px] font-medium">Aerion</span></span>
              <button aria-label="Close navigation" className="grid size-9 cursor-pointer place-items-center rounded-md text-text-2 hover:bg-surface" onClick={() => setDrawer(false)}><X size={18} /></button>
            </div>
            <nav aria-label="Primary" className="px-2.5"><NavList expanded onNavigate={() => setDrawer(false)} /></nav>
          </div>
        </div>
      )}

      <div className={cx("transition-[padding] duration-200 ease-[var(--ease-out)]", expanded ? "lg:pl-[232px]" : "lg:pl-[60px]")}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-md sm:px-6">
          <button aria-label="Open navigation" className="grid size-9 cursor-pointer place-items-center rounded-md text-text-2 hover:bg-surface lg:hidden" onClick={() => setDrawer(true)}><Menu size={18} /></button>
          <p className="hidden min-w-0 truncate text-[13px] text-text-2 sm:block">
            <span className="text-text-3">Aerion</span><span className="mx-2 text-text-3">/</span><span className="text-text">{current?.label}</span>
          </p>
          <div className="ml-auto flex w-full justify-end sm:w-auto"><GlobalSearch /></div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

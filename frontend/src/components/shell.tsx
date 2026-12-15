"use client";
import { Bell, ChevronDown, Menu, PanelLeftClose, PanelLeftOpen, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { CommandPalette } from "./command-palette";
import { NAV, QUICK_ACTIONS, isActive as active } from "./nav";
import { cx } from "./ui";

export { NAV };

export function Mark({ size = 20 }: { size?: number }) {
  // A bell-nozzle contour: the shape every rocket engine in the dataset ends in.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <path d="M9 3h6M10 3v4c0 2-1 3-2.5 5S4 17 4 21M14 3v4c0 2 1 3 2.5 5S20 17 20 21" />
      <path d="M4 21h16" strokeOpacity={0.45} />
    </svg>
  );
}

function NavList({ expanded, onNavigate, items = NAV }: { expanded: boolean; onNavigate?: () => void; items?: typeof NAV }) {
  const path = usePathname();
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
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

const MAIN_NAV = NAV.filter((n) => n.href !== "/settings");
const SETTINGS_NAV = NAV.filter((n) => n.href === "/settings");

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);
  return { open, setOpen, ref };
}

const iconBtn = "relative grid size-9 cursor-pointer place-items-center rounded-[var(--radius-control)] text-text-2 transition-colors hover:bg-surface hover:text-text aria-expanded:bg-surface aria-expanded:text-text";
const menuPanel = "absolute right-0 top-[calc(100%+6px)] z-40 rounded-[12px] border border-line-strong bg-surface p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.35)]";
const menuItem = "flex h-9 w-full items-center rounded-lg px-3 text-[13px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text";

function QuickActions() {
  const { open, setOpen, ref } = usePopover();
  return (
    <div ref={ref} className="relative">
      <button aria-label="Quick actions" aria-haspopup="menu" aria-expanded={open} className={iconBtn} onClick={() => setOpen(!open)}><Plus size={17} strokeWidth={1.5} /></button>
      {open && (
        <div role="menu" className={cx(menuPanel, "w-56")}>
          {QUICK_ACTIONS.map((a) => <Link key={a.label} role="menuitem" href={a.href} className={menuItem} onClick={() => setOpen(false)}>{a.label}</Link>)}
        </div>
      )}
    </div>
  );
}

type Note = { id: number; action: string; subject: string; at: string };
const SEEN_KEY = "aerion.notificationsSeen";
const NOTE_LABEL: Record<string, string> = { imported: "Data imported", compared: "Comparison run", seeded: "Reference data refreshed", saved: "Saved", annotated: "Paper annotated", noted: "Notebook entry added" };

function Notifications() {
  const { open, setOpen, ref } = usePopover();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState(false);
  const [seen, setSeen] = useState(() => (typeof window === "undefined" ? 0 : Number(localStorage.getItem(SEEN_KEY) ?? 0)));
  useEffect(() => {
    api<Note[]>("/api/notifications?limit=12").then(setNotes).catch(() => setError(true));
  }, []);
  const unread = notes?.filter((n) => n.id > seen).length ?? 0;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && notes?.length) { localStorage.setItem(SEEN_KEY, String(notes[0].id)); setSeen(notes[0].id); }
  };
  return (
    <div ref={ref} className="relative">
      <button aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} aria-haspopup="dialog" aria-expanded={open} className={iconBtn} onClick={toggle}>
        <Bell size={17} strokeWidth={1.5} />
        {unread > 0 && <span aria-hidden className="absolute top-2 right-2 size-1.5 rounded-full bg-accent" />}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className={cx(menuPanel, "w-[min(340px,calc(100vw-24px))] p-0")}>
          <p className="border-b border-line px-4 py-3 text-[13px] font-medium text-text">Workspace activity</p>
          <ul className="max-h-80 overflow-y-auto p-1.5">
            {error && <li className="px-3 py-4 text-[13px] text-text-3">Couldn&apos;t load activity. Check the API connection.</li>}
            {notes?.length === 0 && <li className="px-3 py-4 text-[13px] text-text-3">No activity yet. Imports and saved comparisons show up here.</li>}
            {notes?.map((n) => (
              <li key={n.id} className="rounded-lg px-3 py-2">
                <p className="text-[13px] text-text">{NOTE_LABEL[n.action] ?? n.action}</p>
                <p className="truncate text-[12px] text-text-2">{n.subject.replaceAll(",", ", ")}</p>
                <p className="num text-[11px] text-text-3">{new Date(n.at).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function WorkspaceMenu() {
  const { open, setOpen, ref } = usePopover();
  return (
    <div ref={ref} className="relative">
      <button aria-label="Workspace menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] pr-2 pl-1 text-text-2 transition-colors hover:bg-surface hover:text-text aria-expanded:bg-surface">
        <span aria-hidden className="grid size-7 place-items-center rounded-md bg-surface-3 text-[11px] font-medium text-text">AE</span>
        <ChevronDown size={14} aria-hidden className="hidden sm:block" />
      </button>
      {open && (
        <div role="menu" className={cx(menuPanel, "w-60")}>
          <p className="px-3 pt-2 pb-1 text-[13px] text-text">Local workspace</p>
          <p className="px-3 pb-2 text-[12px] text-text-3">No sign-in. Saved work lives in this deployment&apos;s database.</p>
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" href="/settings" className={menuItem} onClick={() => setOpen(false)}>Settings</Link>
          <a role="menuitem" href="/api/export?format=csv" className={menuItem}>Export dataset (CSV)</a>
          <a role="menuitem" href="/api/export?format=json" className={menuItem}>Export dataset (JSON)</a>
        </div>
      )}
    </div>
  );
}

function prettify(seg: string) {
  return decodeURIComponent(seg).replace(/-/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
}

// Pages can name their last crumb (e.g. a system's real name) with setCrumb(label).
export function setCrumb(label: string) {
  window.dispatchEvent(new CustomEvent("aerion:crumb", { detail: { path: location.pathname, label } }));
}

function Breadcrumbs() {
  const path = usePathname();
  const [named, setNamed] = useState<{ path: string; label: string } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setNamed((e as CustomEvent<{ path: string; label: string }>).detail);
    window.addEventListener("aerion:crumb", on);
    return () => window.removeEventListener("aerion:crumb", on);
  }, []);
  const current = NAV.find((n) => active(path, n.href));
  const rest = current && current.href !== "/" ? path.slice(current.href.length).split("/").filter(Boolean) : [];
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 sm:block">
      <ol className="flex min-w-0 items-center text-[13px] text-text-3">
        <li><Link href="/" className="hover:text-text">Aerion</Link></li>
        {current && current.href !== "/" && (
          <li className="flex min-w-0 items-center"><span aria-hidden className="mx-2">/</span>
            {rest.length ? <Link href={current.href} className="truncate hover:text-text">{current.label}</Link> : <span aria-current="page" className="truncate text-text">{current.label}</span>}
          </li>
        )}
        {rest.map((seg, i) => (
          <li key={i} className="flex min-w-0 items-center"><span aria-hidden className="mx-2">/</span><span aria-current="page" className="truncate text-text">{i === rest.length - 1 && named?.path === path ? named.label : prettify(seg)}</span></li>
        ))}
        {current?.href === "/" && <li className="flex items-center"><span aria-hidden className="mx-2">/</span><span aria-current="page" className="text-text">Overview</span></li>}
      </ol>
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { settings, update } = useSettings();
  const expanded = settings.railExpanded;
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement)?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((o) => !o); }
      else if (e.key === "/" && !typing) { e.preventDefault(); setPalette(true); }
    };
    const open = () => setPalette(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("aerion:open-palette", open);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("aerion:open-palette", open); };
  }, []);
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
          expanded ? "w-[248px]" : "w-[64px]",
        )}
      >
        <div className="flex h-14 items-center gap-2.5 px-4 text-text">
          <Mark />
          <span className={cx("text-[15px] font-medium tracking-[0.02em]", !expanded && "sr-only")}>Aerion</span>
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5 pt-2"><NavList expanded={expanded} items={MAIN_NAV} /></nav>
        <div className="flex flex-col gap-0.5 border-t border-line p-2.5">
          <NavList expanded={expanded} items={SETTINGS_NAV} />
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
            <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5"><NavList expanded onNavigate={() => setDrawer(false)} /></nav>
          </div>
        </div>
      )}

      <div className={cx("transition-[padding] duration-200 ease-[var(--ease-out)]", expanded ? "lg:pl-[248px]" : "lg:pl-[64px]")}>
        <header className="sticky top-0 z-20 flex h-[52px] items-center gap-3 border-b border-line bg-rail px-4 sm:px-6">
          <button aria-label="Open navigation" className="grid size-9 cursor-pointer place-items-center rounded-md text-text-2 hover:bg-surface lg:hidden" onClick={() => setDrawer(true)}><Menu size={18} /></button>
          <Breadcrumbs />
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setPalette(true)} aria-label="Search (Command K)"
              className="flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-[13px] text-text-3 transition-colors hover:border-line-strong hover:text-text-2 md:w-72">
              <Search size={15} aria-hidden /><span className="hidden md:inline">Search systems and pages</span>
              <kbd className="num ml-auto hidden rounded border border-line-strong px-1.5 text-[10px] md:block">⌘K</kbd>
            </button>
            <QuickActions />
            <Notifications />
            <WorkspaceMenu />
          </div>
        </header>
        <CommandPalette open={palette} onClose={() => setPalette(false)} />
        <main id="main" className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

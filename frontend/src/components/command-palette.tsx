"use client";
import { ArrowRight, Clock, CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { SystemSummary } from "@/lib/types";
import { NAV, QUICK_ACTIONS } from "./nav";
import { cx } from "./ui";

type Kind = "page" | "action" | "system" | "paper" | "note";
type Item = { id: string; kind: Kind; label: string; hint?: string; href: string };
const FILTERS: { k: Kind | "all"; label: string }[] = [
  { k: "all", label: "All" }, { k: "system", label: "Systems" }, { k: "paper", label: "Papers" }, { k: "note", label: "Notebook" }, { k: "page", label: "Pages" }, { k: "action", label: "Actions" },
];
const RECENT_KEY = "aerion.recentSearches";

function readRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); } catch { return []; }
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Mounting the body per open resets query, cursor and recent searches without effects.
  return open ? <Palette onClose={onClose} /> : null;
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [found, setFound] = useState<{ term: string; items: Item[] } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [recent] = useState(readRecent);
  const term = q.trim();
  const systems = term.length >= 2 && found?.term === term ? found.items : [];
  const loading = term.length >= 2 && found?.term !== term;

  // Debounced system search against the real database.
  useEffect(() => {
    if (term.length < 2) return;
    const t = setTimeout(() => {
      const enc = encodeURIComponent(term);
      Promise.all([
        api<{ items: SystemSummary[] }>(`/api/systems?q=${enc}`).then((r) => r.items.slice(0, 8).map((s): Item => ({
          id: `s:${s.slug}`, kind: "system", label: s.name, hint: [s.manufacturer, s.category_label].filter(Boolean).join(" · "), href: `/database/${s.slug}`,
        }))).catch(() => []),
        api<{ items: { id: string; title: string; year: number | null }[] }>(`/api/papers?q=${enc}`).then((r) => r.items.slice(0, 5).map((p): Item => ({
          id: `r:${p.id}`, kind: "paper", label: p.title, hint: p.year ? String(p.year) : undefined, href: `/library?pq=${encodeURIComponent(p.title)}#papers`,
        }))).catch(() => []),
        api<{ items: { id: number; title: string; tags: string[] }[] }>(`/api/notebook?q=${enc}`).then((r) => r.items.slice(0, 5).map((e): Item => ({
          id: `n:${e.id}`, kind: "note", label: e.title, hint: e.tags.join(", ") || undefined, href: `/notebook?e=${e.id}`,
        }))).catch(() => []),
      ]).then((groups) => setFound({ term, items: groups.flat() }));
    }, 160);
    return () => clearTimeout(t);
  }, [term]);

  const items = (() => {
    const term = q.trim().toLowerCase();
    const match = (s: string) => !term || s.toLowerCase().includes(term);
    const pages: Item[] = NAV.filter((n) => match(n.label)).map((n) => ({ id: `p:${n.href}`, kind: "page", label: n.label, href: n.href }));
    const actions: Item[] = QUICK_ACTIONS.filter((a) => match(a.label)).map((a) => ({ id: `a:${a.label}`, kind: "action", label: a.label, href: a.href }));
    const all = [...systems, ...pages, ...actions];
    return filter === "all" ? all : all.filter((i) => i.kind === filter);
  })();

  const go = (item: Item) => {
    const term = q.trim();
    if (term.length >= 2) {
      const next = [term, ...readRecent().filter((r) => r !== term)].slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    }
    onClose();
    setQ("");
    router.push(item.href);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (items[cursor]) go(items[cursor]);
      else if (q.trim()) go({ id: "db", kind: "page", label: "", href: `/database?q=${encodeURIComponent(q.trim())}` });
    }
  };

  const kindLabel: Record<Kind, string> = { system: "System", paper: "Paper", note: "Note", page: "Page", action: "Action" };

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Search Aerion" onKeyDown={onKey}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative mx-auto mt-[10vh] w-[min(640px,calc(100vw-24px))] overflow-hidden rounded-[14px] border border-line-strong bg-surface shadow-[0_8px_24px_rgba(0,0,0,.35)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} aria-hidden className="text-text-3" />
          <input
            value={q} onChange={(e) => { setQ(e.target.value); setCursor(0); }} autoFocus
            role="combobox" aria-expanded aria-controls="palette-list" aria-activedescendant={items[cursor] ? `opt-${cursor}` : undefined}
            aria-label="Search systems, papers, notes and pages" placeholder="Search systems, papers, notes and pages"
            className="h-12 w-full bg-transparent text-[14px] text-text placeholder:text-text-3 focus:outline-none focus-visible:outline-none"
          />
          <kbd className="num rounded border border-line-strong px-1.5 text-[10px] text-text-3">Esc</kbd>
        </div>
        <div className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2" role="tablist" aria-label="Filter results">
          {FILTERS.map((f) => (
            <button key={f.k} role="tab" aria-selected={filter === f.k} onClick={() => { setFilter(f.k); setCursor(0); }}
              className={cx("h-7 cursor-pointer rounded-md px-2.5 text-[12px] transition-colors", filter === f.k ? "bg-surface-3 text-text" : "text-text-2 hover:bg-surface-2")}>
              {f.label}
            </button>
          ))}
        </div>
        {!q && recent.length > 0 && (
          <div className="border-b border-line px-3 py-2">
            <p className="px-1 pb-1 text-[11px] text-text-3">Recent searches</p>
            <div className="flex flex-wrap gap-1">
              {recent.map((r) => (
                <button key={r} onClick={() => { setQ(r); setCursor(0); }} className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-surface-2 px-2 text-[12px] text-text-2 hover:text-text">
                  <Clock size={12} aria-hidden />{r}
                </button>
              ))}
            </div>
          </div>
        )}
        <ul id="palette-list" role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
          {items.map((it, i) => (
            <li key={it.id} id={`opt-${i}`} role="option" aria-selected={i === cursor}>
              <button onMouseMove={() => setCursor(i)} onClick={() => go(it)}
                className={cx("flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-[13px]", i === cursor ? "bg-surface-2 text-text" : "text-text-2")}>
                <span className="w-14 shrink-0 text-[11px] text-text-3">{kindLabel[it.kind]}</span>
                <span className="min-w-0 truncate">{it.label}{it.hint && <span className="ml-2 text-text-3">{it.hint}</span>}</span>
                {i === cursor ? <CornerDownLeft size={13} aria-hidden className="ml-auto shrink-0 text-text-3" /> : <ArrowRight size={13} aria-hidden className="ml-auto shrink-0 opacity-0" />}
              </button>
            </li>
          ))}
          {items.length === 0 && (
            <li className="px-3 py-6 text-center text-[13px] text-text-3">
              {loading ? "Searching the database" : q.trim() ? "No matches. Press Enter to search the full database." : "Type to search"}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

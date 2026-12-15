"use client";
import { AlertTriangle, RotateCw } from "lucide-react";
import type { ApiError } from "@/lib/api";

export function cx(...c: (string | false | null | undefined)[]) { return c.filter(Boolean).join(" "); }

export function PageHeader({ title, lede, actions }: { title: string; lede?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-6">
      <div className="max-w-[68ch]">
        <h1 className="font-display text-[32px] leading-[1.1] tracking-[-0.01em] text-text">{title}</h1>
        {lede && <p className="mt-2 text-[15px] text-text-2">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, aside, children, className, pad = true, id }: {
  title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean; id?: string;
}) {
  return (
    <section id={id} className={cx("rounded-[var(--radius-panel)] border border-line bg-surface", className)}>
      {(title || aside) && (
        <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line px-4 py-2">
          {title && <h2 className="text-[13px] font-medium text-text">{title}</h2>}
          {aside && <div className="flex items-center gap-2 text-[12px] text-text-3">{aside}</div>}
        </div>
      )}
      <div className={pad ? "p-4" : undefined}>{children}</div>
    </section>
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "ghost"; size?: "sm" | "md" };
export function Button({ variant = "quiet", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] font-medium whitespace-nowrap",
        "transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98]",
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
        size === "sm" ? "h-8 px-3 text-[12px]" : "h-9 px-3.5 text-[13px]",
        variant === "primary" && "bg-accent text-white hover:bg-[#2b97ff]",
        variant === "quiet" && "border border-line-strong bg-surface-2 text-text hover:border-text-3/50 hover:bg-surface-3",
        variant === "ghost" && "text-text-2 hover:bg-surface-2 hover:text-text",
        className,
      )}
    />
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, size = "md" }: {
  value: T; options: { value: T; label: React.ReactNode; disabled?: boolean }[]; onChange: (v: T) => void; label: string; size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[var(--radius-control)] border border-line bg-bg p-0.5">
      {options.map((o) => (
        <button
          key={o.value} role="radio" aria-checked={value === o.value} disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            "cursor-pointer rounded-[4px] px-2.5 font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40",
            size === "sm" ? "h-6 text-[11px]" : "h-7 text-[12px]",
            value === o.value ? "bg-surface-3 text-text shadow-[inset_0_0_0_1px_var(--line-strong)]" : "text-text-3 hover:text-text",
          )}
        >{o.label}</button>
      ))}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) { return <div aria-hidden className={cx("skeleton", className)} />; }

export function LoadingBlock({ rows = 4, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={cx("h-4", i % 3 === 2 ? "w-2/3" : "w-full")} />)}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError | Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-[var(--radius-control)] border border-danger/30 bg-danger/5 p-4 text-[13px]">
      <AlertTriangle aria-hidden size={16} className="mt-0.5 shrink-0 text-danger" />
      <div className="flex-1">
        <p className="text-text">{error.message}</p>
        {onRetry && <Button size="sm" variant="ghost" className="mt-2 -ml-3" onClick={onRetry}><RotateCw size={14} aria-hidden />Try again</Button>}
      </div>
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-[var(--radius-panel)] border border-dashed border-line-strong p-6">
      <p className="text-[14px] font-medium text-text">{title}</p>
      {children && <div className="max-w-[60ch] text-[13px] text-text-2">{children}</div>}
      {action}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12px] text-text-2">
      <span>{label}</span>
      {children}
      {hint && <span className="text-[11px] text-text-3">{hint}</span>}
    </label>
  );
}

export const inputBase =
  "h-9 rounded-[var(--radius-control)] border border-line-strong bg-bg px-3 text-[13px] text-text placeholder:text-text-3 transition-colors hover:border-text-3/50 focus:border-accent focus:outline-none";
export const inputCls = `${inputBase} w-full`;

export function Dot({ color }: { color: string }) {
  return <span aria-hidden className="inline-block size-2 shrink-0 rounded-full" style={{ background: color }} />;
}

export const FAMILY_COLOR: Record<string, string> = {
  chemical_rocket: "var(--fam-rocket)", electric: "var(--fam-electric)", air_breathing: "var(--fam-air)",
};
export const FAMILY_HEX: Record<string, string> = { chemical_rocket: "#168bff", electric: "#00d5ff", air_breathing: "#a4b3c7" };

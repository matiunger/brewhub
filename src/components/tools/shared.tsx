import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function ToolHeader({ title, icon: Icon }: { title: string; icon: LucideIcon }) {
  return (
    <div className="mb-6 space-y-2">
      <Link href="/tools" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Tools
      </Link>
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Icon className="h-6 w-6 text-amber-600" />
        {title}
      </h1>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-lg bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-md px-2 py-2 text-sm font-medium transition-colors",
            value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function QuickButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md border px-3 py-1.5 text-sm transition-colors",
        active
          ? "border-amber-600 bg-amber-600 text-white"
          : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-300"
      )}
    >
      {children}
    </button>
  );
}

export function ResultCard({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: string;
  unit: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-gradient-to-br from-amber-600 to-amber-700 p-6 text-center text-white">
      <div className="text-sm opacity-90">{label}</div>
      <div className="text-5xl font-bold tabular-nums">{value}</div>
      <div className="opacity-90">{unit}</div>
      {children && <div className="mt-3 border-t border-white/30 pt-3">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold">{label}</div>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Parses a NumberInput string; returns null for empty/invalid. */
export function num(s: string): number | null {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

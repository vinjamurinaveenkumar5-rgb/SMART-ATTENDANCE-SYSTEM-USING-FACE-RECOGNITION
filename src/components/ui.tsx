import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 pl-10 md:pl-0 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card rounded-2xl p-5 shadow-xl shadow-black/20 ${className}`}>
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent = "indigo",
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: "indigo" | "emerald" | "rose" | "amber";
  icon?: string;
}) {
  const accents: Record<string, string> = {
    indigo: "from-indigo-500/20 to-indigo-500/0 text-indigo-300",
    emerald: "from-emerald-500/20 to-emerald-500/0 text-emerald-300",
    rose: "from-rose-500/20 to-rose-500/0 text-rose-300",
    amber: "from-amber-500/20 to-amber-500/0 text-amber-300",
  };
  return (
    <div className="card relative overflow-hidden rounded-2xl p-5">
      <div
        className={`absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${accents[accent]} opacity-70`}
      />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {label}
          </p>
          {icon && <span className="text-lg">{icon}</span>}
        </div>
        <p className="mt-3 text-3xl font-semibold tracking-tight text-white">{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const present = status === "present";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        present
          ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30"
          : "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${present ? "bg-emerald-400" : "bg-rose-400"}`}
      />
      {present ? "Present" : "Absent"}
    </span>
  );
}

export function Avatar({
  name,
  src,
  size = 36,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="rounded-full object-cover ring-1 ring-slate-700"
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="flex items-center justify-center rounded-full bg-slate-700/70 text-xs font-semibold text-slate-200 ring-1 ring-slate-600"
    >
      {initials || "?"}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-400" />
      {label}
    </span>
  );
}

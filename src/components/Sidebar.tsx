"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { DbStatus } from "./DbStatus";

const links = [
  { href: "/", label: "Dashboard", icon: "📊" },
  { href: "/live", label: "Live Recognition", icon: "🎥" },
  { href: "/dataset", label: "Upload Dataset", icon: "📁" },
  { href: "/students", label: "Students", icon: "🧑‍🎓" },
  { href: "/reports", label: "Reports", icon: "🗂️" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed left-3 top-3 z-50 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm md:hidden"
        aria-label="Toggle navigation"
      >
        ☰
      </button>
      <aside
        className={`${
          open ? "translate-x-0" : "-translate-x-full"
        } fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-slate-800/80 bg-slate-950/90 p-5 backdrop-blur transition-transform md:static md:translate-x-0`}
      >
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-400 text-xl shadow-lg shadow-indigo-500/20">
            🧠
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight">Smart Attendance</p>
            <p className="text-xs text-slate-400">Face Recognition System</p>
          </div>
        </div>

        <nav className="space-y-1">
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                  active
                    ? "bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-400/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`}
              >
                <span className="text-base">{link.icon}</span>
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs text-slate-400">
          <p className="mb-1 font-semibold text-slate-200">Capture device</p>
          <p className="mb-2">
            Currently using <span className="text-emerald-300">Laptop Camera</span>.
          </p>
          <p>
            ESP32-CAM ready: POST frames to{" "}
            <code className="rounded bg-slate-800 px-1 text-[10px] text-indigo-200">
              /api/attendance
            </code>{" "}
            with <code className="text-[10px]">method: &quot;esp32-cam&quot;</code>.
          </p>
        </div>

        <DbStatus />
      </aside>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
    </>
  );
}

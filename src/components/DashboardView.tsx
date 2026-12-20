"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Card, PageHeader, StatCard, StatusBadge, Avatar, Spinner } from "./ui";
import { ErrorBanner } from "./ErrorBanner";
import { fetchJson, errorMessage } from "@/lib/fetcher";
import type { AttendanceRow, DashboardStats } from "@/lib/types";
import { todayISO, formatTime, formatDay } from "@/lib/date";

export function DashboardView() {
  const [day, setDay] = useState(todayISO());
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (d: string) => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, attData] = await Promise.all([
        fetchJson<DashboardStats>(`/api/stats?day=${d}`),
        fetchJson<{ rows: AttendanceRow[] }>(`/api/attendance?day=${d}`),
      ]);
      setStats(statsData);
      setRows(attData.rows ?? []);
    } catch (err) {
      setError(errorMessage(err));
      setStats(null);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(day);
  }, [day, load]);

  const finalizeDay = async () => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const data = await fetchJson<{ markedAbsent: number }>("/api/attendance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day }),
      });
      setMessage(
        `Day finalized — ${data.markedAbsent} student(s) marked absent for ${formatDay(day)}.`,
      );
      await load(day);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const maxWeekly = useMemo(
    () =>
      Math.max(
        1,
        ...(stats?.weekly ?? []).map((w) => w.present + w.absent),
      ),
    [stats],
  );

  const presentRows = rows.filter((r) => r.status === "present");

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Attendance Dashboard"
        subtitle="Face-recognition attendance overview — student name, date, time and status."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value || todayISO())}
              className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100"
            />
            <button
              onClick={finalizeDay}
              disabled={busy}
              className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-sm font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
            >
              {busy ? "Working…" : "Finalize day (mark absentees)"}
            </button>
            <Link
              href="/live"
              className="rounded-lg bg-gradient-to-r from-indigo-500 to-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20"
            >
              Start Camera
            </Link>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(day)} />}

      {message && (
        <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Registered Students"
          value={stats?.totalStudents ?? "—"}
          hint={`${stats?.totalSamples ?? 0} face samples in dataset`}
          icon="🧑‍🎓"
        />
        <StatCard
          label="Present"
          value={stats?.present ?? "—"}
          hint={formatDay(day)}
          accent="emerald"
          icon="✅"
        />
        <StatCard
          label="Absent"
          value={stats?.absent ?? "—"}
          hint="Not recognized yet"
          accent="rose"
          icon="🚫"
        />
        <StatCard
          label="Attendance Rate"
          value={`${stats?.attendanceRate ?? 0}%`}
          hint="Present / Total students"
          accent="amber"
          icon="📈"
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Today&apos;s Attendance Register</h2>
              <p className="text-xs text-slate-400">{formatDay(day)}</p>
            </div>
            <a
              href={`/api/attendance/export?day=${day}`}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              ⬇ Export CSV
            </a>
          </div>

          {loading ? (
            <Spinner label="Loading attendance…" />
          ) : error ? (
            <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
              Attendance data is unavailable until the database connection is fixed.
            </p>
          ) : rows.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Student Name</th>
                    <th className="px-3 py-2">Roll No</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {rows.map((r) => (
                    <tr key={r.studentId} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={r.name} src={r.thumbnail} size={32} />
                          <div>
                            <p className="font-medium text-slate-100">{r.name}</p>
                            <p className="text-xs text-slate-500">{r.className}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">{r.rollNo}</td>
                      <td className="px-3 py-2.5 text-slate-300">{r.day}</td>
                      <td className="px-3 py-2.5 text-slate-300">
                        {r.markedAt ? formatTime(r.markedAt) : "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <h2 className="mb-4 text-lg font-semibold">Last 7 Days</h2>
            <div className="flex h-36 items-end gap-2">
              {(stats?.weekly ?? []).map((w) => {
                const total = w.present + w.absent;
                const h = Math.round((total / maxWeekly) * 100);
                const pPct = total ? (w.present / total) * 100 : 0;
                return (
                  <div key={w.day} className="flex flex-1 flex-col items-center gap-2">
                    <div
                      className="flex w-full flex-col-reverse overflow-hidden rounded-md bg-slate-800"
                      style={{ height: `${Math.max(h, 4)}%`, minHeight: 6 }}
                      title={`${w.day}: ${w.present} present / ${w.absent} absent`}
                    >
                      <div
                        className="w-full bg-gradient-to-t from-emerald-500 to-emerald-300"
                        style={{ height: `${pPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {w.day.slice(8)}/{w.day.slice(5, 7)}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Green portion = present records per day.
            </p>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-semibold">Recognition Log</h2>
            <ul className="space-y-2 text-sm">
              {(stats?.recentLogs ?? []).length === 0 && (
                <li className="text-xs text-slate-500">
                  No recognition events yet. Open Live Recognition to start.
                </li>
              )}
              {(stats?.recentLogs ?? []).map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between rounded-lg bg-slate-900/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm ${
                        log.outcome === "matched" ? "text-emerald-300" : "text-amber-300"
                      }`}
                    >
                      {log.outcome === "matched" ? "✔ " : "⚠ "}
                      {log.label}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {log.device} · {formatTime(log.createdAt)}
                    </p>
                  </div>
                  {log.distance != null && (
                    <span className="ml-3 shrink-0 text-[11px] text-slate-400">
                      d={log.distance.toFixed(2)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {presentRows.length > 0 && (
        <Card className="mt-5">
          <h2 className="mb-3 text-lg font-semibold">
            Recognized today ({presentRows.length})
          </h2>
          <div className="flex flex-wrap gap-3">
            {presentRows.map((r) => (
              <div
                key={r.studentId}
                className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-500/10 py-1.5 pl-1.5 pr-4"
              >
                <Avatar name={r.name} src={r.thumbnail} size={28} />
                <div className="leading-tight">
                  <p className="text-sm text-emerald-100">{r.name}</p>
                  <p className="text-[10px] text-emerald-300/70">
                    {r.markedAt ? formatTime(r.markedAt) : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center">
      <p className="text-3xl">📂</p>
      <p className="mt-2 font-medium text-slate-200">No students registered yet</p>
      <p className="mt-1 text-sm text-slate-400">
        Upload your student face dataset to begin marking attendance.
      </p>
      <Link
        href="/dataset"
        className="mt-4 inline-block rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
      >
        Upload Dataset
      </Link>
    </div>
  );
}

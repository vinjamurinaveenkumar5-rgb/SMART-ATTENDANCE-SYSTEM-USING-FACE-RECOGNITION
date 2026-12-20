"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, PageHeader, StatusBadge, Avatar, Spinner } from "./ui";
import { ErrorBanner } from "./ErrorBanner";
import { fetchJson, errorMessage } from "@/lib/fetcher";
import type { AttendanceRow } from "@/lib/types";
import { todayISO, formatTime, formatDay } from "@/lib/date";

export function ReportsView() {
  const [day, setDay] = useState(todayISO());
  const [status, setStatus] = useState<"all" | "present" | "absent">("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ day });
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    try {
      const data = await fetchJson<{ rows: AttendanceRow[] }>(
        `/api/attendance?${params.toString()}`,
      );
      setRows(data.rows ?? []);
    } catch (err) {
      setError(errorMessage(err));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [day, status, q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const toggle = async (row: AttendanceRow) => {
    setBusyId(row.studentId);
    try {
      await fetchJson("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: row.studentId,
          day,
          status: row.status === "present" ? "absent" : "present",
          method: "manual",
          log: false,
        }),
      });
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const present = rows.filter((r) => r.status === "present").length;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Attendance Reports"
        subtitle="Filter, review and export the attendance register — name, date, time, status."
        action={
          <a
            href={`/api/attendance/export?day=${day}`}
            className="rounded-lg bg-gradient-to-r from-indigo-500 to-emerald-500 px-4 py-2 text-sm font-semibold text-white"
          >
            ⬇ Download CSV
          </a>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      <Card>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-400">
            <span className="mb-1 block">Date</span>
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value || todayISO())}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-400">
            <span className="mb-1 block">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="all">All</option>
              <option value="present">Present only</option>
              <option value="absent">Absent only</option>
            </select>
          </label>
          <label className="flex-1 text-xs text-slate-400">
            <span className="mb-1 block">Search</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Student name, roll number or class"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </label>
          <div className="rounded-lg bg-slate-900/70 px-4 py-2 text-xs text-slate-300">
            <span className="text-emerald-300">{present} present</span> ·{" "}
            <span className="text-rose-300">{rows.length - present} absent</span> ·{" "}
            {formatDay(day)}
          </div>
        </div>

        {loading ? (
          <Spinner label="Loading records…" />
        ) : rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
            No records match your filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Student Name</th>
                  <th className="px-3 py-2">Roll No</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Match</th>
                  <th className="px-3 py-2">Device</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {rows.map((r, i) => (
                  <tr key={r.studentId} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={r.name} src={r.thumbnail} size={30} />
                        <span className="font-medium text-slate-100">{r.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{r.rollNo}</td>
                    <td className="px-3 py-2.5 text-slate-300">{r.className}</td>
                    <td className="px-3 py-2.5 text-slate-300">{r.day}</td>
                    <td className="px-3 py-2.5 text-slate-300">
                      {r.markedAt ? formatTime(r.markedAt) : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-3 py-2.5 text-slate-400">
                      {r.confidence != null ? `${Math.round(r.confidence * 100)}%` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{r.method}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => toggle(r)}
                        disabled={busyId === r.studentId}
                        className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      >
                        {r.status === "present" ? "Mark absent" : "Mark present"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

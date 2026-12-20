"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, PageHeader, Avatar, Spinner } from "./ui";
import { ErrorBanner } from "./ErrorBanner";
import { fetchJson, errorMessage } from "@/lib/fetcher";
import type { StudentRow } from "@/lib/types";

export function StudentsManager() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ name: "", rollNo: "", className: "General", email: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchJson<{ students: StudentRow[] }>("/api/students");
      setStudents(data.students ?? []);
    } catch (error) {
      setLoadError(errorMessage(error));
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addStudent = async () => {
    setErr(null);
    setMsg(null);
    if (!form.name.trim()) {
      setErr("Student name is required.");
      return;
    }
    try {
      const data = await fetchJson<{ student: { name: string } }>("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setMsg(
        `${data.student.name} added. Upload their photos in the Dataset page to enable face recognition.`,
      );
      setForm({ name: "", rollNo: "", className: form.className, email: "" });
      load();
    } catch (error) {
      setErr(errorMessage(error));
    }
  };

  const remove = async (id: number, name: string) => {
    if (!confirm(`Delete ${name} and all their face data?`)) return;
    try {
      await fetchJson(`/api/students/${id}`, { method: "DELETE" });
      load();
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  };

  const filtered = students.filter(
    (s) =>
      !q ||
      s.name.toLowerCase().includes(q.toLowerCase()) ||
      s.rollNo.toLowerCase().includes(q.toLowerCase()) ||
      s.className.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Registered Students"
        subtitle="Everyone enrolled from your dataset, with the number of stored face encodings."
      />

      {loadError && <ErrorBanner message={loadError} onRetry={load} />}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              Students <span className="text-sm text-slate-500">({students.length})</span>
            </h2>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name / roll / class"
              className="w-56 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          {loading ? (
            <Spinner label="Loading students…" />
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
              No students yet. Upload your dataset to enroll students automatically.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Roll No</th>
                    <th className="px-3 py-2">Class</th>
                    <th className="px-3 py-2">Face Encodings</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filtered.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={s.name} src={s.thumbnail} />
                          <div>
                            <p className="font-medium text-slate-100">{s.name}</p>
                            <p className="text-xs text-slate-500">{s.email ?? "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">{s.rollNo}</td>
                      <td className="px-3 py-2.5 text-slate-300">{s.className}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-full px-2 py-1 text-xs ${
                            s.samples > 0
                              ? "bg-indigo-500/15 text-indigo-200"
                              : "bg-amber-500/15 text-amber-200"
                          }`}
                        >
                          {s.samples > 0 ? `${s.samples} encodings` : "no face data"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          onClick={() => remove(s.id, s.name)}
                          className="text-xs text-rose-300 hover:text-rose-200"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">Add student manually</h2>
          <div className="space-y-3 text-sm">
            <Field
              label="Full name"
              value={form.name}
              onChange={(v) => setForm({ ...form, name: v })}
              placeholder="e.g. Ravi Kumar"
            />
            <Field
              label="Roll number"
              value={form.rollNo}
              onChange={(v) => setForm({ ...form, rollNo: v })}
              placeholder="auto-generated if blank"
            />
            <Field
              label="Class / Section"
              value={form.className}
              onChange={(v) => setForm({ ...form, className: v })}
            />
            <Field
              label="Email"
              value={form.email}
              onChange={(v) => setForm({ ...form, email: v })}
              placeholder="optional"
            />
            <button
              onClick={addStudent}
              className="w-full rounded-lg bg-indigo-500 px-4 py-2 font-semibold text-white hover:bg-indigo-400"
            >
              Add student
            </button>
            {msg && (
              <p className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                {msg}
              </p>
            )}
            {err && (
              <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {err}
              </p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-slate-400">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 placeholder:text-slate-600"
      />
    </label>
  );
}

"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Card, PageHeader, Avatar } from "./ui";
import { ErrorBanner } from "./ErrorBanner";
import { fetchJson, errorMessage } from "@/lib/fetcher";
import {
  getFaceApi,
  describeImage,
  fileToImage,
  cropThumbnail,
  labelFromPath,
} from "@/lib/face";

type DatasetFile = { file: Blob; path: string; name: string };
type Group = {
  key: string;
  name: string;
  rollNo: string;
  className: string;
  files: DatasetFile[];
  preview?: string;
};
type EnrollResult = {
  name: string;
  rollNo: string;
  images: number;
  faces: number;
  skipped: string[];
  created: boolean;
};

const IMAGE_RE = /\.(jpe?g|png|webp|bmp)$/i;

function makeRoll(name: string, index: number) {
  const base = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 8);
  return `${base || "STU"}${String(index + 1).padStart(3, "0")}`;
}

export function DatasetUploader() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [scanning, setScanning] = useState(false);
  const [phase, setPhase] = useState<"idle" | "models" | "processing" | "done">("idle");
  const [progress, setProgress] = useState({ current: 0, total: 0, label: "" });
  const [results, setResults] = useState<EnrollResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [defaultClass, setDefaultClass] = useState("General");

  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  const ingest = async (incoming: DatasetFile[]) => {
    if (incoming.length === 0) {
      setError("No supported images found (jpg, jpeg, png, webp, bmp).");
      return;
    }
    setError(null);
    setResults([]);
    setPhase("idle");

    setGroups((prev) => {
      const map = new Map<string, Group>();
      for (const g of prev) map.set(g.key, { ...g, files: [...g.files] });

      incoming.forEach((item, idx) => {
        const label = labelFromPath(item.path, idx);
        const key = label.toLowerCase();
        const existing = map.get(key);
        if (existing) {
          if (!existing.files.some((f) => f.path === item.path)) {
            existing.files.push(item);
          }
        } else {
          map.set(key, {
            key,
            name: label,
            rollNo: "",
            className: defaultClass,
            files: [item],
          });
        }
      });

      const list = Array.from(map.values());
      return list.map((g, i) => ({
        ...g,
        rollNo: g.rollNo || makeRoll(g.name, i),
      }));
    });
  };

  const handleFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const fl = e.target.files;
    if (!fl) return;
    setScanning(true);
    const items: DatasetFile[] = [];
    for (const f of Array.from(fl)) {
      const path = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (IMAGE_RE.test(f.name)) items.push({ file: f, path, name: f.name });
    }
    await ingest(items);
    setScanning(false);
    e.target.value = "";
  };

  const handleZip = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setError(null);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = await JSZip.loadAsync(file);
      const items: DatasetFile[] = [];
      const entries = Object.values(zip.files).filter(
        (f) => !f.dir && IMAGE_RE.test(f.name) && !f.name.includes("__MACOSX"),
      );
      for (const entry of entries) {
        const blob = await entry.async("blob");
        items.push({ file: blob, path: entry.name, name: entry.name.split("/").pop() ?? entry.name });
      }
      await ingest(items);
    } catch {
      setError("Could not read that ZIP file. Please try a folder upload instead.");
    } finally {
      setScanning(false);
      e.target.value = "";
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    setScanning(true);
    const items: DatasetFile[] = [];

    const entries: FileSystemEntry[] = [];
    for (const item of Array.from(e.dataTransfer.items)) {
      const entry = item.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }

    if (entries.length > 0) {
      for (const entry of entries) await walkEntry(entry, "", items);
    } else {
      for (const f of Array.from(e.dataTransfer.files)) {
        if (IMAGE_RE.test(f.name)) items.push({ file: f, path: f.name, name: f.name });
      }
    }
    // Handle dropped zips
    for (const f of Array.from(e.dataTransfer.files)) {
      if (/\.zip$/i.test(f.name)) {
        try {
          const JSZip = (await import("jszip")).default;
          const zip = await JSZip.loadAsync(f);
          for (const entry of Object.values(zip.files)) {
            if (!entry.dir && IMAGE_RE.test(entry.name) && !entry.name.includes("__MACOSX")) {
              items.push({
                file: await entry.async("blob"),
                path: entry.name,
                name: entry.name.split("/").pop() ?? entry.name,
              });
            }
          }
        } catch {
          /* ignore */
        }
      }
    }

    await ingest(items);
    setScanning(false);
  };

  const updateGroup = (key: string, patch: Partial<Group>) => {
    setGroups((prev) => prev.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  };

  const removeGroup = (key: string) => {
    setGroups((prev) => prev.filter((g) => g.key !== key));
  };

  const totalImages = groups.reduce((sum, g) => sum + g.files.length, 0);

  const startEnrollment = async () => {
    if (groups.length === 0) return;
    setError(null);
    setResults([]);
    setPhase("models");
    setProgress({ current: 0, total: totalImages, label: "Loading recognition models…" });

    try {
      await getFaceApi();
    } catch {
      setError("Failed to load face recognition models. Refresh and try again.");
      setPhase("idle");
      return;
    }

    setPhase("processing");
    let processed = 0;
    const out: EnrollResult[] = [];

    for (const group of groups) {
      const samples: { descriptor: number[]; sourceFile: string }[] = [];
      const skipped: string[] = [];
      let thumbnail: string | null = null;

      for (const item of group.files) {
        processed += 1;
        setProgress({
          current: processed,
          total: totalImages,
          label: `${group.name} · ${item.name}`,
        });
        try {
          const img = await fileToImage(item.file);
          const det = await describeImage(img);
          if (!det) {
            skipped.push(item.name);
          } else {
            samples.push({ descriptor: det.descriptor, sourceFile: item.path });
            if (!thumbnail) thumbnail = cropThumbnail(img, det.box);
          }
        } catch {
          skipped.push(item.name);
        }
        // Yield so the UI can repaint
        await new Promise((r) => setTimeout(r, 0));
      }

      let created = false;
      if (samples.length > 0) {
        try {
          const data = await fetchJson<{
            enrolled: { created: boolean }[];
          }>("/api/enroll", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              people: [
                {
                  name: group.name,
                  rollNo: group.rollNo,
                  className: group.className,
                  thumbnail,
                  samples,
                },
              ],
            }),
          });
          created = Boolean(data?.enrolled?.[0]?.created);
        } catch (err) {
          setError(
            `${group.name}: ${errorMessage(err)} — face encoding worked, but saving to the database failed.`,
          );
          setPhase("idle");
          return;
        }
      }

      out.push({
        name: group.name,
        rollNo: group.rollNo,
        images: group.files.length,
        faces: samples.length,
        skipped,
        created,
      });
      if (thumbnail) updateGroup(group.key, { preview: thumbnail });
      setResults([...out]);
    }

    setPhase("done");
  };

  const pct = progress.total ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Upload Student Dataset"
        subtitle="Drop your dataset folder (one sub-folder per student) or a ZIP. Faces are encoded in your browser and stored as 128-D descriptors."
      />

      {error && <ErrorBanner message={error} onRetry={() => setError(null)} />}

      <Card>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
            dragOver ? "border-indigo-400 bg-indigo-500/10" : "border-slate-700 bg-slate-900/40"
          }`}
        >
          <p className="text-4xl">🗂️</p>
          <p className="mt-3 text-lg font-medium">Drag &amp; drop your dataset here</p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-slate-400">
            Recommended structure:{" "}
            <code className="rounded bg-slate-800 px-1 text-xs text-indigo-200">
              dataset/Student Name/img1.jpg
            </code>
            . Loose files also work — the student name is taken from the file name.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => folderRef.current?.click()}
              className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
            >
              📁 Select Dataset Folder
            </button>
            <button
              onClick={() => filesRef.current?.click()}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
            >
              🖼️ Select Images
            </button>
            <button
              onClick={() => zipRef.current?.click()}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
            >
              🗜️ Upload ZIP
            </button>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              Class:
              <input
                value={defaultClass}
                onChange={(e) => setDefaultClass(e.target.value)}
                className="w-28 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
              />
            </label>
          </div>

          <input
            ref={folderRef}
            type="file"
            multiple
            hidden
            onChange={handleFileInput}
            // @ts-expect-error non-standard directory upload attributes
            webkitdirectory="true"
            directory="true"
          />
          <input
            ref={filesRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={handleFileInput}
          />
          <input ref={zipRef} type="file" accept=".zip" hidden onChange={handleZip} />
          {scanning && <p className="mt-4 text-sm text-indigo-300">Reading files…</p>}
        </div>

      </Card>

      {groups.length > 0 && (
        <Card className="mt-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Detected {groups.length} student{groups.length > 1 ? "s" : ""} ·{" "}
                {totalImages} images
              </h2>
              <p className="text-xs text-slate-400">
                Edit names / roll numbers before enrolling.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setGroups([]);
                  setResults([]);
                  setPhase("idle");
                }}
                className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Clear
              </button>
              <button
                onClick={startEnrollment}
                disabled={phase === "processing" || phase === "models"}
                className="rounded-lg bg-gradient-to-r from-indigo-500 to-emerald-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {phase === "processing" || phase === "models"
                  ? "Enrolling…"
                  : "🚀 Train & Enroll Dataset"}
              </button>
            </div>
          </div>

          {(phase === "models" || phase === "processing") && (
            <div className="mb-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                  style={{ width: `${phase === "models" ? 3 : pct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-400">
                {phase === "models"
                  ? "Loading face recognition models (first run downloads ~13 MB)…"
                  : `${progress.current}/${progress.total} · ${progress.label}`}
              </p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2">Preview</th>
                  <th className="px-3 py-2">Student Name</th>
                  <th className="px-3 py-2">Roll No</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Images</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {groups.map((g) => (
                  <tr key={g.key}>
                    <td className="px-3 py-2">
                      <Avatar name={g.name} src={g.preview} size={36} />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        value={g.name}
                        onChange={(e) => updateGroup(g.key, { name: e.target.value })}
                        className="w-48 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        value={g.rollNo}
                        onChange={(e) => updateGroup(g.key, { rollNo: e.target.value })}
                        className="w-32 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        value={g.className}
                        onChange={(e) => updateGroup(g.key, { className: e.target.value })}
                        className="w-28 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-300">{g.files.length}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => removeGroup(g.key)}
                        className="text-xs text-rose-300 hover:text-rose-200"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {results.length > 0 && (
        <Card className="mt-5">
          <h2 className="mb-3 text-lg font-semibold">Enrollment Results</h2>
          <ul className="space-y-2 text-sm">
            {results.map((r) => (
              <li
                key={r.rollNo}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/60 px-4 py-2.5"
              >
                <span className="font-medium text-slate-100">
                  {r.name}{" "}
                  <span className="text-xs text-slate-500">({r.rollNo})</span>
                </span>
                <span className="text-xs text-slate-400">
                  <span className="text-emerald-300">{r.faces}</span> face encodings from{" "}
                  {r.images} images
                  {r.skipped.length > 0 && (
                    <span className="ml-2 text-amber-300">
                      · {r.skipped.length} skipped (no face found)
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {phase === "done" && (
            <p className="mt-4 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200">
              ✅ Dataset enrolled successfully. Head over to{" "}
              <a href="/live" className="underline">
                Live Recognition
              </a>{" "}
              to start marking attendance.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

async function walkEntry(entry: FileSystemEntry, prefix: string, out: DatasetFile[]) {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) =>
      fileEntry.file(resolve, reject),
    );
    if (IMAGE_RE.test(file.name)) {
      out.push({ file, path: `${prefix}${file.name}`, name: file.name });
    }
    return;
  }
  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    let batch: FileSystemEntry[] = [];
    do {
      batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      for (const child of batch) {
        await walkEntry(child, `${prefix}${entry.name}/`, out);
      }
    } while (batch.length > 0);
  }
}

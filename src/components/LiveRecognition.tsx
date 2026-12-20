
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, PageHeader, StatusBadge, Avatar } from "./ui";
import { ErrorBanner } from "./ErrorBanner";
import { fetchJson, errorMessage } from "@/lib/fetcher";
import {
  getFaceApi,
  describeVideoFrame,
  findBestMatch,
  cropThumbnail,
  DEFAULT_THRESHOLD,
  type Labeled,
} from "@/lib/face";
import { todayISO, formatTime } from "@/lib/date";

// Change this IP if your ESP32-CAM gets a new IP address.
const ESP32_STREAM_URL = "http://10.70.74.147:81/stream";

type SessionEvent = {
  id: string;
  name: string;
  rollNo: string;
  status: "present" | "unknown";
  confidence: number;
  distance: number;
  time: string;
  thumbnail: string | null;
  note?: string;
};

export function LiveRecognition() {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runningRef = useRef(false);
  const labeledRef = useRef<Labeled[]>([]);
  const markedRef = useRef<Set<number>>(new Set());
  const lastUnknownLogRef = useRef(0);
  const thresholdRef = useRef(DEFAULT_THRESHOLD);

  const [status, setStatus] = useState<string>("ESP32-CAM is off");
  const [running, setRunning] = useState(false);
  const [booting, setBooting] = useState(false);
  const [labeledCount, setLabeledCount] = useState(0);
  const [sampleCount, setSampleCount] = useState(0);
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [error, setError] = useState<string | null>(null);
  const [autoMark, setAutoMark] = useState(true);
  const [currentFaces, setCurrentFaces] = useState(0);

  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);

  const loadLabeled = useCallback(async () => {
    try {
      const data = await fetchJson<{ labeled: Labeled[] }>("/api/face-data");

      labeledRef.current = data.labeled ?? [];
      setLabeledCount(labeledRef.current.length);

      setSampleCount(
        labeledRef.current.reduce(
          (s, l) => s + l.descriptors.length,
          0,
        ),
      );

      setError(null);
    } catch (err) {
      labeledRef.current = [];
      setLabeledCount(0);
      setSampleCount(0);
      setError(errorMessage(err));
      throw err;
    }
  }, []);

  useEffect(() => {
    loadLabeled().catch(() => undefined);

    return () => {
      runningRef.current = false;

      const image = imageRef.current;
      if (image) {
        image.src = "";
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushEvent = (e: SessionEvent) => {
    setEvents((prev) => [e, ...prev].slice(0, 40));
  };

  const markPresent = async (
    studentId: number,
    name: string,
    rollNo: string,
    distance: number,
    thumbnail: string | null,
  ) => {
    markedRef.current.add(studentId);

    const confidence = Math.max(0, Math.min(1, 1 - distance));

    try {
      const data = await fetchJson<{ alreadyMarked: boolean }>(
        "/api/attendance",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            day: todayISO(),
            status: "present",
            confidence,
            distance,
            method: "esp32-cam",
          }),
        },
      );

      pushEvent({
        id: `${studentId}-${Date.now()}`,
        name,
        rollNo,
        status: "present",
        confidence,
        distance,
        time: new Date().toISOString(),
        thumbnail,
        note: data.alreadyMarked
          ? "Already marked today"
          : "Marked PRESENT",
      });
    } catch (err) {
      markedRef.current.delete(studentId);
      setError(errorMessage(err));
    }
  };

  const drawOverlay = (
    boxes: {
      box: { x: number; y: number; width: number; height: number };
      label: string;
      known: boolean;
    }[],
  ) => {
    const image = imageRef.current;
    const canvas = canvasRef.current;

    if (!image || !canvas || !image.naturalWidth) return;

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.lineWidth = Math.max(2, canvas.width / 300);
    ctx.font = `${Math.max(14, canvas.width / 40)}px system-ui, sans-serif`;

    for (const b of boxes) {
      const color = b.known ? "#34d399" : "#fbbf24";

      ctx.strokeStyle = color;
      ctx.strokeRect(
        b.box.x,
        b.box.y,
        b.box.width,
        b.box.height,
      );

      const textW = ctx.measureText(b.label).width + 12;
      const lh = Math.max(20, canvas.width / 28);

      ctx.fillStyle = color;
      ctx.fillRect(
        b.box.x,
        Math.max(0, b.box.y - lh),
        textW,
        lh,
      );

      ctx.fillStyle = "#06101f";
      ctx.fillText(
        b.label,
        b.box.x + 6,
        Math.max(12, b.box.y - lh / 4),
      );
    }
  };

  const loop = useCallback(async () => {
    while (runningRef.current) {
      const image = imageRef.current;

      if (
        !image ||
        !image.complete ||
        image.naturalWidth === 0
      ) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }

      try {
        // Process the latest ESP32-CAM image frame.
        const detections = await describeVideoFrame(image);

        setCurrentFaces(detections.length);

        const boxes = detections.map((d) => {
          const match = findBestMatch(
            d.descriptor,
            labeledRef.current,
            thresholdRef.current,
          );

          const known = match.studentId !== null;

          if (
            known &&
            autoMark &&
            !markedRef.current.has(match.studentId!)
          ) {
            const thumb = cropThumbnail(image, d.box);

            void markPresent(
              match.studentId!,
              match.name,
              match.rollNo,
              match.distance,
              thumb,
            );
          }

          if (
            !known &&
            Date.now() - lastUnknownLogRef.current > 8000
          ) {
            lastUnknownLogRef.current = Date.now();

            const thumb = cropThumbnail(image, d.box);

            pushEvent({
              id: `unknown-${Date.now()}`,
              name: "Unknown face",
              rollNo: "-",
              status: "unknown",
              confidence: match.confidence,
              distance: match.distance,
              time: new Date().toISOString(),
              thumbnail: thumb,
              note: "Not in dataset → ABSENT",
            });

            void fetchJson("/api/logs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                label: "Unknown face (not in dataset)",
                distance: match.distance,
                device: "esp32-cam",
              }),
            }).catch(() => undefined);
          }

          return {
            box: d.box,
            label: known
              ? `${match.name} ${(match.confidence * 100).toFixed(0)}%`
              : "Unknown",
            known,
          };
        });

        drawOverlay(boxes);
      } catch (err) {
        console.error("Face recognition error:", err);
      }

      await new Promise((r) => setTimeout(r, 600));
    }
  }, [autoMark]);

  const startCamera = async () => {
    setError(null);
    setBooting(true);
    setStatus("Loading recognition models…");

    try {
      await getFaceApi();
      await loadLabeled();

      setStatus("Connecting to ESP32-CAM…");

      const image = imageRef.current;

      if (!image) {
        throw new Error("ESP32-CAM image element not found.");
      }

      // Set CORS before connecting to the ESP32 stream.
      image.crossOrigin = "anonymous";

      // Connect directly to the ESP32-CAM MJPEG stream.
      await new Promise<void>((resolve, reject) => {
        const connectionTimeout = window.setTimeout(() => {
          reject(
            new Error(
              "ESP32-CAM connection timed out. Check its IP address and Wi-Fi connection.",
            ),
          );
        }, 15000);

        image.onload = () => {
          window.clearTimeout(connectionTimeout);

          if (image.naturalWidth > 0) {
            resolve();
          } else {
            reject(
              new Error("ESP32-CAM connected but no image was received."),
            );
          }
        };

        image.onerror = () => {
          window.clearTimeout(connectionTimeout);

          reject(
            new Error(
              "Unable to connect to ESP32-CAM. Check the stream URL, IP address and Wi-Fi connection.",
            ),
          );
        };

        image.src = ESP32_STREAM_URL;
      });

      runningRef.current = true;
      setRunning(true);
      setStatus("ESP32-CAM live — scanning for registered faces");

      void loop();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to connect to ESP32-CAM.";

      setError(msg);
      setStatus("ESP32-CAM is off");

      runningRef.current = false;

      if (imageRef.current) {
        imageRef.current.src = "";
      }
    } finally {
      setBooting(false);
    }
  };

  const stopCamera = () => {
    runningRef.current = false;
    setRunning(false);

    const image = imageRef.current;

    if (image) {
      image.onload = null;
      image.onerror = null;
      image.src = "";
    }

    const canvas = canvasRef.current;

    canvas?.getContext("2d")?.clearRect(
      0,
      0,
      canvas.width,
      canvas.height,
    );

    setStatus("ESP32-CAM is off");
    setCurrentFaces(0);
  };

  const finalizeDay = async () => {
    try {
      const data = await fetchJson<{ markedAbsent: number }>(
        "/api/attendance",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ day: todayISO() }),
        },
      );

      setStatus(
        `Session closed — ${data.markedAbsent} student(s) marked ABSENT for today.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Live Face Recognition"
        subtitle="ESP32-CAM capture → face detection → dataset matching → automatic attendance marking."
        action={
          <div className="flex flex-wrap gap-2">
            {!running ? (
              <button
                onClick={startCamera}
                disabled={booting}
                className="rounded-lg bg-gradient-to-r from-indigo-500 to-emerald-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {booting ? "Connecting…" : "▶ Start ESP32-CAM"}
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-5 py-2 text-sm font-semibold text-rose-200"
              >
                ■ Stop Camera
              </button>
            )}

            <button
              onClick={finalizeDay}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
            >
              Close session &amp; mark absentees
            </button>
          </div>
        }
      />

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => {
            setError(null);
            loadLabeled().catch(() => undefined);
          }}
        />
      )}

      {labeledCount === 0 && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          No face dataset found. Upload your student dataset first —{" "}
          <a href="/dataset" className="underline">
            go to Upload Dataset
          </a>
          .
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="relative overflow-hidden rounded-xl bg-black">
            <img
              ref={imageRef}
              crossOrigin="anonymous"
              alt="ESP32-CAM live stream"
              className="block h-auto w-full"
              style={{
                aspectRatio: "4/3",
                objectFit: "contain",
              }}
            />

            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {!running && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/70 text-center">
                <span className="text-4xl">📷</span>

                <p className="text-sm text-slate-300">
                  {booting
                    ? status
                    : "ESP32-CAM is off — press Start ESP32-CAM"}
                </p>
              </div>
            )}

            {running && (
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-slate-950/70 px-3 py-1.5 text-xs text-emerald-300">
                <span className="live-dot h-2 w-2 rounded-full bg-emerald-400" />
                LIVE · {currentFaces} face
                {currentFaces === 1 ? "" : "s"} in frame
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-900/60 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Status
              </p>
              <p className="mt-1 text-sm text-slate-200">{status}</p>
            </div>

            <div className="rounded-xl bg-slate-900/60 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Dataset loaded
              </p>
              <p className="mt-1 text-sm text-slate-200">
                {labeledCount} students · {sampleCount} encodings
              </p>
            </div>

            <div className="rounded-xl bg-slate-900/60 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Marked this session
              </p>
              <p className="mt-1 text-sm text-emerald-300">
                {events.filter((e) => e.status === "present").length} present
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-3 text-sm text-slate-300">
              Match strictness

              <input
                type="range"
                min={0.35}
                max={0.7}
                step={0.01}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="accent-indigo-500"
              />

              <span className="w-10 text-xs text-slate-400">
                {threshold.toFixed(2)}
              </span>
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={autoMark}
                onChange={(e) => setAutoMark(e.target.checked)}
                className="accent-emerald-500"
              />

              Auto-mark present on match
            </label>

            <button
              onClick={() => {
                markedRef.current.clear();
                setEvents([]);
              }}
              className="text-xs text-slate-400 underline hover:text-slate-200"
            >
              Reset session list
            </button>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">
            Recognition Feed
          </h2>

          {events.length === 0 ? (
            <p className="text-sm text-slate-500">
              Detected faces will appear here with name, time and status.
            </p>
          ) : (
            <ul className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {events.map((e) => (
                <li
                  key={e.id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    e.status === "present"
                      ? "border-emerald-400/20 bg-emerald-500/10"
                      : "border-amber-400/20 bg-amber-500/10"
                  }`}
                >
                  <Avatar
                    name={e.name}
                    src={e.thumbnail}
                    size={40}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {e.name}
                    </p>

                    <p className="text-[11px] text-slate-400">
                      {e.rollNo !== "-" && `${e.rollNo} · `}
                      {formatTime(e.time)} ·{" "}
                      {(e.confidence * 100).toFixed(0)}% match
                    </p>

                    <p className="text-[11px] text-slate-500">
                      {e.note}
                    </p>
                  </div>

                  {e.status === "present" ? (
                    <StatusBadge status="present" />
                  ) : (
                    <StatusBadge status="absent" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-5">
        <h2 className="mb-2 text-lg font-semibold">
          How the pipeline works
        </h2>

        <div className="grid gap-3 text-sm text-slate-400 sm:grid-cols-4">
          <Step
            n={1}
            title="Capture"
            text="ESP32-CAM sends a live MJPEG image stream."
          />

          <Step
            n={2}
            title="Detect"
            text="TinyFaceDetector locates every face in the frame in real time."
          />

          <Step
            n={3}
            title="Encode & match"
            text="A 128-D descriptor is compared with your enrolled dataset using Euclidean distance."
          />

          <Step
            n={4}
            title="Mark"
            text="Distance below threshold → PRESENT with timestamp; everyone else stays ABSENT."
          />
        </div>
      </Card>
    </div>
  );
}

function Step({
  n,
  title,
  text,
}: {
  n: number;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-xl bg-slate-900/60 p-3">
      <p className="mb-1 text-xs font-semibold text-indigo-300">
        STEP {n}
      </p>

      <p className="text-sm font-medium text-slate-200">
        {title}
      </p>

      <p className="mt-1 text-xs text-slate-400">
        {text}
      </p>
    </div>
  );
}

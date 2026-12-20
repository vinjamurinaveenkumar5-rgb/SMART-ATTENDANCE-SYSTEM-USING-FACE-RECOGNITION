
"use client";

import type * as FaceApi from "@vladmandic/face-api";

export const MODEL_URL = "/models";
/** Lower = stricter. 0.5 is a good balance for 128-D face descriptors. */
export const DEFAULT_THRESHOLD = 0.5;

let faceapi: typeof FaceApi | null = null;
let loadingPromise: Promise<typeof FaceApi> | null = null;

export async function getFaceApi(): Promise<typeof FaceApi> {
  if (faceapi) return faceapi;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const mod = (await import("@vladmandic/face-api")) as unknown as typeof FaceApi;
    const tf = mod.tf as unknown as {
      setBackend: (name: string) => Promise<boolean>;
      ready: () => Promise<void>;
    };

    try {
      await tf.setBackend("webgl");
    } catch {
      await tf.setBackend("cpu").catch(() => undefined);
    }

    await tf.ready();

    await Promise.all([
      mod.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      mod.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      mod.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      mod.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);

    faceapi = mod;
    return mod;
  })();

  return loadingPromise;
}

export type DetectionResult = {
  descriptor: number[];
  box: { x: number; y: number; width: number; height: number };
  score: number;
};

/** Accurate single-face descriptor extraction — used for dataset enrollment. */
export async function describeImage(
  input: HTMLImageElement | HTMLCanvasElement,
): Promise<DetectionResult | null> {
  const api = await getFaceApi();

  const detection = await api
    .detectSingleFace(
      input,
      new api.SsdMobilenetv1Options({ minConfidence: 0.35 }),
    )
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  const { x, y, width, height } = detection.detection.box;

  return {
    descriptor: Array.from(detection.descriptor),
    box: { x, y, width, height },
    score: detection.detection.score,
  };
}

/** Multi-face detection for laptop video, ESP32 images, or canvas frames. */
export async function describeVideoFrame(
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
): Promise<DetectionResult[]> {
  const api = await getFaceApi();

  const detections = await api
    .detectAllFaces(
      input,
      new api.TinyFaceDetectorOptions({
        inputSize: 416,
        scoreThreshold: 0.4,
      }),
    )
    .withFaceLandmarks()
    .withFaceDescriptors();

  return detections.map((d) => {
    const { x, y, width, height } = d.detection.box;

    return {
      descriptor: Array.from(d.descriptor),
      box: { x, y, width, height },
      score: d.detection.score,
    };
  });
}

export function euclidean(a: number[], b: number[]): number {
  let sum = 0;

  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }

  return Math.sqrt(sum);
}

export type Labeled = {
  studentId: number;
  name: string;
  rollNo: string;
  descriptors: number[][];
};

export type MatchResult = {
  studentId: number | null;
  name: string;
  rollNo: string;
  distance: number;
  confidence: number;
};

export function findBestMatch(
  descriptor: number[],
  labeled: Labeled[],
  threshold = DEFAULT_THRESHOLD,
): MatchResult {
  let best: MatchResult = {
    studentId: null,
    name: "Unknown",
    rollNo: "-",
    distance: 1,
    confidence: 0,
  };

  for (const person of labeled) {
    for (const d of person.descriptors) {
      const dist = euclidean(descriptor, d);

      if (dist < best.distance) {
        best = {
          studentId: person.studentId,
          name: person.name,
          rollNo: person.rollNo,
          distance: dist,
          confidence: Math.max(0, Math.min(1, 1 - dist)),
        };
      }
    }
  }

  if (best.distance > threshold) {
    return {
      studentId: null,
      name: "Unknown",
      rollNo: "-",
      distance: best.distance,
      confidence: Math.max(0, Math.min(1, 1 - best.distance)),
    };
  }

  return best;
}

export function fileToImage(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image file"));
    };

    img.src = url;
  });
}

/** Crop a detected face to a small JPEG data-URL. */
export function cropThumbnail(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  box: { x: number; y: number; width: number; height: number },
  size = 128,
): string | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const pad = box.width * 0.2;

    ctx.drawImage(
      source,
      Math.max(0, box.x - pad),
      Math.max(0, box.y - pad),
      box.width + pad * 2,
      box.height + pad * 2,
      0,
      0,
      size,
      size,
    );

    return canvas.toDataURL("image/jpeg", 0.7);
  } catch {
    return null;
  }
}

/** Infer a student name from a dataset file path. */
export function labelFromPath(path: string, fallbackIndex = 0): string {
  const parts = path.split("/").filter(Boolean);

  if (parts.length >= 2) {
    return prettify(parts[parts.length - 2]);
  }

  const file = parts[parts.length - 1] ?? `Student ${fallbackIndex + 1}`;

  return prettify(
    file.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]?\d+$/, ""),
  );
}

function prettify(raw: string): string {
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

"use client";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Safe JSON fetch: reads the body as text first, so an HTML error page
 * (or an empty body) produces a readable error instead of
 * "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON".
 */
export async function fetchJson<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, { cache: "no-store", ...init });
  } catch {
    throw new ApiError(
      "Could not reach the server. Is the Next.js dev server still running?",
      0,
      "NETWORK",
    );
  }

  const text = await response.text();
  const contentType = response.headers.get("content-type") ?? "";

  if (!text.trim()) {
    if (response.ok) return {} as T;
    throw new ApiError(`Request failed (HTTP ${response.status}).`, response.status);
  }

  if (!contentType.includes("application/json")) {
    // Server returned HTML (Next.js error overlay / 404 page).
    const looksLikeHtml = text.trimStart().startsWith("<");
    throw new ApiError(
      looksLikeHtml
        ? `The server returned an error page instead of data (HTTP ${response.status}). This usually means PostgreSQL is not running or DATABASE_URL is wrong — check the terminal running "npm run dev".`
        : text.slice(0, 200),
      response.status,
      "NOT_JSON",
    );
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError("The server sent a malformed response.", response.status, "BAD_JSON");
  }

  if (!response.ok) {
    const payload = data as { error?: string; code?: string };
    throw new ApiError(
      payload?.error ?? `Request failed (HTTP ${response.status}).`,
      response.status,
      payload?.code,
    );
  }

  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

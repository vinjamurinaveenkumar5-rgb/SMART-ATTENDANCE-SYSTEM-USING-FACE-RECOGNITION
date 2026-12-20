"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl pt-16">
      <div className="card rounded-2xl p-8 text-center">
        <p className="text-4xl">🛠️</p>
        <h1 className="mt-3 text-xl font-semibold text-slate-100">
          The page hit an unexpected error
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          {error.message || "Unknown error."}
        </p>
        <p className="mx-auto mt-3 max-w-md text-xs text-slate-500">
          If this mentions the database, make sure PostgreSQL is running and that your{" "}
          <code className="rounded bg-slate-800 px-1">.env</code> file contains a valid{" "}
          <code className="rounded bg-slate-800 px-1">DATABASE_URL</code>.
        </p>
        <button
          onClick={reset}
          className="mt-5 rounded-lg bg-indigo-500 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

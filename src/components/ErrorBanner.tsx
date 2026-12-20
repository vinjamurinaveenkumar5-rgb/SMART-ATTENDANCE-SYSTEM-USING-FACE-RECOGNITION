"use client";

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const isDbIssue =
    /postgres|database|DATABASE_URL|error page|reach the server/i.test(message);

  return (
    <div className="mb-5 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <span className="text-xl">⚠️</span>
          <div>
            <p className="font-semibold text-rose-100">
              {isDbIssue ? "Database connection problem" : "Something went wrong"}
            </p>
            <p className="mt-1 text-sm text-rose-200/90">{message}</p>
          </div>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="rounded-lg border border-rose-300/40 px-3 py-1.5 text-sm text-rose-100 hover:bg-rose-500/20"
          >
            ↻ Retry
          </button>
        )}
      </div>

      {isDbIssue && (
        <div className="mt-4 rounded-xl bg-slate-950/50 p-4 text-xs text-slate-300">
          <p className="mb-2 font-semibold text-slate-100">Quick fix (3 steps)</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              Make sure PostgreSQL is running (Windows: open{" "}
              <code className="rounded bg-slate-800 px-1">services.msc</code> → start{" "}
              <em>postgresql-x64</em>).
            </li>
            <li>
              Create a <code className="rounded bg-slate-800 px-1">.env</code> file in
              the project root containing:
              <pre className="mt-1 overflow-x-auto rounded bg-slate-900 p-2 text-[11px] text-emerald-200">
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db
              </pre>
            </li>
            <li>
              Create the database once:{" "}
              <code className="rounded bg-slate-800 px-1">
                psql -U postgres -c &quot;CREATE DATABASE app_db;&quot;
              </code>{" "}
              then restart <code className="rounded bg-slate-800 px-1">npm run dev</code>.
              Tables are created automatically.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}

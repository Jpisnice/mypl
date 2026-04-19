import { Link } from "@tanstack/react-router";

export function DefaultCatchBoundary({ error }: { error: Error }) {
  return (
    <div className="min-h-[40vh] p-8">
      <h2 className="text-xl font-semibold text-red-400">Something went wrong</h2>
      <pre className="mt-2 max-w-full overflow-auto rounded bg-slate-900 p-4 text-sm text-slate-300">
        {error.message}
      </pre>
      <Link to="/" className="mt-4 inline-block text-amber-400 underline">
        Back home
      </Link>
    </div>
  );
}

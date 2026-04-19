import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold">404</h1>
      <p className="text-slate-400">Page not found.</p>
      <Link to="/" className="mt-4 inline-block text-amber-400 underline">
        Home
      </Link>
    </div>
  );
}

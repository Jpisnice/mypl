import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import * as React from "react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { DefaultCatchBoundary } from "~/components/DefaultCatchBoundary";
import { HeaderAuth } from "~/components/HeaderAuth";
import { NotFound } from "~/components/NotFound";
import appCss from "~/styles/app.css?url";
import { seo } from "~/utils/seo";

const convexUrl = import.meta.env.VITE_CONVEX_URL as string;
const convex = new ConvexReactClient(convexUrl);

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      ...seo({
        title: "IPL 2026 Live Tracker",
        description: "Live scores, scorecards, and commentary for IPL 2026.",
      }),
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: NotFound,
  shellComponent: RootDocument,
});

function NavLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className="rounded-lg px-3 py-1.5 text-[12px] font-semibold uppercase tracking-widest text-slate-400 transition hover:bg-slate-800/60 hover:text-white"
      activeProps={{
        className:
          "rounded-lg px-3 py-1.5 text-[12px] font-semibold uppercase tracking-widest bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30",
      }}
    >
      {children}
    </Link>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen">
        <ConvexAuthProvider client={convex}>
            <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
                <Link
                  to="/"
                  className="flex items-center gap-2 font-display text-xl uppercase tracking-[0.18em] text-amber-300"
                >
                  <span
                    aria-hidden
                    className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-md shadow-amber-900/40"
                  >
                    🏏
                  </span>
                  IPL 2026
                </Link>
                <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-300">
                  <NavLink to="/">Home</NavLink>
                  <NavLink to="/fixtures">Fixtures</NavLink>
                  <NavLink to="/standings">Standings</NavLink>
                  <NavLink to="/favorites">Favorites</NavLink>
                  <span className="ml-2">
                    <HeaderAuth />
                  </span>
                </nav>
              </div>
            </header>
            <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
            <TanStackRouterDevtools position="bottom-right" />
        </ConvexAuthProvider>
        <Scripts />
      </body>
    </html>
  );
}

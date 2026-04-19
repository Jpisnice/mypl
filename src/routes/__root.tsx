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

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen">
        <ConvexAuthProvider client={convex}>
            <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
                <Link to="/" className="text-lg font-bold tracking-tight text-amber-400">
                  IPL 2026
                </Link>
                <nav className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
                  <Link to="/" className="hover:text-white">
                    Home
                  </Link>
                  <Link to="/fixtures" className="hover:text-white">
                    Fixtures
                  </Link>
                  <Link to="/standings" className="hover:text-white">
                    Standings
                  </Link>
                  <Link to="/favorites" className="hover:text-white">
                    Favorites
                  </Link>
                  <HeaderAuth />
                </nav>
              </div>
            </header>
            <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
            <TanStackRouterDevtools position="bottom-right" />
        </ConvexAuthProvider>
        <Scripts />
      </body>
    </html>
  );
}

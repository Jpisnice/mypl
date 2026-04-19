import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import { PlayerAvatar, SectionHeader, StatusPill, TeamCrest } from "~/components/team-ui";
import {
  formatMatchDateIST,
  type TeamLite,
  teamColors,
} from "~/lib/team";

export const Route = createFileRoute("/favorites")({
  component: FavoritesPage,
});

type FavoriteRow = {
  _id: string;
  kind: "team" | "player" | "match";
  refCanonicalId: string;
  title: string;
  subtitle?: string;
  slug?: string;
  primaryColor?: string;
  secondaryColor?: string;
  abbr?: string;
  profileImageUrl?: string;
  status?: string;
  scheduledStartAt?: number;
};

type FavoriteKind = FavoriteRow["kind"];
const TABS: Array<{ id: FavoriteKind | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "team", label: "Teams" },
  { id: "player", label: "Players" },
  { id: "match", label: "Matches" },
];

function FavoritesPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const list = useQuery(api.favorites.list, isAuthenticated ? {} : "skip") as
    | FavoriteRow[]
    | undefined;
  const toggle = useMutation(api.favorites.toggle);
  const [filter, setFilter] = useState<(typeof TABS)[number]["id"]>("all");

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !isLoading && !isAuthenticated) {
      void navigate({ to: "/auth/signin", search: { redirect: "/favorites" } });
    }
  }, [mounted, isAuthenticated, isLoading, navigate]);

  const filtered = useMemo(() => {
    if (!list) return [];
    if (filter === "all") return list;
    return list.filter((f) => f.kind === filter);
  }, [list, filter]);

  const counts = useMemo(() => {
    const c: Record<FavoriteKind | "all", number> = { all: 0, team: 0, player: 0, match: 0 };
    for (const f of list ?? []) {
      c[f.kind] += 1;
      c.all += 1;
    }
    return c;
  }, [list]);

  if (!mounted || isLoading) {
    return <p className="text-slate-500">Loading…</p>;
  }
  if (!isAuthenticated) {
    return (
      <p className="text-slate-500">
        Redirecting to sign in… or{" "}
        <Link
          to="/auth/signin"
          search={{ redirect: "/favorites" }}
          className="text-amber-400 underline"
        >
          click here
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader eyebrow="Pinned" title="Your favorites">
        Quick access to the teams, players and matches you’re tracking.
      </SectionHeader>

      <nav className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900/40 p-1">
        {TABS.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold uppercase tracking-wider transition ${
                active
                  ? "bg-gradient-to-b from-amber-400/95 to-amber-500/95 text-slate-950 shadow-md shadow-amber-900/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
              }`}
            >
              {t.label}
              <span
                className={`rounded-full px-1.5 text-[10px] font-bold ${
                  active ? "bg-slate-950/30" : "bg-slate-800 text-slate-300"
                }`}
              >
                {counts[t.id]}
              </span>
            </button>
          );
        })}
      </nav>

      {list === undefined && <p className="text-slate-500">Loading favorites…</p>}
      {list && list.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center">
          <p className="font-display text-xl uppercase tracking-wider text-slate-300">
            Nothing pinned yet
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Tap the favorite button on any team, player or match to add it here.
          </p>
        </div>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {filtered.map((f) => (
          <li key={`${f.kind}-${f.refCanonicalId}`}>
            <FavoriteCard
              favorite={f}
              onRemove={() =>
                void toggle({ kind: f.kind, refCanonicalId: f.refCanonicalId })
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function FavoriteCard({
  favorite,
  onRemove,
}: {
  favorite: FavoriteRow;
  onRemove: () => void;
}) {
  const accent = favorite.primaryColor ?? "#1e293b";
  return (
    <article
      className="group relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40 transition hover:-translate-y-0.5 hover:border-slate-600"
      style={{ ["--team-accent" as string]: accent } as React.CSSProperties}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1.5"
        style={{ background: accent, boxShadow: `0 0 16px ${accent}55` }}
      />
      <FavoriteCardBody favorite={favorite} />
      <button
        type="button"
        onClick={onRemove}
        title="Remove favorite"
        className="absolute right-3 top-3 rounded-full border border-slate-700 bg-slate-950/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400 opacity-0 transition group-hover:opacity-100 hover:border-rose-500/50 hover:text-rose-300"
      >
        Remove
      </button>
    </article>
  );
}

function FavoriteCardBody({ favorite }: { favorite: FavoriteRow }) {
  if (favorite.kind === "team") {
    const team: TeamLite = {
      canonicalId: favorite.refCanonicalId,
      name: favorite.title,
      shortName: favorite.subtitle,
      abbr: favorite.abbr,
      slug: favorite.slug ?? favorite.refCanonicalId,
      primaryColor: favorite.primaryColor,
      secondaryColor: favorite.secondaryColor,
    };
    const colors = teamColors(team);
    return (
      <Link
        to="/teams/$slug"
        params={{ slug: team.slug }}
        className="flex items-center gap-4 px-5 py-4 pl-7"
      >
        <TeamCrest team={team} size={56} />
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400/80">
            Team
          </div>
          <div
            className="font-display text-xl uppercase tracking-wider text-white"
            style={{ textShadow: `0 0 14px ${colors.primary}55` }}
          >
            {favorite.title}
          </div>
          {favorite.subtitle && (
            <div className="text-xs uppercase tracking-widest text-slate-400">
              {favorite.subtitle}
            </div>
          )}
        </div>
      </Link>
    );
  }

  if (favorite.kind === "player") {
    const slug = favorite.slug ?? favorite.refCanonicalId;
    return (
      <Link
        to="/players/$slug"
        params={{ slug }}
        className="flex items-center gap-4 px-5 py-4 pl-7"
      >
        <PlayerAvatar
          player={{
            fullName: favorite.title,
            displayName: favorite.title,
            profileImageUrl: favorite.profileImageUrl,
          }}
          size={56}
        />
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400/80">
            Player
          </div>
          <div className="font-display text-xl uppercase tracking-wider text-white">
            {favorite.title}
          </div>
          {favorite.subtitle && (
            <div className="text-xs uppercase tracking-widest text-slate-400">
              {favorite.subtitle}
            </div>
          )}
        </div>
      </Link>
    );
  }

  return (
    <Link
      to="/matches/$canonicalId"
      params={{ canonicalId: favorite.refCanonicalId }}
      className="flex items-center gap-4 px-5 py-4 pl-7"
    >
      <div className="grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/30 bg-amber-400/10 font-display text-amber-300">
        🏏
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400/80">
          Match
          {favorite.status && <StatusPill status={favorite.status} dense />}
        </div>
        <div className="truncate font-display text-xl uppercase tracking-wider text-white">
          {favorite.title}
        </div>
        {favorite.scheduledStartAt && (
          <div className="text-xs uppercase tracking-widest text-slate-400">
            {formatMatchDateIST(favorite.scheduledStartAt)}
          </div>
        )}
      </div>
    </Link>
  );
}

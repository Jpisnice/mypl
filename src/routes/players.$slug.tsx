import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { FavoriteToggle } from "~/components/FavoriteToggle";
import { PlayerAvatar } from "~/components/team-ui";
import { api } from "../../convex/_generated/api";
import { NotFoundPanel } from "./teams.$slug";

export const Route = createFileRoute("/players/$slug")({
  component: PlayerPage,
});

type Player = {
  canonicalId: string;
  fullName: string;
  displayName?: string;
  slug: string;
  dob?: number;
  nationality?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  primaryRole?: string;
  secondaryRoles?: string[];
  isOverseas?: boolean;
  profileImageUrl?: string;
  bio?: string;
};

function PlayerPage() {
  const { slug } = Route.useParams();
  const player = useQuery(api.queries.getPlayerBySlug, { slug }) as Player | null | undefined;

  if (player === undefined) return <PageSkeleton />;
  if (player === null) return <NotFoundPanel kind="player" />;

  const age =
    player.dob && player.dob > 0
      ? Math.floor((Date.now() - player.dob) / (365.25 * 24 * 3600 * 1000))
      : null;

  const facts: Array<{ label: string; value: string | undefined }> = [
    { label: "Role", value: player.primaryRole },
    { label: "Batting", value: player.battingStyle },
    { label: "Bowling", value: player.bowlingStyle },
    { label: "Nationality", value: player.nationality },
    { label: "Age", value: age !== null ? String(age) : undefined },
  ];

  return (
    <div className="space-y-8">
      <section className="hero-field match-grain relative overflow-hidden rounded-3xl border border-slate-800/80 px-6 py-8 sm:px-10 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-5">
            <PlayerAvatar player={player} size={96} />
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
                Player profile
              </div>
              <h1 className="mt-1 font-display text-4xl uppercase tracking-[0.04em] text-white sm:text-5xl">
                {player.displayName ?? player.fullName}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-slate-300/80">
                {player.primaryRole && <span>{player.primaryRole}</span>}
                {player.isOverseas && (
                  <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    Overseas ✈︎
                  </span>
                )}
              </div>
            </div>
          </div>
          <FavoriteToggle kind="player" refCanonicalId={player.canonicalId} />
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {facts.map((f) => (
            <div
              key={f.label}
              className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5"
            >
              <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {f.label}
              </div>
              <div className="mt-0.5 truncate font-display text-base tracking-wider text-white">
                {f.value ?? "—"}
              </div>
            </div>
          ))}
        </div>
      </section>

      {player.bio && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
            About
          </h2>
          <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-200">{player.bio}</p>
        </section>
      )}

      {player.secondaryRoles && player.secondaryRoles.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
            Other roles
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {player.secondaryRoles.map((r) => (
              <span
                key={r}
                className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-xs uppercase tracking-widest text-slate-200"
              >
                {r}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-56 animate-pulse rounded-3xl border border-slate-800 bg-slate-900/40" />
      <div className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/40" />
    </div>
  );
}

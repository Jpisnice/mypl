export type TeamLite = {
  canonicalId: string;
  name: string;
  shortName?: string;
  abbr?: string;
  slug: string;
  primaryColor?: string;
  secondaryColor?: string;
};

export const TEAM_FALLBACK = "#1e293b";

export function teamAbbr(t?: TeamLite | null): string {
  if (!t) return "—";
  return (
    t.abbr ||
    t.shortName?.slice(0, 3).toUpperCase() ||
    t.name.slice(0, 3).toUpperCase()
  );
}

export function teamColors(t?: TeamLite | null): {
  primary: string;
  secondary: string;
} {
  return {
    primary: t?.primaryColor || TEAM_FALLBACK,
    secondary: t?.secondaryColor || "#ffffff",
  };
}

export function oversDisplayFromBalls(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function statusPill(status: string): { label: string; cls: string } {
  const s = status.toLowerCase();
  if (s === "live") return { label: "LIVE", cls: "bg-rose-600 text-white live-halo" };
  if (s === "toss") return { label: "TOSS", cls: "bg-amber-500 text-slate-950" };
  if (s === "innings_break")
    return { label: "INNINGS BREAK", cls: "bg-indigo-600 text-white" };
  if (s === "completed") return { label: "RESULT", cls: "bg-emerald-600 text-white" };
  if (s === "scheduled") return { label: "UPCOMING", cls: "bg-slate-700 text-slate-100" };
  if (s === "delayed") return { label: "DELAYED", cls: "bg-orange-600 text-white" };
  if (s === "abandoned") return { label: "ABANDONED", cls: "bg-slate-600 text-white" };
  return { label: status.toUpperCase(), cls: "bg-slate-700 text-white" };
}

const IST_FORMAT: Intl.DateTimeFormatOptions = {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
};

export function formatMatchStartIST(ms: number): string {
  return `${new Date(ms).toLocaleString("en-IN", IST_FORMAT)} IST`;
}

export function formatMatchTimeIST(ms: number): string {
  return new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatMatchDateIST(ms: number): string {
  return new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

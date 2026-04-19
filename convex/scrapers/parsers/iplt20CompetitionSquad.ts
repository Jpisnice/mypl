/**
 * Parses the IPL competition-squad JSONP feed
 * (`squads/<cid>-competitionsquad.js`).
 *
 * Wrapped as `onCompetitionSquad({ teams: [...], squads: [...] })`.
 */

export type NormalizedSquadTeam = {
  teamExternalId: string;
  teamName: string;
  teamCode?: string;
  teamLogoUrl?: string;
};

export type NormalizedSquadPlayer = {
  playerExternalId: string;
  playerName: string;
  playerShortName?: string;
  playerImageUrl?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  role?: string;
  teamExternalId: string;
  teamCode?: string;
  isCaptain: boolean;
};

export type CompetitionSquadParseResult = {
  teams: NormalizedSquadTeam[];
  players: NormalizedSquadPlayer[];
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

export function parseCompetitionSquadJson(data: unknown): CompetitionSquadParseResult {
  const warnings: string[] = [];
  if (!data || typeof data !== "object") {
    warnings.push("iplt20: competition-squad root is not an object");
    return { teams: [], players: [], warnings };
  }
  const root = data as Record<string, unknown>;
  const teamsRaw = (root["teams"] ?? root["Teams"]) as unknown;
  const squadsRaw = (root["squads"] ?? root["Squads"]) as unknown;

  const teams: NormalizedSquadTeam[] = [];
  if (Array.isArray(teamsRaw)) {
    for (const t of teamsRaw) {
      if (!t || typeof t !== "object") continue;
      const r = t as Record<string, unknown>;
      const id = s(r["TeamID"]);
      if (!id) continue;
      teams.push({
        teamExternalId: id,
        teamName: s(r["TeamName"]),
        teamCode: s(r["TeamCode"]) || undefined,
        teamLogoUrl: s(r["TeamImage"]) || undefined,
      });
    }
  } else {
    warnings.push("iplt20: competition-squad teams[] missing");
  }

  const players: NormalizedSquadPlayer[] = [];
  if (Array.isArray(squadsRaw)) {
    for (const p of squadsRaw) {
      if (!p || typeof p !== "object") continue;
      const r = p as Record<string, unknown>;
      const playerId = s(r["PlayerID"]);
      const teamId = s(r["TeamID"]);
      if (!playerId || !teamId) continue;
      const rawName = s(r["PlayerName"]);
      const isCaptain = /\(c\)/i.test(rawName);
      const cleanName = rawName.replace(/\s*\(c\)\s*/i, "").trim();
      players.push({
        playerExternalId: playerId,
        playerName: cleanName,
        playerShortName: s(r["PlayerShortName"]) || undefined,
        playerImageUrl: s(r["PlayerImage"]) || undefined,
        battingStyle: s(r["BattingType"]) || undefined,
        bowlingStyle: s(r["BowlingProficiency"]) || undefined,
        role: s(r["PlayerSkill"]) || undefined,
        teamExternalId: teamId,
        teamCode: s(r["TeamCode"]) || undefined,
        isCaptain,
      });
    }
  } else {
    warnings.push("iplt20: competition-squad squads[] missing");
  }

  return { teams, players, warnings };
}

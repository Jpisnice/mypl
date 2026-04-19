import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const sourceName = v.union(
  v.literal("iplt20"),
  v.literal("bcci"),
  v.literal("cricbuzz"),
  v.literal("espn"),
);

const endpointKind = v.union(
  v.literal("fixtures"),
  v.literal("team"),
  v.literal("squad"),
  v.literal("player"),
  v.literal("match"),
  v.literal("stats"),
  v.literal("standings"),
  v.literal("announcement"),
  v.literal("live"),
);

const entityType = v.union(
  v.literal("tournament"),
  v.literal("season"),
  v.literal("scheduleVersion"),
  v.literal("stage"),
  v.literal("group"),
  v.literal("venue"),
  v.literal("team"),
  v.literal("teamSeason"),
  v.literal("player"),
  v.literal("squadMembership"),
  v.literal("rosterChange"),
  v.literal("match"),
  v.literal("matchLineup"),
  v.literal("substitutionEvent"),
  v.literal("innings"),
  v.literal("ballEvent"),
  v.literal("scoreSnapshot"),
  v.literal("standings_row"),
);

const seasonStatus = v.union(v.literal("upcoming"), v.literal("live"), v.literal("completed"));
const stageType = v.union(v.literal("league"), v.literal("playoff"));
const squadStatus = v.union(
  v.literal("active"),
  v.literal("injured"),
  v.literal("unavailable"),
  v.literal("replaced"),
  v.literal("withdrawn"),
);
const acquisitionType = v.union(
  v.literal("retained"),
  v.literal("auction"),
  v.literal("trade"),
  v.literal("replacement"),
);
const rosterChangeType = v.union(
  v.literal("auction"),
  v.literal("trade"),
  v.literal("replacement"),
  v.literal("withdrawal"),
  v.literal("injury"),
  v.literal("return"),
);
const matchStatus = v.union(
  v.literal("scheduled"),
  v.literal("toss"),
  v.literal("live"),
  v.literal("innings_break"),
  v.literal("delayed"),
  v.literal("abandoned"),
  v.literal("completed"),
);
const tossDecision = v.union(v.literal("bat"), v.literal("field"));
const resultType = v.union(
  v.literal("runs"),
  v.literal("wickets"),
  v.literal("tie_break"),
  v.literal("no_result"),
  v.literal("abandoned"),
);
const substitutionType = v.union(
  v.literal("impact"),
  v.literal("concussion"),
  v.literal("substitute_fielder"),
);
const dismissalType = v.union(
  v.literal("bowled"),
  v.literal("caught"),
  v.literal("lbw"),
  v.literal("run_out"),
  v.literal("stumped"),
  v.literal("hit_wicket"),
  v.literal("handled_ball"),
  v.literal("obstructing_field"),
  v.literal("hit_ball_twice"),
  v.literal("timed_out"),
  v.literal("retired_hurt"),
  v.literal("retired_out"),
  v.literal("other"),
);
const divergenceSeverity = v.union(v.literal("info"), v.literal("warning"), v.literal("error"));

export default defineSchema({
  ...authTables,

  userProfiles: defineTable({
    userId: v.id("users"),
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
  }).index("by_user", ["userId"]),

  favorites: defineTable({
    userId: v.id("users"),
    kind: v.union(v.literal("team"), v.literal("player"), v.literal("match")),
    refCanonicalId: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_user_and_kind", ["userId", "kind"])
    .index("by_user_ref", ["userId", "kind", "refCanonicalId"]),

  cookieJars: defineTable({
    sourceKey: v.string(),
    cookieHeader: v.string(),
    updatedAt: v.number(),
  }).index("by_sourceKey", ["sourceKey"]),

  sources: defineTable({
    canonicalId: v.string(),
    name: sourceName,
    baseUrl: v.string(),
    priority: v.number(),
    enabled: v.boolean(),
    degradedUntil: v.optional(v.number()),
  }).index("by_canonicalId", ["canonicalId"]),

  sourceEndpoints: defineTable({
    canonicalId: v.string(),
    sourceId: v.id("sources"),
    kind: endpointKind,
    urlPattern: v.string(),
    pollProfile: v.optional(v.string()),
    parserVersion: v.string(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_sourceId", ["sourceId"]),

  rawFetches: defineTable({
    canonicalId: v.string(),
    sourceEndpointId: v.id("sourceEndpoints"),
    fetchedAt: v.number(),
    requestUrl: v.string(),
    statusCode: v.number(),
    contentHash: v.string(),
    stableHash: v.optional(v.string()),
    storageKey: v.string(),
    etag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
    durationMs: v.number(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_sourceEndpointId_fetchedAt", ["sourceEndpointId", "fetchedAt"])
    .index("by_contentHash", ["contentHash"]),

  normalizedRecords: defineTable({
    canonicalId: v.string(),
    sourceId: v.id("sources"),
    entityType,
    entityExternalId: v.string(),
    observedAt: v.number(),
    payload: v.any(),
    hash: v.string(),
    rawFetchId: v.optional(v.id("rawFetches")),
    rejected: v.optional(v.boolean()),
    rejectionReason: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_source_entity", ["sourceId", "entityType", "entityExternalId"])
    .index("by_hash", ["hash"]),

  externalRefs: defineTable({
    canonicalId: v.string(),
    entityType,
    entityId: v.string(),
    sourceId: v.id("sources"),
    externalId: v.string(),
    sourceUrl: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_entity", ["entityType", "entityId"])
    .index("by_source_external", ["sourceId", "entityType", "externalId"]),

  mergeDecisions: defineTable({
    canonicalId: v.string(),
    entityType,
    entityId: v.string(),
    field: v.string(),
    winnerSourceId: v.id("sources"),
    loserSourceIds: v.array(v.id("sources")),
    reason: v.string(),
    mergedAt: v.number(),
    sourceCandidates: v.optional(v.any()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_entity_field", ["entityType", "entityId", "field"]),

  divergenceAlerts: defineTable({
    canonicalId: v.string(),
    entityType,
    entityId: v.string(),
    field: v.string(),
    severity: divergenceSeverity,
    details: v.string(),
    openedAt: v.number(),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_open", ["resolvedAt"]),

  deadLetterQueue: defineTable({
    canonicalId: v.string(),
    sourceId: v.id("sources"),
    stage: v.string(),
    error: v.string(),
    payload: v.optional(v.any()),
    rawFetchId: v.optional(v.id("rawFetches")),
    createdAt: v.number(),
    resolvedAt: v.optional(v.number()),
  }).index("by_createdAt", ["createdAt"]),

  tournaments: defineTable({
    canonicalId: v.string(),
    slug: v.string(),
    name: v.string(),
    governingBody: v.string(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_slug", ["slug"]),

  seasons: defineTable({
    canonicalId: v.string(),
    tournamentId: v.id("tournaments"),
    year: v.number(),
    displayName: v.string(),
    status: seasonStatus,
    startAt: v.optional(v.number()),
    endAt: v.optional(v.number()),
    currentScheduleVersionId: v.optional(v.id("scheduleVersions")),
    pointsRules: v.optional(v.any()),
    tiebreakRules: v.optional(v.any()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_tournament_year", ["tournamentId", "year"]),

  scheduleVersions: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    version: v.number(),
    releasedAt: v.number(),
    sourceUrl: v.optional(v.string()),
    notes: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season_version", ["seasonId", "version"]),

  stages: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    type: stageType,
    name: v.string(),
    order: v.number(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season_order", ["seasonId", "order"]),

  groups: defineTable({
    canonicalId: v.string(),
    stageId: v.id("stages"),
    name: v.string(),
    teamIds: v.array(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_stage", ["stageId"]),

  venues: defineTable({
    canonicalId: v.string(),
    name: v.string(),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    country: v.optional(v.string()),
    timezone: v.optional(v.string()),
    aliases: v.optional(v.array(v.string())),
  }).index("by_canonicalId", ["canonicalId"]),

  teams: defineTable({
    canonicalId: v.string(),
    name: v.string(),
    shortName: v.optional(v.string()),
    abbr: v.optional(v.string()),
    slug: v.string(),
    primaryColor: v.optional(v.string()),
    secondaryColor: v.optional(v.string()),
    officialSiteUrl: v.optional(v.string()),
    aliases: v.optional(v.array(v.string())),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_slug", ["slug"]),

  teamSeasons: defineTable({
    canonicalId: v.string(),
    teamId: v.string(),
    seasonId: v.id("seasons"),
    groupId: v.optional(v.id("groups")),
    captainPlayerId: v.optional(v.string()),
    coach: v.optional(v.string()),
    owner: v.optional(v.string()),
    homeVenueIds: v.optional(v.array(v.string())),
    status: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_team_season", ["teamId", "seasonId"]),

  players: defineTable({
    canonicalId: v.string(),
    fullName: v.string(),
    displayName: v.optional(v.string()),
    slug: v.string(),
    dob: v.optional(v.number()),
    nationality: v.optional(v.string()),
    battingStyle: v.optional(v.string()),
    bowlingStyle: v.optional(v.string()),
    primaryRole: v.optional(v.string()),
    secondaryRoles: v.optional(v.array(v.string())),
    isOverseas: v.optional(v.boolean()),
    profileImageUrl: v.optional(v.string()),
    bio: v.optional(v.string()),
    aliases: v.optional(v.array(v.string())),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_slug", ["slug"]),

  squadMemberships: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    teamId: v.string(),
    playerId: v.string(),
    status: squadStatus,
    acquisitionType: v.optional(acquisitionType),
    joinedAt: v.optional(v.number()),
    leftAt: v.optional(v.number()),
    shirtNumber: v.optional(v.number()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_team_season", ["teamId", "seasonId"])
    .index("by_player_season", ["playerId", "seasonId"]),

  rosterChanges: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    teamId: v.string(),
    playerId: v.string(),
    type: rosterChangeType,
    effectiveAt: v.number(),
    sourceUrl: v.optional(v.string()),
    notes: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season", ["seasonId"]),

  matches: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    stageId: v.optional(v.id("stages")),
    groupId: v.optional(v.id("groups")),
    scheduleVersionId: v.optional(v.id("scheduleVersions")),
    officialMatchNumber: v.optional(v.number()),
    displayTitle: v.optional(v.string()),
    homeTeamId: v.string(),
    awayTeamId: v.string(),
    venueId: v.optional(v.string()),
    scheduledStartAt: v.number(),
    actualStartAt: v.optional(v.number()),
    status: matchStatus,
    tossWinnerTeamId: v.optional(v.string()),
    tossDecision: v.optional(tossDecision),
    winnerTeamId: v.optional(v.string()),
    resultType: v.optional(resultType),
    marginRuns: v.optional(v.number()),
    marginWickets: v.optional(v.number()),
    dlsApplied: v.optional(v.boolean()),
    superOver: v.optional(v.boolean()),
    playerOfMatchPlayerId: v.optional(v.string()),
    lastCanonicalSeq: v.number(),
    lastUpdatedAt: v.number(),
    /** External ids for pollers */
    cricbuzzMatchId: v.optional(v.string()),
    espnSeriesId: v.optional(v.string()),
    espnMatchId: v.optional(v.string()),
    iplt20MatchId: v.optional(v.string()),
    pollingMatch: v.optional(v.boolean()),
    pollingLive: v.optional(v.boolean()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season", ["seasonId"])
    .index("by_season_status", ["seasonId", "status"])
    .index("by_scheduledStartAt", ["scheduledStartAt"]),

  matchLineups: defineTable({
    canonicalId: v.string(),
    matchId: v.string(),
    teamId: v.string(),
    captainPlayerId: v.optional(v.string()),
    wicketkeeperPlayerId: v.optional(v.string()),
    playingXIPlayerIds: v.array(v.string()),
    benchPlayerIds: v.array(v.string()),
    impactNomineePlayerIds: v.optional(v.array(v.string())),
    submittedAt: v.optional(v.number()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_match_team", ["matchId", "teamId"]),

  substitutionEvents: defineTable({
    canonicalId: v.string(),
    matchId: v.string(),
    teamId: v.string(),
    type: substitutionType,
    inPlayerId: v.string(),
    outPlayerId: v.string(),
    inningsNumber: v.number(),
    overNumber: v.number(),
    ballNumber: v.number(),
    reason: v.optional(v.string()),
    observedAt: v.number(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_match", ["matchId"]),

  innings: defineTable({
    canonicalId: v.string(),
    matchId: v.string(),
    number: v.number(),
    battingTeamId: v.string(),
    bowlingTeamId: v.string(),
    isSuperOver: v.boolean(),
    targetRuns: v.optional(v.number()),
    revisedTargetRuns: v.optional(v.number()),
    runs: v.number(),
    wickets: v.number(),
    legalBalls: v.number(),
    extras: v.number(),
    byes: v.optional(v.number()),
    legByes: v.optional(v.number()),
    wides: v.optional(v.number()),
    noBalls: v.optional(v.number()),
    runRate: v.optional(v.number()),
    requiredRunRate: v.optional(v.number()),
    state: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_match_number", ["matchId", "number"]),

  ballEvents: defineTable({
    canonicalId: v.string(),
    matchId: v.string(),
    inningsNumber: v.number(),
    seq: v.number(),
    overNumber: v.number(),
    ballInOver: v.number(),
    legalBallIndex: v.number(),
    strikerPlayerId: v.optional(v.string()),
    nonStrikerPlayerId: v.optional(v.string()),
    bowlerPlayerId: v.optional(v.string()),
    batRuns: v.number(),
    wides: v.number(),
    noBalls: v.number(),
    byes: v.number(),
    legByes: v.number(),
    penaltyRuns: v.number(),
    totalRuns: v.number(),
    isWicket: v.boolean(),
    dismissalType: v.optional(dismissalType),
    dismissedPlayerId: v.optional(v.string()),
    fielderPlayerIds: v.optional(v.array(v.string())),
    reviewUsed: v.optional(v.boolean()),
    reviewOutcome: v.optional(v.string()),
    shortText: v.optional(v.string()),
    sourceRefs: v.optional(v.any()),
    observedAt: v.number(),
    isCorrection: v.optional(v.boolean()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_match_seq", ["matchId", "seq"])
    .index("by_match_innings_seq", ["matchId", "inningsNumber", "seq"]),

  wicketEvents: defineTable({
    canonicalId: v.string(),
    ballEventId: v.string(),
    dismissalType: dismissalType,
    dismissedPlayerId: v.string(),
    creditedBowlerPlayerId: v.optional(v.string()),
    fielderPlayerIds: v.optional(v.array(v.string())),
  }).index("by_canonicalId", ["canonicalId"]),

  scoreSnapshots: defineTable({
    canonicalId: v.string(),
    matchId: v.string(),
    seq: v.number(),
    inningsNumber: v.number(),
    runs: v.number(),
    wickets: v.number(),
    legalBalls: v.number(),
    oversDisplay: v.optional(v.string()),
    currentBatters: v.optional(v.any()),
    currentBowler: v.optional(v.any()),
    partnership: v.optional(v.any()),
    lastFiveOvers: v.optional(v.any()),
    target: v.optional(v.number()),
    required: v.optional(v.any()),
    state: v.optional(v.string()),
    capturedAt: v.number(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_match_seq", ["matchId", "seq"]),

  matchEventLog: defineTable({
    matchId: v.string(),
    seq: v.number(),
    emittedAt: v.number(),
    type: v.string(),
    payload: v.any(),
  })
    .index("by_match_seq", ["matchId", "seq"])
    .index("by_match_type_seq", ["matchId", "type", "seq"]),

  liveMatchProjections: defineTable({
    matchId: v.string(),
    payload: v.any(),
    seq: v.number(),
    updatedAt: v.number(),
  }).index("by_matchId", ["matchId"]),

  standingsRows: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    teamId: v.string(),
    played: v.number(),
    won: v.number(),
    lost: v.number(),
    noResult: v.number(),
    points: v.number(),
    netRunRate: v.number(),
    position: v.number(),
    qualifiedStatus: v.optional(v.string()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season", ["seasonId"])
    .index("by_season_team", ["seasonId", "teamId"]),

  playerSeasonStats: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    playerId: v.string(),
    batting: v.optional(v.any()),
    bowling: v.optional(v.any()),
    fielding: v.optional(v.any()),
    splits: v.optional(v.any()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season_player", ["seasonId", "playerId"]),

  teamSeasonStats: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    teamId: v.string(),
    summary: v.optional(v.any()),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season_team", ["seasonId", "teamId"]),

  leaderboardEntries: defineTable({
    canonicalId: v.string(),
    seasonId: v.id("seasons"),
    category: v.string(),
    rank: v.number(),
    entityType: v.string(),
    entityId: v.string(),
    value: v.number(),
  })
    .index("by_canonicalId", ["canonicalId"])
    .index("by_season_category", ["seasonId", "category"]),
});

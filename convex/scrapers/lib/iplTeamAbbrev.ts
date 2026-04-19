/**
 * Map Cricbuzz / broadcast short codes to substrings that appear in our
 * `teams.slug` values (from IPL fixture ingestion).
 */
export const IPL_SHORT_SLUG_HINT: Record<string, string> = {
  CSK: "chennai",
  MI: "mumbai",
  DC: "delhi",
  GT: "gujarat",
  KKR: "kolkata",
  LSG: "lucknow",
  PBKS: "punjab",
  RR: "rajasthan",
  RCB: "royal",
  SRH: "sunrisers",
};

export function normalizeShort(s: string): string {
  return s.trim().toUpperCase();
}

/** True if DB team slug matches CB-style short name (e.g. CSK vs chennai-super-kings). */
export function slugMatchesShort(dbSlug: string, shortName: string): boolean {
  const key = normalizeShort(shortName);
  const hint = IPL_SHORT_SLUG_HINT[key];
  if (hint) return dbSlug.toLowerCase().includes(hint);
  const compact = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return compact.length > 0 && dbSlug.toLowerCase().includes(compact);
}

export function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

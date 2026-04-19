function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

async function sha256Utf8(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return bufferToHex(digest);
}

export async function contentHash(body: string): Promise<string> {
  return sha256Utf8(body);
}

/** Strip volatile fragments for dedup across UA/cookie noise. */
export async function stableHash(body: string): Promise<string> {
  const stripped = body
    .replace(/\b\d{10,13}\b/g, "N")
    .replace(/"etag"\s*:\s*"[^"]+"/gi, '"etag":"X"')
    .replace(/\s+/g, " ")
    .trim();
  return sha256Utf8(stripped);
}

const lastHit = new Map<string, number>();

export async function throttleHost(hostname: string, minIntervalMs: number): Promise<void> {
  const now = Date.now();
  const last = lastHit.get(hostname) ?? 0;
  const wait = Math.max(0, minIntervalMs - (now - last));
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait + Math.floor(Math.random() * 200)));
  }
  lastHit.set(hostname, Date.now());
}

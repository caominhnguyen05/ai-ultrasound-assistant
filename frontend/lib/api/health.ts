export type HealthResult = { kind: "ok" } | { kind: "db_error" } | { kind: "unreachable" };

export async function fetchHealth(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 60_000,
): Promise<HealthResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${baseUrl}/api/health`, { signal: controller.signal });
    const body: unknown = await response.json();
    const db =
      typeof body === "object" && body !== null && "db" in body
        ? (body as { db: unknown }).db
        : undefined;
    if (response.status === 200 && db === "ok") return { kind: "ok" };
    if (response.status === 503 && db === "error") return { kind: "db_error" };
    return { kind: "unreachable" };
  } catch {
    return { kind: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

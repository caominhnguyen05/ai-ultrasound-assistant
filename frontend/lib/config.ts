export function getApiBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ?? "";
  const url = raw.replace(/\/+$/, "");
  return url === "" ? null : url;
}

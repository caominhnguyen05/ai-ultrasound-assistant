import type { NextRequest } from "next/server";

import { auth0 } from "@/lib/auth/auth0";
import { authDisabled, backendUrl } from "@/lib/auth/backend";

// Node.js is the default runtime; `runtime` segment config is rejected with cacheComponents.
export const maxDuration = 300;

const REQUEST_HEADERS = ["content-type", "content-length", "range", "accept", "if-none-match", "if-modified-since"];
const RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-disposition",
  "content-range",
  "accept-ranges",
  "cache-control",
  "etag",
  "last-modified",
  "location",
];

function json(status: number, code: string, message_vi: string): Response {
  return Response.json({ code, message_vi }, { status });
}

type Ctx = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, { params }: Ctx): Promise<Response> {
  const { path } = await params;
  const url = backendUrl(path, request.nextUrl.search);
  if (url === null) return json(404, "not_found", "Không tìm thấy.");

  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const isHealth = path.length === 1 && path[0] === "health";
  if (!isHealth && !authDisabled()) {
    const session = await auth0.getSession();
    if (!session) return json(401, "unauthenticated", "Cần đăng nhập.");
    try {
      const { token } = await auth0.getAccessToken();
      headers.set("authorization", `Bearer ${token}`);
    } catch {
      return json(401, "unauthenticated", "Cần đăng nhập.");
    }
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.body !== null;
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
      cache: "no-store",
      ...(hasBody ? { duplex: "half" } : {}),
    } as RequestInit);
  } catch {
    return json(502, "backend_unreachable", "Không kết nối được máy chủ.");
  }

  const out = new Headers();
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) out.set(name, value);
  }
  // fetch() already decoded a compressed body, so the upstream length no longer matches it.
  if (upstream.headers.has("content-encoding")) out.delete("content-length");
  const nullBody = upstream.status === 204 || upstream.status === 304 || upstream.status < 200 || (upstream.status >= 300 && upstream.status < 400);
  return new Response(nullBody || request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers: out,
  });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
export const HEAD = forward;

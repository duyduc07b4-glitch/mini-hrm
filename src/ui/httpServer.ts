// Lớp UI — bộ chuyển đổi HTTP: biến http.IncomingMessage thành HandlerRequest
// cho handlers.ts và ghi HandlerResponse ra. Chỉ dùng node:http (không framework).
import { createServer, type IncomingMessage, type Server } from "node:http";
import { handleRequest, type Services } from "./handlers.js";

function parseSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "session") {
      return rest.join("=") || null;
    }
  }
  return null;
}

async function readBody(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) {
    return {};
  }
  const contentType = req.headers["content-type"] ?? "";
  if (contentType.includes("application/json")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        return parsed as Record<string, unknown>;
      }
      return {};
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(raw);
  const out: Record<string, unknown> = {};
  for (const [key, value] of params) {
    out[key] = value;
  }
  return out;
}

export function createHrmServer(services: Services): Server {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const body = await readBody(req);
      const response = await handleRequest(services, {
        method: req.method ?? "GET",
        path: url.pathname,
        query: url.searchParams,
        body,
        token: parseSessionCookie(req.headers.cookie),
      });
      res.writeHead(response.status, {
        "Content-Type": response.contentType,
        ...response.headers,
      });
      res.end(response.body);
    } catch {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ code: "INTERNAL", message: "Lỗi máy chủ nội bộ" }));
    }
  });
}

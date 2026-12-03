import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";
import { isNonPublicAddress } from "./publicAddress.js";

export async function resolvePinnedPublicAddress(hostname: string, timeoutMs = 5_000): Promise<{ address: string; family: number }> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const lookup = dns.promises.lookup(hostname, { all: true });
  const addresses = await Promise.race([
    lookup,
    new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => reject(new Error("AUDIT_FETCH_TIMEOUT")), Math.max(1, timeoutMs));
    }),
  ]).finally(() => clearTimeout(timeout));
  if (!addresses.length || addresses.some(({ address }) => isNonPublicAddress(address))) throw new Error("PRIVATE_AUDIT_URL");
  return addresses[0];
}

export const MAX_AUDIT_RESPONSE_BYTES = 4 * 1024 * 1024;

// Bound streaming bytes, not just Content-Length (which can be absent or false).
export function limitAuditBody(stream: ReadableStream<Uint8Array>, maxBytes = MAX_AUDIT_RESPONSE_BYTES) {
  let total = 0;
  return stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maxBytes) {
        controller.error(new Error("AUDIT_RESPONSE_TOO_LARGE"));
        return;
      }
      controller.enqueue(chunk);
    },
  }));
}

/** Fetch an HTTPS resource while pinning the socket lookup to the address we validated. */
export async function fetchPinnedPublic(url: string, method: "GET" | "HEAD", timeoutMs: number): Promise<Response> {
  const startedAt = Date.now();
  const parsed = new URL(url);
  if (!(["http:", "https:"].includes(parsed.protocol)) || parsed.username || parsed.password) throw new Error("INVALID_AUDIT_URL");
  const pinned = await resolvePinnedPublicAddress(parsed.hostname, timeoutMs);
  const remainingTimeoutMs = timeoutMs - (Date.now() - startedAt);
  if (remainingTimeoutMs <= 0) throw new Error("AUDIT_FETCH_TIMEOUT");

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => request.destroy(new Error("AUDIT_FETCH_TIMEOUT")), remainingTimeoutMs);
    const requestFn = parsed.protocol === "https:" ? https.request : http.request;
    const request = requestFn(parsed, {
      method,
      headers: { "user-agent": "BennieStudioWebsiteAudit/1.0", accept: "text/html,application/xhtml+xml" },
      timeout: remainingTimeoutMs,
      lookup: (_hostname, options, callback) => {
        if (options && typeof options === "object" && "all" in options && options.all) callback(null, [pinned]);
        else callback(null, pinned.address, pinned.family);
      },
    }, (incoming) => {
      const headers = new Headers();
      for (const [key, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value)) for (const entry of value) headers.append(key, entry);
        else if (value !== undefined) headers.set(key, value);
      }
      const status = incoming.statusCode || 502;
      const body = method === "HEAD" || [204, 205, 304].includes(status)
        ? null
        : limitAuditBody(Readable.toWeb(incoming) as ReadableStream<Uint8Array>);
      if (!body) clearTimeout(timeout);
      else {
        incoming.once("end", () => clearTimeout(timeout));
        incoming.once("close", () => clearTimeout(timeout));
      }
      resolve(new Response(body, { status, statusText: incoming.statusMessage, headers }));
    });
    request.on("error", (error) => { clearTimeout(timeout); reject(error); });
    request.end();
  });
}

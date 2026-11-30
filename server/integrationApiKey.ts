import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const API_KEY_PATTERN = /^gros_[a-f0-9]{12}\.[A-Za-z0-9_-]{32}$/;
const HASH_PATTERN = /^[a-f0-9]{64}$/;

export function generateIntegrationApiKey(): string {
  const prefix = `gros_${randomBytes(6).toString("hex")}`;
  const secret = randomBytes(24).toString("base64url");
  return `${prefix}.${secret}`;
}

export function isValidIntegrationApiKey(value: unknown): value is string {
  return typeof value === "string" && API_KEY_PATTERN.test(value);
}

export function hashIntegrationApiKey(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function matchesIntegrationApiKey(value: string, expectedHash: unknown): boolean {
  if (!isValidIntegrationApiKey(value) || typeof expectedHash !== "string" || !HASH_PATTERN.test(expectedHash)) return false;
  const actual = Buffer.from(hashIntegrationApiKey(value), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return timingSafeEqual(actual, expected);
}

import crypto from "node:crypto";
import type { UserSession } from "@/types/event";

export const SESSION_COOKIE_NAME = "hojohborolo_session";

interface StoredTokenPayload extends UserSession {
  exp: number;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function fromBase64Url(input: string): Buffer {
  const padded =
    input.replaceAll("-", "+").replaceAll("_", "/") +
    "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

function signHmac(data: string, secret: string): string {
  return toBase64Url(
    crypto.createHmac("sha256", secret).update(data).digest()
  );
}

/**
 * Constant-time string comparison using SHA-256 digests so differing lengths
 * never throw or leak length/prefix timing information.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signSession(
  user: UserSession,
  secret: string,
  ttlSeconds: number = 12 * 60 * 60,
  nowMs: number = Date.now()
): string {
  const payload: StoredTokenPayload = {
    email: user.email,
    role: user.role,
    displayName: user.displayName,
    teamId: user.teamId,
    exp: Math.floor(nowMs / 1000) + ttlSeconds,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = signHmac(encodedPayload, secret);
  return `${encodedPayload}.${sig}`;
}

export function verifySession(
  token: string,
  secret: string,
  nowMs: number = Date.now()
): UserSession | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = signHmac(encodedPayload, secret);
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const raw = fromBase64Url(encodedPayload).toString("utf8");
    const parsed = JSON.parse(raw) as Partial<StoredTokenPayload>;
    if (
      typeof parsed.email !== "string" ||
      (parsed.role !== "admin" && parsed.role !== "team") ||
      typeof parsed.displayName !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (Math.floor(nowMs / 1000) >= parsed.exp) {
      return null;
    }

    return {
      email: parsed.email,
      role: parsed.role,
      displayName: parsed.displayName,
      teamId: typeof parsed.teamId === "string" ? parsed.teamId : null,
    };
  } catch {
    return null;
  }
}

export interface RateLimiter {
  check(key: string, nowMs?: number): { allowed: boolean; retryAfterSec: number };
  reset(key: string): void;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxAttempts: number;
}): RateLimiter {
  const attempts = new Map<string, number[]>();

  return {
    check(key: string, nowMs: number = Date.now()) {
      const cutoff = nowMs - options.windowMs;
      const prev = (attempts.get(key) ?? []).filter((ts) => ts > cutoff);

      if (prev.length >= options.maxAttempts) {
        const oldest = prev[0];
        const retryAfterSec = Math.max(
          1,
          Math.ceil((oldest + options.windowMs - nowMs) / 1000)
        );
        attempts.set(key, prev);
        return { allowed: false, retryAfterSec };
      }

      prev.push(nowMs);
      attempts.set(key, prev);
      return { allowed: true, retryAfterSec: 0 };
    },
    reset(key: string) {
      attempts.delete(key);
    },
  };
}

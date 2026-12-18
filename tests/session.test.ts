import { describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  createRateLimiter,
  signSession,
  verifySession,
} from "@/lib/session";
import type { UserSession } from "@/types/event";

const SECRET = "test-secret-key-at-least-32-chars-long";

describe("session signing & verification", () => {
  const sampleUser: UserSession = {
    email: "team01.leader@hojohborolo.local",
    role: "team",
    displayName: "Team 01 Leader",
    teamId: "team-01",
  };

  it("signs and verifies a valid session token", () => {
    const now = 1_700_000_000_000;
    const token = signSession(sampleUser, SECRET, 3600, now);
    const verified = verifySession(token, SECRET, now + 1000);
    expect(verified).toEqual(sampleUser);
  });

  it("rejects tampered payloads or wrong secrets", () => {
    const now = 1_700_000_000_000;
    const token = signSession(sampleUser, SECRET, 3600, now);
    const [payload, sig] = token.split(".");
    const tamperedPayload =
      payload.slice(0, -1) + (payload.endsWith("A") ? "B" : "A");

    expect(verifySession(`${tamperedPayload}.${sig}`, SECRET, now)).toBeNull();
    expect(verifySession(token, "wrong-secret", now)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const now = 1_700_000_000_000;
    const token = signSession(sampleUser, SECRET, 60, now);
    expect(verifySession(token, SECRET, now + 61_000)).toBeNull();
  });

  it("compares strings in constant time regardless of length", () => {
    expect(constantTimeEqual("HOJO-T01-1926", "HOJO-T01-1926")).toBe(true);
    expect(constantTimeEqual("HOJO-T01-1926", "HOJO-T01-1927")).toBe(false);
    expect(constantTimeEqual("short", "much-longer-code")).toBe(false);
  });
});

describe("login rate limiter", () => {
  it("blocks after maxAttempts within the window and resets cleanly", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 });
    const t0 = 1_700_000_000_000;

    expect(limiter.check("ip:user", t0).allowed).toBe(true);
    expect(limiter.check("ip:user", t0 + 1000).allowed).toBe(true);
    expect(limiter.check("ip:user", t0 + 2000).allowed).toBe(true);

    const blocked = limiter.check("ip:user", t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // Allowed again after window passes
    expect(limiter.check("ip:user", t0 + 61_000).allowed).toBe(true);

    // Or immediately after reset
    limiter.reset("ip:user");
    expect(limiter.check("ip:user", t0 + 4000).allowed).toBe(true);
  });
});

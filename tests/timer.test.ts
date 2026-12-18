import { describe, expect, it } from "vitest";
import {
  computeRemainingMs,
  getEffectivePhase,
  isVotingWindowOpen,
} from "@/lib/scoring";

describe("timer & voting window helpers", () => {
  const baseNow = Date.parse("2026-12-19T10:00:00.000Z");

  it("computes remaining ms when presenting or voting is active", () => {
    const stage = {
      phase: "voting" as const,
      isPaused: false,
      remainingMsWhenPaused: null,
      timerEndsAt: new Date(baseNow + 30_000).toISOString(),
    };
    expect(computeRemainingMs(stage, baseNow)).toBe(30_000);
    expect(computeRemainingMs(stage, baseNow + 35_000)).toBe(0);
  });

  it("preserves frozen remaining ms when paused", () => {
    const stage = {
      phase: "presenting" as const,
      isPaused: true,
      remainingMsWhenPaused: 112_400,
      timerEndsAt: null,
      currentTeamId: "team-01",
    };
    expect(computeRemainingMs(stage, baseNow + 60_000)).toBe(112_400);
    expect(isVotingWindowOpen(stage, baseNow)).toBe(false);
  });

  it("derives effectivePhase = closed once running voting timer hits 0", () => {
    const stage = {
      phase: "voting" as const,
      isPaused: false,
      timerEndsAt: new Date(baseNow + 45_000).toISOString(),
    };
    expect(getEffectivePhase(stage, baseNow + 44_999)).toBe("voting");
    expect(getEffectivePhase(stage, baseNow + 45_000)).toBe("closed");
  });

  it("enforces 2s backend grace window and immediate rejection on force close", () => {
    const endsAt = new Date(baseNow + 45_000).toISOString();
    const openStage = {
      phase: "voting" as const,
      isPaused: false,
      currentTeamId: "team-03",
      timerEndsAt: endsAt,
    };

    // Within 45s
    expect(isVotingWindowOpen(openStage, baseNow + 40_000, 2_000)).toBe(true);
    // 1.5s past expiry (within 2s grace)
    expect(isVotingWindowOpen(openStage, baseNow + 46_500, 2_000)).toBe(true);
    // 2.1s past expiry (rejected)
    expect(isVotingWindowOpen(openStage, baseNow + 47_100, 2_000)).toBe(false);

    // Force close overrides immediately regardless of timerEndsAt
    const forceClosed = {
      ...openStage,
      phase: "closed" as const,
    };
    expect(isVotingWindowOpen(forceClosed, baseNow + 10_000, 2_000)).toBe(false);
  });
});

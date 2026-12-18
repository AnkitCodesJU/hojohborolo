"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BrandHeader } from "@/components/BrandHeader";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { Badge, Button, Card, Notice } from "@/components/ui";
import {
  EVENT_DATE,
  EVENT_EDITION,
  EVENT_NAME,
  EVENT_ORG,
  MAX_GRAND_TOTAL,
  MAX_OC_TOTAL,
  MAX_PEER_TOTAL,
  TOTAL_TEAMS,
} from "@/config/event";
import { useLiveEvent } from "@/hooks/useLiveEvent";
import type { LeaderboardResponse } from "@/types/event";

const PODIUM_BADGE: Record<number, { label: string; tone: "warning" | "neutral" }> = {
  1: { label: "1st Place", tone: "warning" },
  2: { label: "2nd Place", tone: "neutral" },
  3: { label: "3rd Place", tone: "neutral" },
};

export default function ResultsPage() {
  const { state, connectionMode, loading, error } = useLiveEvent();
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null
  );

  const isPublic = Boolean(state?.stageState.leaderboardPublic);
  const stageUpdatedAt = state?.stageState.updatedAt ?? "";

  const fetchResults = useCallback(async () => {
    try {
      const res = await fetch("/api/leaderboard", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as LeaderboardResponse;
      if (data.public) {
        setLeaderboard(data);
      } else {
        setLeaderboard(null);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, []);

  useEffect(() => {
    if (isPublic) {
      void fetchResults();
    } else {
      setLeaderboard(null);
    }
  }, [isPublic, stageUpdatedAt, fetchResults]);

  const presentedCount =
    state?.teams.filter((t) => t.hasPresented).length ?? 0;
  const totalTeams = state?.teams.length ?? TOTAL_TEAMS;
  const entries = leaderboard?.entries ?? [];
  const topThree = entries.slice(0, 3);

  return (
    <div className="min-h-screen">
      <BrandHeader connectionMode={connectionMode} showStageLink />

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E4DE] pb-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#1B5E37]">
              {EVENT_ORG}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#17181A]">
              {EVENT_NAME} · Official Results
            </h1>
            <p className="mt-1 text-sm text-[#6B6D70]">
              {EVENT_EDITION} · {EVENT_DATE}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isPublic && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void fetchResults()}
              >
                Refresh
              </Button>
            )}
            <Link
              href="/"
              className="text-sm font-medium text-[#1B5E37] underline-offset-4 hover:underline"
            >
              Judging portal
            </Link>
          </div>
        </div>

        {error && <Notice tone="danger" className="mt-6">{error}</Notice>}

        {loading ? (
          <div className="py-20 text-center text-sm text-[#8A8C8F]">
            Connecting…
          </div>
        ) : !isPublic || !leaderboard ? (
          <Card className="mt-8 px-6 py-16 text-center">
            <Badge>Standings locked</Badge>
            <h2 className="mt-4 text-lg font-semibold text-[#17181A]">
              Final results not yet published
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#6B6D70]">
              Standings will appear here automatically once published by the
              Organising Committee.
            </p>
            <p className="mt-6 font-mono text-xs tabular-nums text-[#8A8C8F]">
              {presentedCount} of {totalTeams} teams presented
            </p>
          </Card>
        ) : (
          <div className="mt-8 space-y-8">
            {topThree.length > 0 && (
              <section aria-label="Top 3 teams">
                <div className="grid gap-4 sm:grid-cols-3">
                  {topThree.map((entry, idx) => {
                    const podium = PODIUM_BADGE[entry.rank] ?? {
                      label: `Rank #${entry.rank}`,
                      tone: "neutral" as const,
                    };
                    return (
                      <Card
                        key={entry.teamId}
                        className={`p-5 ${
                          idx === 0 ? "border-[#D9A800]/60 bg-[#FFFDF7]" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={podium.tone}>{podium.label}</Badge>
                          <span className="font-mono text-xs tabular-nums text-[#8A8C8F]">
                            Team {entry.teamNumber}
                          </span>
                        </div>
                        <h2 className="mt-3 truncate text-base font-semibold text-[#17181A]">
                          {entry.teamName}
                        </h2>
                        <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-[#EEECE6] pt-3">
                          <span className="font-mono text-2xl font-semibold tabular-nums text-[#1B5E37]">
                            {entry.totalScore}
                            <span className="text-xs font-normal text-[#8A8C8F]">
                              /{MAX_GRAND_TOTAL}
                            </span>
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#6B6D70]">
                            OC {entry.ocScore}/{MAX_OC_TOTAL} · Peer{" "}
                            {entry.peerScore}/{MAX_PEER_TOTAL}
                          </span>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            )}

            <section aria-label="Full standings">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#17181A]">
                  Complete standings
                </h2>
                <p className="text-xs text-[#6B6D70]">
                  250-point model: Organising Committee ({MAX_OC_TOTAL}) + Peer
                  Voting ({MAX_PEER_TOTAL})
                </p>
              </div>
              <LeaderboardTable entries={entries} />
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

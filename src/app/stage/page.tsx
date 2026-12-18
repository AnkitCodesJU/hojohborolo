"use client";

import { useEffect, useMemo, useState } from "react";
import { BrandHeader } from "@/components/BrandHeader";
import { CountdownDisplay } from "@/components/CountdownDisplay";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { VoteCounterBar } from "@/components/VoteCounterBar";
import { Card, Notice } from "@/components/ui";
import { EVENT_EDITION, EVENT_NAME, EVENT_ORG } from "@/config/event";
import { useLiveEvent } from "@/hooks/useLiveEvent";
import type { LeaderboardResponse } from "@/types/event";

export default function StageProjectorPage() {
  const { state, remainingMs, effectivePhase, connectionMode, loading, error } =
    useLiveEvent();
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null
  );

  useEffect(() => {
    if (!state?.stageState.leaderboardPublic) {
      setLeaderboard(null);
      return;
    }
    fetch("/api/leaderboard", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LeaderboardResponse | null) => {
        if (data?.public) setLeaderboard(data);
      })
      .catch(() => {});
  }, [state?.stageState.leaderboardPublic, state?.stageState.updatedAt]);

  const currentTeam = useMemo(() => {
    if (!state?.stageState.currentTeamId) return null;
    return (
      state.teams.find((t) => t.id === state.stageState.currentTeamId) ?? null
    );
  }, [state]);

  const currentProgress = currentTeam
    ? state?.progressByTeam[currentTeam.id] ?? null
    : null;

  const showLeaderboard = Boolean(
    state?.stageState.leaderboardPublic &&
      leaderboard?.public &&
      effectivePhase === "idle"
  );

  return (
    <div className="flex min-h-screen flex-col">
      <BrandHeader connectionMode={connectionMode} />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-8 py-10 lg:px-12">
        {error && <Notice tone="danger" className="mb-6">{error}</Notice>}

        {loading ? (
          <div className="flex flex-1 items-center justify-center text-lg text-[#8A8C8F]">
            Connecting…
          </div>
        ) : showLeaderboard && leaderboard ? (
          <div className="space-y-8">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.12em] text-[#1B5E37]">
                {EVENT_NAME} · {EVENT_EDITION}
              </p>
              <h1 className="mt-2 text-5xl font-semibold tracking-tight text-[#17181A]">
                Standings
              </h1>
              <p className="mt-2 text-lg text-[#6B6D70]">
                Organising committee (60) + peer voting (190) = 250 points
              </p>
            </div>
            <LeaderboardTable entries={leaderboard.entries} size="lg" />
          </div>
        ) : !currentTeam || effectivePhase === "idle" ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="text-base font-medium uppercase tracking-[0.14em] text-[#1B5E37]">
              {EVENT_EDITION}
            </p>
            <h1 className="mt-4 text-7xl font-semibold tracking-tight text-[#17181A] md:text-8xl">
              {EVENT_NAME}
            </h1>
            <p className="mt-6 text-2xl text-[#6B6D70]">
              The next team will be on stage shortly.
            </p>
            <p className="mt-16 text-sm text-[#A3A5A8]">{EVENT_ORG}</p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col">
            <div>
              <p className="text-xl text-[#6B6D70]">
                Now presenting · Team {currentTeam.teamNumber}
              </p>
              <h1 className="mt-2 text-6xl font-semibold tracking-tight text-[#17181A] md:text-7xl">
                {currentTeam.name}
              </h1>
              {currentTeam.projectTitle &&
                currentTeam.projectTitle !== "TBA" && (
                  <p className="mt-3 text-2xl text-[#6B6D70]">
                    {currentTeam.projectTitle}
                  </p>
                )}
            </div>

            <div className="flex flex-1 items-center py-10">
              <div className="w-full">
                <CountdownDisplay
                  phase={effectivePhase}
                  remainingMs={remainingMs}
                  totalDurationMs={state?.stageState.timerDurationMs ?? 0}
                  isPaused={Boolean(state?.stageState.isPaused)}
                  size="projector"
                />
              </div>
            </div>

            <Card className="px-8 py-6">
              <VoteCounterBar progress={currentProgress} large />
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}

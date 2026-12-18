"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import { CountdownDisplay } from "@/components/CountdownDisplay";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { VoteCounterBar } from "@/components/VoteCounterBar";
import { Badge, Button, Card, CardHeader, Notice, Tabs } from "@/components/ui";
import { MAX_PEER_SCORE, MIN_SCORE } from "@/config/event";
import { useLiveEvent } from "@/hooks/useLiveEvent";
import type { LeaderboardResponse, UserSession } from "@/types/event";

type VoteTab = "podium" | "leaderboard";

const SCORE_OPTIONS = Array.from(
  { length: MAX_PEER_SCORE - MIN_SCORE + 1 },
  (_, idx) => MIN_SCORE + idx
);

export default function VotePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<VoteTab>("podium");

  const [selectedScore, setSelectedScore] = useState<number | null>(null);
  const [lastSyncedTargetId, setLastSyncedTargetId] = useState<string | null>(
    null
  );
  const [submittingVote, setSubmittingVote] = useState(false);
  const [voteFeedback, setVoteFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null
  );

  const {
    state,
    remainingMs,
    effectivePhase,
    connectionMode,
    loading,
    error,
    refresh,
  } = useLiveEvent();

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { user: UserSession | null }) => {
        if (!active) return;
        if (!data.user) {
          router.replace("/");
          return;
        }
        if (data.user.role === "admin") {
          router.replace("/admin");
          return;
        }
        setUser(data.user);
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) router.replace("/");
      });
    return () => {
      active = false;
    };
  }, [router]);

  const currentTeam = useMemo(() => {
    if (!state?.stageState.currentTeamId) return null;
    return (
      state.teams.find((t) => t.id === state.stageState.currentTeamId) ?? null
    );
  }, [state]);

  const currentProgress = currentTeam
    ? state?.progressByTeam[currentTeam.id] ?? null
    : null;

  const isMyTeamOnPodium = Boolean(
    user?.teamId && currentTeam && user.teamId === currentTeam.id
  );

  useEffect(() => {
    const targetId = state?.stageState.currentTeamId ?? null;
    if (targetId !== lastSyncedTargetId) {
      setLastSyncedTargetId(targetId);
      setSelectedScore(state?.myVote?.score ?? null);
      setVoteFeedback(null);
      return;
    }
    if (
      state?.myVote &&
      state.myVote.targetTeamId === targetId &&
      selectedScore === null
    ) {
      setSelectedScore(state.myVote.score);
    }
  }, [
    state?.stageState.currentTeamId,
    state?.myVote,
    lastSyncedTargetId,
    selectedScore,
  ]);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await fetch("/api/leaderboard", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as LeaderboardResponse;
      setLeaderboard(data);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const leaderboardPublic = Boolean(state?.stageState.leaderboardPublic);
  const stageUpdatedAt = state?.stageState.updatedAt ?? "";

  useEffect(() => {
    if (leaderboardPublic) {
      void fetchLeaderboard();
    } else if (stageUpdatedAt) {
      setLeaderboard({
        public: false,
        entries: [],
        updatedAt: stageUpdatedAt,
      });
    }
  }, [leaderboardPublic, stageUpdatedAt, fetchLeaderboard]);

  async function handleVoteSubmit(scoreValue: number) {
    if (!currentTeam) return;
    setSubmittingVote(true);
    setVoteFeedback(null);

    try {
      const res = await fetch("/api/votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetTeamId: currentTeam.id,
          score: scoreValue,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVoteFeedback({
          type: "error",
          text: data?.error || "Could not submit vote.",
        });
      } else {
        setSelectedScore(scoreValue);
        setVoteFeedback({
          type: "success",
          text: `Score of ${scoreValue}/${MAX_PEER_SCORE} saved. You can change it until voting closes.`,
        });
        await refresh();
      }
    } catch {
      setVoteFeedback({
        type: "error",
        text: "Network error. Please submit again.",
      });
    } finally {
      setSubmittingVote(false);
    }
  }

  if (!authChecked || loading) {
    return (
      <div className="min-h-screen">
        <BrandHeader user={user} connectionMode={connectionMode} />
        <main className="mx-auto max-w-2xl px-4 py-20 text-center text-sm text-[#8A8C8F]">
          Loading…
        </main>
      </div>
    );
  }

  const myTeam = state?.teams.find((t) => t.id === user?.teamId) ?? null;
  const presentedCount =
    state?.teams.filter((t) => t.hasPresented).length ?? 0;
  const hasVotedForCurrent = Boolean(
    state?.myVote && currentTeam && state.myVote.targetTeamId === currentTeam.id
  );
  const isPublic = Boolean(state?.stageState.leaderboardPublic);

  return (
    <div className="min-h-screen">
      <BrandHeader user={user} connectionMode={connectionMode} />

      <main className="mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-6">
        <div>
          <p className="text-xs text-[#8A8C8F]">Signed in as</p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[#17181A]">
            {myTeam ? myTeam.name : user?.displayName}
          </h1>
        </div>

        <Tabs<VoteTab>
          className="mt-6"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "podium", label: "Live stage" },
            {
              id: "leaderboard",
              label: "Leaderboard",
              badge: isPublic ? <Badge tone="success">Published</Badge> : undefined,
            },
          ]}
        />

        <div className="mt-6 space-y-4">
          {error && <Notice tone="danger">{error}</Notice>}

          {activeTab === "podium" ? (
            !currentTeam || effectivePhase === "idle" ? (
              <Card className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-[#17181A]">
                  No team on stage
                </p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[#6B6D70]">
                  This page updates automatically when the next presentation
                  begins.
                </p>
                <p className="mt-5 font-mono text-xs tabular-nums text-[#8A8C8F]">
                  {presentedCount} of {state?.teams.length ?? 20} teams presented
                </p>
              </Card>
            ) : (
              <>
                <Card>
                  <div className="border-b border-[#EEECE6] px-5 py-4">
                    <p className="text-xs text-[#8A8C8F]">
                      On stage · Team {currentTeam.teamNumber}
                    </p>
                    <h2 className="mt-0.5 text-lg font-semibold text-[#17181A]">
                      {currentTeam.name}
                    </h2>
                    {currentTeam.projectTitle &&
                      currentTeam.projectTitle !== "TBA" && (
                        <p className="mt-0.5 text-sm text-[#6B6D70]">
                          {currentTeam.projectTitle}
                        </p>
                      )}
                  </div>
                  <div className="px-5 py-6">
                    <CountdownDisplay
                      phase={effectivePhase}
                      remainingMs={remainingMs}
                      totalDurationMs={state?.stageState.timerDurationMs ?? 0}
                      isPaused={Boolean(state?.stageState.isPaused)}
                      size="lg"
                    />
                  </div>
                  <div className="border-t border-[#EEECE6] px-5 py-4">
                    <VoteCounterBar progress={currentProgress} />
                  </div>
                </Card>

                {effectivePhase === "presenting" && (
                  <Notice title="Presentation in progress">
                    Voting opens when the presentation ends.
                  </Notice>
                )}

                {effectivePhase === "voting" && isMyTeamOnPodium && (
                  <Notice title="Your team is presenting">
                    Teams can&apos;t score their own project. Scores from the
                    other teams appear in the counter above.
                  </Notice>
                )}

                {effectivePhase === "voting" && !isMyTeamOnPodium && (
                  <Card>
                    <CardHeader
                      title={`Your score for ${currentTeam.name}`}
                      description="Tap a score (0 to 10) to save immediately · editable until voting closes"
                      action={
                        submittingVote ? (
                          <Badge tone="neutral">Saving…</Badge>
                        ) : hasVotedForCurrent && state?.myVote ? (
                          <Badge tone="success">
                            <Check className="h-3 w-3" />
                            Saved {state.myVote.score}
                          </Badge>
                        ) : undefined
                      }
                    />
                    <div className="space-y-4 px-5 py-5">
                      {state?.stageState.isPaused ? (
                        <Notice tone="danger">
                          Voting is paused by the organising committee.
                        </Notice>
                      ) : (
                        <>
                          <div
                            role="radiogroup"
                            aria-label="Score"
                            className="grid grid-cols-6 gap-1.5 sm:grid-cols-11"
                          >
                            {SCORE_OPTIONS.map((val) => {
                              const isPicked = selectedScore === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  role="radio"
                                  aria-checked={isPicked}
                                  disabled={submittingVote}
                                  onClick={() => {
                                    setSelectedScore(val);
                                    void handleVoteSubmit(val);
                                  }}
                                  className={`h-12 rounded-md border font-mono text-base font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5E37]/30 ${
                                    isPicked
                                      ? "border-[#1B5E37] bg-[#1B5E37] text-white"
                                      : "border-[#E2E0D9] bg-white text-[#17181A] hover:border-[#1B5E37]/50 hover:bg-[#F3F8F5]"
                                  }`}
                                >
                                  {val}
                                </button>
                              );
                            })}
                          </div>

                          {voteFeedback && (
                            <Notice
                              tone={
                                voteFeedback.type === "success"
                                  ? "success"
                                  : "danger"
                              }
                            >
                              {voteFeedback.text}
                            </Notice>
                          )}

                          {voteFeedback?.type === "error" &&
                            selectedScore !== null && (
                              <Button
                                variant="primary"
                                size="md"
                                className="w-full"
                                disabled={submittingVote}
                                onClick={() =>
                                  void handleVoteSubmit(selectedScore)
                                }
                              >
                                Retry saving score of {selectedScore}
                              </Button>
                            )}
                        </>
                      )}
                    </div>
                  </Card>
                )}

                {effectivePhase === "closed" && (
                  <Notice title={`Voting closed for ${currentTeam.name}`}>
                    {isMyTeamOnPodium
                      ? "Thanks for presenting. The next team will be called shortly."
                      : hasVotedForCurrent && state?.myVote
                      ? `Your score of ${state.myVote.score}/${MAX_PEER_SCORE} was recorded.`
                      : "Your team did not submit a score in this window."}
                  </Notice>
                )}
              </>
            )
          ) : !isPublic ? (
            <Card className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-[#17181A]">
                Leaderboard not yet published
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-[#6B6D70]">
                Standings are visible to the organising committee until the
                official reveal. This tab updates automatically.
              </p>
            </Card>
          ) : (
            <>
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#17181A]">
                    Standings
                  </h2>
                  <p className="text-[13px] text-[#6B6D70]">
                    Organising committee (60) + peer voting (190)
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void fetchLeaderboard()}
                >
                  Refresh
                </Button>
              </div>
              <LeaderboardTable
                entries={leaderboard?.entries ?? []}
                highlightTeamId={user?.teamId}
              />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

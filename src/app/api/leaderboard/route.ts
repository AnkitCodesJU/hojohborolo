import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { DatabaseConfigError, query } from "@/lib/db";
import { isMemoryDbEnabled, memoryStore } from "@/lib/memoryStore";
import { aggregateLeaderboard, type VoteRecord } from "@/lib/scoring";
import type { LeaderboardResponse, TeamDTO } from "@/types/event";

export const dynamic = "force-dynamic";

interface DbTeamRow {
  id: string;
  team_number: number;
  name: string;
  project_title: string;
  has_presented: boolean;
  presented_at: Date | string | null;
}

interface DbVoteRow {
  target_team_id: string;
  voter_key: string;
  voter_role: "admin" | "team";
  voter_team_id: string | null;
  score: number;
}

export async function GET() {
  try {
    const session = await getSession();

    if (isMemoryDbEnabled()) {
      return NextResponse.json(memoryStore.getLeaderboard(session), {
        headers: { "Cache-Control": "no-store" },
      });
    }
    const stageRes = await query<{
      leaderboard_public: boolean;
      updated_at: Date | string;
    }>("SELECT leaderboard_public, updated_at FROM stage_state WHERE id = 1");

    const stage = stageRes.rows[0];
    const isPublic = Boolean(stage?.leaderboard_public);
    const updatedAt = stage?.updated_at
      ? new Date(stage.updated_at).toISOString()
      : new Date().toISOString();

    if (session?.role !== "admin" && !isPublic) {
      const locked: LeaderboardResponse = {
        public: false,
        entries: [],
        updatedAt,
      };
      return NextResponse.json(locked, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const [teamsRes, votesRes] = await Promise.all([
      query<DbTeamRow>(
        `SELECT id, team_number, name, project_title, has_presented, presented_at
         FROM teams
         ORDER BY team_number ASC`
      ),
      query<DbVoteRow>(
        `SELECT target_team_id, voter_key, voter_role, voter_team_id, score
         FROM votes`
      ),
    ]);

    const teams: TeamDTO[] = teamsRes.rows.map((t) => ({
      id: t.id,
      teamNumber: Number(t.team_number),
      name: t.name,
      projectTitle: t.project_title,
      hasPresented: Boolean(t.has_presented),
      presentedAt: t.presented_at
        ? new Date(t.presented_at).toISOString()
        : null,
    }));

    const votes: VoteRecord[] = votesRes.rows.map((v) => ({
      targetTeamId: v.target_team_id,
      voterKey: v.voter_key,
      voterRole: v.voter_role,
      voterTeamId: v.voter_team_id,
      score: Number(v.score),
    }));

    const entries = aggregateLeaderboard(teams, votes);

    const response: LeaderboardResponse = {
      public: isPublic,
      entries,
      updatedAt,
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof DatabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json(
      { error: "Failed to load leaderboard." },
      { status: 500 }
    );
  }
}

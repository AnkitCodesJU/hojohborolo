import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { VOTING_NETWORK_GRACE_MS } from "@/config/event";
import { requireSession } from "@/lib/auth";
import { DatabaseConfigError, withTransaction } from "@/lib/db";
import { isMemoryDbEnabled, memoryStore } from "@/lib/memoryStore";
import { isVotingWindowOpen, validateVoteSubmission } from "@/lib/scoring";
import {
  buildVoterKey,
  type DbStageRow,
  mapStageRow,
} from "@/lib/stateBuilder";

export const dynamic = "force-dynamic";

const voteSchema = z.object({
  targetTeamId: z.string().trim().min(1).max(64),
  score: z.number().int(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSession();
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await req.json().catch(() => null);
    const parsed = voteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vote payload. Score must be a whole integer." },
        { status: 400 }
      );
    }

    const { targetTeamId, score } = parsed.data;

    if (isMemoryDbEnabled()) {
      const memResult = memoryStore.submitVote(session, targetTeamId, score);
      if (!memResult.ok) {
        return NextResponse.json(
          { error: memResult.error },
          { status: memResult.status }
        );
      }
      return NextResponse.json(memResult);
    }

    const validation = validateVoteSubmission({
      role: session.role,
      voterTeamId: session.teamId,
      targetTeamId,
      score,
    });
    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.error },
        { status: validation.status }
      );
    }

    const result = await withTransaction(async (client) => {
      const stageRes = await client.query<
        DbStageRow & { server_now: Date | string }
      >(
        `SELECT phase, current_team_id, timer_duration_ms, timer_ends_at,
                remaining_ms_when_paused, is_paused, auto_open_voting,
                leaderboard_public, updated_at, NOW() AS server_now
         FROM stage_state
         WHERE id = 1
         FOR SHARE`
      );

      const row = stageRes.rows[0];
      if (!row) {
        return {
          ok: false as const,
          status: 503,
          error: "Stage state is not initialized.",
        };
      }

      const stage = mapStageRow(row);
      const serverNow = new Date(row.server_now).getTime();

      if (stage.currentTeamId !== targetTeamId) {
        return {
          ok: false as const,
          status: 409,
          error: "This team is no longer on the active voting podium.",
        };
      }

      if (!isVotingWindowOpen(stage, serverNow, VOTING_NETWORK_GRACE_MS)) {
        const reason = stage.isPaused
          ? "Voting is currently paused by an admin."
          : "Voting lines are closed.";
        return {
          ok: false as const,
          status: 403,
          error: reason,
        };
      }

      const voterKey = buildVoterKey(session);
      const upsertRes = await client.query<{ updated_at: Date | string }>(
        `INSERT INTO votes (
           target_team_id, voter_key, voter_role, voter_team_id, voter_email, score
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (target_team_id, voter_key) DO UPDATE
         SET score = EXCLUDED.score,
             voter_email = EXCLUDED.voter_email,
             updated_at = NOW()
         RETURNING updated_at`,
        [
          targetTeamId,
          voterKey,
          session.role,
          session.role === "team" ? session.teamId : null,
          session.email,
          validation.score,
        ]
      );

      return {
        ok: true as const,
        targetTeamId,
        score: validation.score,
        updatedAt: new Date(upsertRes.rows[0].updated_at).toISOString(),
      };
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DatabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("POST /api/votes error:", err);
    return NextResponse.json(
      { error: "Failed to record vote. Please try again." },
      { status: 500 }
    );
  }
}

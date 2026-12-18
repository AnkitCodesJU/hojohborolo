import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  PRESENTATION_DURATION_MS,
  VOTING_DURATION_MS,
} from "@/config/event";
import { requireAdmin } from "@/lib/auth";
import { DatabaseConfigError, withTransaction } from "@/lib/db";
import { isMemoryDbEnabled, memoryStore } from "@/lib/memoryStore";
import { type DbStageRow, fetchLiveState } from "@/lib/stateBuilder";

export const dynamic = "force-dynamic";

const stageActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("select_team"),
    teamId: z.string().trim().min(1),
  }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("reset_timer") }),
  z.object({
    action: z.literal("start_voting"),
    expectedPhase: z.enum(["presenting", "closed", "idle"]).optional(),
    expectedTeamId: z.string().optional(),
  }),
  z.object({ action: z.literal("force_close") }),
  z.object({
    action: z.literal("close_if_expired"),
    expectedTeamId: z.string().optional(),
  }),
  z.object({ action: z.literal("reopen_voting") }),
  z.object({ action: z.literal("clear_podium") }),
  z.object({
    action: z.literal("toggle_auto_open"),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("toggle_leaderboard"),
    isPublic: z.boolean(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (!auth.ok) return auth.response;

    const body = await req.json().catch(() => null);
    const parsed = stageActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stage action." },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (isMemoryDbEnabled()) {
      const memOutcome = memoryStore.applyStageAction(auth.session, payload);
      if (!memOutcome.ok) {
        return NextResponse.json(
          { error: memOutcome.error },
          { status: memOutcome.status }
        );
      }
      return NextResponse.json({ ok: true, state: memOutcome.state });
    }

    const outcome = await withTransaction(async (client) => {
      const stageRes = await client.query<
        DbStageRow & { server_now: Date | string }
      >(
        `SELECT phase, current_team_id, timer_duration_ms, timer_ends_at,
                remaining_ms_when_paused, is_paused, auto_open_voting,
                leaderboard_public, updated_at, NOW() AS server_now
         FROM stage_state
         WHERE id = 1
         FOR UPDATE`
      );

      const stage = stageRes.rows[0];
      if (!stage) {
        return {
          ok: false as const,
          status: 503,
          error: "stage_state is not initialized.",
        };
      }

      const serverNow = new Date(stage.server_now).getTime();

      switch (payload.action) {
        case "select_team": {
          const teamCheck = await client.query<{ id: string }>(
            "SELECT id FROM teams WHERE id = $1",
            [payload.teamId]
          );
          if (teamCheck.rowCount === 0) {
            return {
              ok: false as const,
              status: 404,
              error: "Selected team not found.",
            };
          }

          await client.query(
            `UPDATE stage_state
             SET phase = 'presenting',
                 current_team_id = $1,
                 timer_duration_ms = $2,
                 timer_ends_at = NOW() + ($2 * INTERVAL '1 millisecond'),
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`,
            [payload.teamId, PRESENTATION_DURATION_MS]
          );
          break;
        }

        case "pause": {
          if (stage.phase !== "presenting" && stage.phase !== "voting") {
            return {
              ok: false as const,
              status: 400,
              error: "Timer can only be paused while presenting or voting.",
            };
          }
          if (stage.is_paused) {
            break;
          }
          const endsAtMs = stage.timer_ends_at
            ? new Date(stage.timer_ends_at).getTime()
            : serverNow;
          const remainingMs = Math.max(0, Math.round(endsAtMs - serverNow));

          await client.query(
            `UPDATE stage_state
             SET remaining_ms_when_paused = $1,
                 timer_ends_at = NULL,
                 is_paused = TRUE,
                 updated_at = NOW()
             WHERE id = 1`,
            [remainingMs]
          );
          break;
        }

        case "resume": {
          if (stage.phase !== "presenting" && stage.phase !== "voting") {
            return {
              ok: false as const,
              status: 400,
              error: "No active timer to resume.",
            };
          }
          if (!stage.is_paused) {
            break;
          }
          const remaining = Math.max(0, Number(stage.remaining_ms_when_paused ?? 0));
          await client.query(
            `UPDATE stage_state
             SET timer_ends_at = NOW() + ($1 * INTERVAL '1 millisecond'),
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`,
            [remaining]
          );
          break;
        }

        case "reset_timer": {
          if (stage.phase !== "presenting" && stage.phase !== "voting") {
            return {
              ok: false as const,
              status: 400,
              error: "Start a presentation or voting round before resetting.",
            };
          }
          const duration =
            stage.phase === "presenting"
              ? PRESENTATION_DURATION_MS
              : VOTING_DURATION_MS;
          await client.query(
            `UPDATE stage_state
             SET timer_duration_ms = $1,
                 timer_ends_at = NOW() + ($1 * INTERVAL '1 millisecond'),
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`,
            [duration]
          );
          break;
        }

        case "start_voting": {
          if (!stage.current_team_id) {
            return {
              ok: false as const,
              status: 400,
              error: "Select a presenting team before opening voting.",
            };
          }
          // Idempotency guard for simultaneous auto-open triggers across admin tabs
          if (
            payload.expectedPhase &&
            stage.phase !== payload.expectedPhase
          ) {
            break;
          }
          if (
            payload.expectedTeamId &&
            stage.current_team_id !== payload.expectedTeamId
          ) {
            break;
          }

          await client.query(
            `UPDATE stage_state
             SET phase = 'voting',
                 timer_duration_ms = $1,
                 timer_ends_at = NOW() + ($1 * INTERVAL '1 millisecond'),
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`,
            [VOTING_DURATION_MS]
          );
          break;
        }

        case "force_close": {
          if (!stage.current_team_id) {
            return {
              ok: false as const,
              status: 400,
              error: "No team is currently on the podium.",
            };
          }
          await client.query(
            `UPDATE stage_state
             SET phase = 'closed',
                 timer_ends_at = NULL,
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`
          );
          await client.query(
            `UPDATE teams
             SET has_presented = TRUE,
                 presented_at = COALESCE(presented_at, NOW())
             WHERE id = $1`,
            [stage.current_team_id]
          );
          break;
        }

        case "close_if_expired": {
          if (
            stage.phase === "voting" &&
            !stage.is_paused &&
            stage.timer_ends_at !== null &&
            (!payload.expectedTeamId ||
              stage.current_team_id === payload.expectedTeamId)
          ) {
            const endsAtMs = new Date(stage.timer_ends_at).getTime();
            if (serverNow >= endsAtMs) {
              await client.query(
                `UPDATE stage_state
                 SET phase = 'closed',
                     timer_ends_at = NULL,
                     remaining_ms_when_paused = NULL,
                     is_paused = FALSE,
                     updated_at = NOW()
                 WHERE id = 1`
              );
              if (stage.current_team_id) {
                await client.query(
                  `UPDATE teams
                   SET has_presented = TRUE,
                       presented_at = COALESCE(presented_at, NOW())
                   WHERE id = $1`,
                  [stage.current_team_id]
                );
              }
            }
          }
          break;
        }

        case "reopen_voting": {
          if (!stage.current_team_id) {
            return {
              ok: false as const,
              status: 400,
              error: "Select a team before reopening voting.",
            };
          }
          await client.query(
            `UPDATE stage_state
             SET phase = 'voting',
                 timer_duration_ms = $1,
                 timer_ends_at = NOW() + ($1 * INTERVAL '1 millisecond'),
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`,
            [VOTING_DURATION_MS]
          );
          break;
        }

        case "clear_podium": {
          if (
            stage.current_team_id &&
            (stage.phase === "voting" || stage.phase === "closed")
          ) {
            await client.query(
              `UPDATE teams
               SET has_presented = TRUE,
                   presented_at = COALESCE(presented_at, NOW())
               WHERE id = $1`,
              [stage.current_team_id]
            );
          }
          await client.query(
            `UPDATE stage_state
             SET phase = 'idle',
                 current_team_id = NULL,
                 timer_duration_ms = $1,
                 timer_ends_at = NULL,
                 remaining_ms_when_paused = NULL,
                 is_paused = FALSE,
                 updated_at = NOW()
             WHERE id = 1`,
            [PRESENTATION_DURATION_MS]
          );
          break;
        }

        case "toggle_auto_open": {
          await client.query(
            `UPDATE stage_state
             SET auto_open_voting = $1,
                 updated_at = NOW()
             WHERE id = 1`,
            [payload.enabled]
          );
          break;
        }

        case "toggle_leaderboard": {
          await client.query(
            `UPDATE stage_state
             SET leaderboard_public = $1,
                 updated_at = NOW()
             WHERE id = 1`,
            [payload.isPublic]
          );
          break;
        }
      }

      const nextState = await fetchLiveState(auth.session, client);
      return { ok: true as const, state: nextState };
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status }
      );
    }

    return NextResponse.json({ ok: true, state: outcome.state });
  } catch (err) {
    if (err instanceof DatabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("POST /api/admin/stage error:", err);
    return NextResponse.json(
      { error: "Failed to update stage state." },
      { status: 500 }
    );
  }
}

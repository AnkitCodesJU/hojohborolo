import type { PoolClient } from "pg";
import { VOTING_NETWORK_GRACE_MS } from "@/config/event";
import { query } from "@/lib/db";
import { computeRemainingMs, getEffectivePhase } from "@/lib/scoring";
import type {
  LiveStateResponse,
  MyVoteDTO,
  StagePhase,
  StageStateDTO,
  TeamDTO,
  UserSession,
  VoteProgressDTO,
} from "@/types/event";

export interface DbStageRow {
  phase: StagePhase;
  current_team_id: string | null;
  timer_duration_ms: number;
  timer_ends_at: Date | string | null;
  remaining_ms_when_paused: number | null;
  is_paused: boolean;
  auto_open_voting: boolean;
  leaderboard_public: boolean;
  updated_at: Date | string;
}

interface DbTeamRow {
  id: string;
  team_number: number;
  name: string;
  project_title: string;
  has_presented: boolean;
  presented_at: Date | string | null;
}

interface DbProgressRow {
  team_id: string;
  peer_votes_count: number;
  admin_votes_count: number;
  updated_at: Date | string;
}

interface DbMyVoteRow {
  target_team_id: string;
  score: number;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function mapStageRow(row: DbStageRow): StageStateDTO {
  return {
    phase: row.phase,
    currentTeamId: row.current_team_id,
    timerDurationMs: Number(row.timer_duration_ms),
    timerEndsAt: toIso(row.timer_ends_at),
    remainingMsWhenPaused:
      row.remaining_ms_when_paused !== null
        ? Number(row.remaining_ms_when_paused)
        : null,
    isPaused: Boolean(row.is_paused),
    autoOpenVoting: Boolean(row.auto_open_voting),
    leaderboardPublic: Boolean(row.leaderboard_public),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

export function buildVoterKey(session: UserSession): string {
  return session.role === "team" && session.teamId
    ? `team:${session.teamId}`
    : `admin:${session.email.toLowerCase()}`;
}

export async function fetchLiveState(
  session: UserSession | null,
  client?: PoolClient
): Promise<LiveStateResponse> {
  const runQuery = client
    ? client.query.bind(client)
    : query;

  const [nowRes, stageRes, teamsRes, progressRes] = await Promise.all([
    runQuery<{ server_now: Date | string }>("SELECT NOW() AS server_now"),
    runQuery<DbStageRow>(
      `SELECT phase, current_team_id, timer_duration_ms, timer_ends_at,
              remaining_ms_when_paused, is_paused, auto_open_voting,
              leaderboard_public, updated_at
       FROM stage_state
       WHERE id = 1`
    ),
    runQuery<DbTeamRow>(
      `SELECT id, team_number, name, project_title, has_presented, presented_at
       FROM teams
       ORDER BY team_number ASC`
    ),
    runQuery<DbProgressRow>(
      `SELECT team_id, peer_votes_count, admin_votes_count, updated_at
       FROM team_vote_progress`
    ),
  ]);

  const serverNowRaw = nowRes.rows[0]?.server_now;
  const serverNow = serverNowRaw
    ? new Date(serverNowRaw).getTime()
    : Date.now();

  let stageRow = stageRes.rows[0];
  if (!stageRow) {
    throw new Error("stage_state row (id=1) is missing. Run npm run db:migrate.");
  }

  // Server-side lazy finalization on top-level reads once voting + grace window expires
  if (
    !client &&
    stageRow.phase === "voting" &&
    !stageRow.is_paused &&
    stageRow.timer_ends_at !== null
  ) {
    const endsAtMs = new Date(stageRow.timer_ends_at).getTime();
    if (!Number.isNaN(endsAtMs) && serverNow >= endsAtMs + VOTING_NETWORK_GRACE_MS) {
      const finalizedRes = await query<DbStageRow>(
        `UPDATE stage_state
         SET phase = 'closed',
             timer_ends_at = NULL,
             remaining_ms_when_paused = NULL,
             is_paused = FALSE,
             updated_at = NOW()
         WHERE id = 1
           AND phase = 'voting'
           AND is_paused = FALSE
           AND timer_ends_at IS NOT NULL
           AND NOW() >= timer_ends_at + ($1 * INTERVAL '1 millisecond')
         RETURNING phase, current_team_id, timer_duration_ms, timer_ends_at,
                   remaining_ms_when_paused, is_paused, auto_open_voting,
                   leaderboard_public, updated_at`,
        [VOTING_NETWORK_GRACE_MS]
      );
      if (finalizedRes.rows[0]) {
        stageRow = finalizedRes.rows[0];
        if (stageRow.current_team_id) {
          const teamUpdateRes = await query<{ presented_at: Date | string }>(
            `UPDATE teams
             SET has_presented = TRUE,
                 presented_at = COALESCE(presented_at, NOW())
             WHERE id = $1
             RETURNING presented_at`,
            [stageRow.current_team_id]
          );
          const updatedTeamRow = teamsRes.rows.find(
            (t) => t.id === stageRow.current_team_id
          );
          if (updatedTeamRow) {
            updatedTeamRow.has_presented = true;
            updatedTeamRow.presented_at =
              teamUpdateRes.rows[0]?.presented_at ?? new Date(serverNow);
          }
        }
      }
    }
  }

  const stageState = mapStageRow(stageRow);
  const effectivePhase = getEffectivePhase(stageState, serverNow);
  const remainingMs = computeRemainingMs(stageState, serverNow);

  const teams: TeamDTO[] = teamsRes.rows.map((t) => ({
    id: t.id,
    teamNumber: Number(t.team_number),
    name: t.name,
    projectTitle: t.project_title,
    hasPresented: Boolean(t.has_presented),
    presentedAt: toIso(t.presented_at),
  }));

  const progressByTeam: Record<string, VoteProgressDTO> = {};
  for (const row of progressRes.rows) {
    progressByTeam[row.team_id] = {
      teamId: row.team_id,
      peerVotesCount: Number(row.peer_votes_count),
      adminVotesCount: Number(row.admin_votes_count),
      updatedAt: toIso(row.updated_at) ?? new Date(serverNow).toISOString(),
    };
  }

  let myVote: MyVoteDTO | null = null;
  if (session && stageState.currentTeamId) {
    const voterKey = buildVoterKey(session);
    const voteRes = await runQuery<DbMyVoteRow>(
      `SELECT target_team_id, score, updated_at
       FROM votes
       WHERE target_team_id = $1 AND voter_key = $2
       LIMIT 1`,
      [stageState.currentTeamId, voterKey]
    );
    const voteRow = voteRes.rows[0];
    if (voteRow) {
      myVote = {
        targetTeamId: voteRow.target_team_id,
        score: Number(voteRow.score),
        updatedAt: toIso(voteRow.updated_at) ?? new Date(serverNow).toISOString(),
      };
    }
  }

  return {
    serverNow,
    effectivePhase,
    remainingMs,
    stageState,
    teams,
    progressByTeam,
    myVote,
  };
}

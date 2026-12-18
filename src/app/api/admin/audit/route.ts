import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { DatabaseConfigError, query } from "@/lib/db";
import { isMemoryDbEnabled, memoryStore } from "@/lib/memoryStore";
import type {
  AdminAuditResponse,
  AdminChecklistItem,
  AuditChecklistItem,
  DetailedVoteRow,
} from "@/types/event";

export const dynamic = "force-dynamic";

interface DbTeamRow {
  id: string;
  team_number: number;
  name: string;
}

interface DbAdminAccountRow {
  email: string;
  display_name: string;
}

interface DbVoteAuditRow {
  target_team_id: string;
  target_team_number: number;
  target_team_name: string;
  voter_role: "admin" | "team";
  voter_team_id: string | null;
  voter_team_number: number | null;
  voter_team_name: string | null;
  voter_email: string;
  voter_display_name: string | null;
  score: number;
  updated_at: Date | string;
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (!auth.ok) return auth.response;

    if (isMemoryDbEnabled()) {
      return NextResponse.json(memoryStore.getAudit(), {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const [stageRes, teamsRes, adminsRes, votesRes] = await Promise.all([
      query<{ current_team_id: string | null }>(
        "SELECT current_team_id FROM stage_state WHERE id = 1"
      ),
      query<DbTeamRow>(
        "SELECT id, team_number, name FROM teams ORDER BY team_number ASC"
      ),
      query<DbAdminAccountRow>(
        "SELECT email, display_name FROM accounts WHERE role = 'admin' ORDER BY email ASC"
      ),
      query<DbVoteAuditRow>(
        `SELECT v.target_team_id,
                tt.team_number AS target_team_number,
                tt.name AS target_team_name,
                v.voter_role,
                v.voter_team_id,
                vt.team_number AS voter_team_number,
                vt.name AS voter_team_name,
                v.voter_email,
                a.display_name AS voter_display_name,
                v.score,
                v.updated_at
         FROM votes v
         JOIN teams tt ON tt.id = v.target_team_id
         LEFT JOIN teams vt ON vt.id = v.voter_team_id
         LEFT JOIN accounts a ON a.email = v.voter_email
         ORDER BY tt.team_number ASC, v.voter_role ASC, vt.team_number ASC, v.voter_email ASC`
      ),
    ]);

    const currentTeamId = stageRes.rows[0]?.current_team_id ?? null;

    const currentTeamVotesByTeamId = new Map<string, DbVoteAuditRow>();
    const currentTeamVotesByAdminEmail = new Map<string, DbVoteAuditRow>();

    const detailedVotes: DetailedVoteRow[] = votesRes.rows.map((row) => {
      if (currentTeamId && row.target_team_id === currentTeamId) {
        if (row.voter_role === "team" && row.voter_team_id) {
          currentTeamVotesByTeamId.set(row.voter_team_id, row);
        } else if (row.voter_role === "admin") {
          currentTeamVotesByAdminEmail.set(row.voter_email.toLowerCase(), row);
        }
      }

      const voterLabel =
        row.voter_role === "admin"
          ? row.voter_display_name || row.voter_email
          : row.voter_team_name || `Team ${row.voter_team_number ?? "?"}`;

      return {
        targetTeamId: row.target_team_id,
        targetTeamNumber: Number(row.target_team_number),
        targetTeamName: row.target_team_name,
        voterRole: row.voter_role,
        voterLabel,
        voterEmail: row.voter_email,
        score: Number(row.score),
        updatedAt: new Date(row.updated_at).toISOString(),
      };
    });

    const teamChecklist: AuditChecklistItem[] = teamsRes.rows.map((t) => {
      if (currentTeamId === t.id) {
        return {
          teamId: t.id,
          teamNumber: Number(t.team_number),
          teamName: t.name,
          status: "presenting",
          updatedAt: null,
        };
      }
      const found = currentTeamVotesByTeamId.get(t.id);
      return {
        teamId: t.id,
        teamNumber: Number(t.team_number),
        teamName: t.name,
        status: found ? "voted" : "pending",
        updatedAt: found ? new Date(found.updated_at).toISOString() : null,
      };
    });

    const adminChecklist: AdminChecklistItem[] = adminsRes.rows.map((a) => {
      const found = currentTeamVotesByAdminEmail.get(a.email.toLowerCase());
      return {
        email: a.email,
        displayName: a.display_name,
        status: found ? "voted" : "pending",
        score: found ? Number(found.score) : null,
        updatedAt: found ? new Date(found.updated_at).toISOString() : null,
      };
    });

    const response: AdminAuditResponse = {
      currentTeamId,
      teamChecklist,
      adminChecklist,
      detailedVotes,
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof DatabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("GET /api/admin/audit error:", err);
    return NextResponse.json(
      { error: "Failed to load audit data." },
      { status: 500 }
    );
  }
}

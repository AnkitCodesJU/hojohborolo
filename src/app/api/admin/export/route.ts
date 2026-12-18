import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { DatabaseConfigError, query } from "@/lib/db";
import { isMemoryDbEnabled, memoryStore } from "@/lib/memoryStore";
import { aggregateLeaderboard, type VoteRecord } from "@/lib/scoring";
import type { TeamDTO } from "@/types/event";

export const dynamic = "force-dynamic";

function csvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (!auth.ok) return auth.response;

    let teams: TeamDTO[];
    let voteRows: Array<{
      target_team_id: string;
      target_team_name: string;
      voter_key: string;
      voter_role: "admin" | "team";
      voter_team_id: string | null;
      voter_team_name: string | null;
      voter_email: string;
      score: number;
      updated_at: Date | string;
    }>;

    if (isMemoryDbEnabled()) {
      const memData = memoryStore.getExportRows();
      teams = memData.teams;
      voteRows = memData.votes;
    } else {
      const [teamsRes, votesRes] = await Promise.all([
        query<{
          id: string;
          team_number: number;
          name: string;
          project_title: string;
          has_presented: boolean;
          presented_at: Date | string | null;
        }>(
          `SELECT id, team_number, name, project_title, has_presented, presented_at
           FROM teams
           ORDER BY team_number ASC`
        ),
        query<{
          target_team_id: string;
          target_team_name: string;
          voter_key: string;
          voter_role: "admin" | "team";
          voter_team_id: string | null;
          voter_team_name: string | null;
          voter_email: string;
          score: number;
          updated_at: Date | string;
        }>(
          `SELECT v.target_team_id,
                  tt.name AS target_team_name,
                  v.voter_key,
                  v.voter_role,
                  v.voter_team_id,
                  vt.name AS voter_team_name,
                  v.voter_email,
                  v.score,
                  v.updated_at
           FROM votes v
           JOIN teams tt ON tt.id = v.target_team_id
           LEFT JOIN teams vt ON vt.id = v.voter_team_id
           ORDER BY tt.team_number ASC, v.voter_role ASC, vt.team_number ASC`
        ),
      ]);

      teams = teamsRes.rows.map((t) => ({
        id: t.id,
        teamNumber: Number(t.team_number),
        name: t.name,
        projectTitle: t.project_title,
        hasPresented: Boolean(t.has_presented),
        presentedAt: t.presented_at
          ? new Date(t.presented_at).toISOString()
          : null,
      }));
      voteRows = votesRes.rows;
    }

    const voteRecords: VoteRecord[] = voteRows.map((v) => ({
      targetTeamId: v.target_team_id,
      voterKey: v.voter_key,
      voterRole: v.voter_role,
      voterTeamId: v.voter_team_id,
      score: Number(v.score),
    }));

    const leaderboard = aggregateLeaderboard(teams, voteRecords);

    const lines: string[] = [];
    lines.push("HOJOHBOROLO (KERNEL 1.0) — LEADERBOARD SUMMARY");
    lines.push(
      [
        "Rank",
        "Team #",
        "Team Name",
        "Project Title",
        "Presented",
        "OC Score (/60)",
        "Peer Score (/190)",
        "Total Score (/250)",
        "Admin Votes",
        "Peer Votes",
      ]
        .map(csvCell)
        .join(",")
    );

    for (const row of leaderboard) {
      lines.push(
        [
          row.rank,
          row.teamNumber,
          row.teamName,
          row.projectTitle,
          row.hasPresented ? "Yes" : "No",
          row.ocScore,
          row.peerScore,
          row.totalScore,
          row.adminVotesCount,
          row.peerVotesCount,
        ]
          .map(csvCell)
          .join(",")
      );
    }

    lines.push("");
    lines.push("INDIVIDUAL VOTE AUDIT LOG");
    lines.push(
      [
        "Target Team",
        "Voter Role",
        "Voter Team",
        "Voter Email",
        "Score",
        "Updated At (ISO)",
      ]
        .map(csvCell)
        .join(",")
    );

    for (const v of voteRows) {
      lines.push(
        [
          v.target_team_name,
          v.voter_role,
          v.voter_team_name ?? "OC Judge",
          v.voter_email,
          v.score,
          new Date(v.updated_at).toISOString(),
        ]
          .map(csvCell)
          .join(",")
      );
    }

    const csv = lines.join("\r\n");
    const dateStamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="hojohborolo-scores-${dateStamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof DatabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("GET /api/admin/export error:", err);
    return NextResponse.json(
      { error: "Failed to export CSV." },
      { status: 500 }
    );
  }
}

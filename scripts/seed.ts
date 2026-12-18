import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { Pool } from "pg";
import { ADMIN_ROSTER, TEAM_ROSTER } from "../src/config/roster";

loadDotenv({ path: path.resolve(process.cwd(), ".env.local") });
loadDotenv({ path: path.resolve(process.cwd(), ".env") });

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL is not set in .env.local or environment.");
    process.exit(1);
  }

  const isLocal =
    databaseUrl.includes("localhost") ||
    databaseUrl.includes("127.0.0.1") ||
    databaseUrl.includes("@postgres:");
  const sslSetting = process.env.DATABASE_SSL ?? "auto";
  const useSsl =
    sslSetting === "true" || (sslSetting !== "false" && !isLocal);

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Upsert all 20 teams + initialize progress rows without touching existing votes
    for (const team of TEAM_ROSTER) {
      await client.query(
        `INSERT INTO teams (id, team_number, name, project_title)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE
         SET team_number = EXCLUDED.team_number,
             name = EXCLUDED.name,
             project_title = EXCLUDED.project_title`,
        [team.id, team.teamNumber, team.name, team.projectTitle]
      );

      await client.query(
        `INSERT INTO team_vote_progress (team_id, peer_votes_count, admin_votes_count)
         VALUES ($1, 0, 0)
         ON CONFLICT (team_id) DO NOTHING`,
        [team.id]
      );
    }

    // 2. Sync team leader accounts (clean up old email if a team's leader email changed)
    const activeEmails = new Set<string>();
    for (const team of TEAM_ROSTER) {
      const normalizedEmail = team.leaderEmail.trim().toLowerCase();
      activeEmails.add(normalizedEmail);

      await client.query(
        `DELETE FROM accounts WHERE team_id = $1 AND email <> $2`,
        [team.id, normalizedEmail]
      );

      await client.query(
        `INSERT INTO accounts (email, role, display_name, team_id, access_code)
         VALUES ($1, 'team', $2, $3, $4)
         ON CONFLICT (email) DO UPDATE
         SET role = 'team',
             display_name = EXCLUDED.display_name,
             team_id = EXCLUDED.team_id,
             access_code = EXCLUDED.access_code`,
        [normalizedEmail, team.leaderName, team.id, team.accessCode.trim()]
      );
    }

    // 3. Upsert admin accounts and prune removed admin emails
    for (const admin of ADMIN_ROSTER) {
      const normalizedEmail = admin.email.trim().toLowerCase();
      activeEmails.add(normalizedEmail);

      await client.query(
        `INSERT INTO accounts (email, role, display_name, team_id, access_code)
         VALUES ($1, 'admin', $2, NULL, $3)
         ON CONFLICT (email) DO UPDATE
         SET role = 'admin',
             display_name = EXCLUDED.display_name,
             team_id = NULL,
             access_code = EXCLUDED.access_code`,
        [normalizedEmail, admin.displayName, admin.accessCode.trim()]
      );
    }

    await client.query(
      `DELETE FROM accounts WHERE NOT (email = ANY($1::text[]))`,
      [Array.from(activeEmails)]
    );

    await client.query("COMMIT");
    console.log(
      `Seeded ${TEAM_ROSTER.length} teams and ${ADMIN_ROSTER.length} admins successfully.`
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

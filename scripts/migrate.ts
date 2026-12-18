import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { Pool } from "pg";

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

  try {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/001_init.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    await pool.query(sql);
    console.log("Migration 001_init.sql applied successfully.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});

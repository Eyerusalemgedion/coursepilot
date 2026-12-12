// Upserts the institution directory from prisma/data/institutions.ts (ADR-030).
// Run: npm run db:seed   (safe to run again; matches rows by slug)
//
// Plain Node (type stripping) and `pg`, so it doesn't need the Next.js build
// or a TypeScript runner.
import { randomUUID } from "node:crypto";
import pg from "pg";
import { INSTITUTION_DIRECTORY } from "../prisma/data/institutions.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  for (const e of INSTITUTION_DIRECTORY) {
    await client.query(
      `INSERT INTO institution_directory_entry (id, slug, name, "shortName", aliases, country, website, source, active, "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name, "shortName" = EXCLUDED."shortName", aliases = EXCLUDED.aliases,
         country = EXCLUDED.country, website = EXCLUDED.website, source = EXCLUDED.source,
         active = EXCLUDED.active, "updatedAt" = now()`,
      [randomUUID(), e.slug, e.name, e.shortName, e.aliases, e.country, e.website, e.source, e.active ?? true],
    );
  }
  await client.query("COMMIT");
  console.log(`Institution directory: ${INSTITUTION_DIRECTORY.length} entries upserted.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

/**
 * One-shot migration: add Location model and backfill existing rows.
 * Run: node scripts/migrate-locations.mjs
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import ws from "ws";
import { Pool, neonConfig } from "@neondatabase/serverless";

neonConfig.webSocketConstructor = ws;

function loadEnv() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (!m) continue;
      const key = m[1].trim();
      const val = m[2].trim().replace(/^"|"$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // ignore
  }
}

loadEnv();

const url =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL_POOLED ||
  process.env.DATABASE_URL;

if (!url) {
  console.error("No DATABASE_URL found");
  process.exit(1);
}

const pool = new Pool({ connectionString: url });

async function q(text, params = []) {
  return pool.query(text, params);
}

async function columnExists(table, column) {
  const res = await q(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name=$1 AND column_name=$2`,
    [table, column],
  );
  return res.rowCount > 0;
}

async function main() {
  console.log("Migrating locations...");

  await q(`
    CREATE TABLE IF NOT EXISTS "Location" (
      "id" TEXT PRIMARY KEY,
      "slug" TEXT NOT NULL UNIQUE,
      "name" TEXT NOT NULL,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "enabled" BOOLEAN NOT NULL DEFAULT true,
      "maxPlaysPerDay" INTEGER NOT NULL DEFAULT 2,
      "dailyCoffeeCap" INTEGER NOT NULL DEFAULT 4,
      "dailySnacksCap" INTEGER NOT NULL DEFAULT 3,
      "whatsappNumber" TEXT NOT NULL DEFAULT '+250790533144',
      "websiteUrl" TEXT NOT NULL DEFAULT 'https://homehelp.rw',
      "instagramUrl" TEXT NOT NULL DEFAULT 'https://www.instagram.com/homehelp.rw',
      "logoUrl" TEXT NOT NULL DEFAULT '/homehelp-xmas.png',
      "headline" TEXT NOT NULL DEFAULT 'Spin The Wheel',
      "subheadline" TEXT NOT NULL DEFAULT 'Win free coffee or snacks from HomeHelp.',
      "primaryColor" TEXT NOT NULL DEFAULT '#1f6b45',
      "accentColor" TEXT NOT NULL DEFAULT '#c41e3a',
      "backgroundColor" TEXT NOT NULL DEFAULT '#0b1c3a',
      "surfaceColor" TEXT NOT NULL DEFAULT '#102448',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const existing = await q(
    `SELECT id FROM "Location" WHERE slug = 'homehelp' LIMIT 1`,
  );
  let locationId = existing.rows[0]?.id;
  if (!locationId) {
    locationId = `loc_homehelp_${Date.now().toString(36)}`;
    const cfg = await q(
      `SELECT * FROM "CampaignConfig" WHERE id = 'default' LIMIT 1`,
    );
    const c = cfg.rows[0] || {};
    await q(
      `INSERT INTO "Location" (
        id, slug, name, active, enabled, "maxPlaysPerDay",
        "whatsappNumber", "websiteUrl", "instagramUrl", "updatedAt"
      ) VALUES ($1,'homehelp','HomeHelp',true,$2,$3,$4,$5,$6,CURRENT_TIMESTAMP)`,
      [
        locationId,
        c.enabled ?? true,
        c.maxPlaysPerDay ?? 2,
        c.whatsappNumber ?? "+250790533144",
        c.websiteUrl ?? "https://homehelp.rw",
        c.instagramUrl ?? "https://www.instagram.com/homehelp.rw",
      ],
    );
    console.log("Created default location", locationId);
  } else {
    console.log("Default location exists", locationId);
  }

  for (const table of [
    "Participant",
    "Prize",
    "GamePlay",
    "Winner",
    "DailyCampaign",
  ]) {
    if (!(await columnExists(table, "locationId"))) {
      await q(`ALTER TABLE "${table}" ADD COLUMN "locationId" TEXT`);
      console.log(`Added ${table}.locationId`);
    }
    await q(
      `UPDATE "${table}" SET "locationId" = $1 WHERE "locationId" IS NULL`,
      [locationId],
    );
    try {
      await q(`ALTER TABLE "${table}" ALTER COLUMN "locationId" SET NOT NULL`);
    } catch {
      // already NOT NULL
    }
  }

  if (!(await columnExists("AnalyticsEvent", "locationId"))) {
    await q(`ALTER TABLE "AnalyticsEvent" ADD COLUMN "locationId" TEXT`);
    console.log("Added AnalyticsEvent.locationId");
  }
  await q(
    `UPDATE "AnalyticsEvent" SET "locationId" = $1 WHERE "locationId" IS NULL`,
    [locationId],
  );

  await q(
    `ALTER TABLE "Participant" DROP CONSTRAINT IF EXISTS "Participant_phone_key"`,
  );
  await q(
    `ALTER TABLE "Prize" DROP CONSTRAINT IF EXISTS "Prize_segmentKey_key"`,
  );
  await q(
    `ALTER TABLE "DailyCampaign" DROP CONSTRAINT IF EXISTS "DailyCampaign_date_key"`,
  );

  await q(`
    DO $$ BEGIN
      ALTER TABLE "Participant" ADD CONSTRAINT "Participant_locationId_phone_key" UNIQUE ("locationId", "phone");
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  await q(`
    DO $$ BEGIN
      ALTER TABLE "Prize" ADD CONSTRAINT "Prize_locationId_segmentKey_key" UNIQUE ("locationId", "segmentKey");
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  await q(`
    DO $$ BEGIN
      ALTER TABLE "DailyCampaign" ADD CONSTRAINT "DailyCampaign_locationId_date_key" UNIQUE ("locationId", "date");
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);

  console.log("Migration complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });

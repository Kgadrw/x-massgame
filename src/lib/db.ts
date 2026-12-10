import { Pool, neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@prisma/client";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
// Keep WebSocket mode — poolQueryViaFetch 404s with some Vercel Neon secret URLs.

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  neonPool: Pool | undefined;
};

function resolveDatabaseUrl() {
  // Prefer Neon integration URLs — Vercel "DATABASE_URL" secrets can be
  // Prisma/Accelerate-style values that break the serverless driver (HTTP 404).
  const candidates = [
    process.env.DATABASE_URL_UNPOOLED,
    process.env.DATABASE_URL_POOLED,
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.PRISMA_DATABASE_URL,
  ].filter((v): v is string => Boolean(v) && v !== "[SENSITIVE]");

  const neonUrl = candidates.find(
    (v) =>
      /neon\.tech/i.test(v) &&
      !/^prisma\+/i.test(v) &&
      !/accelerate\.prisma-data\.net/i.test(v),
  );

  const url = neonUrl || candidates[0];
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  return url;
}

function createPrismaClient() {
  const connectionString = resolveDatabaseUrl();

  const pool =
    globalForPrisma.neonPool ??
    new Pool({
      connectionString,
      max: 1,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 15_000,
    });
  globalForPrisma.neonPool = pool;

  const adapter = new PrismaNeon(pool);
  return new PrismaClient({
    adapter,
    log: ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();
globalForPrisma.prisma = prisma;

function isTransientDbError(err: unknown) {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  const message = err instanceof Error ? err.message : String(err ?? "");
  return (
    code === "P1017" ||
    code === "P1001" ||
    code === "P2024" ||
    /closed the connection|connection pool|Can't reach|Connection terminated|ECONNRESET|ETIMEDOUT|WebSocket|fetch failed|Timeout|resource-not-found/i.test(
      message,
    )
  );
}

export async function withDb<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientDbError(err) || attempt === retries) break;
      await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
    }
  }
  throw lastError;
}

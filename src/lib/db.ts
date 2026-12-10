import { Pool, neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@prisma/client";
import ws from "ws";

// Vercel serverless: prefer HTTP fetch for pool queries (WebSockets are flaky there).
neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  neonPool: Pool | undefined;
};

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }

  const pool =
    globalForPrisma.neonPool ??
    new Pool({
      connectionString,
      max: 1, // one connection per serverless isolate
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 10_000,
    });
  globalForPrisma.neonPool = pool;

  const adapter = new PrismaNeon(pool);
  return new PrismaClient({
    adapter,
    log: ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Reuse across warm Vercel invocations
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
    /closed the connection|connection pool|Can't reach|Connection terminated|ECONNRESET|ETIMEDOUT|WebSocket|fetch failed|Timeout/i.test(
      message,
    )
  );
}

/** Soft retry for dropped Neon connections — never blocks on warm-up. */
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

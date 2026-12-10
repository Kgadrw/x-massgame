import { Pool, neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@prisma/client";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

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
      max: 3,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 8_000,
    });
  globalForPrisma.neonPool = pool;

  const adapter = new PrismaNeon(pool);
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Background ping — keeps Neon compute + pool warm without blocking requests. */
function pingDb() {
  void prisma.$queryRaw`SELECT 1`.catch(() => undefined);
}

pingDb();

if (typeof setInterval !== "undefined") {
  // Neon default suspend ~5m; ping often enough while the app is running.
  const keepAlive = setInterval(pingDb, 45_000);
  keepAlive.unref?.();
}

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
    /closed the connection|connection pool|Can't reach|Connection terminated|ECONNRESET|ETIMEDOUT|WebSocket/i.test(
      message,
    )
  );
}

/** Soft retry for dropped Neon/WebSocket connections — never blocks on warm-up. */
export async function withDb<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientDbError(err) || attempt === retries) break;
      await new Promise((r) => setTimeout(r, 80 * (attempt + 1)));
      pingDb();
    }
  }
  throw lastError;
}

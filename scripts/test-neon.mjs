import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL;
console.log("URL host:", url?.split("@")[1]?.split("/")[0]);

const prisma = new PrismaClient({
  datasources: { db: { url } },
});

try {
  await prisma.$connect();
  console.log("Prisma connected OK");
  const rows = await prisma.$queryRaw`SELECT 1 as ok`;
  console.log(rows);
} catch (e) {
  console.error("FAIL:", e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

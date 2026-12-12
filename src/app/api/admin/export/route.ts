import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

function csvEscape(value: string | number | boolean | null | undefined) {
  const raw = value == null ? "" : String(value);
  if (/[",\n]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const locationId = searchParams.get("locationId") || undefined;

  const where: {
    locationId?: string;
    createdAt?: { gte?: Date; lte?: Date };
  } = {};
  if (locationId) where.locationId = locationId;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(`${from}T00:00:00+02:00`);
    if (to) where.createdAt.lte = new Date(`${to}T23:59:59.999+02:00`);
  }

  const participants = await prisma.participant.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { plays: true, wins: true } },
    },
  });

  const header = [
    "Full Name",
    "Phone",
    "Email",
    "Marketing Consent",
    "Registered At",
    "Total Plays",
    "Total Wins",
  ];

  const lines = [
    header.join(","),
    ...participants.map((p) =>
      [
        csvEscape(p.fullName),
        csvEscape(p.phone),
        csvEscape(p.email),
        csvEscape(p.marketingConsent),
        csvEscape(p.createdAt.toISOString()),
        csvEscape(p._count.plays),
        csvEscape(p._count.wins),
      ].join(","),
    ),
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="homehelp-participants.csv"`,
    },
  });
}

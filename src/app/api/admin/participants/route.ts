import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const locationId = searchParams.get("locationId") || undefined;
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || 25)));

  const where: {
    locationId?: string;
    OR?: { fullName?: { contains: string }; phone?: { contains: string }; email?: { contains: string } }[];
    createdAt?: { gte?: Date; lte?: Date };
  } = {};

  if (locationId) where.locationId = locationId;

  if (q) {
    where.OR = [
      { fullName: { contains: q } },
      { phone: { contains: q } },
      { email: { contains: q } },
    ];
  }

  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(`${from}T00:00:00+02:00`);
    if (to) where.createdAt.lte = new Date(`${to}T23:59:59.999+02:00`);
  }

  const [total, rows] = await Promise.all([
    prisma.participant.count({ where }),
    prisma.participant.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        _count: { select: { plays: true, wins: true } },
      },
    }),
  ]);

  return NextResponse.json({
    total,
    page,
    pageSize,
    participants: rows.map((p) => ({
      id: p.id,
      fullName: p.fullName,
      phone: p.phone,
      email: p.email,
      marketingConsent: p.marketingConsent,
      createdAt: p.createdAt,
      plays: p._count.plays,
      wins: p._count.wins,
    })),
  });
}

const deleteSchema = z.object({
  id: z.string().min(1),
});

export async function DELETE(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const participant = await prisma.participant.findUnique({
    where: { id: parsed.data.id },
    include: {
      wins: {
        include: { prize: { select: { segmentKey: true, name: true } } },
      },
    },
  });

  if (!participant) {
    return NextResponse.json({ error: "Participant not found" }, { status: 404 });
  }

  // Restore daily caps + prize stock for each win before removing
  for (const win of participant.wins) {
    const key = win.prize.segmentKey.toLowerCase();
    const name = win.prize.name.toLowerCase();
    const isCoffee = key.includes("coffee") || name.includes("coffee");
    const isSnacks = key.includes("snack") || name.includes("snack");

    await prisma.prize.update({
      where: { id: win.prizeId },
      data: { remaining: { increment: 1 } },
    });

    if (isCoffee) {
      await prisma.$executeRaw`
        UPDATE "DailyCampaign"
        SET "totalWinners" = GREATEST("totalWinners" - 1, 0),
            "coffeeWins" = GREATEST("coffeeWins" - 1, 0)
        WHERE date = ${win.winningDate}
      `;
    } else if (isSnacks) {
      await prisma.$executeRaw`
        UPDATE "DailyCampaign"
        SET "totalWinners" = GREATEST("totalWinners" - 1, 0),
            "snacksWins" = GREATEST("snacksWins" - 1, 0)
        WHERE date = ${win.winningDate}
      `;
    } else {
      await prisma.$executeRaw`
        UPDATE "DailyCampaign"
        SET "totalWinners" = GREATEST("totalWinners" - 1, 0)
        WHERE date = ${win.winningDate}
      `;
    }
  }

  await prisma.winner.deleteMany({ where: { participantId: participant.id } });
  await prisma.gamePlay.deleteMany({ where: { participantId: participant.id } });
  await prisma.participant.delete({ where: { id: participant.id } });

  return NextResponse.json({ ok: true });
}

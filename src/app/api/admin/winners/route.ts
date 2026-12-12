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
  const date = searchParams.get("date");
  const status = searchParams.get("status");
  const locationId = searchParams.get("locationId") || undefined;

  const winners = await prisma.winner.findMany({
    where: {
      ...(locationId ? { locationId } : {}),
      ...(date ? { winningDate: date } : {}),
      ...(status ? { claimStatus: status } : {}),
    },
    include: {
      participant: { select: { fullName: true, phone: true, email: true } },
      prize: { select: { name: true, type: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({
    winners: winners.map((w) => ({
      id: w.id,
      fullName: w.participant.fullName,
      phone: w.participant.phone,
      email: w.participant.email,
      prize: w.prize.name,
      prizeType: w.prize.type,
      winningDate: w.winningDate,
      claimStatus: w.claimStatus,
      claimDate: w.claimDate,
      createdAt: w.createdAt,
    })),
  });
}

const patchSchema = z.object({
  id: z.string().min(1),
  claimStatus: z.enum(["pending", "claimed"]),
});

export async function PATCH(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const updated = await prisma.winner.update({
    where: { id: parsed.data.id },
    data: {
      claimStatus: parsed.data.claimStatus,
      claimDate: parsed.data.claimStatus === "claimed" ? new Date() : null,
    },
  });

  return NextResponse.json({ ok: true, winner: updated });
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

  const winner = await prisma.winner.findUnique({
    where: { id: parsed.data.id },
    include: { prize: { select: { id: true, segmentKey: true, name: true } } },
  });

  if (!winner) {
    return NextResponse.json({ error: "Winner not found" }, { status: 404 });
  }

  const key = winner.prize.segmentKey.toLowerCase();
  const name = winner.prize.name.toLowerCase();
  const isCoffee = key.includes("coffee") || name.includes("coffee");
  const isSnacks = key.includes("snack") || name.includes("snack");

  await prisma.prize.update({
    where: { id: winner.prize.id },
    data: { remaining: { increment: 1 } },
  });

  if (isCoffee) {
    await prisma.$executeRaw`
      UPDATE "DailyCampaign"
      SET "totalWinners" = GREATEST("totalWinners" - 1, 0),
          "coffeeWins" = GREATEST("coffeeWins" - 1, 0)
      WHERE date = ${winner.winningDate}
    `;
  } else if (isSnacks) {
    await prisma.$executeRaw`
      UPDATE "DailyCampaign"
      SET "totalWinners" = GREATEST("totalWinners" - 1, 0),
          "snacksWins" = GREATEST("snacksWins" - 1, 0)
      WHERE date = ${winner.winningDate}
    `;
  } else {
    await prisma.$executeRaw`
      UPDATE "DailyCampaign"
      SET "totalWinners" = GREATEST("totalWinners" - 1, 0)
      WHERE date = ${winner.winningDate}
    `;
  }

  await prisma.gamePlay.deleteMany({
    where: {
      participantId: winner.participantId,
      playDate: winner.winningDate,
      result: "win",
      prizeId: winner.prizeId,
    },
  });

  await prisma.winner.delete({ where: { id: winner.id } });

  return NextResponse.json({ ok: true });
}

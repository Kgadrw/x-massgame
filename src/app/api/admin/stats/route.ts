import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getKigaliDateString } from "@/lib/kigali";

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") || getKigaliDateString();

  const [
    totalParticipants,
    totalSpins,
    totalWinners,
    daily,
    pendingClaims,
    claimed,
    config,
    recentWinners,
  ] = await Promise.all([
    prisma.participant.count(),
    prisma.gamePlay.count(),
    prisma.winner.count(),
    prisma.dailyCampaign.findUnique({ where: { date } }),
    prisma.winner.count({ where: { claimStatus: "pending" } }),
    prisma.winner.count({ where: { claimStatus: "claimed" } }),
    prisma.campaignConfig.findUnique({ where: { id: "default" } }),
    prisma.winner.findMany({
      where: { winningDate: date },
      include: {
        participant: { select: { fullName: true, phone: true } },
        prize: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const spinsToday = await prisma.gamePlay.count({ where: { playDate: date } });
  const participantsToday = await prisma.participant.count({
    where: {
      createdAt: {
        gte: new Date(`${date}T00:00:00+02:00`),
        lt: new Date(`${date}T23:59:59.999+02:00`),
      },
    },
  });

  return NextResponse.json({
    date,
    totals: {
      participants: totalParticipants,
      spins: totalSpins,
      winners: totalWinners,
      pendingClaims,
      claimed,
    },
    today: {
      participants: participantsToday,
      spins: spinsToday,
      winners: daily?.totalWinners ?? 0,
      winnerQuota: daily?.winnerQuota ?? null,
      coffeeWins: daily?.coffeeWins ?? 0,
      snacksWins: daily?.snacksWins ?? 0,
      coffeeCap: 4,
      snacksCap: 3,
      remainingWinners: daily
        ? Math.max(0, daily.winnerQuota - daily.totalWinners)
        : null,
    },
    campaignEnabled: config?.enabled ?? true,
    recentWinners: recentWinners.map((w) => ({
      id: w.id,
      name: w.participant.fullName,
      phone: w.participant.phone,
      prize: w.prize.name,
      claimStatus: w.claimStatus,
      createdAt: w.createdAt,
    })),
  });
}

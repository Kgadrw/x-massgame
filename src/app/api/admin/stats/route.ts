import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getKigaliDateString } from "@/lib/kigali";
import { ensureDefaultLocation } from "@/lib/location";

export async function GET(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const date = searchParams.get("date") || getKigaliDateString();
  let locationId = searchParams.get("locationId");
  if (!locationId) {
    locationId = (await ensureDefaultLocation()).id;
  }

  const location = await prisma.location.findUnique({ where: { id: locationId } });
  if (!location) {
    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  }

  const [
    totalParticipants,
    totalSpins,
    totalWinners,
    daily,
    pendingClaims,
    claimed,
    recentWinners,
  ] = await Promise.all([
    prisma.participant.count({ where: { locationId } }),
    prisma.gamePlay.count({ where: { locationId } }),
    prisma.winner.count({ where: { locationId } }),
    prisma.dailyCampaign.findUnique({
      where: { locationId_date: { locationId, date } },
    }),
    prisma.winner.count({ where: { locationId, claimStatus: "pending" } }),
    prisma.winner.count({ where: { locationId, claimStatus: "claimed" } }),
    prisma.winner.findMany({
      where: { locationId, winningDate: date },
      include: {
        participant: { select: { fullName: true, phone: true } },
        prize: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const spinsToday = await prisma.gamePlay.count({
    where: { locationId, playDate: date },
  });
  const participantsToday = await prisma.participant.count({
    where: {
      locationId,
      createdAt: {
        gte: new Date(`${date}T00:00:00+02:00`),
        lt: new Date(`${date}T23:59:59.999+02:00`),
      },
    },
  });

  return NextResponse.json({
    date,
    locationId,
    location: { id: location.id, slug: location.slug, name: location.name },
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
      winnerQuota: daily?.winnerQuota ?? location.dailyCoffeeCap + location.dailySnacksCap,
      coffeeWins: daily?.coffeeWins ?? 0,
      snacksWins: daily?.snacksWins ?? 0,
      coffeeCap: location.dailyCoffeeCap,
      snacksCap: location.dailySnacksCap,
      remainingWinners: daily
        ? Math.max(0, daily.winnerQuota - daily.totalWinners)
        : location.dailyCoffeeCap + location.dailySnacksCap,
    },
    campaignEnabled: location.enabled,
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

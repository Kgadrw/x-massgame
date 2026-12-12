import { randomInt, randomBytes } from "crypto";
import { prisma } from "./db";
import { cacheDelete, cacheGet, cacheSet } from "./cache";
import { getKigaliDateString, getKigaliDayProgress } from "./kigali";
import type { LocationPublic } from "./location";
import { getLocationById } from "./location";

export type SpinOutcome = {
  won: boolean;
  segmentKey: string;
  segmentIndex: number;
  prize: {
    id: string;
    name: string;
    description: string;
    claimInstructions: string | null;
  } | null;
  playsRemaining: number;
  firstName: string;
};

const CONFIG_TTL_MS = 60_000;
const SEGMENTS_TTL_MS = 30_000;

type PrizeFamily = "coffee" | "snacks";

function secureUnit(): number {
  return randomBytes(4).readUInt32BE(0) / 0xffffffff;
}

function prizeFamily(segmentKey: string, name?: string): PrizeFamily | null {
  const key = segmentKey.toLowerCase();
  const label = (name ?? "").toLowerCase();
  if (key.includes("coffee") || label.includes("coffee")) return "coffee";
  if (key.includes("snack") || label.includes("snack")) return "snacks";
  return null;
}

function segmentsCacheKey(locationId: string) {
  return `wheel-segments:${locationId}`;
}

export function invalidateGameCaches(locationId?: string) {
  if (locationId) cacheDelete(segmentsCacheKey(locationId));
}

async function ensureDailyCampaign(
  locationId: string,
  date: string,
  winnerQuota: number,
) {
  const existing = await prisma.dailyCampaign.findUnique({
    where: { locationId_date: { locationId, date } },
  });
  if (existing) {
    if (existing.winnerQuota !== winnerQuota) {
      return prisma.dailyCampaign.update({
        where: { locationId_date: { locationId, date } },
        data: { winnerQuota },
      });
    }
    return existing;
  }

  try {
    return await prisma.dailyCampaign.create({
      data: { locationId, date, winnerQuota },
    });
  } catch {
    const again = await prisma.dailyCampaign.findUnique({
      where: { locationId_date: { locationId, date } },
    });
    if (!again) throw new Error("Failed to initialize daily campaign");
    return again;
  }
}

/** @deprecated Prefer location settings. Kept for admin/bootstrap fallback. */
export async function ensureCampaignConfig() {
  const cached = cacheGet<{
    id: string;
    enabled: boolean;
    maxPlaysPerDay: number;
    whatsappNumber: string;
    websiteUrl: string;
    instagramUrl: string;
  }>("campaign-config");
  if (cached) return cached;
  const existing = await prisma.campaignConfig.findUnique({
    where: { id: "default" },
  });
  if (existing) {
    cacheSet("campaign-config", existing, CONFIG_TTL_MS);
    return existing;
  }
  const created = await prisma.campaignConfig.create({
    data: { id: "default" },
  });
  cacheSet("campaign-config", created, CONFIG_TTL_MS);
  return created;
}

export async function getWheelSegments(
  locationId: string,
  options?: { fresh?: boolean },
) {
  const key = segmentsCacheKey(locationId);
  if (!options?.fresh) {
    const cached = cacheGet<Awaited<ReturnType<typeof loadWheelSegments>>>(key);
    if (cached) return cached;
  }
  const segments = await loadWheelSegments(locationId);
  cacheSet(key, segments, SEGMENTS_TTL_MS);
  return segments;
}

async function loadWheelSegments(locationId: string) {
  return prisma.prize.findMany({
    where: { locationId, active: true },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      segmentKey: true,
      color: true,
      isWinning: true,
      claimInstructions: true,
      remaining: true,
    },
  });
}

export async function getPlaysToday(participantId: string, date: string) {
  return prisma.gamePlay.count({
    where: { participantId, playDate: date },
  });
}

function shouldAwardWin(
  remainingQuota: number,
  winnerQuota: number,
  totalWinners: number,
  dayProgress: number,
): boolean {
  if (remainingQuota <= 0) return false;

  const dayStart = 8 / 24;
  const dayEnd = 18 / 24;

  if (dayProgress < dayStart) {
    return secureUnit() < Math.min(0.18, 0.06 + remainingQuota * 0.025);
  }

  const daytimeProgress = Math.min(
    1,
    Math.max(0, (dayProgress - dayStart) / (dayEnd - dayStart)),
  );

  const targetWinners = winnerQuota * daytimeProgress;
  const behindPace = totalWinners + 0.35 < targetWinners;

  if (dayProgress <= dayEnd) {
    let p = 0.14 + remainingQuota * 0.04;

    if (behindPace) {
      const deficit = targetWinners - totalWinners;
      p = Math.min(0.7, 0.3 + deficit * 0.22);
    }

    if (daytimeProgress >= 0.8 && remainingQuota > 0) {
      p = Math.max(p, Math.min(0.8, 0.45 + remainingQuota * 0.1));
    }

    if (totalWinners === 0 && daytimeProgress >= 0.45) {
      p = Math.max(p, 0.55);
    }

    return secureUnit() < p;
  }

  return secureUnit() < Math.min(0.75, 0.4 + remainingQuota * 0.12);
}

function pickLoseSegment<T extends { isWinning: boolean }>(segments: T[]): T {
  const losers = segments.filter((s) => !s.isWinning);
  if (losers.length === 0) {
    return segments[segments.length - 1]!;
  }
  return losers[randomInt(0, losers.length)]!;
}

export async function executeSpin(
  participantId: string,
  locationId: string,
): Promise<SpinOutcome> {
  const date = getKigaliDateString();

  const [location, livePrizes, participant] = await Promise.all([
    getLocationById(locationId),
    getWheelSegments(locationId, { fresh: true }),
    prisma.participant.findUnique({ where: { id: participantId } }),
  ]);

  if (!location || !location.active) {
    throw new GameError("This location is not available.", 404);
  }
  if (!location.enabled) {
    throw new GameError("Campaign is currently paused. Please try again later.", 403);
  }
  if (livePrizes.length === 0) {
    throw new GameError("No prizes are configured.", 500);
  }
  if (!participant || participant.locationId !== locationId) {
    throw new GameError("Participant not found. Please register again.", 401);
  }

  const coffeeCap = location.dailyCoffeeCap;
  const snacksCap = location.dailySnacksCap;
  const winnerQuota = coffeeCap + snacksCap;
  const maxPlays = location.maxPlaysPerDay;
  const firstName = participant.fullName.trim().split(/\s+/)[0] || "Friend";

  const [playsToday, dailyRaw, alreadyWonToday] = await Promise.all([
    prisma.gamePlay.count({
      where: { participantId, playDate: date },
    }),
    prisma.dailyCampaign.findUnique({
      where: { locationId_date: { locationId, date } },
    }),
    prisma.winner.findUnique({
      where: {
        participantId_winningDate: { participantId, winningDate: date },
      },
    }),
  ]);

  if (playsToday >= maxPlays) {
    throw new GameError(
      `You have used today's spins. Come back tomorrow for another chance!`,
      429,
    );
  }

  let daily = dailyRaw;
  if (!daily) {
    daily = await prisma.dailyCampaign.create({
      data: { locationId, date, winnerQuota },
    });
  } else if (daily.winnerQuota !== winnerQuota) {
    daily = await prisma.dailyCampaign.update({
      where: { locationId_date: { locationId, date } },
      data: { winnerQuota },
    });
  }

  const coffeeLeft = Math.max(0, coffeeCap - daily.coffeeWins);
  const snacksLeft = Math.max(0, snacksCap - daily.snacksWins);
  const remainingQuota = coffeeLeft + snacksLeft;
  const dayProgress = getKigaliDayProgress();

  let won = false;
  let prizeSeg: (typeof livePrizes)[number] | null = null;

  const eligible = livePrizes.filter((p) => {
    if (!p.isWinning || p.remaining <= 0) return false;
    const family = prizeFamily(p.segmentKey, p.name);
    if (family === "coffee") return coffeeLeft > 0;
    if (family === "snacks") return snacksLeft > 0;
    return false;
  });

  const canWin = !alreadyWonToday && remainingQuota > 0 && eligible.length > 0;

  if (
    canWin &&
    shouldAwardWin(remainingQuota, winnerQuota, daily.totalWinners, dayProgress)
  ) {
    prizeSeg = eligible[randomInt(0, eligible.length)]!;
    won = true;
  }

  async function recordLose(
    loseSeg: (typeof livePrizes)[number],
  ): Promise<SpinOutcome> {
    await Promise.all([
      prisma.gamePlay.create({
        data: {
          locationId,
          participantId,
          playDate: date,
          result: "lose",
          segmentKey: loseSeg.segmentKey,
          prizeId: null,
        },
      }),
      prisma.dailyCampaign.update({
        where: { locationId_date: { locationId, date } },
        data: { totalSpins: { increment: 1 } },
      }),
    ]);

    const segmentIndex = livePrizes.findIndex(
      (s) => s.segmentKey === loseSeg.segmentKey,
    );

    return {
      won: false,
      segmentKey: loseSeg.segmentKey,
      segmentIndex: Math.max(0, segmentIndex),
      prize: null,
      playsRemaining: maxPlays - playsToday - 1,
      firstName,
    };
  }

  if (!won || !prizeSeg) {
    return recordLose(pickLoseSegment(livePrizes));
  }

  const family = prizeFamily(prizeSeg.segmentKey, prizeSeg.name);
  if (!family) {
    return recordLose(pickLoseSegment(livePrizes));
  }

  const stockUpdate = await prisma.prize.updateMany({
    where: { id: prizeSeg.id, remaining: { gt: 0 }, active: true },
    data: { remaining: { decrement: 1 } },
  });
  cacheDelete(segmentsCacheKey(locationId));

  if (stockUpdate.count === 0) {
    return recordLose(pickLoseSegment(livePrizes));
  }

  const quotaClaim =
    family === "coffee"
      ? await prisma.$executeRaw`
          UPDATE "DailyCampaign"
          SET "coffeeWins" = "coffeeWins" + 1,
              "totalWinners" = "totalWinners" + 1,
              "totalSpins" = "totalSpins" + 1
          WHERE "locationId" = ${locationId}
            AND date = ${date}
            AND "coffeeWins" < ${coffeeCap}
        `
      : await prisma.$executeRaw`
          UPDATE "DailyCampaign"
          SET "snacksWins" = "snacksWins" + 1,
              "totalWinners" = "totalWinners" + 1,
              "totalSpins" = "totalSpins" + 1
          WHERE "locationId" = ${locationId}
            AND date = ${date}
            AND "snacksWins" < ${snacksCap}
        `;

  if (Number(quotaClaim) === 0) {
    await prisma.prize.update({
      where: { id: prizeSeg.id },
      data: { remaining: { increment: 1 } },
    });
    return recordLose(pickLoseSegment(livePrizes));
  }

  try {
    await prisma.winner.create({
      data: {
        locationId,
        participantId,
        prizeId: prizeSeg.id,
        winningDate: date,
        claimStatus: "pending",
      },
    });
  } catch {
    await Promise.all([
      prisma.prize.update({
        where: { id: prizeSeg.id },
        data: { remaining: { increment: 1 } },
      }),
      prisma.dailyCampaign.update({
        where: { locationId_date: { locationId, date } },
        data: {
          totalWinners: { decrement: 1 },
          totalSpins: { decrement: 1 },
          ...(family === "coffee"
            ? { coffeeWins: { decrement: 1 } }
            : { snacksWins: { decrement: 1 } }),
        },
      }),
    ]);
    return recordLose(pickLoseSegment(livePrizes));
  }

  await prisma.gamePlay.create({
    data: {
      locationId,
      participantId,
      playDate: date,
      result: "win",
      prizeId: prizeSeg.id,
      segmentKey: prizeSeg.segmentKey,
    },
  });

  const segmentIndex = livePrizes.findIndex(
    (s) => s.segmentKey === prizeSeg.segmentKey,
  );

  return {
    won: true,
    segmentKey: prizeSeg.segmentKey,
    segmentIndex: Math.max(0, segmentIndex),
    prize: {
      id: prizeSeg.id,
      name: prizeSeg.name,
      description: prizeSeg.description,
      claimInstructions: prizeSeg.claimInstructions,
    },
    playsRemaining: maxPlays - playsToday - 1,
    firstName,
  };
}

export async function getParticipantStatus(
  participantId: string,
  location?: LocationPublic,
) {
  const date = getKigaliDateString();

  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
  });
  if (!participant) return null;

  const loc =
    location && location.id === participant.locationId
      ? location
      : await getLocationById(participant.locationId);
  if (!loc) return null;

  const [playsToday, wonToday] = await Promise.all([
    prisma.gamePlay.count({
      where: { participantId, playDate: date },
    }),
    prisma.winner.findUnique({
      where: {
        participantId_winningDate: { participantId, winningDate: date },
      },
      include: { prize: true },
    }),
  ]);

  void ensureDailyCampaign(
    loc.id,
    date,
    loc.dailyCoffeeCap + loc.dailySnacksCap,
  ).catch(() => undefined);

  return {
    id: participant.id,
    fullName: participant.fullName,
    firstName: participant.fullName.trim().split(/\s+/)[0] || "Friend",
    phone: participant.phone,
    locationId: participant.locationId,
    playsToday,
    playsRemaining: Math.max(0, loc.maxPlaysPerDay - playsToday),
    maxPlaysPerDay: loc.maxPlaysPerDay,
    campaignEnabled: loc.enabled,
    wonToday: wonToday
      ? {
          prizeName: wonToday.prize.name,
          claimStatus: wonToday.claimStatus,
        }
      : null,
    whatsappNumber: loc.whatsappNumber,
    websiteUrl: loc.websiteUrl,
    instagramUrl: loc.instagramUrl,
  };
}

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
    this.name = "GameError";
  }
}

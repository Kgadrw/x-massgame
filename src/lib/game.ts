import { randomInt, randomBytes } from "crypto";
import { prisma } from "./db";
import { cacheDelete, cacheGet, cacheSet } from "./cache";
import { getKigaliDateString, getKigaliDayProgress } from "./kigali";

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

const CONFIG_CACHE_KEY = "campaign-config";
const SEGMENTS_CACHE_KEY = "wheel-segments";
const CONFIG_TTL_MS = 60_000;
const SEGMENTS_TTL_MS = 30_000;

/** Daily prize caps (Africa/Kigali day) */
export const DAILY_COFFEE_CAP = 4;
export const DAILY_SNACKS_CAP = 3;
export const DAILY_WINNER_QUOTA = DAILY_COFFEE_CAP + DAILY_SNACKS_CAP;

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

function dailyCapFor(family: PrizeFamily) {
  return family === "coffee" ? DAILY_COFFEE_CAP : DAILY_SNACKS_CAP;
}

export function invalidateGameCaches() {
  cacheDelete(CONFIG_CACHE_KEY);
  cacheDelete(SEGMENTS_CACHE_KEY);
}

async function ensureDailyCampaign(date: string) {
  const existing = await prisma.dailyCampaign.findUnique({ where: { date } });
  if (existing) {
    if (existing.winnerQuota !== DAILY_WINNER_QUOTA) {
      return prisma.dailyCampaign.update({
        where: { date },
        data: { winnerQuota: DAILY_WINNER_QUOTA },
      });
    }
    return existing;
  }

  try {
    return await prisma.dailyCampaign.create({
      data: { date, winnerQuota: DAILY_WINNER_QUOTA },
    });
  } catch {
    const again = await prisma.dailyCampaign.findUnique({ where: { date } });
    if (!again) throw new Error("Failed to initialize daily campaign");
    return again;
  }
}

export async function ensureCampaignConfig() {
  const cached = cacheGet<Awaited<ReturnType<typeof loadCampaignConfig>>>(
    CONFIG_CACHE_KEY,
  );
  if (cached) return cached;
  const config = await loadCampaignConfig();
  cacheSet(CONFIG_CACHE_KEY, config, CONFIG_TTL_MS);
  return config;
}

async function loadCampaignConfig() {
  const existing = await prisma.campaignConfig.findUnique({
    where: { id: "default" },
  });
  if (existing) return existing;
  const created = await prisma.campaignConfig.create({
    data: { id: "default" },
  });
  return created;
}

export async function getWheelSegments(options?: { fresh?: boolean }) {
  if (!options?.fresh) {
    const cached = cacheGet<
      Awaited<ReturnType<typeof loadWheelSegments>>
    >(SEGMENTS_CACHE_KEY);
    if (cached) return cached;
  }

  const segments = await loadWheelSegments();
  cacheSet(SEGMENTS_CACHE_KEY, segments, SEGMENTS_TTL_MS);
  return segments;
}

async function loadWheelSegments() {
  return prisma.prize.findMany({
    where: { active: true },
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

/**
 * Place winners mainly during daytime (08:00–18:00 Africa/Kigali).
 * Keeps pace with the daily quota so someone wins during event hours.
 */
function shouldAwardWin(
  remainingQuota: number,
  winnerQuota: number,
  totalWinners: number,
  dayProgress: number,
): boolean {
  if (remainingQuota <= 0) return false;

  // Daytime event window in Kigali
  const dayStart = 8 / 24; // 08:00
  const dayEnd = 18 / 24; // 18:00

  // Before doors open: light chance so early guests can still win
  if (dayProgress < dayStart) {
    return secureUnit() < Math.min(0.18, 0.06 + remainingQuota * 0.025);
  }

  const daytimeProgress = Math.min(
    1,
    Math.max(0, (dayProgress - dayStart) / (dayEnd - dayStart)),
  );

  // Expected winners by now — spread quota across daytime
  const targetWinners = winnerQuota * daytimeProgress;
  const behindPace = totalWinners + 0.35 < targetWinners;

  // During daytime: solid base chance + catch-up when behind
  if (dayProgress <= dayEnd) {
    let p = 0.14 + remainingQuota * 0.04; // ~22–30% typical

    if (behindPace) {
      const deficit = targetWinners - totalWinners;
      p = Math.min(0.7, 0.3 + deficit * 0.22);
    }

    // Last stretch of daytime: place leftover quota aggressively
    if (daytimeProgress >= 0.8 && remainingQuota > 0) {
      p = Math.max(p, Math.min(0.8, 0.45 + remainingQuota * 0.1));
    }

    // Guarantee pressure if nobody has won yet after midday
    if (totalWinners === 0 && daytimeProgress >= 0.45) {
      p = Math.max(p, 0.55);
    }

    return secureUnit() < p;
  }

  // After daytime: finish remaining quota so the day isn't empty
  return secureUnit() < Math.min(0.75, 0.4 + remainingQuota * 0.12);
}

function pickLoseSegment<T extends { isWinning: boolean }>(
  segments: T[],
): T {
  const losers = segments.filter((s) => !s.isWinning);
  if (losers.length === 0) {
    return segments[segments.length - 1]!;
  }
  return losers[randomInt(0, losers.length)]!;
}

export async function executeSpin(participantId: string): Promise<SpinOutcome> {
  const date = getKigaliDateString();

  const [config, livePrizes, participant] = await Promise.all([
    ensureCampaignConfig(),
    getWheelSegments({ fresh: true }),
    prisma.participant.findUnique({ where: { id: participantId } }),
  ]);

  if (!config.enabled) {
    throw new GameError("Campaign is currently paused. Please try again later.", 403);
  }
  if (livePrizes.length === 0) {
    throw new GameError("No prizes are configured.", 500);
  }
  if (!participant) {
    throw new GameError("Participant not found. Please register again.", 401);
  }

  const firstName = participant.fullName.trim().split(/\s+/)[0] || "Friend";

  // Sequential queries — Neon pooler (PgBouncer) cannot run interactive txs.
  // Stock uses conditional updateMany for atomic decrement.
  const [playsToday, dailyRaw, alreadyWonToday] = await Promise.all([
    prisma.gamePlay.count({
      where: { participantId, playDate: date },
    }),
    prisma.dailyCampaign.findUnique({ where: { date } }),
    prisma.winner.findUnique({
      where: {
        participantId_winningDate: { participantId, winningDate: date },
      },
    }),
  ]);

  if (playsToday >= config.maxPlaysPerDay) {
    throw new GameError(
      `You have used both of today's spins. Come back tomorrow for another chance!`,
      429,
    );
  }

  let daily = dailyRaw;
  if (!daily) {
    daily = await prisma.dailyCampaign.create({
      data: { date, winnerQuota: DAILY_WINNER_QUOTA },
    });
  } else if (daily.winnerQuota !== DAILY_WINNER_QUOTA) {
    daily = await prisma.dailyCampaign.update({
      where: { date },
      data: { winnerQuota: DAILY_WINNER_QUOTA },
    });
  }

  const coffeeLeft = Math.max(0, DAILY_COFFEE_CAP - daily.coffeeWins);
  const snacksLeft = Math.max(0, DAILY_SNACKS_CAP - daily.snacksWins);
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
    shouldAwardWin(
      remainingQuota,
      DAILY_WINNER_QUOTA,
      daily.totalWinners,
      dayProgress,
    )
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
          participantId,
          playDate: date,
          result: "lose",
          segmentKey: loseSeg.segmentKey,
          prizeId: null,
        },
      }),
      prisma.dailyCampaign.update({
        where: { date },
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
      playsRemaining: config.maxPlaysPerDay - playsToday - 1,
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
  cacheDelete(SEGMENTS_CACHE_KEY);

  if (stockUpdate.count === 0) {
    return recordLose(pickLoseSegment(livePrizes));
  }

  // Atomic per-prize daily cap (coffee 4 / snacks 3)
  const quotaClaim =
    family === "coffee"
      ? await prisma.$executeRaw`
          UPDATE "DailyCampaign"
          SET "coffeeWins" = "coffeeWins" + 1,
              "totalWinners" = "totalWinners" + 1,
              "totalSpins" = "totalSpins" + 1
          WHERE date = ${date}
            AND "coffeeWins" < ${DAILY_COFFEE_CAP}
        `
      : await prisma.$executeRaw`
          UPDATE "DailyCampaign"
          SET "snacksWins" = "snacksWins" + 1,
              "totalWinners" = "totalWinners" + 1,
              "totalSpins" = "totalSpins" + 1
          WHERE date = ${date}
            AND "snacksWins" < ${DAILY_SNACKS_CAP}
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
        participantId,
        prizeId: prizeSeg.id,
        winningDate: date,
        claimStatus: "pending",
      },
    });
  } catch {
    // Unique constraint — already won today / race: roll back quota + stock
    await Promise.all([
      prisma.prize.update({
        where: { id: prizeSeg.id },
        data: { remaining: { increment: 1 } },
      }),
      prisma.dailyCampaign.update({
        where: { date },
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
    playsRemaining: config.maxPlaysPerDay - playsToday - 1,
    firstName,
  };
}

export async function getParticipantStatus(participantId: string) {
  const date = getKigaliDateString();

  const [config, participant, playsToday, wonToday] = await Promise.all([
    ensureCampaignConfig(),
    prisma.participant.findUnique({ where: { id: participantId } }),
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

  // Ensure daily row exists without blocking the status response path hard
  void ensureDailyCampaign(date).catch(() => undefined);

  if (!participant) return null;

  return {
    id: participant.id,
    fullName: participant.fullName,
    firstName: participant.fullName.trim().split(/\s+/)[0] || "Friend",
    phone: participant.phone,
    playsToday,
    playsRemaining: Math.max(0, config.maxPlaysPerDay - playsToday),
    maxPlaysPerDay: config.maxPlaysPerDay,
    campaignEnabled: config.enabled,
    wonToday: wonToday
      ? {
          prizeName: wonToday.prize.name,
          claimStatus: wonToday.claimStatus,
        }
      : null,
    whatsappNumber: config.whatsappNumber,
    websiteUrl: config.websiteUrl,
    instagramUrl: config.instagramUrl,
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

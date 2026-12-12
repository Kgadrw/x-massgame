import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getKigaliDateString } from "@/lib/kigali";

function dayKey(d: Date) {
  // Africa/Kigali is UTC+2 year-round
  const kigali = new Date(d.getTime() + 2 * 60 * 60 * 1000);
  return kigali.toISOString().slice(0, 10);
}

function hourKigali(d: Date) {
  return (d.getUTCHours() + 2) % 24;
}

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const days = Math.min(30, Math.max(1, Number(searchParams.get("days") || 7)));
  const locationId = searchParams.get("locationId") || undefined;
  const today = getKigaliDateString();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const locFilter = locationId ? { locationId } : {};

  const [
    participants,
    plays,
    winners,
    events,
    totalParticipants,
    totalSpins,
    totalWins,
    eventsToday,
    sessionsToday,
  ] = await Promise.all([
    prisma.participant.findMany({
      where: { createdAt: { gte: since }, ...locFilter },
      select: { id: true, createdAt: true, marketingConsent: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.gamePlay.findMany({
      where: { createdAt: { gte: since }, ...locFilter },
      select: {
        result: true,
        segmentKey: true,
        playDate: true,
        createdAt: true,
        participantId: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.winner.findMany({
      where: { createdAt: { gte: since }, ...locFilter },
      select: {
        winningDate: true,
        claimStatus: true,
        createdAt: true,
        prize: { select: { name: true, segmentKey: true } },
      },
    }),
    prisma.analyticsEvent.findMany({
      where: { createdAt: { gte: since }, ...locFilter },
      select: { name: true, sessionId: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.participant.count({ where: locFilter }),
    prisma.gamePlay.count({ where: locFilter }),
    prisma.winner.count({ where: locFilter }),
    prisma.analyticsEvent.count({
      where: {
        ...locFilter,
        createdAt: {
          gte: new Date(`${today}T00:00:00+02:00`),
          lte: new Date(`${today}T23:59:59.999+02:00`),
        },
      },
    }),
    prisma.analyticsEvent.findMany({
      where: {
        ...locFilter,
        createdAt: {
          gte: new Date(`${today}T00:00:00+02:00`),
          lte: new Date(`${today}T23:59:59.999+02:00`),
        },
        sessionId: { not: null },
      },
      distinct: ["sessionId"],
      select: { sessionId: true },
    }),
  ]);

  const dayKeys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    dayKeys.push(dayKey(d));
  }

  const registrationsByDay = Object.fromEntries(dayKeys.map((k) => [k, 0]));
  const spinsByDay = Object.fromEntries(dayKeys.map((k) => [k, 0]));
  const winsByDay = Object.fromEntries(dayKeys.map((k) => [k, 0]));
  const pageViewsByDay = Object.fromEntries(dayKeys.map((k) => [k, 0]));

  for (const p of participants) {
    const k = dayKey(p.createdAt);
    if (k in registrationsByDay) registrationsByDay[k]! += 1;
  }
  for (const play of plays) {
    if (play.playDate in spinsByDay) spinsByDay[play.playDate]! += 1;
  }
  for (const w of winners) {
    if (w.winningDate in winsByDay) winsByDay[w.winningDate]! += 1;
  }
  for (const e of events) {
    if (e.name !== "page_view") continue;
    const k = dayKey(e.createdAt);
    if (k in pageViewsByDay) pageViewsByDay[k]! += 1;
  }

  const segmentCounts: Record<string, number> = {};
  for (const play of plays) {
    segmentCounts[play.segmentKey] =
      (segmentCounts[play.segmentKey] || 0) + 1;
  }
  const topSegments = Object.entries(segmentCounts)
    .map(([segmentKey, count]) => ({ segmentKey, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const prizeWins: Record<string, number> = {};
  for (const w of winners) {
    const name = w.prize.name;
    prizeWins[name] = (prizeWins[name] || 0) + 1;
  }

  const playsPerPlayer: Record<string, number> = {};
  for (const play of plays) {
    playsPerPlayer[play.participantId] =
      (playsPerPlayer[play.participantId] || 0) + 1;
  }
  const engagement = { oneSpin: 0, twoSpins: 0, moreSpins: 0 };
  for (const count of Object.values(playsPerPlayer)) {
    if (count <= 1) engagement.oneSpin += 1;
    else if (count === 2) engagement.twoSpins += 1;
    else engagement.moreSpins += 1;
  }

  const hourlySpins = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    spins: 0,
  }));
  for (const play of plays) {
    if (play.playDate !== today) continue;
    hourlySpins[hourKigali(play.createdAt)]!.spins += 1;
  }

  const eventCounts: Record<string, number> = {};
  const uniqueSessions = new Set<string>();
  for (const e of events) {
    eventCounts[e.name] = (eventCounts[e.name] || 0) + 1;
    if (e.sessionId) uniqueSessions.add(e.sessionId);
  }

  const pageViews = eventCounts.page_view || 0;
  const registerOpens = eventCounts.register_open || 0;
  const registerDone = eventCounts.register_success || 0;
  const spinClicks = eventCounts.spin_click || 0;
  const adViews = eventCounts.ad_view || 0;
  const discoverViews = eventCounts.discover_view || 0;
  const whatsappClicks = eventCounts.whatsapp_click || 0;

  const winCount = plays.filter((p) => p.result === "win").length;
  const loseCount = plays.filter((p) => p.result === "lose").length;
  const winRate = plays.length ? winCount / plays.length : 0;
  const consentRate = participants.length
    ? participants.filter((p) => p.marketingConsent).length / participants.length
    : 0;

  const funnel = {
    pageViews,
    registerOpens,
    registrations: registerDone || participants.length,
    spins: spinClicks || plays.length,
    wins: winCount,
    adViews,
    discoverViews,
    whatsappClicks,
  };

  const insights: string[] = [];
  if (pageViews > 0 && participants.length > 0) {
    const conv = Math.round((participants.length / pageViews) * 100);
    insights.push(`${conv}% of tracked page views led to registration.`);
  }
  if (plays.length > 0) {
    insights.push(
      `Win rate is ${Math.round(winRate * 100)}% (${winCount} wins / ${plays.length} spins).`,
    );
  }
  if (engagement.twoSpins + engagement.moreSpins > 0) {
    const repeat = engagement.twoSpins + engagement.moreSpins;
    insights.push(
      `${repeat} players used more than one spin in the last ${days} days.`,
    );
  }
  if (adViews > 0) {
    insights.push(`Ads were shown ${adViews} times in this period.`);
  }
  if (whatsappClicks > 0) {
    insights.push(`WhatsApp was clicked ${whatsappClicks} times.`);
  }
  const peak = [...hourlySpins].sort((a, b) => b.spins - a.spins)[0];
  if (peak && peak.spins > 0) {
    insights.push(
      `Busiest hour today (Kigali) is ${String(peak.hour).padStart(2, "0")}:00 with ${peak.spins} spins.`,
    );
  }
  if (insights.length === 0) {
    insights.push("Not enough usage yet — keep the game open to collect insights.");
  }

  return NextResponse.json({
    rangeDays: days,
    today,
    totals: {
      participants: totalParticipants,
      spins: totalSpins,
      wins: totalWins,
      uniqueSessions: uniqueSessions.size,
      eventsToday,
      sessionsToday: sessionsToday.length,
    },
    funnel,
    rates: {
      winRate,
      consentRate,
      registerFromView: pageViews ? participants.length / pageViews : null,
      spinFromRegister: participants.length
        ? plays.length / Math.max(participants.length, 1)
        : null,
    },
    series: {
      days: dayKeys,
      registrations: dayKeys.map((k) => registrationsByDay[k] || 0),
      spins: dayKeys.map((k) => spinsByDay[k] || 0),
      wins: dayKeys.map((k) => winsByDay[k] || 0),
      pageViews: dayKeys.map((k) => pageViewsByDay[k] || 0),
    },
    hourlySpins,
    topSegments,
    prizeWins: Object.entries(prizeWins)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    engagement,
    eventCounts: Object.entries(eventCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    outcomes: { wins: winCount, losses: loseCount },
    claims: {
      pending: winners.filter((w) => w.claimStatus === "pending").length,
      claimed: winners.filter((w) => w.claimStatus === "claimed").length,
    },
    insights,
  });
}

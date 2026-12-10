import { NextResponse } from "next/server";
import { getParticipantId } from "@/lib/auth";
import { withDb } from "@/lib/db";
import { executeSpin, GameError } from "@/lib/game";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = clientIp(request);
  // Shared venue Wi‑Fi: allow many guests behind one NAT; per-player limit still applies.
  const limited = rateLimit(`spin:${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many spin attempts. Please wait a moment." },
      { status: 429 },
    );
  }

  const participantId = await getParticipantId();
  if (!participantId) {
    return NextResponse.json(
      { error: "Please register before spinning." },
      { status: 401 },
    );
  }

  // Per-participant lock via rate limit (blocks double-submit)
  const playerLimit = rateLimit(`spin-player:${participantId}`, 1, 4_000);
  if (!playerLimit.allowed) {
    return NextResponse.json(
      { error: "Spin already in progress. Please wait." },
      { status: 429 },
    );
  }

  try {
    const result = await withDb(() => executeSpin(participantId));
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    if (err instanceof GameError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Spin error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}

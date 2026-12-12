import { NextResponse } from "next/server";
import { getParticipantSession } from "@/lib/auth";
import { withDb } from "@/lib/db";
import { executeSpin, GameError } from "@/lib/game";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getLocationBySlug } from "@/lib/location";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limited = rateLimit(`spin:${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many spin attempts. Please wait a moment." },
      { status: 429 },
    );
  }

  let locationSlug = "homehelp";
  try {
    const body = await request.json();
    if (body && typeof body.locationSlug === "string" && body.locationSlug.trim()) {
      locationSlug = body.locationSlug.trim();
    }
  } catch {
    // empty body is fine
  }

  const session = await getParticipantSession();
  if (!session?.participantId) {
    return NextResponse.json(
      { error: "Please register before spinning." },
      { status: 401 },
    );
  }

  const location = await getLocationBySlug(locationSlug);
  if (!location || !location.active) {
    return NextResponse.json(
      { error: "This location is not available." },
      { status: 404 },
    );
  }

  if (session.locationId && session.locationId !== location.id) {
    return NextResponse.json(
      { error: "Please register at this location before spinning." },
      { status: 401 },
    );
  }

  const playerLimit = rateLimit(
    `spin-player:${session.participantId}`,
    1,
    4_000,
  );
  if (!playerLimit.allowed) {
    return NextResponse.json(
      { error: "Spin already in progress. Please wait." },
      { status: 429 },
    );
  }

  try {
    const result = await withDb(() =>
      executeSpin(session.participantId, location.id),
    );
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

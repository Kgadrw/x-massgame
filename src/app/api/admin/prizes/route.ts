import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { invalidateGameCaches } from "@/lib/game";
import { ensureDefaultLocation } from "@/lib/location";

async function resolveLocationId(request: NextRequest, bodyId?: string) {
  const fromQuery = request.nextUrl.searchParams.get("locationId");
  const id = bodyId || fromQuery;
  if (id) return id;
  const def = await ensureDefaultLocation();
  return def.id;
}

export async function GET(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const locationId = await resolveLocationId(request);
  const prizes = await prisma.prize.findMany({
    where: { locationId },
    orderBy: { sortOrder: "asc" },
  });
  return NextResponse.json({ prizes, locationId });
}

const upsertSchema = z.object({
  locationId: z.string().optional(),
  id: z.string().optional(),
  name: z.string().min(1),
  description: z.string().min(1).optional(),
  type: z.string().min(1),
  quantity: z.number().int().min(0),
  remaining: z.number().int().min(0),
  active: z.boolean(),
  claimInstructions: z.string().nullable().optional(),
  segmentKey: z.string().min(1),
  color: z.string().min(1),
  isWinning: z.boolean(),
  sortOrder: z.number().int().optional(),
});

export async function PUT(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = upsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid prize data" }, { status: 400 });
  }

  const data = parsed.data;
  const locationId = await resolveLocationId(request, data.locationId);

  if (data.id) {
    const existing = await prisma.prize.findUnique({ where: { id: data.id } });
    if (!existing || existing.locationId !== locationId) {
      return NextResponse.json({ error: "Prize not found" }, { status: 404 });
    }
    const prize = await prisma.prize.update({
      where: { id: data.id },
      data: {
        name: data.name,
        description: data.description ?? existing.description,
        type: data.type,
        quantity: data.quantity,
        remaining: data.remaining,
        active: data.active,
        claimInstructions: data.claimInstructions ?? null,
        color: data.color,
        isWinning: data.isWinning,
        ...(typeof data.sortOrder === "number"
          ? { sortOrder: data.sortOrder }
          : {}),
      },
    });
    invalidateGameCaches(locationId);
    return NextResponse.json({ ok: true, prize });
  }

  const maxSort = await prisma.prize.aggregate({
    where: { locationId },
    _max: { sortOrder: true },
  });
  const sortOrder =
    typeof data.sortOrder === "number"
      ? data.sortOrder
      : (maxSort._max.sortOrder ?? -1) + 1;

  let segmentKey = data.segmentKey
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  if (!segmentKey) segmentKey = `prize_${Date.now().toString(36)}`;

  const keyTaken = await prisma.prize.findUnique({
    where: {
      locationId_segmentKey: { locationId, segmentKey },
    },
  });
  if (keyTaken) {
    segmentKey = `${segmentKey}_${Math.random().toString(36).slice(2, 6)}`;
  }

  const prize = await prisma.prize.create({
    data: {
      locationId,
      name: data.name,
      description: data.description || `${data.name} prize.`,
      type: data.type,
      quantity: data.quantity,
      remaining: data.remaining,
      active: data.active,
      claimInstructions: data.claimInstructions ?? null,
      segmentKey,
      color: data.color,
      isWinning: data.isWinning,
      sortOrder,
    },
  });
  invalidateGameCaches(locationId);

  return NextResponse.json({ ok: true, prize });
}

export async function DELETE(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const locationId = await resolveLocationId(request);
  const prize = await prisma.prize.findUnique({
    where: { id },
    include: { _count: { select: { wins: true } } },
  });
  if (!prize || prize.locationId !== locationId) {
    return NextResponse.json({ error: "Prize not found" }, { status: 404 });
  }
  if (prize._count.wins > 0) {
    return NextResponse.json(
      {
        error:
          "This prize already has winners. Deactivate it instead of deleting.",
      },
      { status: 409 },
    );
  }

  await prisma.gamePlay.updateMany({
    where: { prizeId: id },
    data: { prizeId: null },
  });
  await prisma.prize.delete({ where: { id } });
  invalidateGameCaches(locationId);

  return NextResponse.json({ ok: true });
}

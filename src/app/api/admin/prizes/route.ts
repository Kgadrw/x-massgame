import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { invalidateGameCaches } from "@/lib/game";

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const prizes = await prisma.prize.findMany({ orderBy: { sortOrder: "asc" } });
  return NextResponse.json({ prizes });
}

const upsertSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  description: z.string().min(1),
  type: z.string().min(1),
  quantity: z.number().int().min(0),
  remaining: z.number().int().min(0),
  active: z.boolean(),
  claimInstructions: z.string().nullable().optional(),
  segmentKey: z.string().min(1),
  color: z.string().min(1),
  isWinning: z.boolean(),
  sortOrder: z.number().int(),
});

export async function PUT(request: Request) {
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

  if (data.id) {
    const prize = await prisma.prize.update({
      where: { id: data.id },
      data: {
        name: data.name,
        description: data.description,
        type: data.type,
        quantity: data.quantity,
        remaining: data.remaining,
        active: data.active,
        claimInstructions: data.claimInstructions ?? null,
        color: data.color,
        isWinning: data.isWinning,
        sortOrder: data.sortOrder,
      },
    });
    invalidateGameCaches();
    return NextResponse.json({ ok: true, prize });
  }

  const prize = await prisma.prize.create({
    data: {
      name: data.name,
      description: data.description,
      type: data.type,
      quantity: data.quantity,
      remaining: data.remaining,
      active: data.active,
      claimInstructions: data.claimInstructions ?? null,
      segmentKey: data.segmentKey,
      color: data.color,
      isWinning: data.isWinning,
      sortOrder: data.sortOrder,
    },
  });
  invalidateGameCaches();

  return NextResponse.json({ ok: true, prize });
}

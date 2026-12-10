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

  const config = await prisma.campaignConfig.findUnique({
    where: { id: "default" },
  });
  return NextResponse.json({ config });
}

const schema = z.object({
  enabled: z.boolean().optional(),
  maxPlaysPerDay: z.number().int().min(1).max(10).optional(),
  carryForwardUnclaimed: z.boolean().optional(),
  whatsappNumber: z.string().optional(),
  websiteUrl: z.string().url().optional(),
  instagramUrl: z.string().url().optional(),
});

export async function PATCH(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid config" }, { status: 400 });
  }

  const config = await prisma.campaignConfig.update({
    where: { id: "default" },
    data: parsed.data,
  });
  invalidateGameCaches();

  return NextResponse.json({ ok: true, config });
}

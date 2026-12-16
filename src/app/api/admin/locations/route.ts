import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  invalidateLocationCaches,
  listLocations,
  seedLocationPrizes,
  slugify,
} from "@/lib/location";
import { invalidateGameCaches } from "@/lib/game";

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const locations = await listLocations();
  return NextResponse.json({ locations });
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(48).optional(),
  copyPrizesFrom: z.string().optional(),
});

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid location data" }, { status: 400 });
  }

  const slug = slugify(parsed.data.slug || parsed.data.name);
  if (!slug) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }

  const existing = await prisma.location.findUnique({ where: { slug } });
  if (existing) {
    return NextResponse.json(
      { error: "A location with this slug already exists." },
      { status: 409 },
    );
  }

  const location = await prisma.location.create({
    data: {
      name: parsed.data.name,
      slug,
      active: true,
      enabled: true,
      showPartnership: true,
      partnerLogoUrl: null,
      partnerName: null,
      subheadline: `Win free coffee or snacks at ${parsed.data.name}.`,
    },
  });

  if (parsed.data.copyPrizesFrom) {
    const source = await prisma.prize.findMany({
      where: { locationId: parsed.data.copyPrizesFrom },
      orderBy: { sortOrder: "asc" },
    });
    if (source.length > 0) {
      await prisma.prize.createMany({
        data: source.map((p) => ({
          locationId: location.id,
          name: p.name,
          description: p.description,
          type: p.type,
          quantity: p.quantity,
          remaining: p.remaining,
          active: p.active,
          claimInstructions: p.claimInstructions,
          segmentKey: p.segmentKey,
          color: p.color,
          isWinning: p.isWinning,
          sortOrder: p.sortOrder,
        })),
      });
    } else {
      await seedLocationPrizes(location.id);
    }
  } else {
    await seedLocationPrizes(location.id);
  }

  await prisma.locationAd.create({
    data: {
      locationId: location.id,
      title: "Offer",
      imageUrl: "/ads1.png",
      altText: "Special offer",
      ctaLabel: "Reach out",
      active: true,
      sortOrder: 0,
    },
  }).catch(() => undefined);

  invalidateLocationCaches();
  invalidateGameCaches(location.id);

  return NextResponse.json({ ok: true, location });
}

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  active: z.boolean().optional(),
  enabled: z.boolean().optional(),
  maxPlaysPerDay: z.number().int().min(1).max(10).optional(),
  dailyCoffeeCap: z.number().int().min(0).max(100).optional(),
  dailySnacksCap: z.number().int().min(0).max(100).optional(),
  whatsappNumber: z.string().trim().min(5).max(40).optional(),
  websiteUrl: z.string().url().optional(),
  instagramUrl: z.string().url().optional(),
  logoUrl: z.string().trim().min(1).max(300).optional(),
  partnerLogoUrl: z.string().trim().max(300).nullable().optional(),
  partnerName: z.string().trim().max(80).nullable().optional(),
  showPartnership: z.boolean().optional(),
  headline: z.string().trim().min(1).max(80).optional(),
  subheadline: z.string().trim().min(1).max(160).optional(),
  primaryColor: z.string().trim().min(4).max(20).optional(),
  accentColor: z.string().trim().min(4).max(20).optional(),
  backgroundColor: z.string().trim().min(4).max(20).optional(),
  surfaceColor: z.string().trim().min(4).max(20).optional(),
});

export async function PATCH(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid location data" }, { status: 400 });
  }

  const { id, ...data } = parsed.data;
  const location = await prisma.location.update({
    where: { id },
    data,
  });

  invalidateLocationCaches(location.slug);
  invalidateGameCaches(location.id);

  return NextResponse.json({ ok: true, location });
}

export async function DELETE(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const location = await prisma.location.findUnique({ where: { id } });
  if (!location) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (location.slug === "homehelp") {
    return NextResponse.json(
      { error: "The default HomeHelp location cannot be deleted." },
      { status: 400 },
    );
  }

  // Soft-delete: deactivate so history remains
  await prisma.location.update({
    where: { id },
    data: { active: false, enabled: false },
  });

  invalidateLocationCaches(location.slug);
  invalidateGameCaches(location.id);

  return NextResponse.json({ ok: true });
}

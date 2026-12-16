import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { invalidateGameCaches } from "@/lib/game";
import {
  ensureDefaultLocation,
  getLocationById,
  invalidateLocationCaches,
} from "@/lib/location";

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
  const location = await prisma.location.findUnique({ where: { id: locationId } });
  if (!location) {
    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  }

  return NextResponse.json({
    config: {
      id: location.id,
      enabled: location.enabled,
      maxPlaysPerDay: location.maxPlaysPerDay,
      dailyCoffeeCap: location.dailyCoffeeCap,
      dailySnacksCap: location.dailySnacksCap,
      whatsappNumber: location.whatsappNumber,
      websiteUrl: location.websiteUrl,
      instagramUrl: location.instagramUrl,
      logoUrl: location.logoUrl,
      partnerLogoUrl: location.partnerLogoUrl,
      partnerName: location.partnerName,
      showPartnership: location.showPartnership,
      headline: location.headline,
      subheadline: location.subheadline,
      primaryColor: location.primaryColor,
      accentColor: location.accentColor,
      backgroundColor: location.backgroundColor,
      surfaceColor: location.surfaceColor,
      carryForwardUnclaimed: false,
    },
    location: {
      id: location.id,
      slug: location.slug,
      name: location.name,
    },
  });
}

const schema = z.object({
  locationId: z.string().min(1).optional(),
  enabled: z.boolean().optional(),
  maxPlaysPerDay: z.number().int().min(1).max(10).optional(),
  dailyCoffeeCap: z.number().int().min(0).max(100).optional(),
  dailySnacksCap: z.number().int().min(0).max(100).optional(),
  whatsappNumber: z.string().optional(),
  websiteUrl: z.string().url().optional(),
  instagramUrl: z.string().url().optional(),
  logoUrl: z.string().min(1).optional(),
  partnerLogoUrl: z.string().trim().max(300).nullable().optional(),
  partnerName: z.string().trim().max(80).nullable().optional(),
  showPartnership: z.boolean().optional(),
  headline: z.string().min(1).max(80).optional(),
  subheadline: z.string().min(1).max(160).optional(),
  primaryColor: z.string().min(4).max(20).optional(),
  accentColor: z.string().min(4).max(20).optional(),
  backgroundColor: z.string().min(4).max(20).optional(),
  surfaceColor: z.string().min(4).max(20).optional(),
});

export async function PATCH(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid config" }, { status: 400 });
  }

  const locationId = await resolveLocationId(request, parsed.data.locationId);
  const { locationId: _omit, ...data } = parsed.data;

  const location = await prisma.location.update({
    where: { id: locationId },
    data,
  });

  invalidateLocationCaches(location.slug);
  invalidateGameCaches(location.id);

  // Keep legacy CampaignConfig in sync for default location
  if (location.slug === "homehelp") {
    await prisma.campaignConfig.update({
      where: { id: "default" },
      data: {
        enabled: location.enabled,
        maxPlaysPerDay: location.maxPlaysPerDay,
        whatsappNumber: location.whatsappNumber,
        websiteUrl: location.websiteUrl,
        instagramUrl: location.instagramUrl,
      },
    }).catch(() => undefined);
  }

  return NextResponse.json({
    ok: true,
    config: location,
    location: await getLocationById(location.id),
  });
}

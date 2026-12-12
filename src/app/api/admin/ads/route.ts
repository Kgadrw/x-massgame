import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ensureDefaultLocation } from "@/lib/location";

async function resolveLocationId(request: NextRequest, bodyId?: string) {
  const fromQuery = request.nextUrl.searchParams.get("locationId");
  const id = bodyId || fromQuery;
  if (id) return id;
  return (await ensureDefaultLocation()).id;
}

export async function GET(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const locationId = await resolveLocationId(request);
  const ads = await prisma.locationAd.findMany({
    where: { locationId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json({ ads, locationId });
}

const upsertSchema = z.object({
  locationId: z.string().optional(),
  id: z.string().optional(),
  title: z.string().trim().min(1).max(80),
  imageUrl: z.string().trim().min(1).max(500),
  linkUrl: z.string().trim().max(500).nullable().optional(),
  altText: z.string().trim().max(200).nullable().optional(),
  ctaLabel: z.string().trim().min(1).max(40).optional(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export async function PUT(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = upsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid ad data" }, { status: 400 });
  }

  const data = parsed.data;
  const locationId = await resolveLocationId(request, data.locationId);
  const linkUrl =
    data.linkUrl && data.linkUrl.length > 0 ? data.linkUrl : null;
  const altText =
    data.altText && data.altText.length > 0 ? data.altText : null;

  if (data.id) {
    const existing = await prisma.locationAd.findUnique({
      where: { id: data.id },
    });
    if (!existing || existing.locationId !== locationId) {
      return NextResponse.json({ error: "Ad not found" }, { status: 404 });
    }
    const ad = await prisma.locationAd.update({
      where: { id: data.id },
      data: {
        title: data.title,
        imageUrl: data.imageUrl,
        linkUrl,
        altText,
        ctaLabel: data.ctaLabel ?? "Reach out",
        active: data.active,
        sortOrder: data.sortOrder ?? existing.sortOrder,
      },
    });
    return NextResponse.json({ ok: true, ad });
  }

  const count = await prisma.locationAd.count({ where: { locationId } });
  const ad = await prisma.locationAd.create({
    data: {
      locationId,
      title: data.title,
      imageUrl: data.imageUrl,
      linkUrl,
      altText,
      ctaLabel: data.ctaLabel ?? "Reach out",
      active: data.active,
      sortOrder: data.sortOrder ?? count,
    },
  });
  return NextResponse.json({ ok: true, ad });
}

export async function DELETE(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id =
    request.nextUrl.searchParams.get("id") ||
    ((await request.json().catch(() => null)) as { id?: string } | null)?.id;

  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  await prisma.locationAd.delete({ where: { id } }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}

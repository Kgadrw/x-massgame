import { NextRequest, NextResponse } from "next/server";
import {
  clearParticipantSession,
  getParticipantSession,
} from "@/lib/auth";
import { getParticipantStatus, getWheelSegments } from "@/lib/game";
import { prisma, withDb } from "@/lib/db";
import { getLocationBySlug } from "@/lib/location";

export async function GET(request: NextRequest) {
  const slug =
    request.nextUrl.searchParams.get("location")?.trim() || "homehelp";

  try {
    const data = await withDb(async () => {
      const location = await getLocationBySlug(slug);
      if (!location || !location.active) {
        return { error: "Location not found", status: 404 as const };
      }

      const session = await getParticipantSession();
      const sameLocation =
        session?.locationId === location.id ||
        (!session?.locationId && Boolean(session?.participantId));

      const [segments, participant, ads] = await Promise.all([
        getWheelSegments(location.id),
        session?.participantId && sameLocation
          ? getParticipantStatus(session.participantId, location)
          : Promise.resolve(null),
        prisma.locationAd.findMany({
          where: { locationId: location.id, active: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            title: true,
            imageUrl: true,
            linkUrl: true,
            altText: true,
            ctaLabel: true,
          },
        }),
      ]);

      if (session?.participantId && sameLocation && !participant) {
        await clearParticipantSession();
      }

      // Clear session if player belongs to another location
      if (session?.locationId && session.locationId !== location.id) {
        await clearParticipantSession();
      }

      return {
        location: {
          slug: location.slug,
          name: location.name,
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
        },
        campaignEnabled: location.enabled,
        whatsappNumber: location.whatsappNumber,
        websiteUrl: location.websiteUrl,
        instagramUrl: location.instagramUrl,
        maxPlaysPerDay: location.maxPlaysPerDay,
        segments: segments.map((s) => ({
          name: s.name,
          segmentKey: s.segmentKey,
          color: s.color,
          isWinning: s.isWinning,
        })),
        ads: ads.map((a) => ({
          id: a.id,
          title: a.title,
          src: a.imageUrl,
          alt: a.altText || a.title,
          linkUrl: a.linkUrl,
          ctaLabel: a.ctaLabel,
        })),
        participant:
          session?.locationId && session.locationId !== location.id
            ? null
            : participant,
      };
    });

    if ("error" in data && data.error) {
      return NextResponse.json({ error: data.error }, { status: data.status });
    }

    return NextResponse.json(data);
  } catch (err) {
    console.error("session failed", err);
    return NextResponse.json({
      location: {
        slug,
        name: "HomeHelp",
        logoUrl: "/homehelp-logo.png",
        partnerLogoUrl: "/amigo-logo.png",
        partnerName: "Amigo Coffee & Resto",
        showPartnership: true,
        headline: "Spin The Wheel",
        subheadline: "Win free coffee or snacks from HomeHelp.",
        primaryColor: "#1f6b45",
        accentColor: "#c41e3a",
        backgroundColor: "#0b1c3a",
        surfaceColor: "#102448",
      },
      campaignEnabled: true,
      whatsappNumber: "+250790533144",
      websiteUrl: "https://homehelp.rw",
      instagramUrl: "https://www.instagram.com/homehelp.rw",
      maxPlaysPerDay: 2,
      segments: [],
      ads: [],
      participant: null,
    });
  }
}

export async function DELETE() {
  await clearParticipantSession();
  return NextResponse.json({ ok: true });
}

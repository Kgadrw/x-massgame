import { NextResponse } from "next/server";
import {
  clearParticipantSession,
  getParticipantId,
} from "@/lib/auth";
import {
  ensureCampaignConfig,
  getParticipantStatus,
  getWheelSegments,
} from "@/lib/game";
import { withDb } from "@/lib/db";

export async function GET() {
  try {
    const data = await withDb(async () => {
      const participantId = await getParticipantId();

      const [segments, config, participant] = await Promise.all([
        getWheelSegments(),
        ensureCampaignConfig(),
        participantId
          ? getParticipantStatus(participantId)
          : Promise.resolve(null),
      ]);

      if (participantId && !participant) {
        await clearParticipantSession();
      }

      return {
        campaignEnabled: config.enabled ?? true,
        whatsappNumber: config.whatsappNumber ?? "+250790533144",
        websiteUrl: config.websiteUrl ?? "https://homehelp.rw",
        instagramUrl:
          config.instagramUrl ?? "https://www.instagram.com/homehelp.rw",
        segments: segments.map((s) => ({
          name: s.name,
          segmentKey: s.segmentKey,
          color: s.color,
          isWinning: s.isWinning,
        })),
        participant,
      };
    });

    return NextResponse.json(data);
  } catch (err) {
    console.error("session failed", err);
    return NextResponse.json({
      campaignEnabled: true,
      whatsappNumber: "+250790533144",
      websiteUrl: "https://homehelp.rw",
      instagramUrl: "https://www.instagram.com/homehelp.rw",
      segments: [],
      participant: null,
    });
  }
}

export async function DELETE() {
  await clearParticipantSession();
  return NextResponse.json({ ok: true });
}

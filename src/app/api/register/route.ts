import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, withDb } from "@/lib/db";
import { normalizeRwandaPhone } from "@/lib/phone";
import { createParticipantSession } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getKigaliDateString } from "@/lib/kigali";

const schema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your full name")
    .max(80, "Name is too long"),
  phone: z.string().trim().min(9, "Enter a valid Rwandan phone number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  marketingConsent: z.boolean(),
  privacyAccepted: z.boolean().refine((v) => v === true, {
    message: "Please accept the privacy notice to continue",
  }),
});

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limited = rateLimit(`register:${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message || "Invalid form data";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const phone = normalizeRwandaPhone(parsed.data.phone);
  if (!phone) {
    return NextResponse.json(
      {
        error:
          "Enter a valid Rwandan mobile number (e.g. 07X XXX XXX or +250 7X XXX XXXX).",
      },
      { status: 400 },
    );
  }

  const email =
    parsed.data.email && parsed.data.email.length > 0
      ? parsed.data.email.toLowerCase()
      : null;

  const date = getKigaliDateString();

  try {
    const { participant, returning } = await withDb(async () => {
      const existing = await prisma.participant.findUnique({
        where: { phone },
        select: {
          id: true,
          email: true,
          marketingConsent: true,
        },
      });

      if (existing) {
        const updated = await prisma.participant.update({
          where: { id: existing.id },
          data: {
            fullName: parsed.data.fullName,
            email: email ?? existing.email,
            marketingConsent:
              existing.marketingConsent || parsed.data.marketingConsent,
          },
        });
        return { participant: updated, returning: true };
      }

      const [created] = await Promise.all([
        prisma.participant.create({
          data: {
            fullName: parsed.data.fullName,
            phone,
            email,
            marketingConsent: parsed.data.marketingConsent,
          },
        }),
        prisma.dailyCampaign.upsert({
          where: { date },
          create: {
            date,
            winnerQuota: 7,
            totalParticipants: 1,
          },
          update: { totalParticipants: { increment: 1 } },
        }),
      ]);

      return { participant: created, returning: false };
    });

    await createParticipantSession(participant.id);

    const firstName =
      participant.fullName.trim().split(/\s+/)[0] || "Friend";

    // Avoid extra DB round-trips after save (Neon pool can drop mid-request)
    return NextResponse.json({
      ok: true,
      returning,
      participant: {
        id: participant.id,
        fullName: participant.fullName,
        firstName,
        phone: participant.phone,
        playsToday: 0,
        playsRemaining: 2,
        maxPlaysPerDay: 2,
        campaignEnabled: true,
        wonToday: null,
      },
    });
  } catch (err) {
    console.error("register failed", err);
    const message = err instanceof Error ? err.message : String(err ?? "");
    if (/SESSION_SECRET|ADMIN_SESSION_SECRET/i.test(message)) {
      return NextResponse.json(
        { error: "Server session is not configured. Check Vercel env vars." },
        { status: 500 },
      );
    }
    if (/DATABASE_URL|Can't reach|P1001|P1017|fetch failed|WebSocket/i.test(message)) {
      return NextResponse.json(
        { error: "Database connection failed. Check Neon DATABASE_URL on Vercel." },
        { status: 500 },
      );
    }
    return NextResponse.json(
      { error: "Could not save your details. Please try again." },
      { status: 500 },
    );
  }
}

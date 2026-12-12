import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_.:-]+$/i),
  path: z.string().trim().max(200).optional(),
  sessionId: z.string().trim().max(80).optional(),
  locationSlug: z.string().trim().max(64).optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limited = rateLimit(`analytics:${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: true });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  try {
    let locationId: string | null = null;
    if (parsed.data.locationSlug) {
      const loc = await prisma.location.findUnique({
        where: { slug: parsed.data.locationSlug },
        select: { id: true },
      });
      locationId = loc?.id ?? null;
    }
    await prisma.analyticsEvent.create({
      data: {
        locationId,
        name: parsed.data.name,
        path: parsed.data.path ?? null,
        sessionId: parsed.data.sessionId ?? null,
        meta: parsed.data.meta ? JSON.stringify(parsed.data.meta) : null,
      },
    });
  } catch (err) {
    console.error("analytics track failed", err);
  }

  return NextResponse.json({ ok: true });
}

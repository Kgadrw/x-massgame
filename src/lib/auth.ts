import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";

const PARTICIPANT_COOKIE = "hh_player";
const ADMIN_COOKIE = "hh_admin";

function participantSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET is not configured");
  }
  return new TextEncoder().encode(secret);
}

function adminSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("ADMIN_SESSION_SECRET is not configured");
  }
  return new TextEncoder().encode(secret);
}

export async function createParticipantSession(
  participantId: string,
  locationId: string,
) {
  const token = await new SignJWT({
    sub: participantId,
    loc: locationId,
    typ: "player",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(participantSecret());

  const jar = await cookies();
  jar.set(PARTICIPANT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getParticipantSession(): Promise<{
  participantId: string;
  locationId: string | null;
} | null> {
  const jar = await cookies();
  const token = jar.get(PARTICIPANT_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, participantSecret());
    if (payload.typ !== "player" || typeof payload.sub !== "string") return null;
    return {
      participantId: payload.sub,
      locationId: typeof payload.loc === "string" ? payload.loc : null,
    };
  } catch {
    return null;
  }
}

export async function getParticipantId(): Promise<string | null> {
  const session = await getParticipantSession();
  return session?.participantId ?? null;
}

export async function createAdminSession(adminId: string, role: string) {
  const token = await new SignJWT({ sub: adminId, typ: "admin", role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(adminSecret());

  const jar = await cookies();
  jar.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function getAdminSession(): Promise<{
  id: string;
  role: string;
} | null> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, adminSecret());
    if (payload.typ !== "admin" || typeof payload.sub !== "string") return null;
    return { id: payload.sub, role: String(payload.role || "admin") };
  } catch {
    return null;
  }
}

export async function clearParticipantSession() {
  const jar = await cookies();
  jar.delete(PARTICIPANT_COOKIE);
}

export async function clearAdminSession() {
  const jar = await cookies();
  jar.delete(ADMIN_COOKIE);
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

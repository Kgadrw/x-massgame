import { prisma } from "./db";
import { cacheDelete, cacheGet, cacheSet } from "./cache";

const LOCATION_TTL_MS = 60_000;

export type LocationPublic = {
  id: string;
  slug: string;
  name: string;
  active: boolean;
  enabled: boolean;
  maxPlaysPerDay: number;
  dailyCoffeeCap: number;
  dailySnacksCap: number;
  whatsappNumber: string;
  websiteUrl: string;
  instagramUrl: string;
  logoUrl: string;
  partnerLogoUrl: string | null;
  partnerName: string | null;
  showPartnership: boolean;
  headline: string;
  subheadline: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
};

export function locationCacheKey(slug: string) {
  return `location:${slug}`;
}

export function invalidateLocationCaches(slug?: string) {
  if (slug) cacheDelete(locationCacheKey(slug));
  cacheDelete("location:default");
  cacheDelete("locations:list");
}

function toPublic(
  loc: NonNullable<Awaited<ReturnType<typeof prisma.location.findFirst>>>,
): LocationPublic {
  return {
    id: loc.id,
    slug: loc.slug,
    name: loc.name,
    active: loc.active,
    enabled: loc.enabled,
    maxPlaysPerDay: loc.maxPlaysPerDay,
    dailyCoffeeCap: loc.dailyCoffeeCap,
    dailySnacksCap: loc.dailySnacksCap,
    whatsappNumber: loc.whatsappNumber,
    websiteUrl: loc.websiteUrl,
    instagramUrl: loc.instagramUrl,
    logoUrl:
      loc.logoUrl === "/homehelp-xmas.png"
        ? "/homehelp-logo.png"
        : loc.logoUrl,
    partnerLogoUrl: loc.partnerLogoUrl ?? null,
    partnerName: loc.partnerName ?? null,
    showPartnership: loc.showPartnership !== false,
    headline: loc.headline,
    subheadline: loc.subheadline,
    primaryColor: loc.primaryColor,
    accentColor: loc.accentColor,
    backgroundColor: loc.backgroundColor,
    surfaceColor: loc.surfaceColor,
  };
}

const DEFAULT_PRIZES = [
  {
    name: "Free Coffee",
    description: "Enjoy a complimentary coffee at this venue.",
    type: "voucher",
    quantity: 80,
    remaining: 80,
    segmentKey: "free_coffee",
    color: "#0071e3",
    isWinning: true,
    sortOrder: 0,
    claimInstructions: "Show this screen to staff to claim your free coffee.",
  },
  {
    name: "Free Snacks",
    description: "Enjoy complimentary snacks at this venue.",
    type: "physical",
    quantity: 80,
    remaining: 80,
    segmentKey: "free_snacks",
    color: "#FB8C00",
    isWinning: true,
    sortOrder: 1,
    claimInstructions: "Show this screen to staff to claim your free snacks.",
  },
  {
    name: "Retry",
    description: "Not a prize this spin — you may still have plays left today.",
    type: "none",
    quantity: 0,
    remaining: 0,
    segmentKey: "try_again",
    color: "#86868b",
    isWinning: false,
    sortOrder: 2,
    claimInstructions: null as string | null,
  },
  {
    name: "Free Coffee",
    description: "Enjoy a complimentary coffee at this venue.",
    type: "voucher",
    quantity: 80,
    remaining: 80,
    segmentKey: "coffee_again",
    color: "#1E88E5",
    isWinning: true,
    sortOrder: 3,
    claimInstructions: "Show this screen to staff to claim your free coffee.",
  },
  {
    name: "Free Snacks",
    description: "Enjoy complimentary snacks at this venue.",
    type: "physical",
    quantity: 80,
    remaining: 80,
    segmentKey: "snacks_again",
    color: "#FDD835",
    isWinning: true,
    sortOrder: 4,
    claimInstructions: "Show this screen to staff to claim your free snacks.",
  },
  {
    name: "Retry",
    description: "Thanks for playing — spin again if you still have plays left.",
    type: "none",
    quantity: 0,
    remaining: 0,
    segmentKey: "better_luck",
    color: "#a1a1a6",
    isWinning: false,
    sortOrder: 5,
    claimInstructions: null as string | null,
  },
];

export async function seedLocationPrizes(locationId: string) {
  for (const prize of DEFAULT_PRIZES) {
    await prisma.prize.upsert({
      where: {
        locationId_segmentKey: {
          locationId,
          segmentKey: prize.segmentKey,
        },
      },
      update: {},
      create: { ...prize, locationId },
    });
  }
}

/** Ensure a default HomeHelp location exists and backfill legacy rows. */
export async function ensureDefaultLocation() {
  const cached = cacheGet<LocationPublic>("location:default");
  if (cached) return cached;

  let loc = await prisma.location.findUnique({ where: { slug: "homehelp" } });
  if (!loc) {
    const legacy = await prisma.campaignConfig.findUnique({
      where: { id: "default" },
    });
    loc = await prisma.location.create({
      data: {
        slug: "homehelp",
        name: "HomeHelp",
        active: true,
        enabled: legacy?.enabled ?? true,
        maxPlaysPerDay: legacy?.maxPlaysPerDay ?? 2,
        whatsappNumber: legacy?.whatsappNumber ?? "+250790533144",
        websiteUrl: legacy?.websiteUrl ?? "https://homehelp.rw",
        instagramUrl:
          legacy?.instagramUrl ?? "https://www.instagram.com/homehelp.rw",
      },
    });
    await seedLocationPrizes(loc.id);
  }

  const publicLoc = toPublic(loc);
  cacheSet("location:default", publicLoc, LOCATION_TTL_MS);
  return publicLoc;
}

export async function getLocationBySlug(slug: string) {
  const key = locationCacheKey(slug);
  const cached = cacheGet<LocationPublic>(key);
  if (cached) return cached;

  if (slug === "homehelp" || !slug) {
    const def = await ensureDefaultLocation();
    if (!slug || slug === def.slug) {
      cacheSet(key, def, LOCATION_TTL_MS);
      return def;
    }
  }

  const loc = await prisma.location.findUnique({ where: { slug } });
  if (!loc || !loc.active) return null;
  const publicLoc = toPublic(loc);
  cacheSet(key, publicLoc, LOCATION_TTL_MS);
  return publicLoc;
}

export async function getLocationById(id: string) {
  const loc = await prisma.location.findUnique({ where: { id } });
  return loc ? toPublic(loc) : null;
}

export async function listLocations() {
  const cached = cacheGet<LocationPublic[]>("locations:list");
  if (cached) return cached;
  await ensureDefaultLocation();
  const rows = await prisma.location.findMany({
    orderBy: { name: "asc" },
  });
  const list = rows.map(toPublic);
  cacheSet("locations:list", list, LOCATION_TTL_MS);
  return list;
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export { DEFAULT_PRIZES };

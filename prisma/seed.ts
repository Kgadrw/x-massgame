import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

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

async function main() {
  await prisma.campaignConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      enabled: true,
      maxPlaysPerDay: 2,
      carryForwardUnclaimed: false,
      whatsappNumber: "+250790533144",
      websiteUrl: "https://homehelp.rw",
      instagramUrl: "https://www.instagram.com/homehelp.rw",
    },
  });

  const legacy = await prisma.campaignConfig.findUnique({
    where: { id: "default" },
  });

  const location = await prisma.location.upsert({
    where: { slug: "homehelp" },
    update: {
      name: "HomeHelp",
      active: true,
      logoUrl: "/homehelp-logo.png",
      partnerLogoUrl: "/amigo-logo.png",
      partnerName: "Amigo Coffee & Resto",
      showPartnership: true,
    },
    create: {
      slug: "homehelp",
      name: "HomeHelp",
      active: true,
      logoUrl: "/homehelp-logo.png",
      partnerLogoUrl: "/amigo-logo.png",
      partnerName: "Amigo Coffee & Resto",
      showPartnership: true,
      enabled: legacy?.enabled ?? true,
      maxPlaysPerDay: legacy?.maxPlaysPerDay ?? 2,
      whatsappNumber: legacy?.whatsappNumber ?? "+250790533144",
      websiteUrl: legacy?.websiteUrl ?? "https://homehelp.rw",
      instagramUrl:
        legacy?.instagramUrl ?? "https://www.instagram.com/homehelp.rw",
    },
  });

  for (const prize of DEFAULT_PRIZES) {
    await prisma.prize.upsert({
      where: {
        locationId_segmentKey: {
          locationId: location.id,
          segmentKey: prize.segmentKey,
        },
      },
      update: {
        name: prize.name,
        description: prize.description,
        type: prize.type,
        color: prize.color,
        isWinning: prize.isWinning,
        sortOrder: prize.sortOrder,
        claimInstructions: prize.claimInstructions,
        quantity: prize.quantity,
        remaining: prize.remaining,
        active: true,
      },
      create: { ...prize, locationId: location.id },
    });
  }

  const adCount = await prisma.locationAd.count({
    where: { locationId: location.id },
  });
  if (adCount === 0) {
    await prisma.locationAd.create({
      data: {
        locationId: location.id,
        title: "HomeHelp services",
        imageUrl: "/ads1.png",
        altText:
          "HomeHelp — Need a nanny, cleaner, babysitter or chef? Reach out now.",
        ctaLabel: "Reach out",
        linkUrl: legacy?.websiteUrl ?? "https://homehelp.rw",
        active: true,
        sortOrder: 0,
      },
    });
  }

  const passwordHash = await bcrypt.hash("HomeHelp@Admin2026", 12);
  await prisma.adminUser.upsert({
    where: { email: "admin@homehelp.rw" },
    update: { passwordHash },
    create: {
      email: "admin@homehelp.rw",
      passwordHash,
      name: "HomeHelp Admin",
      role: "admin",
    },
  });

  console.log("Seed complete.");
  console.log("Default location: /l/homehelp");
  console.log("Admin login: admin@homehelp.rw / HomeHelp@Admin2026");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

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

  const prizes = [
    {
      name: "Free Coffee",
      description: "Enjoy a complimentary coffee at the HomeHelp stand.",
      type: "voucher",
      quantity: 80,
      remaining: 80,
      segmentKey: "free_coffee",
      color: "#0071e3",
      isWinning: true,
      sortOrder: 0,
      claimInstructions:
        "Show this screen to HomeHelp staff to claim your free coffee.",
    },
    {
      name: "Free Snacks",
      description: "Enjoy complimentary snacks at the HomeHelp stand.",
      type: "physical",
      quantity: 80,
      remaining: 80,
      segmentKey: "free_snacks",
      color: "#FB8C00",
      isWinning: true,
      sortOrder: 1,
      claimInstructions:
        "Show this screen to HomeHelp staff to claim your free snacks.",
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
      claimInstructions: null,
    },
    {
      name: "Free Coffee",
      description: "Enjoy a complimentary coffee at the HomeHelp stand.",
      type: "voucher",
      quantity: 80,
      remaining: 80,
      segmentKey: "coffee_again",
      color: "#1E88E5",
      isWinning: true,
      sortOrder: 3,
      claimInstructions:
        "Show this screen to HomeHelp staff to claim your free coffee.",
    },
    {
      name: "Free Snacks",
      description: "Enjoy complimentary snacks at the HomeHelp stand.",
      type: "physical",
      quantity: 80,
      remaining: 80,
      segmentKey: "snacks_again",
      color: "#FDD835",
      isWinning: true,
      sortOrder: 4,
      claimInstructions:
        "Show this screen to HomeHelp staff to claim your free snacks.",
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
      claimInstructions: null,
    },
  ];

  for (const prize of prizes) {
    await prisma.prize.upsert({
      where: { segmentKey: prize.segmentKey },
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
      create: prize,
    });
  }

  // Remove retired gift/voucher segments so the wheel is coffee & snacks only
  const oldKeys = ["special_gift", "discount_voucher", "surprise_gift"];
  const oldPrizes = await prisma.prize.findMany({
    where: { segmentKey: { in: oldKeys } },
    select: { id: true },
  });
  const oldIds = oldPrizes.map((p) => p.id);
  if (oldIds.length > 0) {
    await prisma.winner.deleteMany({ where: { prizeId: { in: oldIds } } });
    await prisma.gamePlay.updateMany({
      where: { prizeId: { in: oldIds } },
      data: { prizeId: null },
    });
    await prisma.prize.deleteMany({ where: { id: { in: oldIds } } });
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

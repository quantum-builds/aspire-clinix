import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const rows = [
  {
    // Cryotherapy done
    treatmentId: 1367621,
    stripePriceId: "price_1UPR65BcDsmTVqg6oJjmpeYO",
    stripeProductId: "prod_VQHf8xdKGN8a71",
  },
  {
    // Infrared Sauna done
    treatmentId: 1367622,
    stripePriceId: "price_1UPRFNBcDsmTVqg67HEzuLKA",
    stripeProductId: "prod_VQHpgrEOpsZjRf",
  },
  {
    // Hyperbaric Oxygen Chamber done
    treatmentId: 1367623,
    stripePriceId: "price_1UPR9mBcDsmTVqg6irphm8qJ",
    stripeProductId: "prod_VQHjoV6usPxzaE",
  },
  {
    // Red Light Therapy done
    treatmentId: 1367624,
    stripePriceId: "price_1UPRDgBcDsmTVqg6Dj0SESde",
    stripeProductId: "prod_VQHnCu9bL8VcsT",
  },
  {
    // Ice Bath
    treatmentId: 1367626,
    stripePriceId: "price_1UPRBsBcDsmTVqg6NfRxICNA",
    stripeProductId: "prod_VQHlTVstFFsEeR",
  },
  {
    // Contrast Session (Cryo + Sauna)
    treatmentId: 1367845,
    stripePriceId: "price_1UPR85BcDsmTVqg6G0Mo1dbd",
    stripeProductId: "prod_VQHhmLUNa8U7pz",
  },
  {
    // Contrast Session (Ice Bath + Sauna)
    treatmentId: 1526324,
    stripePriceId: "price_1UhVlXBcDsmTVqg6jtXzIDiu",
    stripeProductId: "prod_Vixgf59rMf7kA8",
  },
];

function assertNoDuplicates() {
  const fields = ["treatmentId", "stripePriceId", "stripeProductId"] as const;
  for (const field of fields) {
    const seen = new Set<string | number>();
    for (const row of rows) {
      const value = row[field];
      if (seen.has(value)) {
        throw new Error(
          `Duplicate ${field} in seed data: ${value}. Fix it in prisma/seed.ts.`,
        );
      }
      seen.add(value);
    }
  }
}

async function main() {
  assertNoDuplicates();

  await prisma.$transaction([
    prisma.treatmentStripe.deleteMany(),
    prisma.treatmentStripe.createMany({ data: rows }),
  ]);

  console.log(`Seeded ${rows.length} TreatmentStripe rows`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

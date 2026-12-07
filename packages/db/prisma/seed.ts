import { createHmac } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPhone(phone: string): string {
  const secret = process.env.PHONE_HASH_SECRET ?? "dev-phone-hash-secret-change-in-production-32chars";
  return createHmac("sha256", secret).update(phone.trim()).digest("hex");
}

/**
 * Low-risk lifestyle/kitchen-level items only.
 * All items are seeded with `reviewStatus: "pending_review"`.
 * NO herbal formulations, NO metal/mineral Ayurvedic preparations, NO dosages.
 */
const LIFESTYLE_SEED_ITEMS = [
  {
    slug: "gentle-post-meal-walk",
    tags: ["blood_sugar", "fatigue", "lifestyle"],
    isHerbal: false,
    remedyText: {
      en: "Take a gentle 10 to 15 minute walk after meals if you feel comfortable.",
      hi: "यदि आप सहज महसूस करें तो भोजन के बाद 10 से 15 मिनट तक हल्की सैर करें।",
      mr: "तुम्हाला बरे वाटत असल्यास जेवणानंतर 10 ते 15 मिनिटे हलके चाला.",
    },
    contraindications: {
      conditions: ["dizziness", "chest_pain", "severe_weakness"],
      medicationClasses: [],
      excludeIfPregnant: false,
    },
    source: "ICMR / ADA General Lifestyle Guidance (Placeholder - Pending Clinician Review)",
    reviewStatus: "pending_review",
  },
  {
    slug: "reduce-added-table-salt",
    tags: ["blood_pressure", "headache", "lifestyle"],
    isHerbal: false,
    remedyText: {
      en: "Choose home-cooked meals with less added table salt, pickles, and packaged snacks.",
      hi: "कम नमक वाला घर का बना खाना चुनें और अचार व पैकेट वाले नमकीन कम खाएं।",
      mr: "घरचे कमी मिठाचे जेवण घ्या आणि लोणचे व पॅकेटमधील खारट पदार्थ टाळा.",
    },
    contraindications: {
      conditions: ["hyponatremia", "low_blood_pressure"],
      medicationClasses: [],
      excludeIfPregnant: false,
    },
    source: "AHA / MoHFW Dietary Salt Guidance (Placeholder - Pending Clinician Review)",
    reviewStatus: "pending_review",
  },
  {
    slug: "plain-water-hydration",
    tags: ["hydration", "headache", "fatigue", "mild_cough", "lifestyle"],
    isHerbal: false,
    remedyText: {
      en: "Sip plain or lukewarm water steadily through the day unless a doctor has advised fluid limits.",
      hi: "यदि डॉक्टर ने पानी सीमित करने को न कहा हो, तो दिन भर थोड़ा-थोड़ा सादा या गुनगुना पानी पिएं।",
      mr: "डॉक्टरांनी पाणी मर्यादित करण्यास सांगितले नसल्यास दिवसभर थोडे थोडे साधे किंवा कोमट पाणी प्या.",
    },
    contraindications: {
      conditions: ["heart_failure", "severe_kidney_disease", "fluid_restriction"],
      medicationClasses: [],
      excludeIfPregnant: false,
    },
    source: "General Hydration Guidance (Placeholder - Pending Clinician Review)",
    reviewStatus: "pending_review",
  },
  {
    slug: "regular-sleep-schedule",
    tags: ["stress", "fatigue", "headache", "blood_pressure", "lifestyle"],
    isHerbal: false,
    remedyText: {
      en: "Aim for a consistent bedtime and wake-up time with screens off 30 minutes before sleep.",
      hi: "नियमित समय पर सोने और जागने की कोशिश करें और सोने से 30 मिनट पहले स्क्रीन बंद कर दें।",
      mr: "दररोज ठराविक वेळी झोपणे व उठणे ठेवा आणि झोपण्यापूर्वी 30 मिनिटे स्क्रीन बंद ठेवा.",
    },
    contraindications: {
      conditions: [],
      medicationClasses: [],
      excludeIfPregnant: false,
    },
    source: "General Sleep Hygiene Guidance (Placeholder - Pending Clinician Review)",
    reviewStatus: "pending_review",
  },
];

async function main(): Promise<void> {
  await prisma.ruleSet.upsert({
    where: { version: "1.0.0" },
    update: {},
    create: { version: "1.0.0" },
  });

  for (const item of LIFESTYLE_SEED_ITEMS) {
    await prisma.knowledgeItem.upsert({
      where: { slug: item.slug },
      update: {},
      create: item,
    });
  }

  const demoPhoneHash = hashPhone("+919999999999");
  const user = await prisma.user.upsert({
    where: { phoneHash: demoPhoneHash },
    update: {},
    create: {
      phoneHash: demoPhoneHash,
      language: "en",
      sex: "prefer_not_to_say",
      healthProfile: {
        create: {
          conditions: [],
          medications: [],
          allergies: [],
        },
      },
    },
  });

  console.info(
    `Seeded RuleSet, ${LIFESTYLE_SEED_ITEMS.length} KnowledgeItems (pending_review), and demo user (${user.id})`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

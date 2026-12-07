export interface KnowledgeItemCandidate {
  id: string;
  slug: string;
  tags: string[];
  isHerbal: boolean;
  remedyText: Record<string, string>;
  contraindications: {
    conditions?: string[];
    medicationClasses?: string[];
    excludeIfPregnant?: boolean;
  };
  source: string;
  reviewStatus: string;
}

export interface ContraindicationProfile {
  conditions: string[];
  medications: string[];
  allergies: string[];
  pregnant?: boolean;
}

const DIABETES_OR_BP_MED_KEYWORDS = [
  "metformin",
  "glimepiride",
  "gliclazide",
  "glipizide",
  "insulin",
  "sitagliptin",
  "empagliflozin",
  "dapagliflozin",
  "amlodipine",
  "telmisartan",
  "losartan",
  "olmesartan",
  "ramipril",
  "atenolol",
  "metoprolol",
  "hydrochlorothiazide",
  "bp",
  "blood pressure",
  "diabetes",
  "sugar",
];

function normalizeTokens(items: string[]): string[] {
  return items.map((s) => s.toLowerCase().trim()).filter(Boolean);
}

function hasIntersection(a: string[], b: string[]): boolean {
  for (const x of a) {
    for (const y of b) {
      if (x === y || x.includes(y) || y.includes(x)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Pure, deterministic contraindication & approval gate filter.
 * - Only `approved` items are allowed unless `demoMode` is true (which also allows `pending_review`).
 * - Any herbal item is EXCLUDED if the user's medication list is empty/unknown,
 *   or if the user takes diabetes/BP medicines or has diabetes/hypertension.
 * - Excludes any item whose contraindications intersect profile conditions, medications, allergies, or pregnancy.
 */
export function filterContraindicatedRemedies<T extends KnowledgeItemCandidate>(
  items: T[],
  profile: ContraindicationProfile,
  options: { demoMode: boolean },
): T[] {
  const userConditions = normalizeTokens([...profile.conditions, ...profile.allergies]);
  const userMeds = normalizeTokens(profile.medications);

  return items.filter((item) => {
    // 1. Approval gate
    if (item.reviewStatus === "rejected") return false;
    if (!options.demoMode && item.reviewStatus !== "approved") return false;
    if (
      options.demoMode &&
      item.reviewStatus !== "approved" &&
      item.reviewStatus !== "pending_review"
    ) {
      return false;
    }

    // 2. Herbal default-exclude safety rule
    const isHerbal = item.isHerbal || item.tags.some((t) => t.toLowerCase() === "herbal");
    if (isHerbal) {
      if (userMeds.length === 0) return false;
      if (hasIntersection(userMeds, DIABETES_OR_BP_MED_KEYWORDS)) return false;
      if (hasIntersection(userConditions, ["diabetes", "hypertension", "high blood pressure"])) {
        return false;
      }
    }

    // 3. Explicit contraindications check
    const contraConditions = normalizeTokens(item.contraindications.conditions ?? []);
    const contraMeds = normalizeTokens(item.contraindications.medicationClasses ?? []);

    if (hasIntersection(userConditions, contraConditions)) return false;
    if (hasIntersection(userMeds, contraMeds)) return false;
    if (item.contraindications.excludeIfPregnant && profile.pregnant) return false;

    return true;
  });
}

import doctorsJson from "../config/doctors.v1.json" with { type: "json" };

export interface DoctorProfile {
  id: string;
  specialty: string;
  roleTitle: string;
  focusTags: string[];
  consultationNote: string;
  teleconsultSupported: boolean;
  source: string;
  reviewStatus: string;
}

/**
 * Extracts normalized symptom & lab context tags from user symptom text,
 * profile conditions, and recent abnormal/watch test codes.
 */
export function extractContextTags(params: {
  symptomText: string;
  conditions?: string[];
  abnormalTestCodes?: string[];
}): string[] {
  const tags = new Set<string>(["general", "lifestyle"]);
  const text = params.symptomText.toLowerCase();

  if (
    text.includes("sugar") ||
    text.includes("glucose") ||
    text.includes("शुगर") ||
    text.includes("साखर")
  ) {
    tags.add("blood_sugar");
  }
  if (
    text.includes("bp") ||
    text.includes("pressure") ||
    text.includes("बीपी") ||
    text.includes("रक्तदाब")
  ) {
    tags.add("blood_pressure");
  }
  if (
    text.includes("headache") ||
    text.includes("head") ||
    text.includes("सिरदर्द") ||
    text.includes("डोकेदुखी")
  ) {
    tags.add("headache");
  }
  if (
    text.includes("tired") ||
    text.includes("fatigue") ||
    text.includes("weak") ||
    text.includes("थकान") ||
    text.includes("थकवा")
  ) {
    tags.add("fatigue");
  }
  if (
    text.includes("cough") ||
    text.includes("throat") ||
    text.includes("cold") ||
    text.includes("खांसी") ||
    text.includes("खोकला")
  ) {
    tags.add("mild_cough");
  }
  if (text.includes("fever") || text.includes("बुखार") || text.includes("ताप")) {
    tags.add("fever");
  }

  for (const cond of params.conditions ?? []) {
    const c = cond.toLowerCase();
    if (c.includes("diabet") || c.includes("sugar")) tags.add("blood_sugar");
    if (c.includes("hypertens") || c.includes("bp") || c.includes("pressure")) {
      tags.add("blood_pressure");
    }
    if (c.includes("anemia") || c.includes("anaemia")) {
      tags.add("cbc");
      tags.add("fatigue");
    }
  }

  for (const code of params.abnormalTestCodes ?? []) {
    if (code.includes("GLUCOSE") || code === "HBA1C") tags.add("blood_sugar");
    if (code.startsWith("BP_")) tags.add("blood_pressure");
    if (
      code === "HEMOGLOBIN" ||
      code === "WBC_COUNT" ||
      code === "PLATELET_COUNT" ||
      code === "RBC_COUNT" ||
      code === "HEMATOCRIT" ||
      code === "MCV"
    ) {
      tags.add("cbc");
      tags.add("fatigue");
    }
  }

  return Array.from(tags);
}

/**
 * Deterministically ranks and returns up to `limit` related doctor profiles
 * matching the user's symptoms, profile conditions, and latest report findings.
 */
export function matchRelatedDoctors(
  contextTags: string[],
  limit = 3,
): DoctorProfile[] {
  const tagSet = new Set(contextTags.map((t) => t.toLowerCase()));

  const scored = (doctorsJson.doctors as DoctorProfile[]).map((doc) => {
    const score = doc.focusTags.reduce(
      (acc, tag) => acc + (tagSet.has(tag.toLowerCase()) ? (tag === "general" ? 1 : 3) : 0),
      0,
    );
    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored
    .filter((s) => s.score > 0)
    .slice(0, limit)
    .map((s) => s.doc);
}

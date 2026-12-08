import doctorsJson from "../config/doctors.v1.json" with { type: "json" };

export interface DoctorProfile {
  id: string;
  specialty: string;
  roleTitle: string;
  focusTags: string[];
  consultationNote: string;
  clinicName?: string;
  area?: string;
  city?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  teleconsultSupported: boolean;
  source: string;
  reviewStatus: string;
}

export interface UserLocation {
  city?: string;
  lat?: number;
  lng?: number;
}

const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  mumbai: { lat: 19.076, lng: 72.8777 },
  pune: { lat: 18.5204, lng: 73.8567 },
  delhi: { lat: 28.6139, lng: 77.209 },
  "new delhi": { lat: 28.6139, lng: 77.209 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  nagpur: { lat: 21.1458, lng: 79.0882 },
  nashik: { lat: 19.9975, lng: 73.7898 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
};

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Calculates great-circle distance in kilometers between two coordinates. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function resolveUserCoords(userLocation?: UserLocation | null): { lat: number; lng: number } | null {
  if (!userLocation) return null;
  if (
    typeof userLocation.lat === "number" &&
    Number.isFinite(userLocation.lat) &&
    typeof userLocation.lng === "number" &&
    Number.isFinite(userLocation.lng)
  ) {
    return { lat: userLocation.lat, lng: userLocation.lng };
  }
  const cityKey = userLocation.city?.trim().toLowerCase();
  if (cityKey && CITY_COORDINATES[cityKey]) {
    return CITY_COORDINATES[cityKey];
  }
  return null;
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
 * matching the user's symptoms, profile conditions, and latest report findings,
 * picking the nearest clinic per specialty when `userLocation` is provided.
 */
export function matchRelatedDoctors(
  contextTags: string[],
  limit = 3,
  userLocation?: UserLocation | null,
): DoctorProfile[] {
  const tagSet = new Set(contextTags.map((t) => t.toLowerCase()));
  const coords = resolveUserCoords(userLocation);
  const cityHint = userLocation?.city?.trim().toLowerCase();

  const scored = (doctorsJson.doctors as DoctorProfile[])
    .map((doc) => {
      const score = doc.focusTags.reduce(
        (acc, tag) => acc + (tagSet.has(tag.toLowerCase()) ? (tag === "general" ? 1 : 3) : 0),
        0,
      );
      const distanceKm =
        coords && typeof doc.lat === "number" && typeof doc.lng === "number"
          ? haversineKm(coords.lat, coords.lng, doc.lat, doc.lng)
          : undefined;
      const cityMatch = cityHint && doc.city?.toLowerCase() === cityHint ? 1 : 0;
      return {
        doc: distanceKm !== undefined ? { ...doc, distanceKm } : doc,
        score,
        distanceKm: distanceKm ?? Number.POSITIVE_INFINITY,
        cityMatch,
      };
    })
    .filter((item) => item.score > 0);

  // Pick the nearest clinic for each matching specialty
  const bestBySpecialty = new Map<string, (typeof scored)[number]>();
  for (const item of scored) {
    const existing = bestBySpecialty.get(item.doc.specialty);
    if (!existing) {
      bestBySpecialty.set(item.doc.specialty, item);
      continue;
    }
    if (
      item.distanceKm < existing.distanceKm ||
      (item.distanceKm === existing.distanceKm && item.cityMatch > existing.cityMatch)
    ) {
      bestBySpecialty.set(item.doc.specialty, item);
    }
  }

  return Array.from(bestBySpecialty.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return b.cityMatch - a.cityMatch;
    })
    .slice(0, limit)
    .map((s) => s.doc);
}

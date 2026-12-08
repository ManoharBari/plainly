export interface StoredUserLocation {
  city?: string;
  lat?: number;
  lng?: number;
}

export const LOCATION_COOKIE_NAME = "plainly_location";
export const LOCATION_STORAGE_KEY = "plainly_location";
export const LOCATION_DISMISSED_KEY = "plainly_location_prompt_dismissed";
export const LOCATION_UPDATED_EVENT = "plainly:location-updated";

export const POPULAR_INDIAN_CITIES = [
  "Mumbai",
  "Pune",
  "Delhi",
  "Bengaluru",
  "Hyderabad",
  "Chennai",
  "Nagpur",
  "Nashik",
] as const;

export function readStoredLocation(): StoredUserLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredUserLocation;
    if (!parsed.city && (typeof parsed.lat !== "number" || typeof parsed.lng !== "number")) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveUserLocation(location: StoredUserLocation): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
    window.sessionStorage.removeItem(LOCATION_DISMISSED_KEY);
    window.dispatchEvent(new CustomEvent(LOCATION_UPDATED_EVENT, { detail: location }));
  }

  await fetch("/api/location", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(location),
  }).catch(() => {});
}

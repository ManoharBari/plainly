"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { MapPin, Navigation, X, Loader2 } from "lucide-react";
import {
  LOCATION_DISMISSED_KEY,
  POPULAR_INDIAN_CITIES,
  readStoredLocation,
  saveUserLocation,
} from "@/lib/location";

export const OPEN_LOCATION_MODAL_EVENT = "plainly:open-location-modal";

export function LocationPromptModal({ isAuthenticated }: { isAuthenticated: boolean }) {
  const t = useTranslations("location");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [cityInput, setCityInput] = useState("");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleOpen = () => {
      setError(null);
      const existing = readStoredLocation();
      if (existing?.city) setCityInput(existing.city);
      setOpen(true);
    };
    window.addEventListener(OPEN_LOCATION_MODAL_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_LOCATION_MODAL_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (pathname.startsWith("/auth")) return;

    const existing = readStoredLocation();
    if (existing) return;
    if (window.sessionStorage.getItem(LOCATION_DISMISSED_KEY) === "1") return;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/location");
        if (!res.ok) return;
        const data = (await res.json()) as {
          location?: { city?: string; lat?: number; lng?: number } | null;
        };
        if (cancelled) return;
        if (data.location) {
          window.localStorage.setItem("plainly_location", JSON.stringify(data.location));
          return;
        }
        setOpen(true);
      } catch {
        // Ignore network errors on initial check
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, pathname]);

  if (!open) return null;

  function dismiss(): void {
    window.sessionStorage.setItem(LOCATION_DISMISSED_KEY, "1");
    setOpen(false);
  }

  async function handleSelectCity(city: string): Promise<void> {
    const trimmed = city.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    await saveUserLocation({ city: trimmed });
    setSaving(false);
    setOpen(false);
  }

  async function handleCitySubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    await handleSelectCity(cityInput);
  }

  function handleUseCurrentLocation(): void {
    if (!("geolocation" in navigator)) {
      setError(t("gpsUnsupported"));
      return;
    }

    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lng = Math.round(pos.coords.longitude * 10000) / 10000;
        let detectedCity: string | undefined;

        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 2500);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { signal: ctrl.signal },
          );
          clearTimeout(timer);
          if (geoRes.ok) {
            const geoJson = (await geoRes.json()) as {
              address?: { city?: string; town?: string; state_district?: string; state?: string };
            };
            detectedCity =
              geoJson.address?.city ??
              geoJson.address?.town ??
              geoJson.address?.state_district ??
              geoJson.address?.state;
          }
        } catch {
          // Reverse geocoding is optional; coordinates alone still rank nearest doctors
        }

        await saveUserLocation({
          ...(detectedCity ? { city: detectedCity } : {}),
          lat,
          lng,
        });
        setLocating(false);
        setOpen(false);
      },
      () => {
        setLocating(false);
        setError(t("gpsDenied"));
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
    >
      <div className="plainly-glass rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl border border-sky-100 bg-white/95">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#0084ff] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 id="location-modal-title" className="text-base font-bold text-slate-900">
                {t("promptTitle")}
              </h2>
              <p className="text-xs text-slate-500">{t("promptSubtitle")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t("skip")}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating || saving}
          className="w-full py-3 px-4 rounded-2xl text-sm font-semibold text-white plainly-blue-glow flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Navigation className="w-4 h-4" />
          )}
          <span>{locating ? t("detecting") : t("useGps")}</span>
        </button>

        {error && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">{t("orSelectCity")}</p>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR_INDIAN_CITIES.map((city) => (
              <button
                key={city}
                type="button"
                disabled={saving || locating}
                onClick={() => void handleSelectCity(city)}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-100 cursor-pointer disabled:opacity-50"
              >
                {city}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCitySubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder={t("cityPlaceholder")}
            className="flex-1 rounded-2xl border border-sky-100 bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-300"
          />
          <button
            type="submit"
            disabled={!cityInput.trim() || saving || locating}
            className="px-4 py-2 rounded-2xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {t("save")}
          </button>
        </form>

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={dismiss}
            className="text-xs text-slate-400 hover:text-slate-600 underline cursor-pointer"
          >
            {t("skip")}
          </button>
        </div>
      </div>
    </div>
  );
}

// Sun-path presets + summary stats for the platform map.
// All dates are interpreted in local time (no timezone shifts) so the ISO
// yyyy-mm-dd round-trips cleanly with the date picker.

import SunCalc from "suncalc";

export type SunPreset = "today" | "summer" | "winter" | "equinox-spring" | "equinox-autumn";

export interface SunSummary {
  sunrise: string;
  sunset: string;
  solarNoonHour: number;
  /** Sunrise-to-sunset span in hours (gross daylight duration), NOT obstructed or effective direct-sun hours. */
  daylightHours: number;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function presetDateISO(preset: SunPreset, year = new Date().getFullYear()): string {
  switch (preset) {
    case "summer":
      return `${year}-06-21`;
    case "winter":
      return `${year}-12-21`;
    case "equinox-spring":
      return `${year}-03-20`;
    case "equinox-autumn":
      return `${year}-09-22`;
    case "today":
    default:
      return todayISO();
  }
}

/** Parse yyyy-mm-dd into a local-noon Date (noon avoids DST edge cases). */
export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map((v) => Number.parseInt(v, 10));
  const year = Number.isFinite(y) ? y : new Date().getFullYear();
  const month = Number.isFinite(m) ? m - 1 : 0;
  const day = Number.isFinite(d) ? d : 1;
  return new Date(year, month, day, 12, 0, 0, 0);
}

/** Combine an ISO date with an hour-of-day into a Date suitable for SunCalc. */
export function dateAt(iso: string, hour: number): Date {
  const base = parseISO(iso);
  const hh = Math.floor(hour);
  const mm = Math.round((hour % 1) * 60);
  base.setHours(hh, mm, 0, 0);
  return base;
}

function fmtTime(d: Date): string {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "--:--";
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function hoursBetween(a: Date, b: Date): number {
  if (!(a instanceof Date) || !(b instanceof Date)) return 0;
  const ms = b.getTime() - a.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return ms / 3_600_000;
}

export function summariseSun(iso: string, lat: number, lng: number): SunSummary {
  const base = parseISO(iso);
  const times = SunCalc.getTimes(base, lat, lng);
  const noon = times.solarNoon as Date | undefined;
  const sunrise = times.sunrise as Date | undefined;
  const sunset = times.sunset as Date | undefined;
  const daylightHours = sunrise && sunset ? Math.round(hoursBetween(sunrise, sunset) * 10) / 10 : 0;
  return {
    sunrise: sunrise ? fmtTime(sunrise) : "--:--",
    sunset: sunset ? fmtTime(sunset) : "--:--",
    solarNoonHour: noon ? noon.getHours() + noon.getMinutes() / 60 : 13,
    daylightHours,
  };
}

export const PRESET_LABELS: Record<SunPreset, { pt: string; en: string }> = {
  today: { pt: "Hoje", en: "Today" },
  summer: { pt: "Solstício Verão", en: "Summer solstice" },
  winter: { pt: "Solstício Inverno", en: "Winter solstice" },
  "equinox-spring": { pt: "Equinócio Primavera", en: "Spring equinox" },
  "equinox-autumn": { pt: "Equinócio Outono", en: "Autumn equinox" },
};

export function detectPreset(iso: string): SunPreset {
  const year = parseISO(iso).getFullYear();
  const candidates: SunPreset[] = ["summer", "winter", "equinox-spring", "equinox-autumn"];
  for (const p of candidates) {
    if (presetDateISO(p, year) === iso) return p;
  }
  if (iso === todayISO()) return "today";
  return "today";
}

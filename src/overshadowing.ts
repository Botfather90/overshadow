// Generic separation / overshadowing heuristic.
// Given a proposed massing (height, centroid) and a set of neighbour buildings,
// flag whether the separation to the nearest taller-or-equal neighbour is
// enough to keep a reasonable amount of direct sun on the evaluation date.
//
// Heuristic: for a proposed building with height H, the recommended
// opposing-facade distance is D >= H. Less than 0.6 H is clearly too tight for
// the separation; between 0.6 H and H is marginal. Both thresholds are
// caller-tunable via SeparationThresholds (see README for an example
// regulation preset).
//
// A more physical check: shadow length on the evaluation date is
//   L = H / tan(sunAltitude). If a neighbour centroid lies within L metres in
//   the direction the shadow is cast, it will be fully shadowed at that hour.

import SunCalc from "suncalc";
import type { Citation, TrafficLight } from "./types";

/** Minimal surface used by the overshadowing checker. */
export interface NeighbourBuilding {
  id: string;
  /** [lng, lat] */
  centroid: [number, number];
  heightM: number | null;
  levels: number | null;
  buildingType?: string | null;
}

/**
 * Caller-tunable separation thresholds, expressed as H/D ratios.
 *   hOverD < greenRatio                       => green (D >= H)
 *   hOverD >= greenRatio && < amberRatio      => amber (marginal)
 *   hOverD >= amberRatio                      => red (too tight)
 * Defaults preserve the classic D >= H green, 0.6H..H amber, < 0.6H red behaviour.
 */
export interface SeparationThresholds {
  /** Ratio at or above which status leaves green. Default 1 (D >= H). */
  greenRatio?: number;
  /** Ratio at or above which status becomes red. Default 1 / 0.6. */
  amberRatio?: number;
}

export interface OvershadowingInput {
  /** Proposed building centroid in [lng, lat]. */
  centroid: [number, number];
  /** Proposed height in metres. */
  heightM: number;
  /** Neighbour buildings. */
  neighbours: NeighbourBuilding[];
  /** Latitude, used to compute sun altitude. */
  lat: number;
  /** Longitude, used to compute sun altitude. */
  lng: number;
  /**
   * Evaluation date. Defaults to the winter solstice (~21 Dec) of the current
   * year at 09:00 local time. Used for both the sun altitude and the derived
   * shadow direction.
   */
  date?: Date;
  /**
   * Compass bearing (degrees, 0 = north, clockwise) the shadow is cast toward.
   * When omitted it is derived from the sun azimuth on the evaluation date at
   * lat / lng, so the check is not pinned to any single hemisphere or season.
   */
  shadowDirectionDeg?: number;
  /** Half-arc (degrees) around the shadow direction counted as shadowed. Default 45. */
  shadowArcDeg?: number;
  /** Caller-tunable separation thresholds. */
  thresholds?: SeparationThresholds;
  /** Optional provenance, passed straight through onto the result. */
  citation?: Citation;
}

export interface OvershadowingResult {
  status: TrafficLight;
  /** Distance (m) to the nearest neighbour. */
  nearestDistanceM: number | null;
  /** Nearest neighbour id for UI cross-linking. */
  nearestId: string | null;
  /** Governing H/D ratio that drove the status: the worst-case over neighbours of (the greater of the proposed and neighbour effective height) / that neighbour's distance. Greater than 1 is over-tall for the separation. */
  hOverD: number | null;
  /** Sun altitude in degrees on the evaluation date (positive = above horizon). */
  sunAltitudeDeg: number;
  /** Shadow length on the evaluation date (m). */
  shadowLengthM: number;
  /** Neighbours that fall fully inside the evaluation-date shadow. */
  shadowedNeighbours: Array<{ id: string; distanceM: number }>;
  /** Human-readable, locale-neutral message. */
  message: string;
  /** Provenance supplied by the caller, or null when none was given. */
  citation: Citation | null;
}

const EARTH_R = 6378137;
function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Great-circle distance in metres between two [lng, lat] points. */
export function haversineM(a: [number, number], b: [number, number]): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

/** Bearing from `a` to `b` in degrees, 0 = north, clockwise. */
export function bearingDeg(a: [number, number], b: [number, number]): number {
  const φ1 = toRad(a[1]);
  const φ2 = toRad(b[1]);
  const λ1 = toRad(a[0]);
  const λ2 = toRad(b[0]);
  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  const θ = Math.atan2(y, x);
  return (toDeg(θ) + 360) % 360;
}

/** Shadow length (m) cast by a vertical object of height `heightM`. */
export function computeShadowLength(heightM: number, sunAltitudeDeg: number): number {
  return heightM / Math.tan(toRad(Math.max(sunAltitudeDeg, 1)));
}

/**
 * Separation / overshadowing heuristic. Rule of thumb (default thresholds):
 *   D >= H (taller building)  => green
 *   0.6H <= D < H             => amber (marginal)
 *   D < 0.6H                  => red (overshadowing)
 * Thresholds, shadow direction, shadow arc, evaluation date, and citation are
 * all caller-supplied options with sensible defaults.
 */
export function computeOvershadowing(input: OvershadowingInput): OvershadowingResult {
  const { centroid, heightM, neighbours, lat, lng } = input;

  // Evaluation date: default to the winter solstice (~21 Dec) of the current
  // year. The hour defaults to 09:00; set it on a copy so callers keep theirs.
  const date = input.date ?? new Date(new Date().getFullYear(), 11, 21);
  const evalDate = new Date(date.getTime());
  if (input.date === undefined) evalDate.setHours(9, 0, 0, 0);

  const pos = SunCalc.getPosition(evalDate, lat, lng);
  const sunAltitudeDeg = Math.max(toDeg(pos.altitude), 1);

  // Derive the shadow direction from the sun azimuth when not supplied.
  // SunCalc azimuth is measured from south, clockwise, in radians. Convert to a
  // compass bearing, then point the shadow opposite the sun.
  const sunCompassBearing = (toDeg(pos.azimuth) + 180) % 360;
  const derivedShadowDir = (sunCompassBearing + 180) % 360;
  const shadowDir = input.shadowDirectionDeg ?? derivedShadowDir;
  const arcHalf = input.shadowArcDeg ?? 45;

  const shadowLengthM = computeShadowLength(heightM, sunAltitudeDeg);

  const greenRatio = input.thresholds?.greenRatio ?? 1;
  const amberRatio = input.thresholds?.amberRatio ?? 1 / 0.6;

  let nearestDistanceM: number | null = null;
  let nearestId: string | null = null;
  let maxHOverD = 0;
  let governingDistanceM: number | null = null;
  const shadowedNeighbours: Array<{ id: string; distanceM: number }> = [];

  for (const n of neighbours) {
    if (!n || !Array.isArray(n.centroid) || n.centroid.length !== 2) continue;
    const d = haversineM(centroid, n.centroid);
    if (d < 1) continue;
    if (nearestDistanceM === null || d < nearestDistanceM) {
      nearestDistanceM = d;
      nearestId = n.id;
    }
    const effectiveH = Math.max(heightM, n.heightM ?? (n.levels ? n.levels * 3 : 0));
    const hOverD = effectiveH / d;
    if (hOverD > maxHOverD) {
      maxHOverD = hOverD;
      governingDistanceM = d;
    }

    // Treat any neighbour within an arc of +/- arcHalf around the shadow
    // direction and within the calculated shadow length as fully shadowed.
    const bearingToNeighbour = bearingDeg(centroid, n.centroid);
    const arc = angularDistance(bearingToNeighbour, shadowDir);
    if (arc <= arcHalf && d <= shadowLengthM) {
      shadowedNeighbours.push({ id: n.id, distanceM: Math.round(d) });
    }
  }

  let status: TrafficLight = "green";
  if (maxHOverD >= amberRatio) status = "red";
  else if (maxHOverD >= greenRatio) status = "amber";
  if (shadowedNeighbours.length > 0 && status === "green") status = "amber";

  const nearestRounded = nearestDistanceM !== null ? Math.round(nearestDistanceM) : null;
  // Report the ratio that actually drove the status: the worst-case H/D over all
  // neighbours (H = greater of proposed and neighbour effective height, D = that
  // neighbour's distance). This keeps hOverD and the message consistent with the
  // verdict, so a red result never carries a sub-threshold ratio.
  const hOverD = governingDistanceM !== null ? +maxHOverD.toFixed(2) : null;
  const governingRounded = governingDistanceM !== null ? Math.round(governingDistanceM) : null;
  const shadowNote =
    shadowedNeighbours.length > 0
      ? ` ${shadowedNeighbours.length} neighbour(s) fall within the evaluation-date shadow.`
      : "";

  let sepPhrase = "comfortable";
  if (maxHOverD >= amberRatio) sepPhrase = "insufficient";
  else if (maxHOverD >= greenRatio) sepPhrase = "borderline";

  const message =
    governingDistanceM === null
      ? "No neighbours nearby; solar exposure is not a concern."
      : `Separation ${governingRounded} m is ${sepPhrase} for the massing (H/D ratio ${hOverD}).${shadowNote}`;

  return {
    status,
    nearestDistanceM: nearestRounded,
    nearestId,
    hOverD,
    sunAltitudeDeg: +sunAltitudeDeg.toFixed(1),
    shadowLengthM: +shadowLengthM.toFixed(1),
    shadowedNeighbours,
    message,
    citation: input.citation ?? null,
  };
}

function angularDistance(a: number, b: number): number {
  const diff = Math.abs(((a - b + 540) % 360) - 180);
  return diff;
}

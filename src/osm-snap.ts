// OSM smart-snap: given a drawn polygon, find the OSM building the user was
// most likely trying to outline and return its footprint. If no good match is
// found, returns null and the drawn polygon stands.
//
// Heuristic:
//   1. A building's centroid inside the drawn ring is a strong signal of intent.
//   2. Fallback: bbox-overlap >= 60% of the building's bbox area (catches cases
//      where the user drew a rough rectangle *around* a small building whose
//      centroid happens to fall outside due to polygon concavity).
//   3. If multiple candidates match, pick the largest — that's almost always
//      the target structure rather than a small outbuilding.
//
// Pure, dependency-light: accepts either a footprint or polygon field, so
// callers can pass whichever shape their OSM building source already uses.

import { polygonArea, polygonCentroid, pointInPolygon } from "./geo";
import type { Polygon } from "./types";

export interface SnapInputBuilding {
  osmId: string | number;
  footprint?: Polygon;
  polygon?: Polygon;
  heightM?: number | null;
  levels?: number | null;
  areaM2?: number;
}

export interface SnapResult {
  polygon: Polygon;
  osmId: string;
  heightM: number | null;
  levels: number | null;
  areaM2: number;
}

interface Bbox {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

function bboxOf(poly: Polygon): Bbox {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const ring of poly.coordinates) {
    for (const [lng, lat] of ring) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return { minLng, maxLng, minLat, maxLat };
}

function bboxArea(b: Bbox): number {
  const w = Math.max(0, b.maxLng - b.minLng);
  const h = Math.max(0, b.maxLat - b.minLat);
  return w * h;
}

function bboxOverlapRatio(a: Bbox, b: Bbox): number {
  const minLng = Math.max(a.minLng, b.minLng);
  const maxLng = Math.min(a.maxLng, b.maxLng);
  const minLat = Math.max(a.minLat, b.minLat);
  const maxLat = Math.min(a.maxLat, b.maxLat);
  if (maxLng <= minLng || maxLat <= minLat) return 0;
  const intersection = (maxLng - minLng) * (maxLat - minLat);
  const denom = bboxArea(b);
  return denom > 0 ? intersection / denom : 0;
}

function polygonOf(b: SnapInputBuilding): Polygon | null {
  return b.footprint ?? b.polygon ?? null;
}

export function selectSnapTarget(
  drawn: Polygon,
  buildings: ReadonlyArray<SnapInputBuilding>,
): SnapResult | null {
  if (!drawn?.coordinates?.length || !buildings.length) return null;
  const drawnBbox = bboxOf(drawn);

  type Scored = { building: SnapInputBuilding; area: number; score: number };
  const candidates: Scored[] = [];

  for (const b of buildings) {
    const poly = polygonOf(b);
    if (!poly?.coordinates?.length) continue;
    const c = polygonCentroid(poly);
    const centroidInside = pointInPolygon(c, drawn);
    const bb = bboxOf(poly);
    const overlap = bboxOverlapRatio(drawnBbox, bb);
    const area = b.areaM2 ?? polygonArea(poly);
    if (area < 20) continue;

    // score: centroid-inside is worth most; bbox overlap tops it up.
    const score = (centroidInside ? 1 : 0) + Math.min(overlap, 1) * 0.5;
    if (centroidInside || overlap >= 0.6) {
      candidates.push({ building: b, area, score });
    }
  }

  if (!candidates.length) return null;

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.area - a.area;
  });

  const winner = candidates[0];
  const poly = polygonOf(winner.building) as Polygon;
  return {
    polygon: poly,
    osmId: String(winner.building.osmId),
    heightM: winner.building.heightM ?? null,
    levels: winner.building.levels ?? null,
    areaM2: winner.area,
  };
}

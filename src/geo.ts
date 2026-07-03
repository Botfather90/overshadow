// Dependency-free polygon geometry helpers.

import type { Position, Polygon } from "./types";

const R = 6_378_137;

function toRad(d: number): number {
  return (d * Math.PI) / 180;
}

/** Spherical-excess polygon area in m². Ring must be in [lng, lat]. */
export function ringArea(ring: ReadonlyArray<readonly [number, number]>): number {
  if (ring.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[(i + 1) % ring.length];
    total += toRad(lng2 - lng1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  return Math.abs((total * R * R) / 2);
}

function asRing(ring: Position[]): Array<[number, number]> {
  return ring.map(([x, y]) => [x, y] as [number, number]);
}

export function polygonArea(poly: Polygon): number {
  if (!poly.coordinates.length) return 0;
  const [outer, ...holes] = poly.coordinates;
  let a = ringArea(asRing(outer));
  for (const h of holes) a -= ringArea(asRing(h));
  return Math.max(0, a);
}

function vertexMean(pts: Position[]): [number, number] {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [sx / pts.length, sy / pts.length];
}

/**
 * Area-weighted (shoelace) polygon centroid. A naive vertex mean is pulled
 * toward densely-digitised edges (e.g. a curved road frontage with many points)
 * and lands off-parcel — that is the "default square sits on the road" bug.
 * The area centroid sits at the visual centre of the parcel. Falls back to the
 * vertex mean for degenerate/zero-area rings.
 */
export function polygonCentroid(poly: Polygon): [number, number] {
  const ring = poly.coordinates[0];
  if (!ring?.length) return [0, 0];
  // Drop a duplicated closing vertex so the first corner is not double-weighted.
  const last = ring[ring.length - 1];
  const pts =
    ring.length > 1 && ring[0][0] === last[0] && ring[0][1] === last[1]
      ? ring.slice(0, -1)
      : ring;
  if (pts.length < 3) return vertexMean(pts);

  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const cross = x0 * y1 - x1 * y0;
    a += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (a === 0) return vertexMean(pts); // collinear / zero area
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
}

/** Point-in-polygon (ray cast), ring is [lng, lat]. */
export function pointInRing(
  pt: readonly [number, number],
  ring: ReadonlyArray<readonly [number, number]>,
): boolean {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInPolygon(
  pt: readonly [number, number],
  poly: Polygon,
): boolean {
  const [outer, ...holes] = poly.coordinates;
  if (!pointInRing(pt, asRing(outer))) return false;
  for (const h of holes) {
    if (pointInRing(pt, asRing(h))) return false;
  }
  return true;
}

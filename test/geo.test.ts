import { describe, it, expect } from "vitest";
import { polygonArea, polygonCentroid, pointInPolygon } from "../src/geo";
import type { Polygon, Position } from "../src/types";

// Lisbon-ish square: ~100m x 100m at lat 38.72
const lngScale = 1 / (111_320 * Math.cos((38.72 * Math.PI) / 180));
const latScale = 1 / 110_574;
const cx = -9.14;
const cy = 38.72;
const half = 50; // metres
const ring: Position[] = [
  [cx - half * lngScale, cy - half * latScale],
  [cx + half * lngScale, cy - half * latScale],
  [cx + half * lngScale, cy + half * latScale],
  [cx - half * lngScale, cy + half * latScale],
  [cx - half * lngScale, cy - half * latScale],
];

describe("cadastre/geo", () => {
  it("polygonArea ~= 100m x 100m within 5%", () => {
    const poly: Polygon = { type: "Polygon", coordinates: [ring] };
    const a = polygonArea(poly);
    expect(a).toBeGreaterThan(9_500);
    expect(a).toBeLessThan(10_500);
  });

  it("polygonCentroid lands near the geometric middle", () => {
    const poly: Polygon = { type: "Polygon", coordinates: [ring] };
    const [cxOut, cyOut] = polygonCentroid(poly);
    // Centroid is a simple ring-mean; tolerate a few metres of offset due
    // to the duplicate closing vertex.
    expect(Math.abs(cxOut - cx)).toBeLessThan(1e-3);
    expect(Math.abs(cyOut - cy)).toBeLessThan(1e-3);
  });

  it("polygonCentroid is area-weighted, not pulled to a densely-digitised edge", () => {
    // A 100x100 square whose bottom edge is digitised with extra collinear
    // points (like a curved road frontage). A vertex mean would be dragged to
    // y~28.6; the area centroid must stay at the true centre (50,50). This is
    // the "default square sits on the road" regression.
    const dense: Polygon = {
      type: "Polygon",
      coordinates: [[
        [0, 0], [25, 0], [50, 0], [75, 0], [100, 0],
        [100, 100], [0, 100], [0, 0],
      ]],
    };
    const [ox, oy] = polygonCentroid(dense);
    expect(Math.abs(ox - 50)).toBeLessThan(1);
    expect(Math.abs(oy - 50)).toBeLessThan(1);
  });

  it("pointInPolygon hits the centre and misses outside", () => {
    const poly: Polygon = { type: "Polygon", coordinates: [ring] };
    expect(pointInPolygon([cx, cy], poly)).toBe(true);
    expect(pointInPolygon([cx + 1, cy], poly)).toBe(false);
  });

  it("degenerate polygon (<3 unique points) returns 0 area", () => {
    const tiny: Polygon = {
      type: "Polygon",
      coordinates: [[[0, 0], [0, 0], [0, 0]]],
    };
    expect(polygonArea(tiny)).toBe(0);
  });
});

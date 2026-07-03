import { describe, it, expect } from "vitest";
import {
  computeOvershadowing,
  bearingDeg,
  haversineM,
} from "../src/overshadowing";
import type { NeighbourBuilding } from "../src/overshadowing";

// Lisboa baixa reference point (neutral test fixture)
const LX: [number, number] = [-9.14, 38.72];

function offsetPoint(from: [number, number], bearingDegVal: number, distanceM: number): [number, number] {
  const R = 6378137;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const toDeg = (x: number) => (x * 180) / Math.PI;
  const φ1 = toRad(from[1]);
  const λ1 = toRad(from[0]);
  const θ = toRad(bearingDegVal);
  const δ = distanceM / R;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(
    Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
    Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
  );
  return [toDeg(λ2), toDeg(φ2)];
}

function neighbour(bearing: number, distance: number, heightM: number): NeighbourBuilding {
  return {
    id: `way/${bearing}-${distance}`,
    centroid: offsetPoint(LX, bearing, distance),
    heightM,
    levels: Math.round(heightM / 3),
    buildingType: "residential",
  };
}

describe("haversineM / bearingDeg", () => {
  it("returns ~0 for identical points", () => {
    expect(haversineM(LX, LX)).toBeLessThan(1);
  });

  it("computes plausible distances (100 m east)", () => {
    const east = offsetPoint(LX, 90, 100);
    expect(haversineM(LX, east)).toBeGreaterThan(95);
    expect(haversineM(LX, east)).toBeLessThan(105);
  });

  it("bearing 0 degrees for a point due north", () => {
    const north = offsetPoint(LX, 0, 50);
    expect(bearingDeg(LX, north)).toBeCloseTo(0, 0);
  });
});

describe("computeOvershadowing", () => {
  it("returns green when the neighbour is far away", () => {
    // East bearing is well outside the winter-morning NW shadow arc.
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 20,
      neighbours: [neighbour(90, 80, 20)],
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.status).toBe("green");
    expect(res.nearestDistanceM).toBeGreaterThan(70);
  });

  it("returns red when separation is below 0.6 times H", () => {
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 30,
      neighbours: [neighbour(305, 15, 30)], // 15 m sep for 30 m tall -> H/D = 2
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.status).toBe("red");
    expect(res.hOverD).toBeGreaterThan(1.5);
  });

  it("returns amber in the borderline H/D ~1 range", () => {
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 20,
      neighbours: [neighbour(305, 22, 20)], // D ~ H -> H/D ~ 0.9..1
      lat: LX[1],
      lng: LX[0],
    });
    expect(["amber", "green"]).toContain(res.status);
  });

  it("flags neighbours lying in the winter-morning shadow cone", () => {
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 40,
      neighbours: [neighbour(305, 30, 10)], // northwest, within shadow length
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.shadowedNeighbours.length).toBe(1);
    expect(res.shadowedNeighbours[0].id).toContain("305");
  });

  it("does not flag neighbours on the south side", () => {
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 40,
      neighbours: [neighbour(180, 30, 10)], // south - sun comes from there
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.shadowedNeighbours.length).toBe(0);
  });

  it("returns green + informative message when there are no neighbours", () => {
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 10,
      neighbours: [],
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.status).toBe("green");
    expect(res.nearestDistanceM).toBeNull();
    expect(res.message).toMatch(/no neighbours|solar/i);
  });

  it("computes winter 09:00 altitude for Lisboa as a sensible positive value", () => {
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 10,
      neighbours: [],
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.sunAltitudeDeg).toBeGreaterThan(0);
    expect(res.sunAltitudeDeg).toBeLessThan(25);
  });

  it("passes through generic thresholds and citation, keeping default-equivalent status", () => {
    const citation = {
      label: "Local separation rule (example)",
      regime: "Example regime",
      article: "Art. 1",
    };
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 30,
      neighbours: [neighbour(305, 15, 30)],
      lat: LX[1],
      lng: LX[0],
      thresholds: { greenRatio: 1, amberRatio: 1 / 0.6 },
      citation,
    });
    const baseline = computeOvershadowing({
      centroid: LX,
      heightM: 30,
      neighbours: [neighbour(305, 15, 30)],
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.citation).toEqual(citation);
    expect(res.status).toBe(baseline.status);
  });

  it("reports a governing H/D consistent with the verdict when a tall neighbour dominates", () => {
    // Short proposed building, tall neighbour close by: the status is driven by
    // the neighbour, so hOverD must reflect that, not proposed-height / nearest
    // (which would read ~0.25 and contradict a red verdict).
    const res = computeOvershadowing({
      centroid: LX,
      heightM: 5,
      neighbours: [neighbour(305, 20, 60)],
      lat: LX[1],
      lng: LX[0],
    });
    expect(res.status).toBe("red");
    expect(res.hOverD).not.toBeNull();
    expect(res.hOverD as number).toBeGreaterThan(1.5);
  });
});

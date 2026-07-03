import { describe, it, expect } from "vitest";
import { selectSnapTarget, type SnapInputBuilding } from "../src/osm-snap";
import type { Polygon } from "../src/types";

const LAT = 38.72;
const lngScale = 1 / (111_320 * Math.cos((LAT * Math.PI) / 180));
const latScale = 1 / 110_574;

function rectPolygon(
  cx: number,
  cy: number,
  halfWm: number,
  halfHm: number = halfWm,
): Polygon {
  const dx = halfWm * lngScale;
  const dy = halfHm * latScale;
  return {
    type: "Polygon",
    coordinates: [
      [
        [cx - dx, cy - dy],
        [cx + dx, cy - dy],
        [cx + dx, cy + dy],
        [cx - dx, cy + dy],
        [cx - dx, cy - dy],
      ],
    ],
  };
}

describe("selectSnapTarget", () => {
  const drawn = rectPolygon(-9.14, LAT, 30);
  const buildingInside: SnapInputBuilding = {
    osmId: "way/1",
    footprint: rectPolygon(-9.14, LAT, 12),
    levels: 4,
    heightM: 13,
  };
  const buildingFarAway: SnapInputBuilding = {
    osmId: "way/2",
    footprint: rectPolygon(-9.145, LAT + 0.001, 10),
  };
  const tinyShed: SnapInputBuilding = {
    osmId: "way/3",
    footprint: rectPolygon(-9.1398, LAT, 1.5),
    areaM2: 9, // below floor
  };

  it("snaps to a building whose centroid is inside the drawn ring", () => {
    const r = selectSnapTarget(drawn, [buildingInside, buildingFarAway]);
    expect(r).not.toBeNull();
    expect(r?.osmId).toBe("way/1");
    expect(r?.levels).toBe(4);
  });

  it("returns null when no building overlaps", () => {
    const r = selectSnapTarget(drawn, [buildingFarAway]);
    expect(r).toBeNull();
  });

  it("picks the largest of multiple overlapping buildings", () => {
    const small: SnapInputBuilding = {
      osmId: "way/small",
      footprint: rectPolygon(-9.14, LAT, 5),
    };
    const big: SnapInputBuilding = {
      osmId: "way/big",
      footprint: rectPolygon(-9.14, LAT, 18),
    };
    const r = selectSnapTarget(drawn, [small, big]);
    expect(r?.osmId).toBe("way/big");
  });

  it("ignores buildings below the 20 m2 area floor", () => {
    const r = selectSnapTarget(drawn, [tinyShed]);
    expect(r).toBeNull();
  });

  it("returns null for empty inputs", () => {
    expect(selectSnapTarget(drawn, [])).toBeNull();
    const empty: Polygon = { type: "Polygon", coordinates: [] };
    expect(selectSnapTarget(empty, [buildingInside])).toBeNull();
  });

  it("accepts buildings shaped like either OsmBuilding or OsmBuildingFeature", () => {
    const asFeature: SnapInputBuilding = {
      osmId: 42,
      polygon: rectPolygon(-9.14, LAT, 10),
      heightM: 9,
      levels: 3,
    };
    const r = selectSnapTarget(drawn, [asFeature]);
    expect(r?.osmId).toBe("42");
    expect(r?.heightM).toBe(9);
  });
});

# overshadow

Sun and shadow separation checks that `suncalc` does not provide directly, plus
zero-dependency GeoJSON geometry helpers extracted from a production real-estate
feasibility platform.

`overshadow` is a geometry utility, not a planning-law or code-compliance
engine. Use it with the thresholds and citations required by your jurisdiction.

## Install

```
npm i overshadow-js
```

Peer note: `suncalc` is bundled as a regular dependency, not a peer dependency. You do not need to install it separately.

## Quick start

`computeOvershadowing` checks whether a proposed building overshadows its
neighbours, given a height, a centroid, and a list of neighbour buildings. If
you do not pass a shadow direction, it derives one from the sun's position at
your site's latitude and longitude on the evaluation date:

```ts
import { computeOvershadowing, summariseSun } from "overshadow-js";

const result = computeOvershadowing({
  centroid: [-9.1393, 38.7223],
  heightM: 18,
  neighbours: [
    { id: "a", centroid: [-9.1391, 38.7225], heightM: 12, levels: 4 },
    { id: "b", centroid: [-9.1398, 38.722], heightM: null, levels: 2 },
  ],
  lat: 38.7223,
  lng: -9.1393,
  // shadowDirectionDeg omitted on purpose: derived from sun azimuth below
});

console.log(result.status); // "green" | "amber" | "red"
console.log(result.message);

const sun = summariseSun("2026-12-21", 38.7223, -9.1393);
console.log(sun.sunrise, sun.sunset, sun.daylightHours);
```

`shadowDirectionDeg` is optional. When omitted, it is derived from `SunCalc.getPosition(...)` at `lat`/`lng` on `date` (default: winter solstice of the current year) at the altitude-check hour (default 09:00), converted from sun azimuth to a compass bearing, then flipped 180 degrees (a shadow points opposite the sun). Pass `shadowDirectionDeg` explicitly to override the derived value, and `shadowArcDeg` (default 45) to widen or narrow the arc considered "shadowed."

## Public API

### Overshadowing

```ts
export function haversineM(a: [number, number], b: [number, number]): number;
export function bearingDeg(a: [number, number], b: [number, number]): number;
export function computeShadowLength(heightM: number, sunAltitudeDeg: number): number;
export function computeOvershadowing(input: OvershadowingInput): OvershadowingResult;

export interface NeighbourBuilding {
  id: string;
  centroid: [number, number];
  heightM: number | null;
  levels: number | null;
  buildingType?: string | null;
}

export interface SeparationThresholds {
  greenRatio?: number; // default 1: D >= H is green
  amberRatio?: number; // default 1/0.6: >= this ratio is red, between greenRatio and this is amber
}

export interface OvershadowingInput {
  centroid: [number, number];
  heightM: number;
  neighbours: NeighbourBuilding[];
  lat: number;
  lng: number;
  date?: Date;
  shadowDirectionDeg?: number;
  shadowArcDeg?: number;
  thresholds?: SeparationThresholds;
  citation?: Citation;
}

export interface OvershadowingResult {
  status: TrafficLight;
  nearestDistanceM: number | null;
  nearestId: string | null;
  hOverD: number | null;
  sunAltitudeDeg: number;
  shadowLengthM: number;
  shadowedNeighbours: Array<{ id: string; distanceM: number }>;
  message: string;
  citation: Citation | null;
}
```

### Sun presets

```ts
export type SunPreset = "today" | "summer" | "winter" | "equinox-spring" | "equinox-autumn";

export interface SunSummary {
  sunrise: string;
  sunset: string;
  solarNoonHour: number;
  /** Sunrise-to-sunset span in hours (gross daylight), not effective direct-sun hours. */
  daylightHours: number;
}

export function todayISO(): string;
export function presetDateISO(preset: SunPreset, year?: number): string;
export function parseISO(iso: string): Date;
export function dateAt(iso: string, hour: number): Date;
export function summariseSun(iso: string, lat: number, lng: number): SunSummary;
export function detectPreset(iso: string): SunPreset;
export const PRESET_LABELS: Record<SunPreset, { pt: string; en: string }>;
```

### Geometry (zero-dep)

Plain polygon helpers with no runtime dependency, used internally by `osm-snap`
and useful on their own. `Polygon` and `Position` are exported as minimal,
GeoJSON-compatible shapes, so a standard GeoJSON Polygon can be passed straight
in without installing `@types/geojson`.

```ts
export function ringArea(ring: ReadonlyArray<readonly [number, number]>): number;
export function polygonArea(poly: Polygon): number;
export function polygonCentroid(poly: Polygon): [number, number];
export function pointInRing(pt: readonly [number, number], ring: ReadonlyArray<readonly [number, number]>): boolean;
export function pointInPolygon(pt: readonly [number, number], poly: Polygon): boolean;
```

### OSM snap

Given a drawn polygon and a list of candidate OSM buildings, pick the building
the user most likely meant to outline.

```ts
export function selectSnapTarget(
  drawn: Polygon,
  buildings: ReadonlyArray<SnapInputBuilding>,
): SnapResult | null;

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
```

### Shared types

```ts
export type TrafficLight = "green" | "amber" | "red";

export interface Citation {
  label: string;
  regime?: string;
  article?: string;
  url?: string;
  effective?: string;
}
```

## Example: encoding one regulation

The library ships no built-in regulations. `thresholds` and `citation` are
plain data you supply. Here is one example of a local regulation encoded this
way, Portugal's RGEU Art. 59 separation rule, shown only as an illustration of
the pattern:

```ts
const rgeuArt59Example = {
  thresholds: { greenRatio: 1, amberRatio: 1 / 0.6 },
  citation: {
    label: "Solar exposure and separation (example)",
    regime: "DL 38382/51",
    article: "Art. 59",
    url: "https://dre.pt/...",
  },
};

const result = computeOvershadowing({
  centroid: [-9.1393, 38.7223],
  heightM: 18,
  neighbours: [],
  lat: 38.7223,
  lng: -9.1393,
  ...rgeuArt59Example,
});
```

This is only an example of a local regulation you can encode. Swap in the
threshold and citation your jurisdiction actually requires.

## License

MIT, see LICENSE.

---

Extracted from Parci (parci.eu), a real-estate feasibility platform that runs
buildability and solar-exposure analysis on supported parcels in Portugal and
Estonia. This is one small, generic piece of that engine, open-sourced.

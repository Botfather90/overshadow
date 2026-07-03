// Shared library types for overshadow. Inlined and de-Parci-fied: only the
// two shapes the public API actually needs. ComplianceCheck is intentionally
// NOT part of this library.

/** Simple three-state compliance signal. */
export type TrafficLight = "green" | "amber" | "red";

/**
 * Minimal provenance for a rule or threshold. All fields optional so callers
 * can attach as much or as little source detail as they have. Passed straight
 * through by computeOvershadowing when supplied.
 */
export interface Citation {
  /** Human-readable label, e.g. "Local separation rule (example)". */
  label: string;
  /** Regime or statute family, e.g. "DL 38382/51". */
  regime?: string;
  /** Article or clause reference, e.g. "Art. 59". */
  article?: string;
  /** Stable URL to the official source. */
  url?: string;
  /** Effective date of the rule (ISO date). */
  effective?: string;
}

/**
 * A [longitude, latitude] coordinate. Defined as a plain number array so a
 * standard GeoJSON Position passes straight in, with no @types/geojson needed.
 */
export type Position = number[];

/**
 * Minimal GeoJSON Polygon shape used by the geometry helpers. coordinates is an
 * array of linear rings (outer ring first, then holes); each ring is an array of
 * [lng, lat] positions. Structurally compatible with GeoJSON.Polygon, so you can
 * pass one directly without installing @types/geojson.
 */
export interface Polygon {
  type: "Polygon";
  coordinates: Position[][];
}

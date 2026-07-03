// Public barrel for overshadow. Re-exports every module that makes up the
// library's public API: shared types, the overshadowing calculation, sun
// date presets, GeoJSON polygon geometry helpers, and OSM footprint snapping.

export * from "./types";
export * from "./overshadowing";
export * from "./presets";
export * from "./geo";
export * from "./osm-snap";

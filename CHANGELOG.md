# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Unreleased

### Added

- Initial extraction from an internal Parci codebase: `computeOvershadowing`, `computeShadowLength`, `haversineM`, `bearingDeg`.
- Sun presets: `todayISO`, `presetDateISO`, `parseISO`, `dateAt`, `summariseSun`, `detectPreset`, `PRESET_LABELS`, `SunPreset`, `SunSummary`.
- Zero-dep GeoJSON geometry: `ringArea`, `polygonArea`, `polygonCentroid`, `pointInRing`, `pointInPolygon`.
- OSM smart-snap: `selectSnapTarget`, `SnapInputBuilding`, `SnapResult`.

### Changed (genericization)

- Shadow direction is no longer a hardcoded constant. `OvershadowingInput.shadowDirectionDeg` is now caller-supplied and optional; when omitted, it is derived from the sun's azimuth at the given latitude, longitude, and date (via SunCalc), then flipped 180 degrees, so the check is no longer pinned to one hemisphere or region. `shadowArcDeg` (default 45) is also caller-tunable.
- Separation thresholds are no longer fixed. `OvershadowingInput.thresholds` (`SeparationThresholds { greenRatio?, amberRatio? }`) replaces the hardcoded 1.0 / (1/0.6) constants, defaulting to the same values so behaviour is unchanged out of the box.
- `OvershadowingInput.citation` is optional and passed straight through to `result.citation` (`null` when omitted). No citation is baked into the library.
- `computeShadowLength(heightM, sunAltitudeDeg)` is now a standalone named export instead of inline logic.

### Removed

- `overshadowingToCheck` and the `ComplianceCheck` type: not part of this library's surface.
- The hardcoded RGEU Art. 59 citation constant. RGEU Art. 59 appears only as one example in the README, illustrating how a caller might encode a local regulation with `thresholds` and `citation`.
- The bilingual PT/EN message and suggestion fields collapse into a single neutral `result.message` in English. Callers that need localisation build their own strings from the returned data.

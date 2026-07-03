import { describe, it, expect } from "vitest";
import {
  presetDateISO,
  parseISO,
  dateAt,
  summariseSun,
  detectPreset,
} from "../src/presets";

describe("sun presets", () => {
  it("gives solstice and equinox dates for a fixed year", () => {
    expect(presetDateISO("summer", 2026)).toBe("2026-06-21");
    expect(presetDateISO("winter", 2026)).toBe("2026-12-21");
    expect(presetDateISO("equinox-spring", 2026)).toBe("2026-03-20");
    expect(presetDateISO("equinox-autumn", 2026)).toBe("2026-09-22");
  });

  it("parseISO returns local noon of the given date", () => {
    const d = parseISO("2026-06-21");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(5);
    expect(d.getDate()).toBe(21);
    expect(d.getHours()).toBe(12);
  });

  it("dateAt combines iso + hour correctly", () => {
    const d = dateAt("2026-06-21", 14.5);
    expect(d.getHours()).toBe(14);
    expect(d.getMinutes()).toBe(30);
  });

  it("summariseSun returns plausible sunrise/sunset for Lisboa at summer solstice", () => {
    const s = summariseSun("2026-06-21", 38.72, -9.14);
    expect(s.sunrise).toMatch(/^\d{2}:\d{2}$/);
    expect(s.sunset).toMatch(/^\d{2}:\d{2}$/);
    expect(s.daylightHours).toBeGreaterThan(14);
    expect(s.daylightHours).toBeLessThan(16);
  });

  it("summariseSun returns shorter direct hours at winter solstice", () => {
    const s = summariseSun("2026-12-21", 38.72, -9.14);
    expect(s.daylightHours).toBeGreaterThan(8);
    expect(s.daylightHours).toBeLessThan(10);
  });

  it("detectPreset recognises a solstice ISO string", () => {
    expect(detectPreset("2026-06-21")).toBe("summer");
    expect(detectPreset("2026-12-21")).toBe("winter");
    expect(detectPreset("2026-05-05")).toBe("today");
  });
});

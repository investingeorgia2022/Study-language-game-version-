import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Euler, Quaternion } from "three";
import Hero3D from "@/components/lv/Hero3D";
import {
  buildGreatCircleArcPoints,
  CONTINENT_POLYGONS,
  latLonToVector3,
  LINGUISTIC_HUBS,
} from "@/components/lv/globe/geoData";
import {
  createArcBridgeMaterial,
  createAtmosphereMaterial,
  createDepthOrbitMaterial,
  createInnerRimMaterial,
} from "@/components/lv/globe/shaders";

afterEach(() => {
  cleanup();
});

describe("3D Globe geo utilities", () => {
  it("projects geographic coordinates onto a sphere of exact radius", () => {
    const r = 1.62;
    for (const hub of LINGUISTIC_HUBS) {
      const p = latLonToVector3(hub.lat, hub.lon, r);
      expect(p.length()).toBeCloseTo(r, 4);
    }
    const northPole = latLonToVector3(90, 0, r);
    expect(northPole.y).toBeCloseTo(r, 5);
    expect(Math.hypot(northPole.x, northPole.z)).toBeCloseTo(0, 5);
  });

  it("centers Europe, Israel, and Georgia toward the front camera hemisphere on initial orientation", () => {
    const spin = new Quaternion().setFromEuler(new Euler(0, -2.16, 0));
    const tilt = new Quaternion().setFromEuler(new Euler(0.34, 0, 0.14));
    const combined = tilt.multiply(spin);

    const georgia = latLonToVector3(41.7151, 44.8271, 1.68).applyQuaternion(combined);
    const israel = latLonToVector3(31.7683, 35.2137, 1.68).applyQuaternion(combined);
    const paris = latLonToVector3(48.8566, 2.3522, 1.68).applyQuaternion(combined);

    // Georgia & Israel sit cleanly in the upper-front quadrant facing the camera without vertical edge clipping
    expect(georgia.z).toBeGreaterThan(1.45);
    expect(israel.z).toBeGreaterThan(1.55);
    expect(paris.z).toBeGreaterThan(1.0);
    expect(Math.abs(georgia.x)).toBeLessThan(0.5);
    expect(Math.abs(israel.x)).toBeLessThan(0.3);
    expect(georgia.y).toBeGreaterThan(israel.y);
  });

  it("builds elevated great-circle arcs between Georgia and Israel", () => {
    const georgia = LINGUISTIC_HUBS.find((h) => h.id === "georgia")!;
    const israel = LINGUISTIC_HUBS.find((h) => h.id === "israel")!;
    const radius = 1.62;
    const pts = buildGreatCircleArcPoints(georgia, israel, radius, 24, 0.22);

    expect(pts).toHaveLength(25);
    expect(pts[0]!.length()).toBeCloseTo(radius, 3);
    expect(pts[24]!.length()).toBeCloseTo(radius, 3);
    expect(pts[12]!.length()).toBeGreaterThan(radius + 0.04);
  });

  it("includes closed recognizable continent polygons", () => {
    expect(CONTINENT_POLYGONS.length).toBeGreaterThanOrEqual(15);
    for (const poly of CONTINENT_POLYGONS) {
      expect(poly.length).toBeGreaterThanOrEqual(4);
      expect(poly[0]).toEqual(poly[poly.length - 1]);
    }
  });

  it("constructs depth-aware orbital, bridge, and atmospheric shaders cleanly", () => {
    const orbit = createDepthOrbitMaterial("#E8C783", 0.44, 1.96);
    const bridge = createArcBridgeMaterial("#F5DFAD", 0.56);
    const atmo = createAtmosphereMaterial();
    const rim = createInnerRimMaterial();

    expect(orbit.uniforms["uRadius"]?.value).toBeCloseTo(1.96, 3);
    expect(orbit.depthTest).toBe(true);
    expect(orbit.depthWrite).toBe(false);
    expect(bridge.depthTest).toBe(true);
    expect(atmo.uniforms["uLightDir"]?.value).toBeTruthy();
    expect(rim.uniforms["uLightDir"]?.value).toBeTruthy();

    orbit.dispose();
    bridge.dispose();
    atmo.dispose();
    rim.dispose();
  });
});

describe("Hero3D component", () => {
  it("renders gracefully with WebGL fallback and both Hebrew & Georgian badges", () => {
    render(<Hero3D />);

    expect(screen.getByText("עברית")).toBeTruthy();
    expect(screen.getByText("ქართული")).toBeTruthy();
    expect(
      screen.getByLabelText("LinguaVision interactive 3D language globe connecting Hebrew and Georgian"),
    ).toBeTruthy();
  });
});

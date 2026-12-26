import { describe, expect, it } from "vitest";
import { isNewer } from "./update";

describe("isNewer", () => {
  it("compares versions number by number", () => {
    expect(isNewer("1.0.37", "1.0.36")).toBe(true);
    expect(isNewer("1.0.100", "1.0.99")).toBe(true);
    expect(isNewer("1.0.36", "1.0.36")).toBe(false);
    expect(isNewer("1.0.35", "1.0.36")).toBe(false);
    expect(isNewer("1.1.0", "1.0.99")).toBe(true);
  });
  it("ignores anything that isn't a version", () => {
    expect(isNewer("", "1.0.36")).toBe(false);
    expect(isNewer("<html>", "1.0.36")).toBe(false);
    expect(isNewer("1.0.37", "dev")).toBe(false);
  });
});

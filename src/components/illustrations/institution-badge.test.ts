import { describe, expect, it } from "vitest";
import { institutionInitials } from "./institution-badge";

describe("institutionInitials", () => {
  it("uses the short name when it is short", () => {
    expect(institutionInitials("Addis Ababa University", "AAU")).toBe("AAU");
    expect(institutionInitials("Massachusetts Institute of Technology", "mit")).toBe("MIT");
  });

  it("takes first letters, skipping small words, up to three", () => {
    expect(institutionInitials("Addis Ababa University")).toBe("AAU");
    expect(institutionInitials("University of Gondar")).toBe("UG");
    expect(institutionInitials("Bahir Dar Institute of Technology")).toBe("BDI");
    expect(institutionInitials("Jimma")).toBe("J");
  });

  it("ignores a long short name and handles odd input", () => {
    expect(institutionInitials("Hawassa University", "Hawassa Uni")).toBe("HU");
    expect(institutionInitials("  ")).toBe("?");
    expect(institutionInitials("École normale supérieure")).toBe("ÉNS");
  });
});

import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, hashSecret } from "./secrets";

describe("secrets", () => {
  const url = "https://moodle.example.edu/calendar/export_execute.php?userid=7&authtoken=abc123";

  it("round-trips, and never stores the text in the clear", () => {
    const stored = encryptSecret(url);
    expect(stored).not.toContain("abc123");
    expect(decryptSecret(stored)).toBe(url);
    expect(encryptSecret(url)).not.toBe(stored); // fresh IV each time
  });

  it("refuses a value that was changed", () => {
    const [v, iv, tag, data] = encryptSecret(url).split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    expect(decryptSecret([v, iv, tag, flipped.toString("base64")].join(":"))).toBeNull();
    expect(decryptSecret("not-encrypted")).toBeNull();
  });

  it("hashes the same link the same way", () => {
    expect(hashSecret(url)).toBe(hashSecret(url));
    expect(hashSecret(url)).not.toBe(hashSecret(url + "x"));
  });
});

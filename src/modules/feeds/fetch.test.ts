import { describe, expect, it } from "vitest";
import { isPublicAddress } from "./fetch";

describe("isPublicAddress", () => {
  it("allows public addresses", () => {
    for (const a of ["8.8.8.8", "196.188.1.1", "2001:4860:4860::8888"]) expect(isPublicAddress(a)).toBe(true);
  });

  it("blocks private, loopback, link-local and mapped addresses", () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.10", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "not-an-ip"]) {
      expect(isPublicAddress(a), a).toBe(false);
    }
  });
});

import { describe, expect, it } from "vitest";
import { firstName, formatLongDate, greetingFor, hourInTimeZone } from "./greeting";

describe("greeting helpers", () => {
  const date = new Date("2026-12-10T18:00:00Z");

  it("computes the hour in the user's time zone", () => {
    expect(hourInTimeZone(date, "UTC")).toBe(18);
    expect(hourInTimeZone(date, "Africa/Addis_Ababa")).toBe(21);
  });

  it("chooses a greeting by hour", () => {
    expect(greetingFor(8)).toBe("Good morning");
    expect(greetingFor(14)).toBe("Good afternoon");
    expect(greetingFor(21)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Good evening");
  });

  it("formats the date in the user's time zone", () => {
    expect(formatLongDate(new Date("2026-12-10T22:30:00Z"), "Africa/Addis_Ababa")).toBe("Friday, December 11");
  });

  it("takes the first name", () => {
    expect(firstName("  Reem Gedion ")).toBe("Reem");
  });
});

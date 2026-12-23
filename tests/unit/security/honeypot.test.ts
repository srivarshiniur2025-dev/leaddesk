import { describe, expect, it } from "vitest";
import { isHoneypotTriggered } from "@/lib/security/honeypot";

describe("isHoneypotTriggered", () => {
  it("lets a request with an empty honeypot continue", () => {
    expect(isHoneypotTriggered({ name: "Asha", website: "" })).toBe(false);
  });

  it("lets a request without the honeypot field continue", () => {
    expect(isHoneypotTriggered({ name: "Asha" })).toBe(false);
    expect(isHoneypotTriggered({ name: "Asha", website: null })).toBe(false);
  });

  it("flags a filled honeypot", () => {
    expect(isHoneypotTriggered({ website: "https://spam.example" })).toBe(true);
  });

  it("flags whitespace and non-string values, which a person could not enter", () => {
    expect(isHoneypotTriggered({ website: " " })).toBe(true);
    expect(isHoneypotTriggered({ website: 1 })).toBe(true);
    expect(isHoneypotTriggered({ website: ["x"] })).toBe(true);
  });

  it("ignores bodies that are not objects; validation rejects them later", () => {
    expect(isHoneypotTriggered(null)).toBe(false);
    expect(isHoneypotTriggered("website=spam")).toBe(false);
  });
});

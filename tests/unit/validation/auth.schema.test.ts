import { describe, expect, it } from "vitest";
import { adminLoginSchema } from "@/lib/validation/auth.schema";

describe("adminLoginSchema", () => {
  it("accepts a password and keeps it exactly as typed", () => {
    expect(adminLoginSchema.parse({ password: "  spaced pass  " })).toEqual({
      password: "  spaced pass  ",
    });
  });

  it("asks for a password when it is empty or missing", () => {
    for (const body of [{ password: "" }, {}]) {
      const result = adminLoginSchema.safeParse(body);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe("Enter your password");
    }
  });

  it("rejects oversized passwords and unexpected fields", () => {
    expect(adminLoginSchema.safeParse({ password: "x".repeat(257) }).success).toBe(false);
    expect(adminLoginSchema.safeParse({ password: "secret", isAdmin: true }).success).toBe(false);
  });
});

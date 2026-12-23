import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

// Real cost-12 hashing is deliberately slow and shares CPU with the other test files.
const BCRYPT_TEST_TIMEOUT_MS = 20_000;

describe("password hashing", () => {
  it("produces a bcrypt hash that is not the plain-text password", { timeout: BCRYPT_TEST_TIMEOUT_MS }, async () => {
    const hash = await hashPassword("correct horse battery staple");

    expect(hash).not.toBe("correct horse battery staple");
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
  });

  it("verifies the correct password and rejects a wrong one", { timeout: BCRYPT_TEST_TIMEOUT_MS }, async () => {
    const hash = await hashPassword("correct horse battery staple");

    await expect(verifyPassword("correct horse battery staple", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong password", hash)).resolves.toBe(false);
  });
});

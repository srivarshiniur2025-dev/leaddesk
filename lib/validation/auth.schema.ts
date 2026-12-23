import { z } from "zod";

// bcrypt only uses the first 72 bytes; the cap just stops oversized request bodies.
export const ADMIN_PASSWORD_MAX_LENGTH = 256;

/** Body of POST /api/auth/login. The password is not trimmed: spaces may be part of it. */
export const adminLoginSchema = z.strictObject({
  password: z
    .string({ error: "Enter your password" })
    .min(1, { error: "Enter your password", abort: true })
    .max(ADMIN_PASSWORD_MAX_LENGTH, "Password is too long"),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

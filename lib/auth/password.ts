import "server-only";
import bcrypt from "bcrypt";

// Each +1 doubles hashing time. 12 is roughly 200-300 ms on typical hardware,
// slow enough to resist brute force without hurting login latency.
const SALT_ROUNDS = 12;

export function hashPassword(plainTextPassword: string): Promise<string> {
  return bcrypt.hash(plainTextPassword, SALT_ROUNDS);
}

export function verifyPassword(
  plainTextPassword: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(plainTextPassword, passwordHash);
}

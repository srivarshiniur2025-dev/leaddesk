import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest, NextResponse } from "next/server";
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import { getSessionEnv } from "@/lib/config/env";
import { UnauthorizedError } from "@/lib/errors/app-error";

export const SESSION_COOKIE_NAME = "leaddesk_session";
export const SESSION_DURATION_SECONDS = 8 * 60 * 60;

const ALGORITHM = "HS256";
const ISSUER = "leaddesk";
const AUDIENCE = "leaddesk:admin";
// There is a single admin, so the token names a role instead of carrying a user ID.
const ADMIN_SUBJECT = "admin";

/** What the rest of the app learns about a verified session. */
export interface AdminSession {
  role: "admin";
  expiresAt: Date;
}

function getSigningKey(): Uint8Array {
  return new TextEncoder().encode(getSessionEnv().SESSION_SECRET);
}

/**
 * Creates a signed session token (JWT, HS256) that expires after
 * SESSION_DURATION_SECONDS. It holds only standard claims: no password,
 * hash, email or database ID.
 */
export async function createSessionToken(): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({ alg: ALGORITHM, typ: "JWT" })
    .setSubject(ADMIN_SUBJECT)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_DURATION_SECONDS)
    .sign(getSigningKey());
}

/**
 * Returns the session only if the token's signature, algorithm, issuer,
 * audience, subject and expiry all check out. Anything else returns null.
 */
export async function verifySessionToken(
  token: string | undefined,
): Promise<AdminSession | null> {
  if (!token) {
    return null;
  }

  let key: Uint8Array;
  try {
    key = getSigningKey();
  } catch (error) {
    // Without a valid secret no token can be trusted, so everyone is treated as signed out.
    console.error(
      "Session verification unavailable:",
      error instanceof Error ? error.message : error,
    );
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, key, {
      // Pinning the algorithm stops a forged token from choosing a weaker one (or "none").
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      audience: AUDIENCE,
      subject: ADMIN_SUBJECT,
      // jose only checks "exp" when it is present, so a token without one must be refused.
      requiredClaims: ["exp", "iat"],
      maxTokenAge: SESSION_DURATION_SECONDS,
    });

    return { role: "admin", expiresAt: new Date(Number(payload.exp) * 1000) };
  } catch {
    // Expired, tampered with, signed with another secret, or not a JWT at all.
    return null;
  }
}

/** Reads and verifies the session cookie of the current request. */
export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

/** For pages and Server Functions: sends visitors without a valid session to the login page. */
export async function requireAdminSession(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    redirect(ADMIN_LOGIN_PATH);
  }
  return session;
}

/**
 * For Route Handlers: verifies the session cookie sent with `request` and
 * throws an UnauthorizedError (turned into a 401 by `handleApiError`) if it
 * is missing or invalid.
 */
export async function assertAdminSession(request: NextRequest): Promise<AdminSession> {
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!session) {
    throw new UnauthorizedError("Your session has expired. Please sign in again.");
  }
  return session;
}

function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    // Not readable from JavaScript, so an XSS bug can't steal the session.
    httpOnly: true,
    // Browsers refuse Secure cookies over plain http://localhost in development.
    secure: process.env.NODE_ENV === "production",
    // Sent on normal navigation to the site, but not on cross-site POSTs (basic CSRF protection).
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(
    SESSION_COOKIE_NAME,
    token,
    sessionCookieOptions(SESSION_DURATION_SECONDS),
  );
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", sessionCookieOptions(0));
}

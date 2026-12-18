// Limits on one-time codes: how often a code can be requested, and how many
// wrong codes or passwords are accepted before the caller is held back.
//
// Counters live in the `RateLimit` table, so they survive restarts and are
// shared by every copy of the app. nginx `limit_req` on the same routes is
// the second layer.

import { createHash } from "crypto";
import prisma from "@/lib/db";

const WINDOW_SECONDS = 15 * 60;

const OTP_REQUESTS_PER_EMAIL = 3;
const OTP_REQUESTS_PER_IP = 10;
const FAILED_LOGINS_PER_ACCOUNT = 5;
const FAILED_LOGINS_PER_IP = 20;

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

// Keys are hashed so the table never holds an email or IP address.
function keyFor(kind: string, value: string): string {
  const hash = createHash("sha256").update(normalize(value)).digest("hex");
  return `${kind}:${hash}`;
}

// Expired rows are removed in passing, on about 1 call in 50.
async function sweep() {
  if (Math.random() > 0.02) return;
  try {
    await prisma.$executeRaw`
      DELETE FROM "RateLimit" WHERE "resetAt" < (NOW() AT TIME ZONE 'UTC')`;
  } catch {
    // Housekeeping only; the next sweep will catch up.
  }
}

/**
 * Counts one more hit for `key` and returns the total inside the window.
 * One statement, so two requests at the same moment cannot both slip under
 * a limit.
 */
async function increment(key: string): Promise<number> {
  void sweep();
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (
      ${key},
      1,
      (NOW() AT TIME ZONE 'UTC') + (${WINDOW_SECONDS} * INTERVAL '1 second')
    )
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "RateLimit"."resetAt" < (NOW() AT TIME ZONE 'UTC') THEN 1
        ELSE "RateLimit"."count" + 1
      END,
      "resetAt" = CASE
        WHEN "RateLimit"."resetAt" < (NOW() AT TIME ZONE 'UTC')
          THEN EXCLUDED."resetAt"
        ELSE "RateLimit"."resetAt"
      END
    RETURNING "count"`;
  return Number(rows[0]?.count ?? 1);
}

async function current(key: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    SELECT "count" FROM "RateLimit"
    WHERE "key" = ${key} AND "resetAt" >= (NOW() AT TIME ZONE 'UTC')`;
  return Number(rows[0]?.count ?? 0);
}

type HeaderSource =
  | Headers
  | Record<string, string | string[] | undefined>
  | null
  | undefined;

function readHeader(headers: HeaderSource, name: string): string {
  if (!headers) return "";
  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name) ?? "";
  }
  const value = (headers as Record<string, string | string[] | undefined>)[
    name
  ];
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

/**
 * The caller's address as set by the proxy in front of the app. Accepts both
 * a `Headers` object (route handlers) and the plain object NextAuth passes to
 * `authorize`.
 */
export function getClientIp(headers: HeaderSource): string {
  return (
    readHeader(headers, "x-forwarded-for").split(",")[0]?.trim() ||
    readHeader(headers, "x-real-ip").trim() ||
    "unknown"
  );
}

export const TOO_MANY_OTP_REQUESTS =
  "Too many code requests. Please try again in 15 minutes.";
export const TOO_MANY_ATTEMPTS =
  "Too many attempts. Please try again in 15 minutes.";

// Shown on the code screens of every panel.
export const INCORRECT_CODE = "Incorrect code. Please check it and try again.";
export const TOO_MANY_WRONG_CODES =
  "Too many wrong codes. Please request a new code.";
// Expired, already used, cancelled, or no account: one message for all, so
// the reply does not reveal whether an email has an account.
export const CODE_NOT_VALID =
  "This code is no longer valid. Please request a new code.";

/**
 * Call once per "send me a code" request. Returns true when the email
 * address or the caller's IP has asked for too many codes.
 */
export async function isOtpRequestLimited(
  scope: string,
  email: string,
  ip: string,
) {
  const [byIp, byEmail] = await Promise.all([
    increment(keyFor("otp-req:ip", ip)),
    increment(keyFor(`otp-req:${scope}`, email)),
  ]);
  return byIp > OTP_REQUESTS_PER_IP || byEmail > OTP_REQUESTS_PER_EMAIL;
}

/** True when this IP has had too many failed logins and must wait. */
export async function isLoginBlocked(ip: string) {
  return (await current(keyFor("login-fail:ip", ip))) >= FAILED_LOGINS_PER_IP;
}

/**
 * True when this account has had too many wrong passwords and must wait.
 * For admin logins `account` is the email and the caller's address together,
 * so only the caller is held and nobody can lock an admin out from outside.
 */
export async function isAccountBlocked(scope: string, account: string) {
  return (
    (await current(keyFor(`login-fail:${scope}`, account))) >=
    FAILED_LOGINS_PER_ACCOUNT
  );
}

/**
 * Records a wrong code or password. Returns true when the account has just
 * used up its attempts: for one-time codes the caller should cancel the code
 * so a new one has to be requested.
 */
export async function recordFailedLogin(
  scope: string,
  account: string,
  ip: string,
) {
  const [, byAccount] = await Promise.all([
    increment(keyFor("login-fail:ip", ip)),
    increment(keyFor(`login-fail:${scope}`, account)),
  ]);
  return byAccount >= FAILED_LOGINS_PER_ACCOUNT;
}

/** Forget the failed attempts for an account, after a login or a new code. */
export async function clearFailedLogins(scope: string, account: string) {
  const key = keyFor(`login-fail:${scope}`, account);
  await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "key" = ${key}`;
}

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { QR_RATE_LIMITS } from "@/constants/qrCode";
import { createRateLimiter } from "@/lib/rateLimit";
import { createResponse } from "@/utils/createResponse";
import { isValidCuid } from "@/utils/typeValidUtils";
import { getAppUrl } from "./generate";

// Shared server-side helpers for the QR API routes.

export const qrAdminWriteLimiter = createRateLimiter(QR_RATE_LIMITS.ADMIN_WRITE);
export const qrPublicScanLimiter = createRateLimiter(QR_RATE_LIMITS.PUBLIC_SCAN);

export function jsonError(message: string, status: number, data: unknown = null) {
  return NextResponse.json(createResponse(false, message, data), { status });
}

export function zodErrorResponse(error: ZodError) {
  const fieldErrors = error.flatten().fieldErrors;
  const first =
    error.issues[0]?.message ?? "Invalid request";
  return jsonError(first, 400, { fieldErrors });
}

export function rateLimitedResponse() {
  return jsonError("Too many requests. Please try again later.", 429);
}

export function serverErrorResponse(context: string, error: unknown) {
  console.error(`[qr-codes] ${context}`, error);
  return jsonError("Something went wrong. Please try again.", 500);
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export function isValidQrId(id: string | undefined): id is string {
  return !!id && isValidCuid(id);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** App URL or null (with a log) when misconfigured. */
export function safeAppUrl(): string | null {
  try {
    return getAppUrl();
  } catch (error) {
    console.error("[qr-codes] NEXT_PUBLIC_APP_URL misconfigured", error);
    return null;
  }
}

export const qrCodeInclude = {
  currentDestination: true,
} satisfies Prisma.QrCodeInclude;

type QrWithDestination = Prisma.QrCodeGetPayload<{ include: typeof qrCodeInclude }>;

/** Strips internal fields (S3 key) and adds the public QR URL. */
export function serializeQrCode(qr: QrWithDestination, appUrl: string) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { pngKey, ...rest } = qr;
  return { ...rest, qrUrl: `${appUrl}/go/${qr.slug}` };
}

export function defaultCampaign(slug: string, version: number) {
  return `${slug}-v${version}`;
}

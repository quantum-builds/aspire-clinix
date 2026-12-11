import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { requireAdmin } from "@/lib/qr/auth";
import { buildQrTargetUrl, generateQrPng } from "@/lib/qr/generate";
import { uploadBufferToS3 } from "@/lib/s3Upload";
import {
  isValidQrId,
  jsonError,
  qrAdminWriteLimiter,
  rateLimitedResponse,
  safeAppUrl,
  serverErrorResponse,
} from "@/lib/qr/server";

export const dynamic = "force-dynamic";

// POST /api/qr-codes/[id]/regenerate — rebuild the PNG (only needed if the
// site domain changes). Overwrites the same S3 key; slug stays the same. (admin)
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (qrAdminWriteLimiter.isLimited(auth.adminId)) return rateLimitedResponse();

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    if (!safeAppUrl()) {
      return jsonError(
        "QR base URL (NEXT_PUBLIC_APP_URL) is not configured correctly. QR not generated.",
        500,
      );
    }

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      select: { pngKey: true, slug: true, status: true },
    });
    if (!qr) return jsonError("QR code not found.", 404);
    if (qr.status === "ARCHIVED") {
      return jsonError("Archived QR codes cannot be regenerated.", 409);
    }

    try {
      const png = await generateQrPng(buildQrTargetUrl(qr.slug));
      await uploadBufferToS3(
        qr.pngKey,
        png,
        "image/png",
        `inline; filename="aspire-qr-${qr.slug}.png"`,
      );
    } catch (error) {
      console.error("[qr-codes] regenerate upload failed", error);
      return jsonError("Could not store the QR image. Please try again.", 502);
    }

    await prisma.qrCode.update({
      where: { id: params.id },
      data: { updatedById: auth.adminId || null },
    });

    return NextResponse.json(createResponse(true, "QR image regenerated.", null));
  } catch (error) {
    return serverErrorResponse("regenerate", error);
  }
}

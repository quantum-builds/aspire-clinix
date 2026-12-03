import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { QR_PRESIGN_SECONDS } from "@/constants/qrCode";
import { requireAdmin } from "@/lib/qr/auth";
import { updateQrCodeSchema } from "@/lib/validations/qrCode";
import { getPresignedGetUrl } from "@/lib/s3Upload";
import {
  isValidQrId,
  jsonError,
  qrAdminWriteLimiter,
  qrCodeInclude,
  rateLimitedResponse,
  readJson,
  safeAppUrl,
  serializeQrCode,
  serverErrorResponse,
  zodErrorResponse,
} from "@/lib/qr/server";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };

// GET /api/qr-codes/[id] — detail + 5-minute preview URL (admin)
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const appUrl = safeAppUrl();
    if (!appUrl) return jsonError("QR base URL is not configured.", 500);

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      include: qrCodeInclude,
    });
    if (!qr) return jsonError("QR code not found.", 404);

    let previewUrl: string | null = null;
    try {
      previewUrl = await getPresignedGetUrl(qr.pngKey, QR_PRESIGN_SECONDS.PREVIEW);
    } catch (error) {
      console.error("[qr-codes] presign preview failed", error);
    }

    return NextResponse.json(
      createResponse(true, "QR code fetched successfully.", {
        ...serializeQrCode(qr, appUrl),
        previewUrl,
      }),
    );
  } catch (error) {
    return serverErrorResponse("detail", error);
  }
}

// PATCH /api/qr-codes/[id] — name and status only (admin)
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (qrAdminWriteLimiter.isLimited(auth.adminId)) return rateLimitedResponse();

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const body = await readJson(req);
    if (body && typeof body === "object") {
      if ("slug" in body) {
        return jsonError("The slug cannot be changed after creation.", 400);
      }
      if ("destinationUrl" in body || "url" in body) {
        return jsonError(
          "Use 'Change destination' to change the URL, so history is kept.",
          400,
        );
      }
    }

    const parsed = updateQrCodeSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const appUrl = safeAppUrl();
    if (!appUrl) return jsonError("QR base URL is not configured.", 500);

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      select: { status: true },
    });
    if (!qr) return jsonError("QR code not found.", 404);
    if (qr.status === "ARCHIVED") {
      return jsonError("Archived QR codes cannot be edited.", 409);
    }

    const updated = await prisma.qrCode.update({
      where: { id: params.id },
      data: { ...parsed.data, updatedById: auth.adminId || null },
      include: qrCodeInclude,
    });

    return NextResponse.json(
      createResponse(true, "QR code updated successfully.", serializeQrCode(updated, appUrl)),
    );
  } catch (error) {
    return serverErrorResponse("update", error);
  }
}

// DELETE /api/qr-codes/[id] — archive (soft delete). Printed codes keep
// redirecting to the fallback; the slug is never reused. (admin)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (qrAdminWriteLimiter.isLimited(auth.adminId)) return rateLimitedResponse();

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      select: { status: true },
    });
    if (!qr) return jsonError("QR code not found.", 404);
    if (qr.status === "ARCHIVED") {
      return jsonError("QR code is already archived.", 409);
    }

    await prisma.qrCode.update({
      where: { id: params.id },
      data: {
        status: "ARCHIVED",
        archivedAt: new Date(),
        updatedById: auth.adminId || null,
      },
    });

    return NextResponse.json(createResponse(true, "QR code archived.", null));
  } catch (error) {
    return serverErrorResponse("archive", error);
  }
}

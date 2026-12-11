import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { QR_PRESIGN_SECONDS } from "@/constants/qrCode";
import { requireAdmin } from "@/lib/qr/auth";
import { getPresignedGetUrl } from "@/lib/s3Upload";
import { isValidQrId, jsonError, serverErrorResponse } from "@/lib/qr/server";

export const dynamic = "force-dynamic";

// GET /api/qr-codes/[id]/download — 2-minute presigned download URL (admin)
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      select: { pngKey: true, slug: true },
    });
    if (!qr) return jsonError("QR code not found.", 404);

    const url = await getPresignedGetUrl(
      qr.pngKey,
      QR_PRESIGN_SECONDS.DOWNLOAD,
      `aspire-qr-${qr.slug}.png`,
    );

    return NextResponse.json(createResponse(true, "Download URL created.", { url }));
  } catch (error) {
    return serverErrorResponse("download", error);
  }
}

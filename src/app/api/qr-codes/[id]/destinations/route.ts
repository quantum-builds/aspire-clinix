import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { QR_LIMITS } from "@/constants/qrCode";
import { requireAdmin } from "@/lib/qr/auth";
import { validateDestination } from "@/lib/qr/validateDestination";
import { changeDestinationSchema } from "@/lib/validations/qrCode";
import {
  defaultCampaign,
  isUniqueViolation,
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

// GET /api/qr-codes/[id]/destinations — full destination history (admin)
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const exists = await prisma.qrCode.findUnique({
      where: { id: params.id },
      select: { id: true },
    });
    if (!exists) return jsonError("QR code not found.", 404);

    const destinations = await prisma.qrDestination.findMany({
      where: { qrCodeId: params.id },
      orderBy: { version: "desc" },
    });

    return NextResponse.json(
      createResponse(true, "Destinations fetched successfully.", destinations),
    );
  } catch (error) {
    return serverErrorResponse("destinations list", error);
  }
}

// POST /api/qr-codes/[id]/destinations — change URL: closes the current
// version and creates a new one. Old scans stay on the old version. (admin)
export async function POST(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (qrAdminWriteLimiter.isLimited(auth.adminId)) return rateLimitedResponse();

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const parsed = changeDestinationSchema.safeParse(await readJson(req));
    if (!parsed.success) return zodErrorResponse(parsed.error);
    const body = parsed.data;

    const appUrl = safeAppUrl();
    if (!appUrl) return jsonError("QR base URL is not configured.", 500);

    const dest = validateDestination(body.destinationUrl, appUrl);
    if (!dest.ok) {
      return jsonError(dest.error, 400, {
        fieldErrors: { destinationUrl: [dest.error] },
      });
    }

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      include: qrCodeInclude,
    });
    if (!qr) return jsonError("QR code not found.", 404);
    if (qr.status === "ARCHIVED") {
      return jsonError("Archived QR codes cannot be changed.", 409);
    }

    const current = qr.currentDestination;
    const addUtm = body.addUtm ?? true;
    const utmSource = body.utmSource ?? "qr";
    const utmMedium = body.utmMedium ?? "offline";

    if (
      current &&
      current.url === dest.url &&
      current.addUtm === addUtm &&
      current.utmSource === utmSource &&
      current.utmMedium === utmMedium &&
      (body.utmCampaign === undefined || body.utmCampaign === current.utmCampaign) &&
      (body.label ?? null) === current.label
    ) {
      return jsonError("No change: this is already the current destination.", 400);
    }

    const latest = await prisma.qrDestination.findFirst({
      where: { qrCodeId: qr.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;
    if (nextVersion > QR_LIMITS.MAX_VERSIONS_PER_CODE) {
      return jsonError(
        `This QR code reached the maximum of ${QR_LIMITS.MAX_VERSIONS_PER_CODE} destination changes.`,
        409,
      );
    }

    const now = new Date();
    try {
      const updated = await prisma.$transaction(async (tx) => {
        if (current) {
          await tx.qrDestination.update({
            where: { id: current.id },
            data: { activeTo: now },
          });
        }
        const created = await tx.qrDestination.create({
          data: {
            qrCodeId: qr.id,
            version: nextVersion,
            url: dest.url,
            label: body.label ?? null,
            addUtm,
            utmSource,
            utmMedium,
            utmCampaign: body.utmCampaign ?? defaultCampaign(qr.slug, nextVersion),
            activeFrom: now,
            createdById: auth.adminId || null,
          },
        });
        return tx.qrCode.update({
          where: { id: qr.id },
          data: {
            currentDestinationId: created.id,
            updatedById: auth.adminId || null,
          },
          include: qrCodeInclude,
        });
      });

      return NextResponse.json(
        createResponse(true, "Destination changed successfully.", serializeQrCode(updated, appUrl)),
        { status: 201 },
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        return jsonError(
          "The destination was changed by someone else at the same time. Please refresh and try again.",
          409,
        );
      }
      throw error;
    }
  } catch (error) {
    return serverErrorResponse("change destination", error);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import cuid from "cuid";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { QR_LIMITS } from "@/constants/qrCode";
import { requireAdmin } from "@/lib/qr/auth";
import {
  buildQrPngKey,
  buildQrTargetUrl,
  generateQrPng,
} from "@/lib/qr/generate";
import { validateDestination } from "@/lib/qr/validateDestination";
import {
  createQrCodeSchema,
  listQrCodesQuerySchema,
} from "@/lib/validations/qrCode";
import { deleteFromS3, uploadBufferToS3 } from "@/lib/s3Upload";
import {
  defaultCampaign,
  isUniqueViolation,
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

// GET /api/qr-codes?page&pageSize&status&search  — paginated list (admin)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const parsed = listQrCodesQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams),
    );
    if (!parsed.success) return zodErrorResponse(parsed.error);
    const { page, pageSize, status, search } = parsed.data;

    const appUrl = safeAppUrl();
    if (!appUrl) return jsonError("QR base URL is not configured.", 500);

    const where: Prisma.QrCodeWhereInput = {
      // Archived codes are hidden unless explicitly requested.
      ...(status === "ALL"
        ? {}
        : status
          ? { status }
          : { status: { not: "ARCHIVED" } }),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { slug: { contains: search.toLowerCase() } },
            ],
          }
        : {}),
    };

    const [items, total, activeCount] = await Promise.all([
      prisma.qrCode.findMany({
        where,
        include: qrCodeInclude,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.qrCode.count({ where }),
      prisma.qrCode.count({ where: { status: { not: "ARCHIVED" } } }),
    ]);

    return NextResponse.json(
      createResponse(true, "QR codes fetched successfully.", {
        items: items.map((qr) => serializeQrCode(qr, appUrl)),
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        activeCount,
        maxActive: QR_LIMITS.MAX_ACTIVE_CODES,
      }),
    );
  } catch (error) {
    return serverErrorResponse("list", error);
  }
}

// POST /api/qr-codes — create QR + generate PNG + upload to S3 (admin)
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (qrAdminWriteLimiter.isLimited(auth.adminId)) return rateLimitedResponse();

  try {
    const parsed = createQrCodeSchema.safeParse(await readJson(req));
    if (!parsed.success) return zodErrorResponse(parsed.error);
    const body = parsed.data;

    const appUrl = safeAppUrl();
    if (!appUrl) {
      return jsonError(
        "QR base URL (NEXT_PUBLIC_APP_URL) is not configured correctly. QR not generated.",
        500,
      );
    }

    const dest = validateDestination(body.destinationUrl, appUrl);
    if (!dest.ok) {
      return jsonError(dest.error, 400, {
        fieldErrors: { destinationUrl: [dest.error] },
      });
    }

    const activeCount = await prisma.qrCode.count({
      where: { status: { not: "ARCHIVED" } },
    });
    if (activeCount >= QR_LIMITS.MAX_ACTIVE_CODES) {
      return jsonError(
        `QR limit reached (${QR_LIMITS.MAX_ACTIVE_CODES}). Archive an unused QR code first.`,
        409,
      );
    }

    // Slugs are never reused, including archived codes.
    const existing = await prisma.qrCode.findUnique({
      where: { slug: body.slug },
      select: { id: true },
    });
    if (existing) {
      return jsonError("This slug is already used.", 409, {
        fieldErrors: { slug: ["This slug is already used."] },
      });
    }

    // 1. Generate + upload the PNG first (key is based on the new DB id).
    const id = cuid();
    const pngKey = buildQrPngKey(id);
    try {
      const png = await generateQrPng(buildQrTargetUrl(body.slug));
      await uploadBufferToS3(
        pngKey,
        png,
        "image/png",
        `inline; filename="aspire-qr-${body.slug}.png"`,
      );
    } catch (error) {
      console.error("[qr-codes] S3 upload failed", error);
      return jsonError("Could not store the QR image. Please try again.", 502);
    }

    // 2. Create the DB rows. If this fails, remove the uploaded image.
    try {
      const created = await prisma.$transaction(async (tx) => {
        await tx.qrCode.create({
          data: {
            id,
            name: body.name,
            slug: body.slug,
            pngKey,
            createdById: auth.adminId || null,
            updatedById: auth.adminId || null,
          },
        });
        const destination = await tx.qrDestination.create({
          data: {
            qrCodeId: id,
            version: 1,
            url: dest.url,
            label: body.label ?? null,
            addUtm: body.addUtm ?? true,
            utmSource: body.utmSource ?? "qr",
            utmMedium: body.utmMedium ?? "offline",
            utmCampaign: body.utmCampaign ?? defaultCampaign(body.slug, 1),
            createdById: auth.adminId || null,
          },
        });
        return tx.qrCode.update({
          where: { id },
          data: { currentDestinationId: destination.id },
          include: qrCodeInclude,
        });
      });

      return NextResponse.json(
        createResponse(true, "QR code created successfully.", serializeQrCode(created, appUrl)),
        { status: 201 },
      );
    } catch (error) {
      await deleteFromS3(pngKey).catch((e) =>
        console.error("[qr-codes] cleanup of orphan PNG failed", e),
      );
      if (isUniqueViolation(error)) {
        return jsonError("This slug is already used.", 409, {
          fieldErrors: { slug: ["This slug is already used."] },
        });
      }
      throw error;
    }
  } catch (error) {
    return serverErrorResponse("create", error);
  }
}

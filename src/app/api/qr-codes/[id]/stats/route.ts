import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { QR_STATS_RANGES } from "@/constants/qrCode";
import { requireAdmin } from "@/lib/qr/auth";
import { qrStatsQuerySchema } from "@/lib/validations/qrCode";
import {
  isValidQrId,
  jsonError,
  serverErrorResponse,
  zodErrorResponse,
} from "@/lib/qr/server";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

const round1 = (n: number) => Math.round(n * 10) / 10;

// GET /api/qr-codes/[id]/stats?range=7d|30d|90d|12m&destinationId= (admin)
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    if (!isValidQrId(params.id)) return jsonError("Invalid QR code id.", 400);

    const parsed = qrStatsQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams),
    );
    if (!parsed.success) return zodErrorResponse(parsed.error);
    const { range, destinationId } = parsed.data;

    const qr = await prisma.qrCode.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        scanCount: true,
        uniqueCount: true,
        destinations: { orderBy: { version: "desc" } },
      },
    });
    if (!qr) return jsonError("QR code not found.", 404);

    const filteredDestination = destinationId
      ? qr.destinations.find((d) => d.id === destinationId)
      : undefined;
    if (destinationId && !filteredDestination) {
      return jsonError("Destination does not belong to this QR code.", 400);
    }

    const now = new Date();
    const since = new Date(now.getTime() - QR_STATS_RANGES[range] * DAY_MS);
    since.setUTCHours(0, 0, 0, 0);

    const baseWhere: Prisma.QrScanWhereInput = {
      qrCodeId: qr.id,
      ...(destinationId ? { destinationId } : {}),
    };
    const rangeWhere = { ...baseWhere, scannedAt: { gte: since } };

    const destSql = destinationId
      ? Prisma.sql`AND "destinationId" = ${destinationId}`
      : Prisma.empty;

    const [rangeScans, rangeUnique, last7Days, last30Days, perDayRows, devices, oses] =
      await Promise.all([
        prisma.qrScan.count({ where: rangeWhere }),
        prisma.qrScan.count({ where: { ...rangeWhere, isRepeat: false } }),
        prisma.qrScan.count({
          where: { ...baseWhere, scannedAt: { gte: new Date(now.getTime() - 7 * DAY_MS) } },
        }),
        prisma.qrScan.count({
          where: { ...baseWhere, scannedAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } },
        }),
        prisma.$queryRaw<{ date: string; scans: number; unique: number }[]>`
          SELECT to_char(date_trunc('day', "scannedAt"), 'YYYY-MM-DD') AS "date",
                 COUNT(*)::int AS "scans",
                 (COUNT(*) FILTER (WHERE NOT "isRepeat"))::int AS "unique"
          FROM "QrScan"
          WHERE "qrCodeId" = ${qr.id} AND "scannedAt" >= ${since} ${destSql}
          GROUP BY 1
          ORDER BY 1`,
        prisma.qrScan.groupBy({
          by: ["device"],
          where: rangeWhere,
          _count: { _all: true },
        }),
        prisma.qrScan.groupBy({
          by: ["os"],
          where: rangeWhere,
          _count: { _all: true },
        }),
      ]);

    // Fill missing days with zeros so the chart has a continuous axis.
    const byDate = new Map(perDayRows.map((r) => [r.date, r]));
    const perDay: { date: string; scans: number; unique: number }[] = [];
    for (let t = since.getTime(); t <= now.getTime(); t += DAY_MS) {
      const date = new Date(t).toISOString().slice(0, 10);
      const row = byDate.get(date);
      perDay.push({
        date,
        scans: Number(row?.scans ?? 0),
        unique: Number(row?.unique ?? 0),
      });
    }

    const versions = qr.destinations.map((d) => {
      const end = d.activeTo ?? now;
      const days = Math.max(round1((end.getTime() - d.activeFrom.getTime()) / DAY_MS), 1);
      return {
        id: d.id,
        version: d.version,
        url: d.url,
        label: d.label,
        utmCampaign: d.utmCampaign,
        activeFrom: d.activeFrom,
        activeTo: d.activeTo,
        days,
        scanCount: d.scanCount,
        uniqueCount: d.uniqueCount,
        scansPerDay: round1(d.scanCount / days),
        createdById: d.createdById,
      };
    });

    const changeMarkers = qr.destinations
      .filter((d) => d.version > 1 && d.activeFrom >= since)
      .map((d) => ({ date: d.activeFrom.toISOString().slice(0, 10), version: d.version }));

    return NextResponse.json(
      createResponse(true, "Stats fetched successfully.", {
        range,
        summary: {
          lifetimeScans: filteredDestination?.scanCount ?? qr.scanCount,
          lifetimeUnique: filteredDestination?.uniqueCount ?? qr.uniqueCount,
          rangeScans,
          rangeUnique,
          last7Days,
          last30Days,
        },
        perDay,
        devices: devices.map((d) => ({ device: d.device ?? "unknown", count: d._count._all })),
        os: oses.map((o) => ({ os: o.os ?? "unknown", count: o._count._all })),
        versions,
        changeMarkers,
      }),
    );
  } catch (error) {
    return serverErrorResponse("stats", error);
  }
}

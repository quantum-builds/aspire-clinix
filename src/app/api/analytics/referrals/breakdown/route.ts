import { TokenRoles } from "@/constants/UserRoles";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { toTitleCase } from "@/utils/formatWords";
import {
  CallStatus,
  Prisma,
  ReferralRequestStatus,
} from "@prisma/client";
import { getToken } from "@/lib/authToken";
import { NextRequest, NextResponse } from "next/server";

/**
 * @swagger
 * /api/analytics/referrals/breakdown:
 *   get:
 *     summary: Get referral status, funnel, specialty and call status breakdown
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: after
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date (default 30 days ago)
 *       - in: query
 *         name: before
 *         schema:
 *           type: string
 *           format: date
 *         description: End date (default today)
 *       - in: query
 *         name: specialty
 *         schema:
 *           type: string
 *         description: Filter by dental specialty, or "CBCT"
 *       - in: query
 *         name: practice
 *         schema:
 *           type: string
 *         description: Filter by referring practice name
 *     responses:
 *       200:
 *         description: Referral breakdown fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               status: true
 *               message: "Referral breakdown fetched successfully."
 *               data:
 *                 status:
 *                   - status: "UNASSIGNED"
 *                     count: 8
 *                 funnel:
 *                   - stage: "UNASSIGNED"
 *                     count: 8
 *                   - stage: "ACCEPTED"
 *                     count: 7
 *                   - stage: "PENDING_REVIEW"
 *                     count: 5
 *                   - stage: "REJECTED_BY_DENTIST"
 *                     count: 2
 *                   - stage: "REJECTED_BY_PATIENT"
 *                     count: 1
 *                   - stage: "ASSIGNED"
 *                     count: 21
 *                 specialty:
 *                   - specialty: "Orthodontics"
 *                     count: 18
 *                 callStatus:
 *                   - status: "PENDING"
 *                     count: 7
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Unauthorized"
 *               data: null
 *       403:
 *         description: Forbidden
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Forbidden"
 *               data: null
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Internal Server Error"
 *               data: null
 */
export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });

    if (!token) {
      return NextResponse.json(createResponse(false, "Unauthorized", null), {
        status: 401,
      });
    }

    if (token.role !== TokenRoles.ADMIN) {
      return NextResponse.json(createResponse(false, "Forbidden", null), {
        status: 403,
      });
    }

    const { searchParams } = new URL(req.url);

    const after = searchParams.get("after") || "";
    const before = searchParams.get("before") || "";
    const specialty = searchParams.get("specialty") || "";
    const practice = searchParams.get("practice") || "";

    const endDate = before ? new Date(before) : new Date();
    endDate.setHours(23, 59, 59, 999);

    const startDate = after ? new Date(after) : new Date(endDate);
    if (!after) startDate.setDate(endDate.getDate() - 29);
    startDate.setHours(0, 0, 0, 0);

    const where: Prisma.ReferralFormWhereInput = {
      createdAt: { gte: startDate, lte: endDate },
      ...(specialty &&
        (specialty.toLowerCase() === "cbct"
          ? { cbct: { not: null } }
          : { dentalSpecialty: { equals: specialty, mode: "insensitive" } })),
      ...(practice && {
        practiceName: { contains: practice, mode: "insensitive" },
      }),
    };

    const referrals = await prisma.referralForm.findMany({
      where,
      select: {
        cbct: true,
        dentalSpecialty: true,
        callStatus: true,
        referralRequest: {
          select: {
            requestStatus: true,
          },
        },
      },
    });

    const statusCounts: Record<string, number> = {};
    Object.values(ReferralRequestStatus).forEach((status) => {
      statusCounts[status] = 0;
    });

    const callStatusCounts: Record<string, number> = {};
    Object.values(CallStatus).forEach((status) => {
      callStatusCounts[status] = 0;
    });
    callStatusCounts["NOT_SET"] = 0;

    const specialtyCounts: Record<string, number> = {};

    let assigned = 0;
    let accepted = 0;
    let reject_by_dentist = 0;
    let rejected_by_patient = 0;
    let unassigned=0;
    let pending = 0;
  

    for (const referral of referrals) {
      const callStatus = referral.callStatus ?? "NOT_SET";
      callStatusCounts[callStatus] += 1;

      const specialtyLabel = referral.cbct
        ? "CBCT"
        : referral.dentalSpecialty
          ? toTitleCase(referral.dentalSpecialty)
          : "Other";
      specialtyCounts[specialtyLabel] =
        (specialtyCounts[specialtyLabel] ?? 0) + 1;

     

      const request = referral.referralRequest;

      if (!request) continue;

      statusCounts[request.requestStatus] += 1;

      if (request.requestStatus === ReferralRequestStatus.ASSIGNED) {
        assigned += 1;
      }

      if (request.requestStatus === ReferralRequestStatus.REJECTED_BY_DENTIST) {
        reject_by_dentist += 1;
      }

      if (request.requestStatus === ReferralRequestStatus.REJECTED_BY_PATIENT) {
        rejected_by_patient += 1;
      }

      if (request.requestStatus === ReferralRequestStatus.UNASSIGNED) {
        unassigned += 1;
      }

      if (request.requestStatus === ReferralRequestStatus.ACCEPTED) {
        accepted += 1;
      }
      if (request.requestStatus === ReferralRequestStatus.PENDING_REVIEW) {
        pending += 1;
      }
    }

   

    return NextResponse.json(
      createResponse(true, "Referral breakdown fetched successfully.", {
        status: Object.entries(statusCounts).map(([status, count]) => ({
          status,
          count,
        })),

        // One entry per status; the chart groups them into its bars.
        funnel: [
          { stage: ReferralRequestStatus.UNASSIGNED, count: unassigned },
          { stage: ReferralRequestStatus.ACCEPTED, count: accepted },
          { stage: ReferralRequestStatus.PENDING_REVIEW, count: pending },
          {
            stage: ReferralRequestStatus.REJECTED_BY_DENTIST,
            count: reject_by_dentist,
          },
          {
            stage: ReferralRequestStatus.REJECTED_BY_PATIENT,
            count: rejected_by_patient,
          },
          { stage: ReferralRequestStatus.ASSIGNED, count: assigned },
        ],

        specialty: Object.entries(specialtyCounts)
          .map(([specialty, count]) => ({ specialty, count }))
          .sort((a, b) => b.count - a.count)
          // Only the top 4 specialties are shown.
          .slice(0, 4),

        callStatus: Object.entries(callStatusCounts).map(
          ([status, count]) => ({
            status,
            count,
          }),
        ),
      }),
      {
        status: 200,
      },
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    console.error("Referral breakdown API error:", error);

    return NextResponse.json(createResponse(false, errorMessage, null), {
      status: 500,
    });
  }
}

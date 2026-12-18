import { createResponse } from "@/utils/createResponse";
import { getToken } from "@/lib/authToken";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getMemberDiscountPercent } from "@/lib/member-discount";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });

    if (!token) {
      return NextResponse.json(createResponse(false, "Unauthorized", null), {
        status: 401,
      });
    }

    const dentallyId = Number(token.id);

    if (Number.isNaN(dentallyId)) {
      return NextResponse.json(
        createResponse(false, "Invalid patient session", null),
        { status: 401 },
      );
    }

    const patient = await prisma.patient.findUnique({
      where: { dentallyId },
    });

    if (!patient) {
      return NextResponse.json(
        createResponse(false, "Patient not found", null),
        { status: 404 },
      );
    }

    // Only a live membership is "current". A CANCELLED or EXPIRED row stays
    // in the table for a later re-purchase, but the patient has no plan.
    const membership = await prisma.patientMembership.findFirst({
      where: { patientId: patient.id, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      include: {
        plan: {
          select: {
            name: true,
            treatmentLimit: true,
            hyperbaricLimit: true,
            breathworkLimit: true,
            guestPassLimit: true,
          },
        },
        pendingPlan: { select: { name: true } },
      },
    });

    return NextResponse.json(
      createResponse(
        true,
        "Membership retrieved",
        membership
          ? {
              ...membership,
              memberDiscountPercent: getMemberDiscountPercent(
                membership.plan?.name,
              ),
            }
          : null,
      ),
    );
  } catch (error) {
    console.error("Get current membership error:", error);

    return NextResponse.json(
      createResponse(
        false,
        error instanceof Error ? error.message : "Failed to get membership",
        null,
      ),
      { status: 500 },
    );
  }
}

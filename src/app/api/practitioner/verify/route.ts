import { TokenRoles } from "@/constants/UserRoles";
import { getPractitioners } from "@/dentallyHelpers/practitioners";
import prisma from "@/lib/db";
import { UserRoles } from "@/types/common";
import { createResponse } from "@/utils/createResponse";
import { generateOtp } from "@/utils/generateOtp";
import { NextRequest, NextResponse } from "next/server";
import { otpEmailHtml } from "@/constants/referralEmailTemplates";
import { sendEmail } from "@/lib/emailService";
import {
  TOO_MANY_OTP_REQUESTS,
  clearFailedLogins,
  getClientIp,
  isOtpRequestLimited,
} from "@/lib/otpGuard";

/**
 * @swagger
 * /api/practitioner/verify:
 *   post:
 *     summary: Verify practitioner details and send OTP
 *     tags: [Practitioner]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - gdcNumber
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               gdcNumber:
 *                 type: string
 *     responses:
 *       200:
 *         description: OTP code sent successfully
 *         content:
 *           application/json:
 *             example:
 *               status: true
 *               message: "OTP code send successfully"
 *               data:
 *                 id: "prac_01HXYZ1234ABCDE"
 *                 email: "dentist@example.com"
 *                 role: "DENTIST"
 *                 name: "Sarah Ahmed"
 *                 image: null
 *       400:
 *         description: Email and GDC Number are required
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Email and GDC Number are required"
 *               data: null
 *       404:
 *         description: No account found
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "No account found"
 *               data: null
 *       409:
 *         description: Multiple accounts found
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Multiple accounts found. Please contact Aspire support."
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
export async function POST(req: NextRequest) {
  try {
    const { email, gdcNumber } = await req.json();

    if (!email || !gdcNumber) {
      return NextResponse.json(
        createResponse(false, "Email and GDC Number are required", null),
        { status: 400 },
      );
    }

    if (await isOtpRequestLimited("dentist", email, getClientIp(req.headers))) {
      return NextResponse.json(
        createResponse(false, TOO_MANY_OTP_REQUESTS, null),
        { status: 429 },
      );
    }

    const response = await getPractitioners();

    if (response.isError) {
      return NextResponse.json(
        createResponse(false, "No account found", null),
        { status: 404 },
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedGdcNumber = gdcNumber.trim().toLowerCase();
    
    const filteredPractitioners = (
      response.response.practitioners ?? []
    ).filter(
      (practitioner: any) =>
        practitioner?.user?.email?.trim?.().toLowerCase?.() ===
          normalizedEmail &&
        practitioner?.gdcNumber?.trim?.().toLowerCase?.() ===
          normalizedGdcNumber,
    );

    let dbDentist = null;

    // check if the dentist is REFERRAL_DENTIST
    if (filteredPractitioners.length === 0) {
      dbDentist = await prisma.dentist.findUnique({
        where: {
          email: email,
          gdcNo: gdcNumber,
          role: TokenRoles.REFERRING_DENTIST,
        },
      });

      if (!dbDentist) {
        return NextResponse.json(
          createResponse(false, "No account found with these details", null),
          { status: 404 },
        );
      }

      const otp = generateOtp();
      dbDentist = await prisma.dentist.update({
        where: { id: dbDentist.id },
        data: {
          otp,
          otpInvalidationTime: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
    } else {
      if (filteredPractitioners.length > 1) {
        return NextResponse.json(
          createResponse(
            false,
            "Multiple accounts found. Please contact Aspire support.",
            null,
          ),
          { status: 409 },
        );
      }

      const matchedPractitioner = filteredPractitioners[0];

      const existingDentist = await prisma.dentist.findUnique({
        where: {
          email: normalizedEmail,
          gdcNo: normalizedGdcNumber,
        },
      });

      if (!existingDentist) {
        dbDentist = await prisma.dentist.create({
          data: {
            email: normalizedEmail,
            gdcNo: normalizedGdcNumber,
            dentallyId: matchedPractitioner.id,
            firstName: matchedPractitioner.user.firstName,
            lastName: matchedPractitioner.user.lastName,
            role: TokenRoles.DENTALLY_PRACTITIONER,
            otp: generateOtp(),
            otpInvalidationTime: new Date(Date.now() + 15 * 60 * 1000),
          },
        });
      } else {
        dbDentist = await prisma.dentist.update({
          where: { id: existingDentist.id },
          data: {
            otp: generateOtp(),
            otpInvalidationTime: new Date(Date.now() + 15 * 60 * 1000),
          },
        });
      }
    }

    const fullName = `${dbDentist.firstName} ${dbDentist.lastName}`;

    if (!process.env.EMAIL_FROM) {
      return NextResponse.json(
        createResponse(
          false,
          "Email configuration is missing (EMAIL_FROM is not set)",
          null,
        ),
        { status: 500 },
      );
    }

    // A new code starts with a fresh set of attempts.
    await clearFailedLogins("dentist", dbDentist.email);

    const html = otpEmailHtml(dbDentist.otp, fullName);

   
    await sendEmail({
      to: email,
      subject: "Your Aspire OTP code",
      html,
    })

    const data = {
      id: dbDentist.id,
      email: dbDentist.email,
      role: dbDentist.role,
      name: fullName,
      image: null,
    };

    return NextResponse.json(
      createResponse(true, "OTP code send successfully", data),
      { status: 200 },
    );
  } catch (error) {
    console.error(
      "[practitioner verify] failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(createResponse(false, errorMessage, null), {
      status: 500,
    });
  }
}

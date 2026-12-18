import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { generateOtp } from "@/utils/generateOtp";
import bcrypt from "bcryptjs";

import { otpEmailHtml } from "@/constants/referralEmailTemplates";

import { sendEmail } from "@/lib/emailService";
import {
  TOO_MANY_OTP_REQUESTS,
  getClientIp,
  isOtpRequestLimited,
} from "@/lib/otpGuard";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { fullName, email, phoneNumber, password } = body;

    if (!fullName) {
      return NextResponse.json(
        createResponse(false, "Full name is required", null),
        { status: 400 },
      );
    }
    if (!phoneNumber) {
      return NextResponse.json(
        createResponse(false, "Phone number is required", null),
        { status: 400 },
      );
    }
    if (!email) {
      return NextResponse.json(
        createResponse(false, "Email is required", null),
        { status: 400 },
      );
    }
    if (!password) {
      return NextResponse.json(
        createResponse(false, "Password is required", null),
        { status: 400 },
      );
    }

    if (await isOtpRequestLimited("pending-admin", email, getClientIp(req.headers))) {
      return NextResponse.json(
        createResponse(false, TOO_MANY_OTP_REQUESTS, null),
        { status: 429 },
      );
    }

    const existingAdmin = await prisma.admin.findFirst({
      where: {
        OR: [{ email }, { phoneNumber }],
      },
    });

    if (!existingAdmin) {
      const existingPendingAdmin = await prisma.pendingAdmin.findFirst({
        where: {
          OR: [{ email }, { phoneNumber }],
        },
      });
      if (existingPendingAdmin) {
        return NextResponse.json(
          createResponse(
            false,
            "Admin with this email or phone number already exists",
            null,
          ),
          { status: 400 },
        );
      }
    } else {
      return NextResponse.json(
        createResponse(
          false,
          "Admin with this email or phone number already exists",
          null,
        ),
        { status: 400 },
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const otp = generateOtp();
    const otpInvalidationTime = new Date(Date.now() + 15 * 60 * 1000);

    const admin = await prisma.pendingAdmin.create({
      data: {
        password: hashedPassword,
        email,
        phoneNumber,
        fullName,
        otp,
        otpInvalidationTime,
      },
    });
    const html = otpEmailHtml(admin.otp);

    await sendEmail({
      to: process.env.EMAIL_TO!,
      subject: "Your Aspire OTP code",
      html,
    })
    return NextResponse.json(
      // The approval code goes to the super admin by email only. The record
      // (code and password hash) must never be sent back to the browser.
      createResponse(true, "Admin wait the super admin approval", {
        email: admin.email,
      }),
      { status: 201 },
    );
  } catch (error: any) {
    return NextResponse.json(
      createResponse(false, error?.response?.body || error.message, null),
      {
        status: 500,
      },
    );
  }
}

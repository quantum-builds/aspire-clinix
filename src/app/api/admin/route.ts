import prisma from "@/lib/db";
import { createResponse } from "@/utils/createResponse";
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "@/lib/authToken";
import { TokenRoles } from "@/constants/UserRoles";
import {
  TOO_MANY_ATTEMPTS,
  INCORRECT_CODE,
  TOO_MANY_WRONG_CODES,
  CODE_NOT_VALID,
  clearFailedLogins,
  getClientIp,
  isLoginBlocked,
  recordFailedLogin,
} from "@/lib/otpGuard";

// Never sent to the browser.
const ADMIN_PRIVATE_FIELDS = {
  password: true,
  otp: true,
  otpInvalidationTime: true,
} as const;

/**
 * @swagger
 * /api/admin:
 *   get:
 *     summary: Get the authenticated admin profile
 *     tags: [Admin]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Admin record successfully fetched
 *         content:
 *           application/json:
 *             example:
 *               status: true
 *               message: "Admin record successfully fetched"
 *               data:
 *                 id: "ckv9qk2xw0001s2v1b1b2c3d4"
 *                 fullName: "Jane Doe"
 *                 password: "$2a$10$kGk3g6n9vH9G2s6r9qg0cO8pYxL7N5rO1aX3r2s4f5g6h7i8j9k0"
 *                 email: "admin@example.com"
 *                 phoneNumber: "+447700900123"
 *                 fileUrl: "https://example.com/admins/jane.png"
 *                 createdAt: "2026-04-29T10:00:00.000Z"
 *                 updatedAt: "2026-04-29T10:00:00.000Z"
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
 *       404:
 *         description: No admin found
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "No Admin found"
 *               data: null
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Internal Server Error"
 *               data: null
 *   post:
 *     summary: Create the admin account
 *     tags: [Admin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - phoneNumber
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               phoneNumber:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       201:
 *         description: Admin registered successfully
 *         content:
 *           application/json:
 *             example:
 *               status: true
 *               message: "Admin registered successfully"
 *               data:
 *                 id: "ckv9qk2xw0001s2v1b1b2c3d4"
 *                 fullName: "Jane Doe"
 *                 password: "$2a$10$kGk3g6n9vH9G2s6r9qg0cO8pYxL7N5rO1aX3r2s4f5g6h7i8j9k0"
 *                 email: "admin@example.com"
 *                 phoneNumber: "+447700900123"
 *                 fileUrl: "https://example.com/admins/jane.png"
 *                 createdAt: "2026-04-29T10:00:00.000Z"
 *                 updatedAt: "2026-04-29T10:00:00.000Z"
 *       400:
 *         description: Admin already exist or fields already in use
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "These fields are already in use: email, phone number"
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

    const adminId = token.sub;
    const admin = await prisma.admin.findUnique({
      where: { id: adminId },
      omit: ADMIN_PRIVATE_FIELDS,
    });

    if (!admin) {
      return NextResponse.json(createResponse(false, "No Admin found", admin), {
        status: 404,
      });
    }

    return NextResponse.json(
      createResponse(true, "Admin record successfully fetched", admin),
      { status: 200 },
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(createResponse(false, errorMessage, null), {
      status: 500,
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { email, otp } = await req.json();

    if (!email || !otp) {
      return NextResponse.json(
        createResponse(false, "Email and OTP are required.", null),
        { status: 400 },
      );
    }

    const ip = getClientIp(req.headers);
    if (await isLoginBlocked(ip)) {
      return NextResponse.json(
        createResponse(false, TOO_MANY_ATTEMPTS, null),
        { status: 429 },
      );
    }

    const pendingAdmin = await prisma.pendingAdmin.findUnique({
      where: { email },
    });

    if (!pendingAdmin) {
      return NextResponse.json(
        createResponse(false, "No pending registration found for this email.", null),
        { status: 404 },
      );
    }

    if (!pendingAdmin.otp || pendingAdmin.otp !== otp) {
      // After too many wrong codes the code is cancelled.
      const hadActiveCode =
        !!pendingAdmin.otp &&
        !!pendingAdmin.otpInvalidationTime &&
        pendingAdmin.otpInvalidationTime >= new Date();
      let cancelled = false;
      if (await recordFailedLogin("pending-admin", email, ip)) {
        await prisma.pendingAdmin.update({
          where: { id: pendingAdmin.id },
          data: { otp: null, otpInvalidationTime: null },
        });
        await clearFailedLogins("pending-admin", email);
        cancelled = true;
      }
      const refusal = !hadActiveCode
        ? CODE_NOT_VALID
        : cancelled
          ? TOO_MANY_WRONG_CODES
          : INCORRECT_CODE;
      return NextResponse.json(
        createResponse(false, refusal, null),
        { status: 400 },
      );
    }

    if (
      !pendingAdmin.otpInvalidationTime ||
      pendingAdmin.otpInvalidationTime < new Date()
    ) {
      return NextResponse.json(
        createResponse(false, "OTP has expired. Please register again.", null),
        { status: 400 },
      );
    }

    const newAdmin = await prisma.$transaction(async (tx) => {
      const created = await tx.admin.create({
        data: {
          fullName: pendingAdmin.fullName,
          email: pendingAdmin.email,
          phoneNumber: pendingAdmin.phoneNumber,
          password: pendingAdmin.password,
        },
      });
      await tx.pendingAdmin.delete({ where: { id: pendingAdmin.id } });
      return created;
    });

    await clearFailedLogins("pending-admin", email);

    const {
      password: _password,
      otp: _otp,
      otpInvalidationTime: _otpInvalidationTime,
      ...safeAdmin
    } = newAdmin;
    return NextResponse.json(
      createResponse(true, "Admin registered successfully", safeAdmin),
      { status: 201 },
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(createResponse(false, errorMessage, null), {
      status: 500,
    });
  }
}

export async function PATCH(req: NextRequest) {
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

    const adminId = token.sub;
    const payload = await req.json();
    const { fullName, email, phoneNumber, fileUrl } = payload as {
      fullName?: string;
      email?: string;
      phoneNumber?: string;
      fileUrl?: string;
    };

    if (!fullName && !email && !phoneNumber && !fileUrl) {
      return NextResponse.json(
        createResponse(
          false,
          "At least one field is required to update.",
          null,
        ),
        { status: 400 },
      );
    }

    const admin = await prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) {
      return NextResponse.json(createResponse(false, "No Admin found", null), {
        status: 404,
      });
    }

    // Check uniqueness only within Admin table
    if (email && email !== admin.email) {
      const isExist = await prisma.admin.findFirst({ where: { email } });
      if (isExist) {
        return NextResponse.json(
          createResponse(false, "Email already registered", null),
          { status: 400 },
        );
      }
    }

    const updated = await prisma.admin.update({
      where: { id: adminId },
      omit: ADMIN_PRIVATE_FIELDS,
      data: {
        ...(fullName ? { fullName } : {}),
        ...(email ? { email } : {}),
        ...(phoneNumber ? { phoneNumber } : {}),
        ...(fileUrl ? { fileUrl } : {}),
      },
    });

    return NextResponse.json(
      createResponse(true, "Admin updated successfully", updated),
      { status: 200 },
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(createResponse(false, errorMessage, null), {
      status: 500,
    });
  }
}

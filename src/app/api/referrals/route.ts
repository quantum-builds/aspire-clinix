import prisma from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { createResponse } from "@/utils/createResponse";
import { DentistRole, ReferralRequestStatus } from "@prisma/client";
import { getToken } from "@/lib/authToken";
import { TokenRoles } from "@/constants/UserRoles";
import { getPatient } from "@/dentallyHelpers/patient";
import sendgrid from "@/config/sendgrid-config";
import buildReferralHtml from "@/constants/referralEmailTemplates";
import { getPractitioners } from "@/dentallyHelpers/practitioners";
import { notifyReferralCreated } from "@/notifications/referralNotifications";
import { CallStatus } from "@prisma/client";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function createCorsJson(body: unknown, init: ResponseInit = {}) {
  return NextResponse.json(body, {
    headers: CORS_HEADERS,
    ...init,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * @swagger
 * /api/referrals:
 *   post:
 *     summary: Create a referral form and request
 *     tags: [Referrals]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               medicalHistoryPdfUrl:
 *                 type: array
 *                 items:
 *                   type: string
 *               referralDetails:
 *                 type: array
 *                 items:
 *                   type: string
 *               treatmentDetails:
 *                 type: string
 *               patientDateOfBirth:
 *                 type: string
 *                 format: date-time
 *               patientAddress:
 *                 type: string
 *               patientEmail:
 *                 type: string
 *               patientPhoneNumber:
 *                 type: string
 *               patientFirstName:
 *                 type: string
 *               patientLastName:
 *                 type: string
 *               other:
 *                 type: string
 *               referralPracticeNameAddress:
 *                 type: string
 *               referralEmail:
 *                 type: string
 *               referralGDC:
 *                 type: string
 *               referralPhoneNumber:
 *                 type: string
 *               referralName:
 *                 type: string
 *               attendTreatment:
 *                 type: string
 *             example:
 *               patientFirstName: John
 *               patientLastName: Doe
 *               patientEmail: john.doe@example.com
 *               patientPhoneNumber: "+44 7700 900123"
 *               patientAddress: 10 High Street, London, SW1A 1AA
 *               patientDateOfBirth: "1990-04-15T00:00:00Z"
 *               referralName: Dr Jane Smith
 *               referralEmail: jane.smith@practice.example.com
 *               referralPhoneNumber: "+44 20 7946 0999"
 *               referralGDC: "123456"
 *               referralPracticeNameAddress: "Smile Dental, 22 King Road, London"
 *               attendTreatment: "Yes"
 *               referralDetails:
 *                 - "Lower left molar pain"
 *                 - "Requires endodontic assessment"
 *               treatmentDetails: "Suspected caries on 36"
 *               medicalHistoryPdfUrl:
 *                 - "https://example.com/medical-history/john-doe.pdf"
 *               other: "Patient prefers morning appointments"
 *     responses:
 *       201:
 *         description: Form created successfully
 *         content:
 *           application/json:
 *             example:
 *               status: true
 *               message: "Form created successfully."
 *               data:
 *                 id: "ref_01HXYZ1234ABCDE"
 *                 patientName: "John Doe"
 *                 patientEmail: "john.doe@example.com"
 *                 referralName: "Dr Jane Smith"
 *                 referralEmail: "jane.smith@practice.example.com"
 *                 referralGDC: "123456"
 *                 referralDentistId: "dent_01HXYZ1234ABCDE"
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Internal Server Error"
 *               data: null
 *   get:
 *     summary: Get referral forms for the authenticated dentist
 *     tags: [Referrals]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Referral forms fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               status: true
 *               message: "Referral forms fetched successfully."
 *               data:
 *                 - id: "ref_01HXYZ1234ABCDE"
 *                   patientName: "John Doe"
 *                   referralName: "Dr Jane Smith"
 *                   referralEmail: "jane.smith@practice.example.com"
 *                   referralGDC: "123456"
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
 *         description: Dentist doesn't have any referral form
 *         content:
 *           application/json:
 *             example:
 *               status: false
 *               message: "Dentist don't have any referrel form"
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
const CBCT_OPTIONS = new Set([
  "Single Tooth (≤5×5 cm)",
  "Quadrant (8×5 cm)",
  "Single Jaw (8×8 cm)",
  "Both Jaws (>8×8 cm)",
]);

export async function POST(req: NextRequest) {
  let isPatientRegistered = true;
  let isReferralDentistRegistered = true;
  let isLogin = false;
  let userResponse = null;

  const referralForm = await req.json();
  try {
    const patientFirstName = referralForm.patientFirstName;
    const patientLastName = referralForm.patientLastName;

    if (!patientFirstName || !patientLastName) {
      return createCorsJson(
        createResponse(false, "Patient first and last name is required", null),
        { status: 400 },
      );
    }

    let activePatients: any[] = [];

    try {
      const response = await getPatient({
        firstName: patientFirstName,
        lastName: patientLastName,
      });

      if (response.isError) {
        console.error(
          "Dentally patient lookup failed:",
          response.response.status,
        );
        isPatientRegistered = false;
      } else {
        activePatients = (response.response.patients ?? []).filter(
          (patient: any) => patient.active && !patient.archivedReason,
        );
      }
    } catch (error) {
      console.error("Dentally patient lookup error:", error);
      isPatientRegistered = false;
    }

    if (activePatients.length > 1) {
      const matchingPatients = activePatients.filter(
        (patient: any) =>
          patient.firstName === patientFirstName &&
          patient.lastName === patientLastName,
      );

      activePatients = matchingPatients;
    }

    const patientFullName = `${patientFirstName} ${patientLastName}`;
    referralForm.patientName = patientFullName;
    delete referralForm.patientFirstName;
    delete referralForm.patientLastName;

    if (referralForm.patientDateOfBirth) {
      const parsedDateOfBirth = new Date(referralForm.patientDateOfBirth);
      if (Number.isNaN(parsedDateOfBirth.getTime())) {
        return createCorsJson(
          createResponse(false, "Patient date of birth is invalid", null),
          { status: 400 },
        );
      }

      referralForm.patientDateOfBirth = parsedDateOfBirth;
    }

    const incomingCbct =
      typeof referralForm.cbct === "string" ? referralForm.cbct.trim() : "";
    const incomingDentalSpecialty =
      typeof referralForm.dentalSpecialty === "string"
        ? referralForm.dentalSpecialty.trim()
        : "";

    if (incomingCbct && incomingDentalSpecialty) {
      return createCorsJson(
        createResponse(
          false,
          "Please select only one option from Dental Specialty or CBCT",
          null,
        ),
        { status: 400 },
      );
    }

    if (!incomingCbct && !incomingDentalSpecialty) {
      return createCorsJson(
        createResponse(
          false,
          "Please select one referral option (Dental Specialty or CBCT)",
          null,
        ),
        { status: 400 },
      );
    }

    const REPORT_REQUIRED_SUFFIX = " [Report Required]";

    const cleanCbct = incomingCbct.endsWith(REPORT_REQUIRED_SUFFIX)
      ? incomingCbct.slice(0, -REPORT_REQUIRED_SUFFIX.length)
      : incomingCbct;

    if (CBCT_OPTIONS.has(cleanCbct)) {
      referralForm.cbct = cleanCbct;
      referralForm.dentalSpecialty = null;
    } else {
      referralForm.dentalSpecialty = incomingDentalSpecialty;
      referralForm.cbct = null;
    }

    if (activePatients.length === 1) {
      try {
        const active = activePatients[0];
        console.log("1");
        let dbPatient = await prisma.patient.findUnique({
          where: { dentallyId: active.id },
          select: { id: true },
        });

        if (!dbPatient) {
          dbPatient = await prisma.patient.create({
            data: {
              uuid: active.uuid,
              dentallyId: active.id,
              mobileNumber: active.mobilePhone,
              email: active.emailAddress,
              name: patientFullName,
              dateOfBirth: active.dateOfBirth,
              familyId: active.familyId,
            },
            select: { id: true },
          });
        }

        referralForm.patientId = dbPatient.id;
      } catch (error) {
        console.error("Error linking referral patient record:", error);
        isPatientRegistered = false;
      }
    } else if (activePatients.length === 0) {
      isPatientRegistered = false;
    } else {
      return createCorsJson(
        createResponse(
          false,
          "Multiple accounts registered under this Patient. Contact with Aspire to resolve this issue",
          null,
        ),
        { status: 400 },
      );
    }

    const referralFirstName = (referralForm.referralFirstName ?? "").trim();
    const referralLastName = (referralForm.referralLastName ?? "").trim();
    const referralFullName =
      referralFirstName || referralLastName
        ? `${referralFirstName} ${referralLastName}`.trim()
        : (referralForm.referralName ?? "").trim();

    if (!referralFullName) {
      return createCorsJson(
        createResponse(
          false,
          "Referring dentist first and last name is required",
          null,
        ),
        { status: 400 },
      );
    }

    referralForm.referralName = referralFullName;
    delete referralForm.referralFirstName;
    delete referralForm.referralLastName;

    const [firstName, ...lastNameParts] = referralFullName.split(" ");
    const lastName = lastNameParts.join(" ");

    const referralEmail = referralForm.referralEmail;
    const referralGDC = referralForm.referralGDC;

    const referralDentist = await prisma.dentist.findFirst({
      where: { email: referralEmail, gdcNo: referralGDC },
    });

    if (referralDentist) {
      referralForm.referralDentistId = referralDentist.id;
      isLogin = true;
      userResponse = {
        firstName: referralDentist.firstName,
        lastName: referralDentist.lastName,
        email: referralDentist.email,
        phoneNumber: referralForm.referralPhoneNumber || "",
        gdcNumber: referralDentist.gdcNo,
      };
    } else if (!referralDentist) {
      const normalizedEmail = referralEmail.trim().toLowerCase();
      const normalizedGdcNumber = referralGDC.trim().toLowerCase();

      let filteredPractitioners: any[] = [];

      try {
        const res = await getPractitioners();
        if (res.isError) {
          console.error(
            "Dentally practitioner lookup failed:",
            res.response.status,
          );
          isReferralDentistRegistered = false;
        } else {
          filteredPractitioners = (res.response.practitioners ?? []).filter(
            (practitioner: any) =>
              practitioner?.user?.email?.trim?.().toLowerCase?.() ===
                normalizedEmail &&
              practitioner?.gdcNumber?.trim?.().toLowerCase?.() ===
                normalizedGdcNumber,
          );
        }
      } catch (error) {
        console.error("Dentally practitioner lookup error:", error);
        isReferralDentistRegistered = false;
      }
      if (filteredPractitioners.length === 1) {
        const practitioner = filteredPractitioners[0];
        const newDentist = await prisma.dentist.create({
          data: {
            email: normalizedEmail,
            gdcNo: normalizedGdcNumber,
            dentallyId: practitioner.id,
            firstName,
            lastName,
            role: TokenRoles.DENTALLY_PRACTITIONER,
          },
        });
        referralForm.referralDentistId = newDentist.id;
        isLogin = true;
        userResponse = {
          firstName: practitioner.user?.firstName || firstName,
          lastName: practitioner.user?.lastName || lastName,
          email: practitioner.user?.email || normalizedEmail,
          phoneNumber: practitioner.user?.phoneNumber || "",
          gdcNumber: practitioner.gdcNumber || normalizedGdcNumber,
        };
      } else {
        isReferralDentistRegistered = false;
        isLogin = false;
        userResponse = {
          firstName,
          lastName,
          email: referralEmail,
          phoneNumber: referralForm.referralPhoneNumber || "",
          gdcNumber: referralGDC,
        };
      }
    }

    if (typeof referralForm.medicalHistoryPdfUrl === "string") {
      referralForm.medicalHistoryPdfUrl = referralForm.medicalHistoryPdfUrl
        ? [referralForm.medicalHistoryPdfUrl]
        : [];
    } else if (!Array.isArray(referralForm.medicalHistoryPdfUrl)) {
      referralForm.medicalHistoryPdfUrl = [];
    }

    const referral = await prisma.$transaction(async (tx) => {
      const newReferral = await tx.referralForm.create({
        data: {
          ...referralForm,
          callStatus: CallStatus.PENDING,
        },
      });

      await tx.referralRequest.create({
        data: {
          referralFormId: newReferral.id,
          requestStatus: ReferralRequestStatus.UNASSIGNED,
        },
      });

      return newReferral;
    });

    notifyReferralCreated(referral).catch(console.error);
    console.log("IS LOGIN:", isLogin);

    return createCorsJson(
      createResponse(true, "Form created successfully.", {
        isLogin,
        user: userResponse,
        referral,
      }),
      { status: 201 },
    );
  } catch (error) {
    console.error("Error creating referral form:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : "";
    console.error("Error details:", {
      errorMessage,
      errorStack,
      referralFormFields: Object.keys(referralForm),
    });
    return createCorsJson(
      createResponse(
        false,
        `Unable to create referral form: ${errorMessage}`,
        null,
      ),
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    console.log("Referral GET Token:", token);

    if (!token) {
      return createCorsJson(createResponse(false, "Unauthorized", null), {
        status: 401,
      });
    }

    if (
      token.role === TokenRoles.PATIENT ||
      token.role === TokenRoles.DENTALLY_PRACTITIONER
    ) {
      return createCorsJson(createResponse(false, "Forbidden", null), {
        status: 403,
      });
    }

    let dentistId = null;
    if (token.role === TokenRoles.REFERRING_DENTIST) {
      dentistId = token.sub;
    }

    const referralForms = await prisma.referralForm.findMany({
      where: { referralDentistId: dentistId },
    });

    if (referralForms.length === 0) {
      return createCorsJson(
        createResponse(false, "Dentist don't have any referrel form", null),
        { status: 404 },
      );
    }

    return createCorsJson(
      createResponse(
        true,
        "Referral forms fetched successfully.",
        referralForms,
      ),
      { status: 200 },
    );
  } catch (error) {
    console.error("Error fetching referral forms:", error);
    return createCorsJson(
      createResponse(false, "Unable to fetch referral forms", null),
      { status: 500 },
    );
  }
}

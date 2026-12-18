import CredentialsProvider from "next-auth/providers/credentials";
import { AuthOptions } from "next-auth";
import prisma from "@/lib/db";
import { verifyPassword } from "@/utils/passwordUtils";
import { TokenRoles } from "@/constants/UserRoles";
import { DentistRole } from "@prisma/client";
import { getSessionCookieConfig } from "@/lib/authToken";
import { getPanelOrigin, type Panel } from "@/lib/panels";
import { generateOtp } from "@/utils/generateOtp";
import { otpEmailHtml } from "@/constants/referralEmailTemplates";
import { sendEmail } from "@/lib/emailService";
import {
  TOO_MANY_ATTEMPTS,
  INCORRECT_CODE,
  TOO_MANY_WRONG_CODES,
  CODE_NOT_VALID,
  TOO_MANY_OTP_REQUESTS,
  isOtpRequestLimited,
  clearFailedLogins,
  getClientIp,
  isAccountBlocked,
  isLoginBlocked,
  recordFailedLogin,
} from "@/lib/otpGuard";

// Counts a wrong one-time code. When the account has used up its attempts the
// code is cancelled, so a new one has to be requested.
async function recordWrongOtp(
  scope: string,
  email: string,
  ip: string,
  cancelCode: () => Promise<unknown>,
) {
  if (!(await recordFailedLogin(scope, email, ip))) return false;
  try {
    await cancelCode();
  } catch {
    console.error(`[auth] could not cancel the ${scope} code`);
  }
  await clearFailedLogins(scope, email);
  return true;
}

/**
 * The message for a refused code. `hadActiveCode` is false when there was
 * nothing to guess against (expired, used, cancelled, or no such account).
 */
function refusedCodeMessage(hadActiveCode: boolean, cancelled: boolean) {
  if (!hadActiveCode) return CODE_NOT_VALID;
  return cancelled ? TOO_MANY_WRONG_CODES : INCORRECT_CODE;
}

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        patientId: { label: "PatientId", type: "patientId" },
        otp: { label: "Otp", type: "otp" },
        role: { label: "Role", type: "role" },
      },
      async authorize(credentials, req) {
        if (!credentials?.role)
          throw new Error("Password and role are required");

        if (credentials.role === TokenRoles.PATIENT) {
          if (!credentials.patientId) {
            throw new Error("Patient Id is required");
          }
          if (!credentials.otp) {
            throw new Error("OTP is required");
          }
        } else if (
          credentials.role === TokenRoles.REFERRING_DENTIST ||
          credentials.role === TokenRoles.DENTALLY_PRACTITIONER
        ) {
          if (!credentials?.otp) {
            throw new Error("Otp is required for dentist login");
          }
          if (!credentials?.email) {
            throw new Error("Email is required for dentist login");
          }
        } else if (credentials.role === TokenRoles.ADMIN) {
          if (!credentials?.email) {
            throw new Error("Email is required");
          }
          if (!credentials?.password) {
            throw new Error("Password and role are required");
          }
        }

        const { email, password, role } = credentials;
        let user = null;

        if (role === TokenRoles.ADMIN) {
          const ip = getClientIp(req?.headers);
          // Wrong passwords are counted per email and address together, so
          // a stranger guessing at an admin's email is held back without
          // locking the real admin out.
          const attemptKey = `${email}|${ip}`;
          if (
            (await isLoginBlocked(ip)) ||
            (await isAccountBlocked("admin", attemptKey))
          ) {
            throw new Error(TOO_MANY_ATTEMPTS);
          }

          user = await prisma.admin.findUnique({ where: { email } });
          if (!user) {
            const pendingAdmin = await prisma.pendingAdmin.findUnique({
              where: { email },
            });
            if (!pendingAdmin) {
              await recordFailedLogin("admin", attemptKey, ip);
              throw new Error("No account found");
            }

            const isValid = await verifyPassword(
              password,
              pendingAdmin.password,
            );
            if (!isValid) {
              await recordFailedLogin("admin", attemptKey, ip);
              throw new Error("Invalid credentials");
            }

            throw new Error("PENDING_ADMIN");
          }

          const isValid = await verifyPassword(password, user.password);
          if (!isValid) {
            await recordFailedLogin("admin", attemptKey, ip);
            throw new Error("Invalid credentials");
          }

          await clearFailedLogins("admin", attemptKey);

          // Second step: the password alone does not start a session. A
          // one-time code goes to the admin's own address and is entered on
          // the code screen, which signs in through the "otp" provider.
          if (await isOtpRequestLimited("admin", user.email, ip)) {
            throw new Error(TOO_MANY_OTP_REQUESTS);
          }
          const code = generateOtp();
          await prisma.admin.update({
            where: { id: user.id },
            data: {
              otp: code,
              otpInvalidationTime: new Date(Date.now() + 15 * 60 * 1000),
            },
          });
          await clearFailedLogins("admin-otp", user.email);
          await sendEmail({
            to: user.email,
            subject: "Your Aspire OTP code",
            html: otpEmailHtml(code, user.fullName),
          });

          throw new Error("ADMIN_OTP_REQUIRED");
        }

        throw new Error("Invalid credentials");
      },
    }),
    CredentialsProvider({
      id: "otp",
      name: "OTP",
      credentials: {
        email: { label: "Email", type: "email" },
        otp: { label: "OTP", type: "text" },
        role: { label: "Role", type: "text" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials, req) {
        if (!credentials) {
          throw new Error("Missing credentials");
        }

        const { email, role, otp } = credentials;

        if (!email) {
          throw new Error("Email is required");
        }

        if (!role) {
          throw new Error("Role is required");
        }

        if (!otp) {
          throw new Error("OTP is required");
        }

        const ip = getClientIp(req?.headers);
        if (await isLoginBlocked(ip)) {
          throw new Error(TOO_MANY_ATTEMPTS);
        }

        if (role === TokenRoles.ADMIN) {

          let pendingAdmin;
          const existingAdmin = await prisma.admin.findUnique({
            where: { email },
          });

          // Second step of an admin login: the code sent after a correct
          // password.
          if (existingAdmin) {
            const adminId = existingAdmin.id;
            if (
              !existingAdmin.otp ||
              existingAdmin.otp !== otp ||
              !existingAdmin.otpInvalidationTime ||
              existingAdmin.otpInvalidationTime < new Date()
            ) {
              const hadActiveCode =
                !!existingAdmin.otp &&
                !!existingAdmin.otpInvalidationTime &&
                existingAdmin.otpInvalidationTime >= new Date();
              const cancelled = await recordWrongOtp("admin-otp", email, ip, () =>
                prisma.admin.update({
                  where: { id: adminId },
                  data: { otp: null, otpInvalidationTime: null },
                }),
              );
              throw new Error(refusedCodeMessage(hadActiveCode, cancelled));
            }

            // A code works once: clearing it only succeeds for the first
            // login that presents it.
            const used = await prisma.admin.updateMany({
              where: { id: adminId, otp },
              data: { otp: null, otpInvalidationTime: null },
            });
            if (used.count !== 1) {
              throw new Error(CODE_NOT_VALID);
            }
            await clearFailedLogins("admin-otp", email);

            return {
              id: String(existingAdmin.id),
              email: existingAdmin.email,
              role: TokenRoles.ADMIN,
              name: existingAdmin.fullName,
              image: existingAdmin.fileUrl,
            };
          }

          if (!existingAdmin) {
             pendingAdmin = await prisma.pendingAdmin.findUnique({
              where: { email },
            });
          }

          if (!pendingAdmin) {
            await recordFailedLogin("pending-admin", email, ip);
            throw new Error(CODE_NOT_VALID);
          }

          if (!pendingAdmin.otp || pendingAdmin.otp !== otp) {
            const pendingAdminId = pendingAdmin.id;
            const hadActiveCode =
              !!pendingAdmin.otp &&
              !!pendingAdmin.otpInvalidationTime &&
              pendingAdmin.otpInvalidationTime >= new Date();
            const cancelled = await recordWrongOtp("pending-admin", email, ip, () =>
              prisma.pendingAdmin.update({
                where: { id: pendingAdminId },
                data: { otp: null, otpInvalidationTime: null },
              }),
            );
            throw new Error(refusedCodeMessage(hadActiveCode, cancelled));
          }

          if (
            !pendingAdmin.otpInvalidationTime ||
            pendingAdmin.otpInvalidationTime < new Date()
          ) {
            throw new Error("OTP has expired. Please register again.");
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

          return {
            id: String(newAdmin.id),
            email: newAdmin.email,
            role: TokenRoles.ADMIN,
            name: newAdmin.fullName,
            image: null,
            isPendingAdmin: true,
          };
        } else if (role === TokenRoles.PATIENT) {
          let patient = null;

          try {
            patient = await prisma.patient.findFirst({
              where: { email, otp },
            });
          } catch {
            console.error("[auth] patient lookup failed");
            throw new Error(`Error in getting patient`);
          }
          if (!patient) {
            // Unknown email or wrong code: both count as a failed attempt.
            const activeCodes = await prisma.patient.count({
              where: {
                email,
                otp: { not: null },
                otpInvalidationTime: { gte: new Date() },
              },
            });
            const cancelled = await recordWrongOtp("patient", email, ip, () =>
              prisma.patient.updateMany({
                where: { email },
                data: { otp: null, otpInvalidationTime: null },
              }),
            );
            throw new Error(refusedCodeMessage(activeCodes > 0, cancelled));
          }

          if (
            !patient.otpInvalidationTime ||
            patient.otpInvalidationTime < new Date()
          ) {
            throw new Error(CODE_NOT_VALID);
          }

          // A code works once: clearing it only succeeds for the first login
          // that presents it.
          const used = await prisma.patient.updateMany({
            where: { id: patient.id, otp },
            data: { otp: null, otpInvalidationTime: null },
          });
          if (used.count !== 1) {
            throw new Error(CODE_NOT_VALID);
          }
          await clearFailedLogins("patient", email);

          return {
            id: String(patient.dentallyId),
            email: patient.email,
            role: TokenRoles.PATIENT,
            name: patient.name,
            image: null,
          };
        }
        if (role !== TokenRoles.ADMIN && role !== TokenRoles.PATIENT) {
          let dentist = null;

          try {
            dentist = await prisma.dentist.findUnique({ where: { email } });
          } catch {
            console.error("[auth] dentist lookup failed");
            throw new Error("Error in getting dentist");
          }
          if (!dentist) {
            await recordFailedLogin("dentist", email, ip);
            throw new Error(CODE_NOT_VALID);
          }

          const dentistId = dentist.id;
          if (
            !dentist.otp ||
            dentist.otp !== otp ||
            !dentist.otpInvalidationTime ||
            dentist.otpInvalidationTime < new Date()
          ) {
            const hadActiveCode =
              !!dentist.otp &&
              !!dentist.otpInvalidationTime &&
              dentist.otpInvalidationTime >= new Date();
            const cancelled = await recordWrongOtp("dentist", email, ip, () =>
              prisma.dentist.update({
                where: { id: dentistId },
                data: { otp: null, otpInvalidationTime: null },
              }),
            );
            throw new Error(refusedCodeMessage(hadActiveCode, cancelled));
          }

          // A code works once: clearing it only succeeds for the first login
          // that presents it.
          const used = await prisma.dentist.updateMany({
            where: { id: dentistId, otp },
            data: { otp: null, otpInvalidationTime: null },
          });
          if (used.count !== 1) {
            throw new Error(CODE_NOT_VALID);
          }
          await clearFailedLogins("dentist", email);

          const fullName = `${dentist.firstName} ${dentist.lastName}`.trim();
          return {
            id: String(
              dentist.role === DentistRole.DENTALLY_PRACTITIONER &&
                dentist.dentallyId
                ? dentist.dentallyId
                : dentist.id,
            ),
            email: dentist.email,
            role: dentist.role,
            name: fullName,
            image: null,
          };
        }

        throw new Error("Unsupported role");
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.role = user.role;
        token.name = user.name;
        token.picture = user.image;
        token.isPendingAdmin = user.isPendingAdmin;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
        session.user.role = token.role as string;
        session.user.name = token.name as string;
        session.user.image = token.picture as string;
        session.user.isPendingAdmin = token.isPendingAdmin as boolean;
      }
      return session;
    },
  },
};

// Options for the panel a request belongs to. Off the panel hosts this is the
// default single-cookie setup.
export function getAuthOptions(panel: Panel | null): AuthOptions {
  if (!panel || panel === "book") return { ...authOptions };

  const origin = getPanelOrigin(panel);
  const cookie = getSessionCookieConfig(panel);

  return {
    ...authOptions,
    callbacks: {
      ...authOptions.callbacks,
      // Keeps sign-in and sign-out on the same host, even if NEXTAUTH_URL is
      // set (NextAuth would otherwise prefer it over the request host).
      redirect({ url }) {
        if (url.startsWith("/")) return `${origin}${url}`;
        return url === origin || url.startsWith(`${origin}/`) ? url : origin;
      },
    },
    ...(cookie
      ? {
          useSecureCookies: cookie.secure,
          cookies: {
            sessionToken: {
              name: cookie.name,
              options: {
                httpOnly: true,
                sameSite: "lax" as const,
                path: "/",
                secure: cookie.secure,
                domain: cookie.domain,
              },
            },
          },
        }
      : {}),
  };
}

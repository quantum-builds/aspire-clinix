import CredentialsProvider from "next-auth/providers/credentials";
import { AuthOptions } from "next-auth";
import prisma from "@/lib/db";
import { verifyPassword } from "@/utils/passwordUtils";
import { TokenRoles } from "@/constants/UserRoles";
import { DentistRole } from "@prisma/client";
import { getSessionCookieConfig } from "@/lib/authToken";
import { getPanelOrigin, type Panel } from "@/lib/panels";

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
      async authorize(credentials) {
        console.log(
          "[AUTH DEBUG] Authorization started with role:",
          credentials?.role,
        );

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
          console.log("[ADMIN LOGIN DEBUG] Finding admin with email:", email);
          user = await prisma.admin.findUnique({ where: { email } });
          if (!user) {
            console.log(
              "[ADMIN LOGIN DEBUG] No admin found, checking pendingAdmin table for:",
              email,
            );
            const pendingAdmin = await prisma.pendingAdmin.findUnique({
              where: { email },
            });
            if (!pendingAdmin) {
              console.error(
                "[ADMIN LOGIN DEBUG] No pendingAdmin account found with email:",
                email,
              );
              throw new Error("No account found");
            }

            console.log(
              "[ADMIN LOGIN DEBUG] PendingAdmin found, verifying password",
            );
            const isValid = await verifyPassword(
              password,
              pendingAdmin.password,
            );
            if (!isValid) {
              console.error(
                "[ADMIN LOGIN DEBUG] PendingAdmin password verification failed",
              );
              throw new Error("Invalid credentials");
            }

            throw new Error("PENDING_ADMIN");
          }

          console.log("[ADMIN LOGIN DEBUG] Admin found, verifying password");
          const isValid = await verifyPassword(password, user.password);
          if (!isValid) {
            console.error("[ADMIN LOGIN DEBUG] Password verification failed");
            throw new Error("Invalid credentials");
          }

          return {
            id: String(user.id),
            email: user.email,
            role: TokenRoles.ADMIN,
            name: user.fullName,
            image: user.fileUrl,
          };
        }

        console.error(
          "[AUTH ERROR] Unhandled authorization scenario - all role checks failed. Role was:",
          role,
        );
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

      async authorize(credentials) {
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

        if (role === TokenRoles.ADMIN) {

          let pendingAdmin;
          const existingAdmin = await prisma.admin.findUnique({
            where: { email },
          });
          if (!existingAdmin) {
             pendingAdmin = await prisma.pendingAdmin.findUnique({
              where: { email },
            });
          }

          if (!pendingAdmin) {
            throw new Error("No pending registration found for this email.");
          }

          if (pendingAdmin.otp !== otp) {
            throw new Error("Invalid OTP.");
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

          return {
            id: String(newAdmin.id),
            email: newAdmin.email,
            role: TokenRoles.ADMIN,
            name: newAdmin.fullName,
            image: null,
            isPendingAdmin: true,
          };
        } else if (role === TokenRoles.PATIENT) {
          const { email, otp } = credentials;
          console.log("[PATIENT LOGIN DEBUG] Credentials received:", {
            email,
            otp,
            role,
          });

          let patient = null;

          try {
            console.log(
              "[PATIENT LOGIN DEBUG] Finding patient with email:",
              email,
            );
            patient = await prisma.patient.findFirst({
              where: { email, otp },
            });
            console.log("[PATIENT LOGIN DEBUG] Patient found:", {
              id: patient?.id,
              name: patient?.name,
              email: patient?.email,
              otpStored: patient?.otp,
              otpInvalidationTime: patient?.otpInvalidationTime,
            });
          } catch (error) {
            console.error(
              "[PATIENT LOGIN DEBUG] Error in getting patient:",
              error,
            );
            throw new Error(`Error in getting patient`);
          }
          if (!patient) {
            console.error(
              "[PATIENT LOGIN DEBUG] No patient account found with email:",
              email,
            );
            throw new Error("No account found");
          }

          // Validate OTP
          console.log("[PATIENT LOGIN DEBUG] Validating OTP:", {
            providedOtp: otp,
            storedOtp: patient.otp,
            otpMatch: patient.otp === otp,
            otpInvalidationTime: patient.otpInvalidationTime,
            currentTime: new Date(),
            isExpired: patient.otpInvalidationTime
              ? patient.otpInvalidationTime < new Date()
              : "no time",
          });

          if (
            patient.otp !== otp ||
            !patient.otpInvalidationTime ||
            patient.otpInvalidationTime < new Date()
          ) {
            console.error("[PATIENT LOGIN DEBUG] OTP validation failed");
            throw new Error("Invalid Otp");
          }

          console.log("[PATIENT LOGIN DEBUG] Patient login successful for:", {
            dentallyId: patient.dentallyId,
            email: patient.email,
            name: patient.name,
          });

          return {
            id: String(patient.dentallyId),
            email: patient.email,
            role: TokenRoles.PATIENT,
            name: patient.name,
            image: null,
          };
        }
        if (role !== TokenRoles.ADMIN && role !== TokenRoles.PATIENT) {
          const { email, otp } = credentials;
          console.log("[DENTIST LOGIN DEBUG] Credentials received:", {
            email,
            otp,
            role,
          });

          let dentist = null;

          try {
            console.log(
              "[DENTIST LOGIN DEBUG] Finding dentist with email:",
              email,
            );
            dentist = await prisma.dentist.findUnique({ where: { email } });
            console.log("[DENTIST LOGIN DEBUG] Dentist found:", {
              id: dentist?.id,
              role: dentist?.role,
              email: dentist?.email,
            });
          } catch (error) {
            console.error(
              "[DENTIST LOGIN DEBUG] Error in getting dentist with email:",
              email,
              error,
            );
            throw new Error(`Error in getting dentist with email ${email}`);
          }
          if (!dentist) {
            console.error(
              "[DENTIST LOGIN DEBUG] No dentist account found with email:",
              email,
            );
            throw new Error("No account found");
          }

          console.log("[DENTIST LOGIN DEBUG] Validating OTP:", {
            providedOtp: otp,
            storedOtp: dentist.otp,
            otpInvalidationTime: dentist.otpInvalidationTime,
          });
          if (
            dentist.otp !== otp ||
            !dentist.otpInvalidationTime ||
            dentist.otpInvalidationTime < new Date()
          ) {
            console.error("[DENTIST LOGIN DEBUG] OTP validation failed");
            throw new Error("Invalid Otp");
          }

          const fullName = `${dentist.firstName} ${dentist.lastName}`.trim();
          console.log(
            "[DENTIST LOGIN DEBUG] Dentist login successful for:",
            fullName,
          );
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
      console.log("[AUTH JWT CALLBACK] JWT callback triggered");
      if (user) {
        console.log("[AUTH JWT CALLBACK] Adding user to token:", {
          userId: user.id,
          email: user.email,
          role: user.role,
          isPendingAdmin: user.isPendingAdmin,
        });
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
      console.log(
        "[AUTH SESSION CALLBACK] Session callback triggered with role:",
        token.role,
      );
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

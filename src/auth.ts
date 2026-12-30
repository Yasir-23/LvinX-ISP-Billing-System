import { OrganizationStatus, Role } from "@prisma/client";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { verifyCredentials } from "@/lib/auth-helpers";
import { verifyImpersonationToken } from "@/lib/impersonation";
import { prisma } from "@/lib/prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 hours
  },
  jwt: {
    maxAge: 24 * 60 * 60, // 24 hours
  },
  providers: [
    Credentials({
      id: "credentials",
      name: "Credentials",
      credentials: {
        identifier: { label: "Email or Phone", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const identifier =
          typeof credentials?.identifier === "string"
            ? credentials.identifier
            : "";
        const password =
          typeof credentials?.password === "string"
            ? credentials.password
            : "";

        return verifyCredentials(identifier, password);
      },
    }),
    Credentials({
      id: "impersonation",
      name: "Impersonation",
      credentials: {
        token: { label: "Impersonation Token", type: "text" },
      },
      async authorize(credentials) {
        const rawToken =
          typeof credentials?.token === "string" ? credentials.token : "";
        const payload = verifyImpersonationToken(rawToken);
        if (!payload) {
          return null;
        }

        const superAdmin = await prisma.user.findUnique({
          where: { id: payload.superAdminId },
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
          },
        });

        if (
          !superAdmin ||
          !superAdmin.isActive ||
          superAdmin.role !== Role.SUPER_ADMIN
        ) {
          return null;
        }

        if (payload.type === "STOP_IMPERSONATION") {
          return {
            id: superAdmin.id,
            name: superAdmin.fullName,
            email: superAdmin.email,
            phone: superAdmin.phone,
            role: superAdmin.role,
            organizationId: null,
            organizationName: null,
            impersonatedBy: null,
          };
        }

        const targetUser = await prisma.user.findFirst({
          where: {
            id: payload.targetUserId,
            organizationId: payload.originOrganizationId,
            role: { in: [Role.ADMIN, Role.CASHIER] },
            isActive: true,
          },
          include: {
            organization: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        });

        if (
          !targetUser ||
          !targetUser.organizationId ||
          targetUser.organization?.status !== OrganizationStatus.ACTIVE
        ) {
          return null;
        }

        return {
          id: targetUser.id,
          name: targetUser.fullName,
          email: targetUser.email,
          phone: targetUser.phone,
          role: targetUser.role,
          organizationId: targetUser.organizationId,
          organizationName: targetUser.organization.name,
          impersonatedBy: {
            id: superAdmin.id,
            name: superAdmin.fullName,
            email: superAdmin.email,
            originOrganizationId: targetUser.organizationId,
          },
        };
      },
    }),
  ],
});

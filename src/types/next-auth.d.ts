import type { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

export interface ImpersonatorInfo {
  id: string;
  name: string;
  email: string | null;
  originOrganizationId?: string | null;
}

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      role: Role;
      organizationId: string | null;
      organizationName: string | null;
      impersonatedBy?: ImpersonatorInfo | null;
    } & Omit<DefaultSession["user"], "id" | "name" | "email">;
  }

  interface User {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    role: Role;
    organizationId: string | null;
    organizationName: string | null;
    impersonatedBy?: ImpersonatorInfo | null;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    phone?: string | null;
    role?: Role;
    organizationId?: string | null;
    organizationName?: string | null;
    impersonatedBy?: ImpersonatorInfo | null;
  }
}

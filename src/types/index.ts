import type { Role } from "@prisma/client";

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };

export interface AreaItem {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  subscribersCount: number;
  createdAt: string;
}

export interface PackageItem {
  id: string;
  name: string;
  speedLabel: string;
  monthlyPrice: number;
  isActive: boolean;
  subscribersCount: number;
  createdAt: string;
}

export interface StaffItem {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface CompanySettingData {
  id: string;
  ispName: string;
  phone: string | null;
  address: string | null;
  currencySymbol: string;
  receiptFooter: string | null;
}

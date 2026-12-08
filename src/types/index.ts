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

export interface SubscriberListItem {
  id: string;
  fullName: string;
  phone: string;
  cnicOrNationalId: string | null;
  address: string | null;
  areaId: string;
  areaName: string;
  packageId: string;
  packageName: string;
  packageSpeedLabel: string;
  packageMonthlyPrice: number;
  customPrice: number | null;
  effectiveMonthlyPrice: number;
  pppoeUsername: string | null;
  macAddress: string | null;
  onuSerial: string | null;
  staticIp: string | null;
  status: "ACTIVE" | "SUSPENDED" | "DISCONNECTED";
  connectionDate: string;
  notes: string | null;
  outstandingBalance: number;
  createdAt: string;
}

export interface SubscriberBillHistoryItem {
  id: string;
  billNumber: string;
  billType: "MONTHLY" | "AD_HOC";
  billingMonth: string | null;
  description: string;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  status: "UNPAID" | "PARTIAL" | "PAID" | "VOID";
  dueDate: string;
  createdAt: string;
}

export interface SubscriberPaymentHistoryItem {
  id: string;
  receiptNumber: string;
  billNumber: string;
  amount: number;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "MOBILE_WALLET" | "CHEQUE";
  referenceNumber: string | null;
  collectedByName: string;
  isVoided: boolean;
  paidAt: string;
}

export interface SubscriberProfileData {
  subscriber: SubscriberListItem;
  currencySymbol: string;
  financialSummary: {
    totalBilled: number;
    totalPaid: number;
    outstandingBalance: number;
  };
  bills: SubscriberBillHistoryItem[];
  payments: SubscriberPaymentHistoryItem[];
}

export interface SelectOptionItem {
  id: string;
  name: string;
  subtitle?: string;
  isActive: boolean;
}

export interface BillListItem {
  id: string;
  billNumber: string;
  subscriberId: string;
  subscriberName: string;
  subscriberPhone: string;
  subscriberPppoe: string | null;
  areaId: string;
  areaName: string;
  billType: "MONTHLY" | "AD_HOC";
  billingMonth: string | null;
  description: string;
  baseAmount: number;
  extraCharges: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  previousBalance: number;
  status: "UNPAID" | "PARTIAL" | "PAID" | "VOID";
  dueDate: string;
  voidReason: string | null;
  voidedAt: string | null;
  createdByName: string;
  createdAt: string;
}

export interface BulkGenerateBillsResult {
  billingMonth: string;
  createdCount: number;
  skippedCount: number;
}

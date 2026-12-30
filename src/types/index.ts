import type { OrganizationStatus, Role } from "@prisma/client";

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };

export interface OrganizationListItem {
  id: string;
  name: string;
  slug: string;
  status: OrganizationStatus;
  currencySymbol: string;
  adminCount: number;
  cashierCount: number;
  subscriberCount: number;
  totalBilled: number;
  totalCollected: number;
  createdAt: string;
}

export interface CurrencyRevenueTotal {
  currencySymbol: string;
  amount: number;
}

export interface PlatformOverviewData {
  kpis: {
    totalOrganizations: number;
    activeOrganizations: number;
    totalSubscribers: number;
    totalRevenueCollected: number;
    revenueByCurrency: CurrencyRevenueTotal[];
  };
  organizations: OrganizationListItem[];
}

export interface OrganizationUserItem {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface OrganizationDetailData {
  organization: {
    id: string;
    name: string;
    slug: string;
    status: OrganizationStatus;
    createdAt: string;
    updatedAt: string;
  };
  setting: CompanySettingData | null;
  summary: {
    totalSubscribers: number;
    activeSubscribers: number;
    unpaidBillsCount: number;
    unpaidAmount: number;
    totalCollected: number;
    currencySymbol: string;
  };
  users: OrganizationUserItem[];
}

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

export interface PaymentListItem {
  id: string;
  receiptNumber: string;
  billId: string;
  billNumber: string;
  billStatus: "UNPAID" | "PARTIAL" | "PAID" | "VOID";
  billingMonth: string | null;
  billDescription: string;
  subscriberId: string;
  subscriberName: string;
  subscriberPhone: string;
  subscriberPppoe: string | null;
  areaName: string;
  amount: number;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "MOBILE_WALLET" | "CHEQUE";
  referenceNumber: string | null;
  notes: string | null;
  collectedById: string;
  collectedByName: string;
  isVoided: boolean;
  voidReason: string | null;
  voidedAt: string | null;
  paidAt: string;
}

export interface PayableBillOption {
  id: string;
  billNumber: string;
  subscriberId: string;
  subscriberName: string;
  subscriberPhone: string;
  subscriberPppoe: string | null;
  billingMonth: string | null;
  description: string;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  status: "UNPAID" | "PARTIAL";
}

export interface PaymentReceiptData {
  company: {
    ispName: string;
    phone: string | null;
    address: string | null;
    currencySymbol: string;
    receiptFooter: string | null;
  };
  payment: {
    id: string;
    receiptNumber: string;
    amount: number;
    paymentMethod: "CASH" | "BANK_TRANSFER" | "MOBILE_WALLET" | "CHEQUE";
    referenceNumber: string | null;
    notes: string | null;
    paidAt: string;
    collectedByName: string;
    isVoided: boolean;
    voidReason: string | null;
    voidedAt: string | null;
  };
  subscriber: {
    id: string;
    fullName: string;
    phone: string;
    pppoeUsername: string | null;
    areaName: string;
    packageName: string;
    packageSpeedLabel: string;
  };
  bill: {
    id: string;
    billNumber: string;
    billType: "MONTHLY" | "AD_HOC";
    billingMonth: string | null;
    description: string;
    baseAmount: number;
    extraCharges: number;
    discount: number;
    totalAmount: number;
    paidAmount: number;
    remainingBalance: number;
    status: "UNPAID" | "PARTIAL" | "PAID" | "VOID";
  };
}

export interface CollectionPaymentItem {
  id: string;
  receiptNumber: string;
  paidAt: string;
  billNumber: string;
  subscriberId: string;
  subscriberName: string;
  subscriberPhone: string;
  areaName: string;
  amount: number;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "MOBILE_WALLET" | "CHEQUE";
  referenceNumber: string | null;
  collectedById: string;
  collectedByName: string;
}

export interface CollectionMethodBreakdown {
  method: "CASH" | "BANK_TRANSFER" | "MOBILE_WALLET" | "CHEQUE";
  count: number;
  totalAmount: number;
}

export interface CollectionCollectorBreakdown {
  collectorId: string;
  collectorName: string;
  isActive: boolean;
  cashAmount: number;
  nonCashAmount: number;
  totalAmount: number;
  count: number;
}

export interface CollectionReportResult {
  startDate: string;
  endDate: string;
  totalCollected: number;
  paymentCount: number;
  methodBreakdown: CollectionMethodBreakdown[];
  collectorBreakdown: CollectionCollectorBreakdown[];
  items: CollectionPaymentItem[];
  currencySymbol: string;
}

export interface DefaulterItem {
  subscriberId: string;
  fullName: string;
  phone: string;
  pppoeUsername: string | null;
  areaId: string;
  areaName: string;
  packageName: string;
  unpaidBillsCount: number;
  totalPending: number;
  oldestDueDate: string;
}

export interface DefaultersReportResult {
  totalPendingSum: number;
  defaultersCount: number;
  items: DefaulterItem[];
  currencySymbol: string;
}

export interface MonthlyAreaBreakdownItem {
  areaId: string;
  areaName: string;
  isActive: boolean;
  billsCount: number;
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  collectionRatePercent: number;
}

export interface MonthlyBillingSummaryResult {
  billingMonth: string;
  billsCount: number;
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  collectionRatePercent: number;
  areaBreakdown: MonthlyAreaBreakdownItem[];
  currencySymbol: string;
}

export interface ReportFilterOptions {
  currencySymbol: string;
  areas: SelectOptionItem[];
  collectors: SelectOptionItem[];
  availableMonths: string[];
}

export interface AuditLogItem {
  id: string;
  createdAt: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  actorIsActive: boolean;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
}

// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditLogsManager } from "@/components/audit-logs/AuditLogsManager";
import { ReportsManager } from "@/components/reports/ReportsManager";
import type {
  AuditLogItem,
  CollectionReportResult,
  DefaultersReportResult,
  MonthlyBillingSummaryResult,
  ReportFilterOptions,
  SelectOptionItem,
} from "@/types";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: vi.fn(),
  }),
  usePathname: () => "/reports",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const FILTER_OPTIONS: ReportFilterOptions = {
  currencySymbol: "PKR",
  areas: [
    { id: "cmxarea001vwvj4ieix001", name: "Main Market", isActive: true },
    { id: "cmxarea_inactive_01", name: "Old Zone", isActive: false },
  ],
  collectors: [
    { id: "cmxuser001vwvj4ieix001", name: "System Admin", isActive: true },
    { id: "cmxuser002vwvj4ieix002", name: "Ejaz Ahmed", isActive: true },
    {
      id: "cmxuser_inactive_01",
      name: "Former Staff",
      isActive: false,
    },
  ],
  availableMonths: ["2026-12", "2026-11"],
};

const COLLECTION_REPORT: CollectionReportResult = {
  startDate: "2026-12-08",
  endDate: "2026-12-08",
  totalCollected: 3000,
  paymentCount: 1,
  methodBreakdown: [{ method: "CASH", count: 1, totalAmount: 3000 }],
  collectorBreakdown: [
    {
      collectorId: "cmxuser002vwvj4ieix002",
      collectorName: "Ejaz Ahmed",
      isActive: true,
      cashAmount: 3000,
      nonCashAmount: 0,
      totalAmount: 3000,
      count: 1,
    },
  ],
  items: [
    {
      id: "pay_001",
      receiptNumber: "RCP-202612-0001",
      paidAt: "2026-12-08T10:30:00.000Z",
      billNumber: "INV-202612-0001",
      subscriberId: "cmxsub001",
      subscriberName: "Ali Khan",
      subscriberPhone: "0300-1112233",
      areaName: "Main Market",
      amount: 3000,
      paymentMethod: "CASH",
      referenceNumber: null,
      collectedById: "cmxuser002vwvj4ieix002",
      collectedByName: "Ejaz Ahmed",
    },
  ],
  currencySymbol: "PKR",
};

const DEFAULTERS_REPORT: DefaultersReportResult = {
  totalPendingSum: 4500,
  defaultersCount: 1,
  items: [
    {
      subscriberId: "cmxsub002",
      fullName: "Bilal Raza",
      phone: "0301-2223344",
      pppoeUsername: "bilal.net",
      areaId: "cmxarea001vwvj4ieix001",
      areaName: "Main Market",
      packageName: "25 Mbps Fiber",
      unpaidBillsCount: 2,
      totalPending: 4500,
      oldestDueDate: "2026-11-10T12:00:00.000Z",
    },
  ],
  currencySymbol: "PKR",
};

const MONTHLY_SUMMARY: MonthlyBillingSummaryResult = {
  billingMonth: "2026-12",
  billsCount: 10,
  totalBilled: 20000,
  totalCollected: 15000,
  totalPending: 5000,
  collectionRatePercent: 75,
  areaBreakdown: [
    {
      areaId: "cmxarea001vwvj4ieix001",
      areaName: "Main Market",
      isActive: true,
      billsCount: 10,
      totalBilled: 20000,
      totalCollected: 15000,
      totalPending: 5000,
      collectionRatePercent: 75,
    },
  ],
  currencySymbol: "PKR",
};

const AUDIT_ACTORS: SelectOptionItem[] = FILTER_OPTIONS.collectors;

const SAMPLE_LOGS: AuditLogItem[] = [
  {
    id: "log_001",
    createdAt: "2026-12-08T12:00:00.000Z",
    actorId: "cmxuser002vwvj4ieix002",
    actorName: "Ejaz Ahmed",
    actorRole: "CASHIER",
    actorIsActive: true,
    action: "PAYMENT_RECORDED",
    entityType: "Payment",
    entityId: "pay_001",
    metadata: {
      receiptNumber: "RCP-202612-0001",
      amount: 3000,
    },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("Phase 9 Reports & Audit Logs UI", () => {
  it("renders ReportsManager tabs, human-readable filter labels (no raw IDs), inactive options, and Export CSV links", () => {
    render(
      <ReportsManager
        activeTab="collections"
        userRole="ADMIN"
        userId="cmxuser001vwvj4ieix001"
        filterOptions={FILTER_OPTIONS}
        collectionReport={COLLECTION_REPORT}
        defaultersReport={DEFAULTERS_REPORT}
        monthlySummary={MONTHLY_SUMMARY}
        initialFilters={{
          startDate: "2026-12-08",
          endDate: "2026-12-08",
          collectedById: "ALL",
          method: "ALL",
          areaId: "ALL",
          minBalance: "",
          billingMonth: "2026-12",
        }}
      />
    );

    const collectorTrigger = screen.getByRole("combobox", {
      name: "Collector",
    });
    const methodTrigger = screen.getByRole("combobox", { name: "Method" });

    expect(collectorTrigger).toHaveTextContent("All Collectors");
    expect(methodTrigger).toHaveTextContent("All Methods");
    expect(document.body.textContent).not.toContain("cmxuser001vwvj4ieix001");
    expect(document.body.textContent).not.toContain("cmxarea001vwvj4ieix001");

    // Inactive collector shows in Collector dropdown
    fireEvent.click(collectorTrigger);
    expect(
      screen.getByRole("option", { name: "Former Staff (Inactive)" })
    ).toBeInTheDocument();

    const collectionsCsvLink = screen.getByRole("link", {
      name: /export csv/i,
    });
    expect(collectionsCsvLink).toHaveAttribute(
      "href",
      "/api/reports/export?type=collections&startDate=2026-12-08&endDate=2026-12-08"
    );

    // Switch to Defaulters tab
    fireEvent.click(
      screen.getByRole("tab", { name: /defaulters \/ pending/i })
    );
    const areaTrigger = screen.getByRole("combobox", { name: "Area" });
    expect(areaTrigger).toHaveTextContent("All Areas");
    fireEvent.click(areaTrigger);
    expect(
      screen.getByRole("option", { name: "Old Zone (Inactive)" })
    ).toBeInTheDocument();
    expect(screen.getByText("Bilal Raza")).toBeInTheDocument();

    // Switch to Monthly Summary tab
    fireEvent.click(screen.getByRole("tab", { name: /monthly summary/i }));
    const monthTrigger = screen.getByRole("combobox", {
      name: "Billing Month",
    });
    expect(monthTrigger).toHaveTextContent("Dec 2026");
    expect(screen.getAllByText("75.0%")).toHaveLength(2);
  });

  it("renders AuditLogsManager with clear labels, zero raw actor IDs, pagination 25|50|100, and JSON View Details modal", () => {
    render(
      <AuditLogsManager
        items={SAMPLE_LOGS}
        totalCount={1}
        page={1}
        pageSize={25}
        totalPages={1}
        actors={AUDIT_ACTORS}
        availableActions={["PAYMENT_RECORDED", "BILL_VOIDED"]}
        availableEntityTypes={["Payment", "Bill"]}
        initialFilters={{
          search: "",
          actorId: "ALL",
          action: "ALL",
          entityType: "ALL",
        }}
      />
    );

    const actorTrigger = screen.getByRole("combobox", {
      name: "Actor / Staff",
    });
    const actionTrigger = screen.getByRole("combobox", { name: "Action" });
    const entityTrigger = screen.getByRole("combobox", {
      name: "Entity Type",
    });
    const pageSizeTrigger = screen.getByRole("combobox", {
      name: "Rows per page",
    });

    expect(actorTrigger).toHaveTextContent("All Staff");
    expect(actionTrigger).toHaveTextContent("All Actions");
    expect(entityTrigger).toHaveTextContent("All Entities");
    expect(pageSizeTrigger).toHaveTextContent("25");

    expect(document.body.textContent).not.toContain("cmxuser002vwvj4ieix002");

    // Inactive staff shows in Actor / Staff filter
    fireEvent.click(actorTrigger);
    expect(
      screen.getByRole("option", { name: "Former Staff (Inactive)" })
    ).toBeInTheDocument();

    // Rows per page 25 | 50 | 100
    fireEvent.click(pageSizeTrigger);
    expect(screen.getByRole("option", { name: "50" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "100" })).toBeInTheDocument();

    // View Details opens JSON metadata dialog
    fireEvent.click(screen.getByRole("button", { name: /view details/i }));
    expect(screen.getByText(/RCP-202612-0001/)).toBeInTheDocument();
  });
});

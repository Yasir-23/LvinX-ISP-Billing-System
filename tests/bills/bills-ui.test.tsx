// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BillsManager } from "@/components/bills/BillsManager";
import { BulkGenerateBillsDialog } from "@/components/bills/BulkGenerateBillsDialog";
import { CreateAdHocBillDialog } from "@/components/bills/CreateAdHocBillDialog";
import type { BillListItem, SelectOptionItem } from "@/types";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
  }),
  usePathname: () => "/bills",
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

const mockGenerateBulkMonthlyBills = vi.fn();
const mockCreateAdHocBill = vi.fn();
const mockVoidBill = vi.fn();

vi.mock("@/actions/bills", () => ({
  generateBulkMonthlyBills: (...args: unknown[]) =>
    mockGenerateBulkMonthlyBills(...args),
  createAdHocBill: (...args: unknown[]) => mockCreateAdHocBill(...args),
  voidBill: (...args: unknown[]) => mockVoidBill(...args),
}));

vi.mock("@/actions/payments", () => ({
  recordPayment: vi.fn(),
  voidPayment: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const AREAS: SelectOptionItem[] = [
  { id: "cmxarea001vwvj4ieix001", name: "Sector G-11", isActive: true },
  { id: "cmxdo80it0004vwvj4ieixwwi", name: "Main Market", isActive: true },
  { id: "area_inactive_01", name: "Old Zone", isActive: false },
];

const SUBSCRIBERS: SelectOptionItem[] = [
  {
    id: "sub_cmx001vwvj4ieix999",
    name: "Ali Khan",
    subtitle: "0300-1112233 · ali.pppoe · Main Market",
    isActive: true,
  },
  {
    id: "sub_cmx002vwvj4ieix888",
    name: "Sara Ahmed",
    subtitle: "0301-4445566 · Sector G-11",
    isActive: false,
  },
];

const SAMPLE_BILLS: BillListItem[] = [
  {
    id: "bill_001",
    billNumber: "INV-202612-0001",
    subscriberId: "sub_cmx001vwvj4ieix999",
    subscriberName: "Ali Khan",
    subscriberPhone: "0300-1112233",
    subscriberPppoe: "ali.pppoe",
    areaId: "cmxdo80it0004vwvj4ieixwwi",
    areaName: "Main Market",
    billType: "MONTHLY",
    billingMonth: "2026-12",
    description: "Monthly Subscription - Dec 2026",
    baseAmount: 3000,
    extraCharges: 0,
    discount: 0,
    totalAmount: 3000,
    paidAmount: 0,
    remainingBalance: 3000,
    previousBalance: 1500,
    status: "UNPAID",
    dueDate: "2026-12-10T12:00:00.000Z",
    voidReason: null,
    voidedAt: null,
    createdByName: "System Admin",
    createdAt: "2026-12-01T10:00:00.000Z",
  },
  {
    id: "bill_002",
    billNumber: "INV-202612-0002",
    subscriberId: "sub_cmx002vwvj4ieix888",
    subscriberName: "Sara Ahmed",
    subscriberPhone: "0301-4445566",
    subscriberPppoe: null,
    areaId: "cmxarea001vwvj4ieix001",
    areaName: "Sector G-11",
    billType: "AD_HOC",
    billingMonth: null,
    description: "Router Replacement",
    baseAmount: 2500,
    extraCharges: 0,
    discount: 0,
    totalAmount: 2500,
    paidAmount: 0,
    remainingBalance: 0,
    previousBalance: 0,
    status: "VOID",
    dueDate: "2026-12-12T12:00:00.000Z",
    voidReason: "Billed in error",
    voidedAt: "2026-12-02T11:00:00.000Z",
    createdByName: "System Admin",
    createdAt: "2026-12-01T11:00:00.000Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("Phase 7 Bills UI", () => {
  it("renders human-readable labels in filter selects (no raw CUIDs) including inactive areas and pagination", () => {
    render(
      <BillsManager
        items={SAMPLE_BILLS}
        totalCount={2}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        availableMonths={["2026-12"]}
        areas={AREAS}
        subscribers={SUBSCRIBERS}
        userRole="ADMIN"
        initialFilters={{
          search: "",
          billingMonth: "ALL",
          status: "ALL",
          areaId: "ALL",
        }}
      />
    );

    const monthTrigger = screen.getByRole("combobox", { name: "Month" });
    const areaTrigger = screen.getByRole("combobox", { name: "Area" });
    const statusTrigger = screen.getByRole("combobox", { name: "Status" });
    const pageSizeTrigger = screen.getByRole("combobox", {
      name: "Rows per page",
    });

    expect(monthTrigger).toHaveTextContent("All Months");
    expect(areaTrigger).toHaveTextContent("All Areas");
    expect(statusTrigger).toHaveTextContent("All Statuses");
    expect(pageSizeTrigger).toHaveTextContent("25");

    // No raw IDs anywhere in visible triggers or table
    expect(document.body.textContent).not.toContain("cmxdo80it0004vwvj4ieixwwi");
    expect(document.body.textContent).not.toContain("sub_cmx001vwvj4ieix999");

    // Area filter includes inactive area labeled (Inactive) and navigates cleanly
    fireEvent.click(areaTrigger);
    const inactiveAreaOption = screen.getByRole("option", {
      name: "Old Zone (Inactive)",
    });
    expect(inactiveAreaOption).toBeInTheDocument();
    fireEvent.pointerDown(inactiveAreaOption);
    fireEvent.click(inactiveAreaOption);

    expect(mockPush).toHaveBeenCalledWith("/bills?areaId=area_inactive_01");

    // Rows per page supports 25 | 50 | 100
    fireEvent.click(pageSizeTrigger);
    const option50 = screen.getByRole("option", { name: "50" });
    expect(screen.getByRole("option", { name: "100" })).toBeInTheDocument();
    fireEvent.pointerDown(option50);
    fireEvent.click(option50);

    expect(mockPush).toHaveBeenCalledWith("/bills?pageSize=50");

    // Arrears badge/line shown cleanly
    expect(screen.getByText(/\+ Arrears: PKR 1,500\.00/)).toBeInTheDocument();

    // Quick Pay button is shown only on UNPAID/PARTIAL rows (bill_001 only, not VOID bill_002)
    expect(screen.getAllByRole("button", { name: /^pay$/i })).toHaveLength(1);
  });

  it("shows Void button for ADMIN on non-void bills and hides it for CASHIER", () => {
    const { rerender } = render(
      <BillsManager
        items={SAMPLE_BILLS}
        totalCount={2}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        availableMonths={["2026-12"]}
        areas={AREAS}
        subscribers={SUBSCRIBERS}
        userRole="ADMIN"
        initialFilters={{
          search: "",
          billingMonth: "ALL",
          status: "ALL",
          areaId: "ALL",
        }}
      />
    );

    // Only non-void bill (bill_001) has a Void button for ADMIN
    const adminVoidButtons = screen.getAllByRole("button", { name: /void/i });
    expect(adminVoidButtons).toHaveLength(1);

    rerender(
      <BillsManager
        items={SAMPLE_BILLS}
        totalCount={2}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        availableMonths={["2026-12"]}
        areas={AREAS}
        subscribers={SUBSCRIBERS}
        userRole="CASHIER"
        initialFilters={{
          search: "",
          billingMonth: "ALL",
          status: "ALL",
          areaId: "ALL",
        }}
      />
    );

    expect(
      screen.queryByRole("button", { name: /void/i })
    ).not.toBeInTheDocument();
  });

  it("renders human-readable subscriber name in CreateAdHocBillDialog select and submits values", async () => {
    mockCreateAdHocBill.mockResolvedValue({
      success: true,
      data: { id: "bill_new", billNumber: "INV-202612-0009" },
    });

    const onOpenChange = vi.fn();
    render(
      <CreateAdHocBillDialog
        open={true}
        onOpenChange={onOpenChange}
        subscribers={SUBSCRIBERS}
        currencySymbol="PKR"
      />
    );

    const subscriberTrigger = screen.getByRole("combobox", {
      name: "Subscriber",
    });
    expect(subscriberTrigger).toHaveTextContent("Select a subscriber");

    fireEvent.click(subscriberTrigger);
    const searchInput = screen.getByPlaceholderText(
      "Search by name, phone, PPPoE..."
    );

    fireEvent.change(searchInput, { target: { value: "no-match-xyz" } });
    expect(
      screen.getByText("No matching records found.")
    ).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "ali.pppoe" } });
    expect(screen.queryByText(/Sara Ahmed/)).not.toBeInTheDocument();

    const aliOption = screen.getByRole("option", {
      name: /Ali Khan \(0300-1112233 · ali\.pppoe · Main Market\)/,
    });
    fireEvent.click(aliOption);

    expect(subscriberTrigger).toHaveTextContent(
      "Ali Khan (0300-1112233 · ali.pppoe · Main Market)"
    );
    expect(subscriberTrigger.textContent).not.toContain("sub_cmx001");

    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Router Replacement" },
    });
    fireEvent.change(screen.getByLabelText(/amount/i), {
      target: { value: "2500" },
    });
    fireEvent.change(screen.getByLabelText(/discount/i), {
      target: { value: "500" },
    });

    expect(screen.getByText("PKR 2,000.00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /create bill/i }));

    await vi.waitFor(() => {
      expect(mockCreateAdHocBill).toHaveBeenCalledWith(
        expect.objectContaining({
          subscriberId: "sub_cmx001vwvj4ieix999",
          description: "Router Replacement",
          amount: 2500,
          discount: 500,
        })
      );
    });
  });

  it("submits BulkGenerateBillsDialog cleanly", async () => {
    mockGenerateBulkMonthlyBills.mockResolvedValue({
      success: true,
      data: { billingMonth: "2026-12", createdCount: 4, skippedCount: 1 },
    });

    const onOpenChange = vi.fn();
    render(
      <BulkGenerateBillsDialog
        open={true}
        onOpenChange={onOpenChange}
        defaultBillingMonth="2026-12"
      />
    );

    expect(screen.getByLabelText(/billing month/i)).toHaveValue("2026-12");
    expect(screen.getByLabelText(/due date/i)).toHaveValue("2026-12-10");

    fireEvent.click(screen.getByRole("button", { name: /generate bills/i }));

    await vi.waitFor(() => {
      expect(mockGenerateBulkMonthlyBills).toHaveBeenCalledWith({
        billingMonth: "2026-12",
        dueDate: "2026-12-10",
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });
});

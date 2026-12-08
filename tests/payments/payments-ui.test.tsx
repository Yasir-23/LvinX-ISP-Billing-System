// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentsManager } from "@/components/payments/PaymentsManager";
import { PrintableReceiptView } from "@/components/payments/PrintableReceiptView";
import { RecordPaymentDialog } from "@/components/payments/RecordPaymentDialog";
import type {
  PayableBillOption,
  PaymentListItem,
  PaymentReceiptData,
  SelectOptionItem,
} from "@/types";

const mockPush = vi.fn();
const mockBack = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    refresh: mockRefresh,
  }),
  usePathname: () => "/payments",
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

const mockRecordPayment = vi.fn();
const mockVoidPayment = vi.fn();

vi.mock("@/actions/payments", () => ({
  recordPayment: (...args: unknown[]) => mockRecordPayment(...args),
  voidPayment: (...args: unknown[]) => mockVoidPayment(...args),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const COLLECTORS: SelectOptionItem[] = [
  { id: "cmxuser001vwvj4ieix001", name: "System Admin", isActive: true },
  { id: "cmxuser002vwvj4ieix002", name: "Ejaz Ahmed", isActive: true },
  { id: "cmxuser003vwvj4ieix003", name: "Former Cashier", isActive: false },
];

const PAYABLE_BILLS: PayableBillOption[] = [
  {
    id: "cmxbill001vwvj4ieix001",
    billNumber: "INV-202612-0001",
    subscriberId: "cmxsub001",
    subscriberName: "Ali Khan",
    subscriberPhone: "0300-1112233",
    subscriberPppoe: "ali.pppoe",
    billingMonth: "2026-12",
    description: "Monthly Subscription - Dec 2026",
    totalAmount: 3000,
    paidAmount: 0,
    remainingBalance: 3000,
    status: "UNPAID",
  },
  {
    id: "cmxbill008vwvj4ieix008",
    billNumber: "INV-202612-0008",
    subscriberId: "cmxsub008",
    subscriberName: "Bilal Raza",
    subscriberPhone: "0302-9998877",
    subscriberPppoe: "bilal.net",
    billingMonth: "2026-12",
    description: "Monthly Subscription - Dec 2026",
    totalAmount: 1500,
    paidAmount: 0,
    remainingBalance: 1500,
    status: "UNPAID",
  },
];

const SAMPLE_PAYMENTS: PaymentListItem[] = [
  {
    id: "pay_001",
    receiptNumber: "RCP-202612-0001",
    billId: "cmxbill001vwvj4ieix001",
    billNumber: "INV-202612-0001",
    billStatus: "PAID",
    billingMonth: "2026-12",
    billDescription: "Monthly Subscription - Dec 2026",
    subscriberId: "cmxsub001",
    subscriberName: "Ali Khan",
    subscriberPhone: "0300-1112233",
    subscriberPppoe: "ali.pppoe",
    areaName: "Main Market",
    amount: 3000,
    paymentMethod: "CASH",
    referenceNumber: null,
    notes: null,
    collectedById: "cmxuser002vwvj4ieix002",
    collectedByName: "Ejaz Ahmed",
    isVoided: false,
    voidReason: null,
    voidedAt: null,
    paidAt: "2026-12-08T10:30:00.000Z",
  },
  {
    id: "pay_002",
    receiptNumber: "RCP-202612-0002",
    billId: "cmxbill002vwvj4ieix002",
    billNumber: "INV-202612-0002",
    billStatus: "UNPAID",
    billingMonth: "2026-12",
    billDescription: "Router Charge",
    subscriberId: "cmxsub002",
    subscriberName: "Sara Ahmed",
    subscriberPhone: "0301-4445566",
    subscriberPppoe: null,
    areaName: "Sector G-11",
    amount: 1500,
    paymentMethod: "BANK_TRANSFER",
    referenceNumber: "TRX-8899",
    notes: null,
    collectedById: "cmxuser001vwvj4ieix001",
    collectedByName: "System Admin",
    isVoided: true,
    voidReason: "Entered wrong amount",
    voidedAt: "2026-12-08T11:00:00.000Z",
    paidAt: "2026-12-08T09:15:00.000Z",
  },
];

const SAMPLE_RECEIPT: PaymentReceiptData = {
  company: {
    ispName: "LvinX Fiber Net",
    phone: "051-111222333",
    address: "Blue Area, Islamabad",
    currencySymbol: "PKR",
    receiptFooter: "Thank you for choosing LvinX!",
  },
  payment: {
    id: "pay_001",
    receiptNumber: "RCP-202612-0001",
    amount: 3000,
    paymentMethod: "CASH",
    referenceNumber: null,
    notes: null,
    paidAt: "2026-12-08T10:30:00.000Z",
    collectedByName: "Ejaz Ahmed",
    isVoided: false,
    voidReason: null,
    voidedAt: null,
  },
  subscriber: {
    id: "cmxsub001",
    fullName: "Ali Khan",
    phone: "0300-1112233",
    pppoeUsername: "ali.pppoe",
    areaName: "Main Market",
    packageName: "25 Mbps Fiber",
    packageSpeedLabel: "25 Mbps",
  },
  bill: {
    id: "cmxbill001vwvj4ieix001",
    billNumber: "INV-202612-0001",
    billType: "MONTHLY",
    billingMonth: "2026-12",
    description: "Monthly Subscription - Dec 2026",
    baseAmount: 3000,
    extraCharges: 0,
    discount: 0,
    totalAmount: 3000,
    paidAmount: 3000,
    remainingBalance: 0,
    status: "PAID",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("Phase 8 Payments & Receipts UI", () => {
  it("renders human-readable filter labels with zero raw IDs, inactive collectors, and pagination", () => {
    render(
      <PaymentsManager
        items={SAMPLE_PAYMENTS}
        totalCount={2}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        collectors={COLLECTORS}
        payableBills={PAYABLE_BILLS}
        userRole="ADMIN"
        collectorName="System Admin"
        initialFilters={{
          search: "",
          method: "ALL",
          collectedById: "ALL",
          status: "ALL",
        }}
      />
    );

    const methodTrigger = screen.getByRole("combobox", { name: "Method" });
    const collectorTrigger = screen.getByRole("combobox", {
      name: "Collector",
    });
    const statusTrigger = screen.getByRole("combobox", { name: "Status" });
    const pageSizeTrigger = screen.getByRole("combobox", {
      name: "Rows per page",
    });

    expect(methodTrigger).toHaveTextContent("All Methods");
    expect(collectorTrigger).toHaveTextContent("All Collectors");
    expect(statusTrigger).toHaveTextContent("All Statuses");
    expect(pageSizeTrigger).toHaveTextContent("25");

    expect(document.body.textContent).not.toContain("cmxuser001vwvj4ieix001");
    expect(document.body.textContent).not.toContain("cmxbill001vwvj4ieix001");

    // Inactive collector shows "(Inactive)" and updates URL
    fireEvent.click(collectorTrigger);
    const inactiveCollector = screen.getByRole("option", {
      name: "Former Cashier (Inactive)",
    });
    expect(inactiveCollector).toBeInTheDocument();
    fireEvent.pointerDown(inactiveCollector);
    fireEvent.click(inactiveCollector);

    expect(mockPush).toHaveBeenCalledWith(
      "/payments?collectedById=cmxuser003vwvj4ieix003"
    );

    // Rows per page 25 | 50 | 100
    fireEvent.click(pageSizeTrigger);
    const option50 = screen.getByRole("option", { name: "50" });
    expect(screen.getByRole("option", { name: "100" })).toBeInTheDocument();
    fireEvent.pointerDown(option50);
    fireEvent.click(option50);

    expect(mockPush).toHaveBeenCalledWith("/payments?pageSize=50");
  });

  it("shows Void button for ADMIN on active payments only and hides it for CASHIER", () => {
    const { rerender } = render(
      <PaymentsManager
        items={SAMPLE_PAYMENTS}
        totalCount={2}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        collectors={COLLECTORS}
        payableBills={PAYABLE_BILLS}
        userRole="ADMIN"
        collectorName="System Admin"
        initialFilters={{
          search: "",
          method: "ALL",
          collectedById: "ALL",
          status: "ALL",
        }}
      />
    );

    expect(screen.getAllByRole("button", { name: /void/i })).toHaveLength(1);

    rerender(
      <PaymentsManager
        items={SAMPLE_PAYMENTS}
        totalCount={2}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        collectors={COLLECTORS}
        payableBills={PAYABLE_BILLS}
        userRole="CASHIER"
        collectorName="Ejaz Ahmed"
        initialFilters={{
          search: "",
          method: "ALL",
          collectedById: "ALL",
          status: "ALL",
        }}
      />
    );

    expect(
      screen.queryByRole("button", { name: /void/i })
    ).not.toBeInTheDocument();
  });

  it("renders human-readable bill and payment method selects in RecordPaymentDialog and auto-fills remaining balance", async () => {
    mockRecordPayment.mockResolvedValue({
      success: true,
      data: {
        id: "pay_new",
        receiptNumber: "RCP-202612-0099",
        billId: "cmxbill001vwvj4ieix001",
        subscriberId: "cmxsub001",
        newStatus: "PAID",
        remainingBalance: 0,
      },
    });

    render(
      <RecordPaymentDialog
        open={true}
        onOpenChange={vi.fn()}
        payableBills={PAYABLE_BILLS}
        currencySymbol="PKR"
        collectorName="Ejaz Ahmed"
      />
    );

    const billTrigger = screen.getByRole("combobox", { name: "Select Bill" });
    const methodTrigger = screen.getByRole("combobox", {
      name: "Payment Method",
    });

    expect(billTrigger).toHaveTextContent("Choose an unpaid or partial bill");
    expect(methodTrigger).toHaveTextContent("Cash");

    fireEvent.click(billTrigger);
    const searchInput = screen.getByPlaceholderText(
      "Search by bill #, name, phone, PPPoE..."
    );

    fireEvent.change(searchInput, { target: { value: "zzzz-no-match" } });
    expect(
      screen.getByText("No matching records found.")
    ).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "INV-202612-0001" } });
    expect(screen.queryByText(/Bilal Raza/)).not.toBeInTheDocument();

    const billOption = screen.getByRole("option", {
      name: /INV-202612-0001 · Ali Khan · Due PKR 3,000\.00/,
    });
    fireEvent.click(billOption);

    expect(billTrigger).toHaveTextContent(
      "INV-202612-0001 · Ali Khan · Due PKR 3,000.00"
    );
    expect(billTrigger.textContent).not.toContain("cmxbill001");
    expect(screen.getByLabelText(/amount/i)).toHaveValue(3000);

    fireEvent.click(screen.getByRole("button", { name: /confirm payment/i }));

    await vi.waitFor(() => {
      expect(mockRecordPayment).toHaveBeenCalledWith({
        billId: "cmxbill001vwvj4ieix001",
        amount: 3000,
        method: "CASH",
        referenceNumber: "",
        notes: "",
      });
      expect(screen.getByText("RCP-202612-0099")).toBeInTheDocument();
    });
  });

  it("renders printable receipt details, voided watermark, and Print Receipt action", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { rerender } = render(
      <PrintableReceiptView receipt={SAMPLE_RECEIPT} />
    );

    expect(screen.getByText("LvinX Fiber Net")).toBeInTheDocument();
    expect(screen.getByText("RCP-202612-0001")).toBeInTheDocument();
    expect(screen.getByText("Ejaz Ahmed")).toBeInTheDocument();
    expect(
      screen.queryByText(/voided receipt/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /print receipt/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    rerender(
      <PrintableReceiptView
        receipt={{
          ...SAMPLE_RECEIPT,
          payment: {
            ...SAMPLE_RECEIPT.payment,
            isVoided: true,
            voidReason: "Entered wrong amount",
          },
        }}
      />
    );

    expect(screen.getByText(/voided receipt/i)).toBeInTheDocument();
    expect(screen.getByText(/entered wrong amount/i)).toBeInTheDocument();

    printSpy.mockRestore();
  });
});

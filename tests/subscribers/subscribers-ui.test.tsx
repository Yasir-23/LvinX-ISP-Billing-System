// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriberFormDialog } from "@/components/subscribers/SubscriberFormDialog";
import { SubscribersDirectory } from "@/components/subscribers/SubscribersDirectory";
import type { SelectOptionItem, SubscriberListItem } from "@/types";

const mockReplace = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mockReplace,
    refresh: mockRefresh,
  }),
  usePathname: () => "/subscribers",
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

vi.mock("@/actions/subscribers", () => ({
  createSubscriber: vi.fn(),
  updateSubscriber: vi.fn(),
  updateSubscriberStatus: vi.fn(),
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

const PACKAGES: SelectOptionItem[] = [
  {
    id: "cmxpkg001vwvj4ieix001",
    name: "10 Mbps Home",
    subtitle: "10 Mbps · PKR 1,500",
    isActive: true,
  },
  {
    id: "cmxpkg002vwvj4ieix002",
    name: "25 Mbps Fiber",
    subtitle: "25 Mbps · PKR 3,000",
    isActive: true,
  },
  {
    id: "pkg_inactive_01",
    name: "Legacy 5M",
    subtitle: "5 Mbps · PKR 1,000",
    isActive: false,
  },
];

const SAMPLE_SUBSCRIBER: SubscriberListItem = {
  id: "cmxsub001vwvj4ieix001",
  fullName: "Tariq Mahmood",
  phone: "03111001001",
  cnicOrNationalId: "61101-1234567-1",
  address: "House 12, Street 4",
  areaId: "cmxdo80it0004vwvj4ieixwwi",
  areaName: "Main Market",
  packageId: "cmxpkg002vwvj4ieix002",
  packageName: "25 Mbps Fiber",
  packageSpeedLabel: "25 Mbps",
  packageMonthlyPrice: 3000,
  customPrice: null,
  effectiveMonthlyPrice: 3000,
  pppoeUsername: "tariq.mkt",
  macAddress: null,
  onuSerial: null,
  staticIp: null,
  status: "ACTIVE",
  connectionDate: "2026-12-01T00:00:00.000Z",
  notes: null,
  outstandingBalance: 1500,
  createdAt: "2026-12-01T00:00:00.000Z",
};

beforeEach(() => {
  mockReplace.mockReset();
  mockRefresh.mockReset();
});

afterEach(() => {
  cleanup();
});

function selectOption(option: HTMLElement) {
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

describe("Phase 6 Subscribers UI Components", () => {
  it("renders clear filter labels, human-readable defaults, and rows-per-page options with zero raw IDs", () => {
    render(
      <SubscribersDirectory
        items={[SAMPLE_SUBSCRIBER]}
        totalCount={1}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        areas={AREAS}
        packages={PACKAGES}
        initialFilters={{
          search: "",
          areaId: "ALL",
          packageId: "ALL",
          status: "ALL",
        }}
      />
    );

    const areaTrigger = screen.getByRole("combobox", { name: "Area filter" });
    const pkgTrigger = screen.getByRole("combobox", { name: "Package filter" });
    const statusTrigger = screen.getByRole("combobox", {
      name: "Status filter",
    });
    const pageSizeTrigger = screen.getByRole("combobox", {
      name: "Rows per page",
    });

    expect(areaTrigger).toHaveTextContent("All Areas");
    expect(pkgTrigger).toHaveTextContent("All Packages");
    expect(statusTrigger).toHaveTextContent("All Statuses");
    expect(pageSizeTrigger).toHaveTextContent("25");

    // Verify no raw database IDs leak into visible text
    const visibleText = document.body.textContent ?? "";
    expect(visibleText).not.toContain("cmxarea001vwvj4ieix001");
    expect(visibleText).not.toContain("cmxdo80it0004vwvj4ieixwwi");
    expect(visibleText).not.toContain("cmxpkg001vwvj4ieix001");
    expect(visibleText).not.toContain("cmxpkg002vwvj4ieix002");

    // Verify Area & Package filter dropdowns include inactive options labeled (Inactive)
    fireEvent.click(areaTrigger);
    expect(
      screen.getByRole("option", { name: "Old Zone (Inactive)" })
    ).toBeInTheDocument();

    fireEvent.click(pkgTrigger);
    expect(
      screen.getByRole("option", { name: "Legacy 5M (Inactive)" })
    ).toBeInTheDocument();

    // Open Rows per page dropdown and verify 25, 50, 100 options and navigation
    fireEvent.click(pageSizeTrigger);
    expect(screen.getByRole("option", { name: "50" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "100" })).toBeInTheDocument();
    selectOption(screen.getByRole("option", { name: "50" }));

    expect(mockReplace).toHaveBeenCalledWith(
      "/subscribers?page=1&pageSize=50"
    );
  });

  it("displays selected Area and Package names (never raw IDs) in filter triggers and updates URL on selection", () => {
    render(
      <SubscribersDirectory
        items={[SAMPLE_SUBSCRIBER]}
        totalCount={1}
        page={1}
        pageSize={25}
        totalPages={1}
        currencySymbol="PKR"
        areas={AREAS}
        packages={PACKAGES}
        initialFilters={{
          search: "",
          areaId: "cmxdo80it0004vwvj4ieixwwi",
          packageId: "cmxpkg002vwvj4ieix002",
          status: "ACTIVE",
        }}
      />
    );

    const areaTrigger = screen.getByRole("combobox", { name: "Area filter" });
    const pkgTrigger = screen.getByRole("combobox", { name: "Package filter" });
    const statusTrigger = screen.getByRole("combobox", {
      name: "Status filter",
    });

    expect(areaTrigger).toHaveTextContent("Main Market");
    expect(areaTrigger).not.toHaveTextContent("cmxdo80it0004vwvj4ieixwwi");

    expect(pkgTrigger).toHaveTextContent("25 Mbps Fiber");
    expect(pkgTrigger).not.toHaveTextContent("cmxpkg002vwvj4ieix002");

    expect(statusTrigger).toHaveTextContent("ACTIVE");

    // Select another Area and verify URL update
    fireEvent.click(areaTrigger);
    selectOption(screen.getByRole("option", { name: "Sector G-11" }));
    expect(mockReplace).toHaveBeenCalledWith(
      "/subscribers?areaId=cmxarea001vwvj4ieix001&packageId=cmxpkg002vwvj4ieix002&status=ACTIVE"
    );
  });

  it("renders human-readable active Area and Package names in Add mode of SubscriberFormDialog", () => {
    render(
      <SubscriberFormDialog
        open={true}
        onOpenChange={vi.fn()}
        subscriber={null}
        areas={AREAS}
        packages={PACKAGES}
        currencySymbol="PKR"
      />
    );

    const areaSelect = screen.getByRole("combobox", { name: "Area / Zone" });
    const pkgSelect = screen.getByRole("combobox", {
      name: "Internet Package",
    });

    expect(areaSelect).toHaveTextContent("Sector G-11");
    expect(areaSelect).not.toHaveTextContent("cmxarea001vwvj4ieix001");

    expect(pkgSelect).toHaveTextContent("10 Mbps Home (10 Mbps · PKR 1,500)");
    expect(pkgSelect).not.toHaveTextContent("cmxpkg001vwvj4ieix001");

    // Inactive options must not be shown in Add mode
    fireEvent.click(areaSelect);
    expect(screen.getByRole("option", { name: "Sector G-11" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Main Market" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Old Zone/i })).toBeNull();
  });

  it("gracefully displays inactive Area and Package labeled (Inactive) in Edit mode without raw IDs", () => {
    const subWithInactiveRefs: SubscriberListItem = {
      ...SAMPLE_SUBSCRIBER,
      areaId: "area_inactive_01",
      areaName: "Old Zone",
      packageId: "pkg_inactive_01",
      packageName: "Legacy 5M",
      packageSpeedLabel: "5 Mbps",
      packageMonthlyPrice: 1000,
      effectiveMonthlyPrice: 1000,
    };

    render(
      <SubscriberFormDialog
        open={true}
        onOpenChange={vi.fn()}
        subscriber={subWithInactiveRefs}
        areas={AREAS}
        packages={PACKAGES}
        currencySymbol="PKR"
      />
    );

    const areaSelect = screen.getByRole("combobox", { name: "Area / Zone" });
    const pkgSelect = screen.getByRole("combobox", {
      name: "Internet Package",
    });

    expect(areaSelect).toHaveTextContent("Old Zone (Inactive)");
    expect(areaSelect).not.toHaveTextContent("area_inactive_01");

    expect(pkgSelect).toHaveTextContent(
      "Legacy 5M (5 Mbps · PKR 1,000) (Inactive)"
    );
    expect(pkgSelect).not.toHaveTextContent("pkg_inactive_01");
  });
});

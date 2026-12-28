import { NextRequest, NextResponse } from "next/server";
import { PaymentMethod, Role } from "@prisma/client";
import { format } from "date-fns";
import {
  ForbiddenError,
  requireTenantAuth,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { buildCsvString } from "@/lib/csv";
import {
  getCollectionReport,
  getDefaultersReport,
  getMonthlyBillingSummary,
} from "@/lib/reports";

const VALID_METHODS = new Set<string>([
  "CASH",
  "BANK_TRANSFER",
  "MOBILE_WALLET",
  "CHEQUE",
]);

export async function GET(request: NextRequest) {
  try {
    const { user, organizationId } = await requireTenantAuth();
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    if (type === "collections") {
      const startDate = searchParams.get("startDate") ?? undefined;
      const endDate = searchParams.get("endDate") ?? undefined;
      const rawMethod = searchParams.get("method") ?? "ALL";
      const method: PaymentMethod | "ALL" = VALID_METHODS.has(rawMethod)
        ? (rawMethod as PaymentMethod)
        : "ALL";
      const requestedCollector = searchParams.get("collectedById") ?? "ALL";
      // Cashiers can only export their own collections
      const collectedById =
        user.role === Role.CASHIER
          ? user.id
          : requestedCollector !== "ALL"
            ? requestedCollector
            : undefined;

      const report = await getCollectionReport(organizationId, {
        startDate,
        endDate,
        collectedById,
        method,
      });

      const csv = buildCsvString(
        [
          "Receipt #",
          "Date/Time",
          "Customer",
          "Phone",
          "Area",
          "Bill #",
          "Method",
          "Reference #",
          "Collected By",
          `Amount (${report.currencySymbol})`,
        ],
        report.items.map((item) => [
          item.receiptNumber,
          format(new Date(item.paidAt), "yyyy-MM-dd HH:mm"),
          item.subscriberName,
          item.subscriberPhone,
          item.areaName,
          item.billNumber,
          item.paymentMethod,
          item.referenceNumber ?? "",
          item.collectedByName,
          item.amount.toFixed(2),
        ])
      );

      const filename = `collections-${report.startDate}-to-${report.endDate}.csv`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    if (type === "defaulters") {
      const rawArea = searchParams.get("areaId") ?? "ALL";
      const rawMin = searchParams.get("minBalance");
      const parsedMin = rawMin ? Number.parseFloat(rawMin) : 0;

      const report = await getDefaultersReport(organizationId, {
        areaId: rawArea !== "ALL" ? rawArea : undefined,
        minBalance: Number.isFinite(parsedMin) ? parsedMin : 0,
      });

      const csv = buildCsvString(
        [
          "Subscriber Name",
          "Phone",
          "PPPoE Username",
          "Area",
          "Package",
          "Unpaid Bills Count",
          "Oldest Due Date",
          `Total Pending (${report.currencySymbol})`,
        ],
        report.items.map((item) => [
          item.fullName,
          item.phone,
          item.pppoeUsername ?? "",
          item.areaName,
          item.packageName,
          item.unpaidBillsCount,
          format(new Date(item.oldestDueDate), "yyyy-MM-dd"),
          item.totalPending.toFixed(2),
        ])
      );

      const filename = `defaulters-${format(new Date(), "yyyy-MM-dd")}.csv`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    if (type === "monthly") {
      const billingMonth = searchParams.get("billingMonth") ?? undefined;
      const report = await getMonthlyBillingSummary(organizationId, {
        billingMonth,
      });

      const csv = buildCsvString(
        [
          "Area",
          "Status",
          "Bills Count",
          `Total Billed (${report.currencySymbol})`,
          `Total Collected (${report.currencySymbol})`,
          `Total Pending (${report.currencySymbol})`,
          "Collection Rate (%)",
        ],
        report.areaBreakdown.map((row) => [
          row.areaName,
          row.isActive ? "Active" : "Inactive",
          row.billsCount,
          row.totalBilled.toFixed(2),
          row.totalCollected.toFixed(2),
          row.totalPending.toFixed(2),
          row.collectionRatePercent.toFixed(1),
        ])
      );

      const filename = `monthly-summary-${report.billingMonth}.csv`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    return NextResponse.json(
      { error: "Invalid report export type." },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      error.digest === "HANGING_PROMISE_REJECTION"
    ) {
      throw error;
    }
    console.error("[Reports Export Error]", error);
    return NextResponse.json(
      { error: "Failed to generate CSV export." },
      { status: 500 }
    );
  }
}

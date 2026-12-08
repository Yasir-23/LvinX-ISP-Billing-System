import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PrintableReceiptView } from "@/components/payments/PrintableReceiptView";
import { requireAuth } from "@/lib/auth-helpers";
import { getPaymentReceipt } from "@/lib/payments";

interface ReceiptPrintPageProps {
  params: Promise<{ id: string }>;
}

async function ReceiptPrintLoader({ params }: ReceiptPrintPageProps) {
  await requireAuth();
  const { id } = await params;
  const receipt = await getPaymentReceipt(id);

  if (!receipt) {
    notFound();
  }

  return <PrintableReceiptView receipt={receipt} />;
}

export default function ReceiptPrintPage({ params }: ReceiptPrintPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
          <div className="h-96 w-80 animate-pulse rounded-lg bg-white shadow-sm" />
        </div>
      }
    >
      <ReceiptPrintLoader params={params} />
    </Suspense>
  );
}

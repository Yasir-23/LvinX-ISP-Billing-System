import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { PrintableReceiptView } from "@/components/payments/PrintableReceiptView";
import {
  getForceLogoutRedirectUrl,
  requireAuth,
} from "@/lib/auth-helpers";
import { getPaymentReceipt } from "@/lib/payments";

interface PaymentReceiptPageProps {
  params: Promise<{ id: string }>;
}

async function PaymentReceiptLoader({ params }: PaymentReceiptPageProps) {
  let user;
  try {
    user = await requireAuth();
  } catch (error) {
    redirect(getForceLogoutRedirectUrl(error));
  }
  const { id } = await params;
  const receipt = await getPaymentReceipt(id, {
    organizationId: user.organizationId,
    isSuperAdmin: user.role === Role.SUPER_ADMIN,
  });

  if (!receipt) {
    notFound();
  }

  return <PrintableReceiptView receipt={receipt} />;
}

export default function PaymentReceiptPage({
  params,
}: PaymentReceiptPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
          <div className="h-96 w-80 animate-pulse rounded-lg bg-white shadow-sm" />
        </div>
      }
    >
      <PaymentReceiptLoader params={params} />
    </Suspense>
  );
}

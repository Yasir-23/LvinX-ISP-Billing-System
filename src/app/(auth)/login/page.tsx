import { Suspense } from "react";
import { connection } from "next/server";
import { LoginForm } from "@/components/auth/LoginForm";

const PLATFORM_BRAND_NAME = "LvinX ISP Billing";

async function LoginCardLoader({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  await connection();
  const resolved = await searchParams;

  return <LoginForm ispName={PLATFORM_BRAND_NAME} reason={resolved.reason} />;
}

function LoginCardFallback() {
  return (
    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mx-auto h-11 w-11 animate-pulse rounded-xl bg-slate-200" />
      <div className="mx-auto mt-4 h-6 w-40 animate-pulse rounded bg-slate-200" />
      <div className="mt-6 space-y-4">
        <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
        <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
        <div className="h-10 w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <Suspense fallback={<LoginCardFallback />}>
        <LoginCardLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

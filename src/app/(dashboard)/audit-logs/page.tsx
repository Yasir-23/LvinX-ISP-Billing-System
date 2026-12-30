import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuditLogsManager } from "@/components/audit-logs/AuditLogsManager";
import { getAuditLogs } from "@/lib/audit-logs";
import {
  getForceLogoutRedirectUrl,
  requireTenantAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { normalizePageSize } from "@/lib/subscribers";

interface AuditLogsPageProps {
  searchParams: Promise<{
    search?: string;
    actorId?: string;
    action?: string;
    entityType?: string;
    page?: string;
    pageSize?: string;
  }>;
}

async function AuditLogsLoader({ searchParams }: AuditLogsPageProps) {
  try {
    await requireTenantAdmin();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/");
  }

  const resolved = await searchParams;
  const search = resolved.search?.trim() ?? "";
  const actorId = resolved.actorId?.trim() ?? "ALL";
  const action = resolved.action?.trim() ?? "ALL";
  const entityType = resolved.entityType?.trim() ?? "ALL";

  const parsedPage = Number.parseInt(resolved.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const pageSize = normalizePageSize(
    resolved.pageSize ? Number.parseInt(resolved.pageSize, 10) : undefined
  );

  const data = await getAuditLogs({
    search: search || undefined,
    actorId: actorId !== "ALL" ? actorId : undefined,
    action: action !== "ALL" ? action : undefined,
    entityType: entityType !== "ALL" ? entityType : undefined,
    page,
    pageSize,
  });

  return (
    <AuditLogsManager
      items={data.items}
      totalCount={data.totalCount}
      page={data.page}
      pageSize={data.pageSize}
      totalPages={data.totalPages}
      actors={data.actors}
      availableActions={data.availableActions}
      availableEntityTypes={data.availableEntityTypes}
      initialFilters={{
        search,
        actorId,
        action,
        entityType,
      }}
    />
  );
}

export default function AuditLogsPage({ searchParams }: AuditLogsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
        </div>
      }
    >
      <AuditLogsLoader searchParams={searchParams} />
    </Suspense>
  );
}

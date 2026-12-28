import { Prisma, Role } from "@prisma/client";
import { requireTenantAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { normalizePageSize } from "@/lib/subscribers";
import type { AuditLogItem, SelectOptionItem } from "@/types";

export interface AuditLogFilters {
  search?: string;
  actorId?: string;
  action?: string;
  entityType?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedAuditLogsResult {
  items: AuditLogItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actors: SelectOptionItem[];
  availableActions: string[];
  availableEntityTypes: string[];
}

/**
 * Fetches paginated system audit logs strictly scoped to the caller's organization (ADMIN only).
 */
export async function getAuditLogs(
  filters: AuditLogFilters = {}
): Promise<PaginatedAuditLogsResult> {
  const { organizationId } = await requireTenantAdmin();

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = normalizePageSize(filters.pageSize);
  const search = filters.search?.trim();

  const where: Prisma.AuditLogWhereInput = {
    organizationId,
    ...(filters.actorId && filters.actorId !== "ALL"
      ? { actorId: filters.actorId }
      : {}),
    ...(filters.action && filters.action !== "ALL"
      ? { action: filters.action }
      : {}),
    ...(filters.entityType && filters.entityType !== "ALL"
      ? { entityType: filters.entityType }
      : {}),
    ...(search
      ? {
          OR: [
            { action: { contains: search, mode: "insensitive" } },
            { entityType: { contains: search, mode: "insensitive" } },
            { entityId: { contains: search, mode: "insensitive" } },
            { actor: { fullName: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [totalCount, rows, staffRows, distinctActions, distinctEntityTypes] =
    await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: {
            select: {
              id: true,
              fullName: true,
              role: true,
              isActive: true,
            },
          },
        },
      }),
      prisma.user.findMany({
        where: {
          organizationId,
          role: { in: [Role.ADMIN, Role.CASHIER] },
        },
        orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
        select: { id: true, fullName: true, role: true, isActive: true },
      }),
      prisma.auditLog.findMany({
        where: { organizationId },
        distinct: ["action"],
        orderBy: { action: "asc" },
        select: { action: true },
      }),
      prisma.auditLog.findMany({
        where: { organizationId },
        distinct: ["entityType"],
        orderBy: { entityType: "asc" },
        select: { entityType: true },
      }),
    ]);

  const items: AuditLogItem[] = rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    actorId: row.actor.id,
    actorName: row.actor.fullName,
    actorRole: row.actor.role,
    actorIsActive: row.actor.isActive,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata:
      row.metadata &&
      typeof row.metadata === "object" &&
      !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
  }));

  return {
    items,
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    actors: staffRows.map((u) => ({
      id: u.id,
      name: u.fullName,
      subtitle: u.role,
      isActive: u.isActive,
    })),
    availableActions: distinctActions.map((a) => a.action),
    availableEntityTypes: distinctEntityTypes.map((e) => e.entityType),
  };
}

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface CreateAuditLogInput {
  organizationId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Inserts an immutable audit log record inside the provided transaction or default Prisma client.
 */
export async function createAuditLog(
  input: CreateAuditLogInput,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata,
    },
  });
}

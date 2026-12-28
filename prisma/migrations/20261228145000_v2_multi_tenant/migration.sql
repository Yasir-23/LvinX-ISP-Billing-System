-- CreateEnum
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SUPER_ADMIN';

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "Organization_status_idx" ON "Organization"("status");

-- AlterTable: Add organizationId as nullable first for safe backfill on existing databases
ALTER TABLE "CompanySetting" ADD COLUMN "organizationId" TEXT,
ALTER COLUMN "id" DROP DEFAULT;

ALTER TABLE "User" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Area" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Package" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Subscriber" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Bill" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "organizationId" TEXT;

-- Production-Safe Backfill: If any existing rows exist, create a default Organization ('default-isp') and backfill organizationId
DO $$
DECLARE
    has_existing_data BOOLEAN := FALSE;
    default_org_id TEXT := 'org_default_isp';
    default_org_name TEXT := 'Default ISP';
BEGIN
    SELECT (
        EXISTS (SELECT 1 FROM "CompanySetting")
        OR EXISTS (SELECT 1 FROM "User")
        OR EXISTS (SELECT 1 FROM "Area")
        OR EXISTS (SELECT 1 FROM "Package")
        OR EXISTS (SELECT 1 FROM "Subscriber")
        OR EXISTS (SELECT 1 FROM "Bill")
        OR EXISTS (SELECT 1 FROM "Payment")
        OR EXISTS (SELECT 1 FROM "AuditLog")
    ) INTO has_existing_data;

    IF has_existing_data THEN
        SELECT COALESCE(
            (SELECT "ispName" FROM "CompanySetting" WHERE "id" = 'default' LIMIT 1),
            (SELECT "ispName" FROM "CompanySetting" LIMIT 1),
            'Default ISP'
        ) INTO default_org_name;

        INSERT INTO "Organization" ("id", "name", "slug", "status", "createdAt", "updatedAt")
        VALUES (default_org_id, default_org_name, 'default-isp', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT ("slug") DO NOTHING;

        SELECT "id" INTO default_org_id FROM "Organization" WHERE "slug" = 'default-isp' LIMIT 1;

        UPDATE "CompanySetting" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "User" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "Area" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "Package" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "Subscriber" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "Bill" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "Payment" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
        UPDATE "AuditLog" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
    END IF;
END $$;

-- Drop old single-column unique indexes
DROP INDEX "Area_name_key";
DROP INDEX "Bill_billNumber_key";
DROP INDEX "Package_name_key";
DROP INDEX "Payment_receiptNumber_key";
DROP INDEX "Subscriber_pppoeUsername_key";

-- Enforce NOT NULL on organizationId (User.organizationId remains nullable for SUPER_ADMIN)
ALTER TABLE "CompanySetting" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Area" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Package" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Subscriber" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Bill" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Payment" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "AuditLog" ALTER COLUMN "organizationId" SET NOT NULL;

-- CreateIndex: Composite tenant-scoped unique & performance indexes
CREATE UNIQUE INDEX "CompanySetting_organizationId_key" ON "CompanySetting"("organizationId");

CREATE INDEX "User_organizationId_role_isActive_idx" ON "User"("organizationId", "role", "isActive");

CREATE INDEX "Area_organizationId_isActive_idx" ON "Area"("organizationId", "isActive");
CREATE UNIQUE INDEX "Area_organizationId_name_key" ON "Area"("organizationId", "name");

CREATE INDEX "Package_organizationId_isActive_idx" ON "Package"("organizationId", "isActive");
CREATE UNIQUE INDEX "Package_organizationId_name_key" ON "Package"("organizationId", "name");

CREATE INDEX "Subscriber_organizationId_status_isDeleted_idx" ON "Subscriber"("organizationId", "status", "isDeleted");
CREATE UNIQUE INDEX "Subscriber_organizationId_pppoeUsername_key" ON "Subscriber"("organizationId", "pppoeUsername");

CREATE INDEX "Bill_organizationId_status_idx" ON "Bill"("organizationId", "status");
CREATE INDEX "Bill_organizationId_billingMonth_status_idx" ON "Bill"("organizationId", "billingMonth", "status");
CREATE UNIQUE INDEX "Bill_organizationId_billNumber_key" ON "Bill"("organizationId", "billNumber");

CREATE INDEX "Payment_organizationId_paidAt_idx" ON "Payment"("organizationId", "paidAt");
CREATE UNIQUE INDEX "Payment_organizationId_receiptNumber_key" ON "Payment"("organizationId", "receiptNumber");

CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "CompanySetting" ADD CONSTRAINT "CompanySetting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Area" ADD CONSTRAINT "Area_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Package" ADD CONSTRAINT "Package_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subscriber" ADD CONSTRAINT "Subscriber_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

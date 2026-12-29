import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const OPERATIONAL_AUDIT_ENTITY_TYPES = [
  "Payment",
  "Bill",
  "Subscriber",
  "Package",
  "Area",
];

function parseOrgSlug(argv: string[]): string | null {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--org") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("Missing organization slug after --org.");
      }
      return next.trim().toLowerCase();
    }
    if (arg.startsWith("--org=")) {
      const val = arg.slice("--org=".length).trim().toLowerCase();
      if (!val) {
        throw new Error("Organization slug cannot be empty.");
      }
      return val;
    }
  }
  return null;
}

async function getRowCounts(organizationId: string) {
  const [
    payments,
    bills,
    subscribers,
    packages,
    areas,
    relatedAuditLogs,
    users,
    companySettings,
  ] = await Promise.all([
    prisma.payment.count({ where: { organizationId } }),
    prisma.bill.count({ where: { organizationId } }),
    prisma.subscriber.count({ where: { organizationId } }),
    prisma.package.count({ where: { organizationId } }),
    prisma.area.count({ where: { organizationId } }),
    prisma.auditLog.count({
      where: {
        organizationId,
        entityType: { in: OPERATIONAL_AUDIT_ENTITY_TYPES },
      },
    }),
    prisma.user.count({ where: { organizationId } }),
    prisma.companySetting.count({ where: { organizationId } }),
  ]);

  return {
    payments,
    bills,
    subscribers,
    packages,
    areas,
    relatedAuditLogs,
    users,
    companySettings,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const confirmed = args.includes("--confirm");
  const orgSlug = parseOrgSlug(args);

  if (!process.env.DATABASE_URL) {
    console.error("Error: DATABASE_URL is not set in environment.");
    process.exit(1);
  }

  if (!orgSlug) {
    console.error(
      "Error: --org <slug> is required so reset targets only one organization (e.g., npx tsx scripts/reset-demo-data.ts --org demo-isp)."
    );
    process.exit(1);
  }

  const organization = await prisma.organization.findUnique({
    where: { slug: orgSlug },
    select: { id: true, name: true, slug: true },
  });

  if (!organization) {
    console.error(`Error: Organization with slug "${orgSlug}" was not found.`);
    process.exit(1);
  }

  const counts = await getRowCounts(organization.id);

  console.log(
    `Row counts for organization "${organization.name}" (${organization.slug}):`
  );
  console.log("  Will be cleared (in FK order):");
  console.log(`    - Payment:          ${counts.payments}`);
  console.log(`    - Bill:             ${counts.bills}`);
  console.log(`    - Subscriber:       ${counts.subscribers}`);
  console.log(`    - Package:          ${counts.packages}`);
  console.log(`    - Area:             ${counts.areas}`);
  console.log(`    - AuditLog (rel.):  ${counts.relatedAuditLogs}`);
  console.log("  Will be preserved (for this organization):");
  console.log(`    - User:             ${counts.users}`);
  console.log(`    - CompanySetting:   ${counts.companySettings}`);

  if (!confirmed) {
    console.log(
      "\nDRY RUN: No data was deleted. Re-run with --confirm to execute reset for this organization."
    );
    return;
  }

  console.log(
    `\nExecuting demo data reset for "${organization.slug}" inside transaction...`
  );

  const deleted = await prisma.$transaction(async (tx) => {
    const deletedPayments = await tx.payment.deleteMany({
      where: { organizationId: organization.id },
    });
    const deletedBills = await tx.bill.deleteMany({
      where: { organizationId: organization.id },
    });
    const deletedSubscribers = await tx.subscriber.deleteMany({
      where: { organizationId: organization.id },
    });
    const deletedPackages = await tx.package.deleteMany({
      where: { organizationId: organization.id },
    });
    const deletedAreas = await tx.area.deleteMany({
      where: { organizationId: organization.id },
    });
    const deletedAuditLogs = await tx.auditLog.deleteMany({
      where: {
        organizationId: organization.id,
        entityType: { in: OPERATIONAL_AUDIT_ENTITY_TYPES },
      },
    });

    return {
      payments: deletedPayments.count,
      bills: deletedBills.count,
      subscribers: deletedSubscribers.count,
      packages: deletedPackages.count,
      areas: deletedAreas.count,
      auditLogs: deletedAuditLogs.count,
    };
  });

  const [remainingUsers, remainingSettings] = await Promise.all([
    prisma.user.count({ where: { organizationId: organization.id } }),
    prisma.companySetting.count({ where: { organizationId: organization.id } }),
  ]);

  console.log(`Reset completed successfully for "${organization.slug}":`);
  console.log(`  - Deleted Payments:          ${deleted.payments}`);
  console.log(`  - Deleted Bills:             ${deleted.bills}`);
  console.log(`  - Deleted Subscribers:       ${deleted.subscribers}`);
  console.log(`  - Deleted Packages:          ${deleted.packages}`);
  console.log(`  - Deleted Areas:             ${deleted.areas}`);
  console.log(`  - Deleted Related AuditLogs: ${deleted.auditLogs}`);
  console.log(
    `  - Preserved Users (${remainingUsers}) & CompanySettings (${remainingSettings}).`
  );
}

main()
  .catch((error) => {
    console.error("Reset failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

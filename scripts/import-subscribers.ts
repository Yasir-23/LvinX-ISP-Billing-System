import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, SubscriberStatus } from "@prisma/client";
import { Pool } from "pg";

const DEFAULT_CSV_PATH = "scripts/data/lvinx_subscribers_clean.csv";
const DEFAULT_ORG_SLUG = "default-isp";

const EXPECTED_HEADERS = [
  "fullName",
  "pppoeUsername",
  "phone",
  "cnic",
  "address",
  "areaName",
  "packageName",
  "status",
  "connectionDate",
  "notes",
] as const;

const VALID_STATUSES = new Set<SubscriberStatus>([
  SubscriberStatus.ACTIVE,
  SubscriberStatus.SUSPENDED,
  SubscriberStatus.DISCONNECTED,
]);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

interface ParsedArgs {
  filePath: string;
  orgSlug: string;
  execute: boolean;
}

interface ParsedCsvRow {
  rowNumber: number;
  fullName: string;
  pppoeUsername: string;
  phone: string;
  cnicOrNationalId: string | null;
  address: string | null;
  areaName: string;
  packageName: string;
  status: SubscriberStatus;
  connectionDate: Date;
  notes: string | null;
}

function parseCliArgs(argv: string[]): ParsedArgs {
  let filePath = DEFAULT_CSV_PATH;
  let orgSlug = DEFAULT_ORG_SLUG;
  let hasDryRun = false;
  let hasExecute = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      hasDryRun = true;
    } else if (arg === "--execute") {
      hasExecute = true;
    } else if (arg === "--org") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("Missing organization slug after --org.");
      }
      orgSlug = next.trim().toLowerCase();
      i += 1;
    } else if (arg.startsWith("--org=")) {
      orgSlug = arg.slice("--org=".length).trim().toLowerCase();
    } else if (arg === "--file" || arg === "-f") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(`Missing file path after ${arg}.`);
      }
      filePath = next;
      i += 1;
    } else if (arg.startsWith("--file=")) {
      filePath = arg.slice("--file=".length);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      filePath = arg;
    }
  }

  if (hasDryRun && hasExecute) {
    throw new Error("Cannot pass both --dry-run and --execute.");
  }

  if (!orgSlug) {
    throw new Error("Organization slug cannot be empty.");
  }

  return { filePath, orgSlug, execute: hasExecute };
}

/**
 * RFC 4180 compliant CSV parser supporting UTF-8 BOM, quoted commas,
 * doubled quotes, and embedded newlines.
 */
function parseCsvRecords(content: string): string[][] {
  const clean = content.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];

    if (inQuotes) {
      if (char === '"') {
        if (clean[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentCell);
      currentCell = "";
    } else if (char === "\r") {
      if (clean[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else if (char === "\n") {
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += char;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unterminated quoted field.");
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    if (currentRow.some((cell) => cell.trim() !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseConnectionDate(raw: string | undefined, rowNumber: number): Date {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return new Date();
  }
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T12:00:00.000Z`
    : trimmed;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Row ${rowNumber}: Invalid connectionDate "${trimmed}".`);
  }
  return parsed;
}

function parseStatus(
  raw: string | undefined,
  rowNumber: number
): SubscriberStatus {
  const trimmed = (raw ?? "").trim().toUpperCase();
  if (!trimmed) {
    return SubscriberStatus.ACTIVE;
  }
  if (!VALID_STATUSES.has(trimmed as SubscriberStatus)) {
    throw new Error(
      `Row ${rowNumber}: Invalid status "${trimmed}" (expected ACTIVE, SUSPENDED, or DISCONNECTED).`
    );
  }
  return trimmed as SubscriberStatus;
}

function parseSubscribersCsv(resolvedPath: string): ParsedCsvRow[] {
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`CSV file not found: ${resolvedPath}`);
  }

  const content = fs.readFileSync(resolvedPath, "utf8");
  const records = parseCsvRecords(content);

  if (records.length < 2) {
    throw new Error("CSV file must contain a header row and at least one data row.");
  }

  const headerRow = records[0].map((h) => h.trim());
  const headerIndex = new Map<string, number>();
  headerRow.forEach((h, idx) => headerIndex.set(h, idx));

  const missingHeaders = EXPECTED_HEADERS.filter((h) => !headerIndex.has(h));
  if (missingHeaders.length > 0) {
    throw new Error(
      `Missing required CSV header(s): ${missingHeaders.join(", ")}`
    );
  }

  const getCell = (row: string[], colName: (typeof EXPECTED_HEADERS)[number]) => {
    const idx = headerIndex.get(colName);
    return idx !== undefined ? (row[idx] ?? "").trim() : "";
  };

  const parsedRows: ParsedCsvRow[] = [];
  const rowErrors: string[] = [];
  const seenPppoe = new Map<string, number>();

  for (let i = 1; i < records.length; i += 1) {
    const rowNumber = i + 1;
    const raw = records[i];

    const fullName = getCell(raw, "fullName");
    const pppoeUsername = getCell(raw, "pppoeUsername");
    const phone = getCell(raw, "phone");
    const areaName = getCell(raw, "areaName");
    const packageName = getCell(raw, "packageName");

    if (!fullName) rowErrors.push(`Row ${rowNumber}: fullName is required.`);
    if (!pppoeUsername)
      rowErrors.push(`Row ${rowNumber}: pppoeUsername is required for upsert.`);
    if (!phone) rowErrors.push(`Row ${rowNumber}: phone is required.`);
    if (!areaName) rowErrors.push(`Row ${rowNumber}: areaName is required.`);
    if (!packageName)
      rowErrors.push(`Row ${rowNumber}: packageName is required.`);

    if (pppoeUsername) {
      const priorRow = seenPppoe.get(pppoeUsername);
      if (priorRow !== undefined) {
        rowErrors.push(
          `Row ${rowNumber}: Duplicate pppoeUsername "${pppoeUsername}" (already seen on row ${priorRow}).`
        );
      } else {
        seenPppoe.set(pppoeUsername, rowNumber);
      }
    }

    let status: SubscriberStatus = SubscriberStatus.ACTIVE;
    let connectionDate = new Date();
    try {
      status = parseStatus(getCell(raw, "status"), rowNumber);
    } catch (err) {
      rowErrors.push((err as Error).message);
    }
    try {
      connectionDate = parseConnectionDate(
        getCell(raw, "connectionDate"),
        rowNumber
      );
    } catch (err) {
      rowErrors.push((err as Error).message);
    }

    parsedRows.push({
      rowNumber,
      fullName,
      pppoeUsername,
      phone,
      cnicOrNationalId: emptyToNull(getCell(raw, "cnic")),
      address: emptyToNull(getCell(raw, "address")),
      areaName,
      packageName,
      status,
      connectionDate,
      notes: emptyToNull(getCell(raw, "notes")),
    });
  }

  if (rowErrors.length > 0) {
    throw new Error(
      `CSV validation failed with ${rowErrors.length} error(s):\n  - ${rowErrors.slice(0, 20).join("\n  - ")}`
    );
  }

  return parsedRows;
}

async function main() {
  const { filePath, orgSlug, execute } = parseCliArgs(process.argv.slice(2));
  const resolvedPath = path.resolve(process.cwd(), filePath);

  if (!process.env.DATABASE_URL) {
    console.error("Error: DATABASE_URL is not set in environment.");
    process.exit(1);
  }

  const organization = await prisma.organization.findUnique({
    where: { slug: orgSlug },
    select: { id: true, name: true, slug: true },
  });

  if (!organization) {
    console.error(
      `Error: Organization with slug "${orgSlug}" was not found. Pass a valid --org <slug>.`
    );
    process.exit(1);
  }

  console.log(
    `Subscriber Import (${execute ? "EXECUTE" : "DRY RUN"}) — Org: ${organization.name} (${organization.slug}) — Reading: ${resolvedPath}`
  );

  const rows = parseSubscribersCsv(resolvedPath);

  const [areas, packages, existingSubscribers] = await Promise.all([
    prisma.area.findMany({
      where: { organizationId: organization.id },
      select: { id: true, name: true },
    }),
    prisma.package.findMany({
      where: { organizationId: organization.id },
      select: { id: true, name: true },
    }),
    prisma.subscriber.findMany({
      where: {
        organizationId: organization.id,
        pppoeUsername: { not: null },
      },
      select: { id: true, pppoeUsername: true },
    }),
  ]);

  const areaMap = new Map(
    areas.map((a) => [a.name.trim().toLowerCase(), a])
  );
  const packageMap = new Map(
    packages.map((p) => [p.name.trim().toLowerCase(), p])
  );
  const existingPppoeSet = new Set(
    existingSubscribers
      .map((s) => s.pppoeUsername?.trim())
      .filter((v): v is string => Boolean(v))
  );

  // Strict Pre-Flight Check for Area & Package existence
  const missingAreas = new Map<string, number>();
  const missingPackages = new Map<string, number>();

  for (const row of rows) {
    const areaKey = row.areaName.trim().toLowerCase();
    if (!areaMap.has(areaKey)) {
      missingAreas.set(row.areaName, (missingAreas.get(row.areaName) ?? 0) + 1);
    }

    const pkgKey = row.packageName.trim().toLowerCase();
    if (!packageMap.has(pkgKey)) {
      missingPackages.set(
        row.packageName,
        (missingPackages.get(row.packageName) ?? 0) + 1
      );
    }
  }

  if (missingAreas.size > 0 || missingPackages.size > 0) {
    console.error("\nPre-flight check FAILED. Missing reference records in database:");
    if (missingAreas.size > 0) {
      console.error("  Missing Areas:");
      for (const [name, count] of missingAreas.entries()) {
        console.error(`    - "${name}" (${count} row(s))`);
      }
    }
    if (missingPackages.size > 0) {
      console.error("  Missing Packages:");
      for (const [name, count] of missingPackages.entries()) {
        console.error(`    - "${name}" (${count} row(s))`);
      }
    }
    console.error("\nAborting import. Zero changes were made to the database.");
    process.exit(1);
  }

  // Breakdown summary
  const areaCounts = new Map<string, number>();
  const packageCounts = new Map<string, number>();
  let createCount = 0;
  let updateCount = 0;

  for (const row of rows) {
    const matchedArea = areaMap.get(row.areaName.trim().toLowerCase())!;
    const matchedPackage = packageMap.get(row.packageName.trim().toLowerCase())!;

    areaCounts.set(
      matchedArea.name,
      (areaCounts.get(matchedArea.name) ?? 0) + 1
    );
    packageCounts.set(
      matchedPackage.name,
      (packageCounts.get(matchedPackage.name) ?? 0) + 1
    );

    if (existingPppoeSet.has(row.pppoeUsername)) {
      updateCount += 1;
    } else {
      createCount += 1;
    }
  }

  console.log(`\nTotal valid rows: ${rows.length}`);
  console.log("Breakdown by Area:");
  for (const [name, count] of Array.from(areaCounts.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    console.log(`  - ${name}: ${count}`);
  }
  console.log("Breakdown by Package:");
  for (const [name, count] of Array.from(packageCounts.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    console.log(`  - ${name}: ${count}`);
  }
  console.log("Matched by pppoeUsername:");
  console.log(`  - Will create: ${createCount}`);
  console.log(`  - Will update: ${updateCount}`);

  if (!execute) {
    console.log(
      "\nDRY RUN complete. No records were modified. Re-run with --execute to write to the database."
    );
    return;
  }

  console.log("\nExecuting subscriber upserts inside transaction...");

  await prisma.$transaction(
    async (tx) => {
      for (const row of rows) {
        const areaId = areaMap.get(row.areaName.trim().toLowerCase())!.id;
        const packageId = packageMap.get(
          row.packageName.trim().toLowerCase()
        )!.id;

        const payload = {
          organizationId: organization.id,
          fullName: row.fullName,
          pppoeUsername: row.pppoeUsername,
          phone: row.phone,
          cnicOrNationalId: row.cnicOrNationalId,
          address: row.address,
          areaId,
          packageId,
          status: row.status,
          connectionDate: row.connectionDate,
          notes: row.notes,
          isDeleted: false,
        };

        await tx.subscriber.upsert({
          where: {
            organizationId_pppoeUsername: {
              organizationId: organization.id,
              pppoeUsername: row.pppoeUsername,
            },
          },
          update: payload,
          create: payload,
        });
      }
    },
    { maxWait: 10000, timeout: 120000 }
  );

  console.log("Import completed successfully:");
  console.log(`  - Created: ${createCount}`);
  console.log(`  - Updated: ${updateCount}`);
  console.log(`  - Total processed: ${rows.length}`);
}

main()
  .catch((error) => {
    console.error("Import failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

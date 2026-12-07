# Database Schema Specification

## Standalone ISP Billing & Recovery Web Application (Phase 1)

## 1. Database & ORM Configuration

* **Database Engine:** PostgreSQL 16 (Local via Docker Compose; Production via Neon or Supabase).
* **ORM:** Prisma ORM (`prisma/schema.prisma`).
* **Monetary Precision:** All currency fields use `@db.Decimal(12, 2)` to guarantee exact arithmetic without floating-point rounding errors.
* **Primary Keys:** `cuid()` strings for all entities to keep URLs clean and prevent sequential ID enumeration.
* **Deletion Policy:** Financial records (`Bill`, `Payment`, `AuditLog`) and staff accounts (`User`) with history are **never hard-deleted**. Foreign keys use `onDelete: Restrict` on financial links to enforce referential integrity at the database level.

---

## 2. Entity Relationship Overview

* **User (Staff)** `1 ──< N` **Payment** (`collectedById` — permanently tracks who collected the money)
* **User (Staff)** `1 ──< N` **Bill** (`createdById`, `voidedById`)
* **User (Staff)** `1 ──< N` **AuditLog** (`actorId`)
* **Area** `1 ──< N` **Subscriber**
* **Package** `1 ──< N` **Subscriber**
* **Subscriber** `1 ──< N` **Bill**
* **Subscriber** `1 ──< N` **Payment**
* **Bill** `1 ──< N` **Payment** (supports multiple partial payments per bill)
* **CompanySetting** (Singleton configuration table for ISP branding and receipt details)

---

## 3. Complete Prisma Schema (`prisma/schema.prisma`)

Antigravity must implement this exact schema in `prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ==========================================
// ENUMS
// ==========================================

enum Role {
  ADMIN
  CASHIER
}

enum SubscriberStatus {
  ACTIVE
  SUSPENDED
  DISCONNECTED
}

enum BillType {
  MONTHLY
  AD_HOC
}

enum BillStatus {
  UNPAID
  PARTIAL
  PAID
  VOID
}

enum PaymentMethod {
  CASH
  BANK_TRANSFER
  MOBILE_WALLET
  CHEQUE
}

// ==========================================
// 1. COMPANY SETTINGS (SINGLETON)
// ==========================================

model CompanySetting {
  id             String   @id @default("default")
  ispName        String   @default("My ISP Network")
  phone          String?
  address        String?
  currencySymbol String   @default("Rs.")
  receiptFooter  String?  @default("Thank you for your payment!")
  logoUrl        String?
  updatedAt      DateTime @updatedAt
}

// ==========================================
// 2. STAFF USERS & COLLECTOR IDENTITY
// ==========================================

model User {
  id           String   @id @default(cuid())
  fullName     String
  email        String?  @unique
  phone        String?  @unique
  passwordHash String
  role         Role     @default(CASHIER)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  // Relations
  collectedPayments Payment[]  @relation("PaymentCollector")
  voidedPayments    Payment[]  @relation("PaymentVoider")
  createdBills      Bill[]     @relation("BillCreator")
  voidedBills       Bill[]     @relation("BillVoider")
  auditLogs         AuditLog[]

  @@index([role, isActive])
}

// ==========================================
// 3. AREAS / ZONES
// ==========================================

model Area {
  id          String   @id @default(cuid())
  name        String   @unique
  description String?
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  subscribers Subscriber[]
}

// ==========================================
// 4. INTERNET PACKAGES
// ==========================================

model Package {
  id           String   @id @default(cuid())
  name         String   @unique
  speedLabel   String   // e.g., "20 Mbps"
  monthlyPrice Decimal  @db.Decimal(12, 2)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  subscribers Subscriber[]
}

// ==========================================
// 5. SUBSCRIBERS
// ==========================================

model Subscriber {
  id               String           @id @default(cuid())
  fullName         String
  phone            String
  cnicOrNationalId String?
  address          String?
  areaId           String
  packageId        String
  customPrice      Decimal?         @db.Decimal(12, 2) // Overrides package.monthlyPrice if set
  pppoeUsername    String?          @unique
  macAddress       String?
  onuSerial        String?
  staticIp         String?
  status           SubscriberStatus @default(ACTIVE)
  connectionDate   DateTime         @default(now())
  notes            String?
  isDeleted        Boolean          @default(false)
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt

  // Relations
  area     Area      @relation(fields: [areaId], references: [id], onDelete: Restrict)
  package  Package   @relation(fields: [packageId], references: [id], onDelete: Restrict)
  bills    Bill[]
  payments Payment[]

  @@index([fullName])
  @@index([phone])
  @@index([areaId, status])
  @@index([status, isDeleted])
}

// ==========================================
// 6. BILLS (MONTHLY & AD-HOC)
// ==========================================

model Bill {
  id           String     @id @default(cuid())
  billNumber   String     @unique // e.g., "INV-202612-0001"
  subscriberId String
  billType     BillType   @default(MONTHLY)
  billingMonth String?    // Format: "YYYY-MM" (Required for MONTHLY bills)
  description  String     // e.g., "Monthly Internet - Dec 2026" or "New Router Installation"
  baseAmount   Decimal    @db.Decimal(12, 2)
  extraCharges Decimal    @default(0) @db.Decimal(12, 2)
  discount     Decimal    @default(0) @db.Decimal(12, 2)
  totalAmount  Decimal    @db.Decimal(12, 2) // baseAmount + extraCharges - discount
  paidAmount   Decimal    @default(0) @db.Decimal(12, 2)
  status       BillStatus @default(UNPAID)
  dueDate      DateTime
  voidReason   String?
  voidedById   String?
  voidedAt     DateTime?
  createdById  String
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt

  // Relations
  subscriber Subscriber @relation(fields: [subscriberId], references: [id], onDelete: Restrict)
  createdBy  User       @relation("BillCreator", fields: [createdById], references: [id], onDelete: Restrict)
  voidedBy   User?      @relation("BillVoider", fields: [voidedById], references: [id], onDelete: Restrict)
  payments   Payment[]

  @@index([subscriberId, status])
  @@index([billingMonth, status])
  @@index([dueDate, status])
}

// ==========================================
// 7. PAYMENTS & COLLECTOR LEDGER
// ==========================================

model Payment {
  id              String        @id @default(cuid())
  receiptNumber   String        @unique // e.g., "RCP-202612-0001"
  billId          String
  subscriberId    String
  amount          Decimal       @db.Decimal(12, 2)
  paymentMethod   PaymentMethod @default(CASH)
  referenceNumber String?       // Optional Bank/Wallet Trx ID
  notes           String?
  collectedById   String        // Automatically set from authenticated session.user.id
  isVoided        Boolean       @default(false)
  voidReason      String?
  voidedById      String?
  voidedAt        DateTime?
  paidAt          DateTime      @default(now())
  createdAt       DateTime      @default(now())

  // Relations
  bill        Bill       @relation(fields: [billId], references: [id], onDelete: Restrict)
  subscriber  Subscriber @relation(fields: [subscriberId], references: [id], onDelete: Restrict)
  collectedBy User       @relation("PaymentCollector", fields: [collectedById], references: [id], onDelete: Restrict)
  voidedBy    User?      @relation("PaymentVoider", fields: [voidedById], references: [id], onDelete: Restrict)

  @@index([collectedById, paidAt])
  @@index([subscriberId, paidAt])
  @@index([billId])
  @@index([paidAt, paymentMethod])
}

// ==========================================
// 8. IMMUTABLE AUDIT LOGS
// ==========================================

model AuditLog {
  id         String   @id @default(cuid())
  actorId    String
  action     String   // e.g., "PAYMENT_RECORDED", "BILL_VOIDED", "BULK_BILLS_GENERATED"
  entityType String   // e.g., "Payment", "Bill", "Subscriber", "User"
  entityId   String
  metadata   Json?
  createdAt  DateTime @default(now())

  actor User @relation(fields: [actorId], references: [id], onDelete: Restrict)

  @@index([entityType, entityId])
  @@index([actorId, createdAt])
  @@index([createdAt])
}
```

---

## 4. Database Constraints & Business Rules

1. **Staff Login Identifier Rule:**
   * At the application/Zod validation layer, every `User` must have at least one of `email` or `phone` populated. Both fields are `@unique` in PostgreSQL (PostgreSQL allows multiple `NULL` values in unique columns).
2. **Monthly Bill Idempotency (Preventing Duplicates):**
   * During bulk generation for a given `billingMonth` (`YYYY-MM`), the application queries existing non-voided `MONTHLY` bills for that month and skips those `subscriberId`s.
   * Additionally, add a raw SQL partial unique index in the initial Prisma migration to enforce this at the database level:
     ```sql
     CREATE UNIQUE INDEX unique_active_monthly_bill
     ON "Bill" ("subscriberId", "billingMonth")
     WHERE "billType" = 'MONTHLY' AND "status" != 'VOID';
     ```
3. **Remaining Balance & Arrears Calculation:**
   * `remainingBalance` for any non-voided bill is computed as `totalAmount - paidAmount`.
   * A subscriber's **Total Outstanding Arrears** is the sum of `(totalAmount - paidAmount)` across all their bills where `status IN ('UNPAID', 'PARTIAL')`.
   * When printing a receipt for a payment, `previousBalance` is calculated as the sum of unpaid balances on all *other* older bills for that subscriber, giving a clear breakdown without double-counting.
4. **Sequential Numbering:**
   * `billNumber`: `INV-YYYYMM-XXXX` (e.g., `INV-202612-0001`).
   * `receiptNumber`: `RCP-YYYYMM-XXXX` (e.g., `RCP-202612-0001`).

---

## 5. Initial Seed Data (`prisma/seed.ts`)

The seed script must be idempotent (`upsert`) and create:
1. **Default Company Settings** (`id: "default"`, `ispName: "FastNet ISP"`, `currencySymbol: "Rs."`).
2. **Default Admin Account:**
   * Full Name: `System Admin`
   * Email: `admin@isp.local`
   * Phone: `03000000000`
   * Password: `Admin@123` (hashed with `bcrypt`)
   * Role: `ADMIN`
3. **Sample Data (Development Only):** 2 Areas (`Sector A`, `Sector B`) and 2 Packages (`10 Mbps Home - 1500`, `25 Mbps Fiber - 3000`) to enable immediate testing after setup.
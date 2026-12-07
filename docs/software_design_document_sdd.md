# Software Design Document (SDD)

## Standalone ISP Billing & Recovery Web Application (Phase 1)

## 1. Architecture Overview

The application is designed as a **unified full-stack Next.js (App Router) monolith** written in TypeScript. There is no separate backend server to deploy or maintain; all business logic, database mutations, and RBAC checks execute securely on the server via **Next.js Server Actions** and **Route Handlers**.

### High-Level Layers
1. **Presentation Layer (Client & Server Components):** React Server Components (RSC) fetch initial paginated data directly from Prisma. Interactive forms, modals, and filters use Client Components styled with Tailwind CSS and Shadcn UI.
2. **Application Layer (Server Actions & Route Handlers):**
   * **Server Actions (`src/actions/*.ts`):** Handle all CRUD mutations, bulk billing, payment recording, and void operations with Zod validation and RBAC guards.
   * **Route Handlers (`src/app/api/**`):** Handle Auth.js endpoints (`/api/auth/[...nextauth]`) and streaming CSV exports (`/api/reports/overdue/export`).
3. **Data Access Layer (Prisma ORM):** Singleton Prisma client (`src/lib/prisma.ts`) communicating with PostgreSQL 16 (Docker locally; Neon/Supabase in production).
4. **Receipt Rendering Layer:**
   * **A4 PDF:** Client-side generation via `@react-pdf/renderer` (zero serverless memory overhead on Vercel's free tier).
   * **80mm Thermal Print:** Dedicated print-optimized route using CSS `@media print`.

---

## 2. Project Folder Structure

Antigravity must scaffold and maintain this exact directory structure:

```text
isp-billing/
├── docs/                           # Specification documents (PRD, SRS, Schema, SDD, UI, Design)
├── prisma/
│   ├── schema.prisma               # Exact schema from 03-DATABASE-SCHEMA.md
│   ├── seed.ts                     # Idempotent seed script (Admin, Settings, sample Areas/Packages)
│   └── migrations/                 # Versioned Prisma SQL migrations (including partial unique index)
├── public/                         # Static assets (default logo, icons)
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   └── login/page.tsx      # Staff login page (Email or Phone + Password)
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx          # Authenticated sidebar + topbar shell
│   │   │   ├── page.tsx            # Overview Dashboard (KPIs, recent payments)
│   │   │   ├── subscribers/        # List, Create, Edit, Detail/Ledger pages
│   │   │   ├── bills/              # Bills list, Bulk Generate modal, Ad-hoc bill modal
│   │   │   ├── payments/           # Payment history & quick-collect workflows
│   │   │   ├── reports/            # Overdue/Unpaid list & Daily Cash Handover report
│   │   │   ├── areas/              # Area/Zone CRUD (Admin)
│   │   │   ├── packages/           # Internet Package CRUD (Admin)
│   │   │   ├── staff/              # Staff account management (Admin)
│   │   │   ├── settings/           # ISP Company Settings (Admin)
│   │   │   └── audit-logs/         # Immutable system audit logs (Admin)
│   │   ├── receipts/
│   │   │   └── [id]/
│   │   │       └── print/page.tsx  # Standalone 80mm thermal print view (no dashboard shell)
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   └── reports/overdue/export/route.ts
│   │   ├── globals.css
│   │   └── layout.tsx
│   ├── actions/                    # Server Actions grouped by domain
│   │   ├── area.actions.ts
│   │   ├── bill.actions.ts
│   │   ├── package.actions.ts
│   │   ├── payment.actions.ts
│   │   ├── setting.actions.ts
│   │   ├── staff.actions.ts
│   │   └── subscriber.actions.ts
│   ├── components/
│   │   ├── ui/                     # Shadcn UI primitives
│   │   ├── layout/                 # Sidebar, Topbar, UserMenu
│   │   ├── receipts/               # ReceiptPdfDocument.tsx (A4) & ThermalReceipt.tsx (80mm)
│   │   └── [domain]/               # Domain-specific tables, forms, modals
│   ├── lib/
│   │   ├── auth.ts                 # Auth.js configuration & session helpers
│   │   ├── auth-guard.ts           # requireAuth() and requireAdmin() RBAC helpers
│   │   ├── audit.ts                # createAuditLog() helper
│   │   ├── billing-utils.ts        # Decimal formatting, sequential number generators
│   │   ├── prisma.ts               # Singleton PrismaClient
│   │   └── validators/             # Zod schemas for every domain
│   ├── middleware.ts               # Route protection (redirects unauthenticated users to /login)
│   └── types/                      # Shared TypeScript DTOs and ActionResult types
├── docker-compose.yml              # Local PostgreSQL 16 container
├── .env.example                    # Template environment variables
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## 3. Local Development & Docker Setup

### `docker-compose.yml`
Local development uses a single PostgreSQL 16 container with persistent volume storage:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: isp_billing_db
    restart: unless-stopped
    environment:
      POSTGRES_USER: isp_user
      POSTGRES_PASSWORD: isp_password
      POSTGRES_DB: isp_billing
    ports:
      - "5432:5432"
    volumes:
      - isp_pgdata:/var/lib/postgresql/data

volumes:
  isp_pgdata:
```

### Environment Variables (`.env.example`)
```env
# Local Docker PostgreSQL
DATABASE_URL="postgresql://isp_user:isp_password@localhost:5432/isp_billing?schema=public"

# Auth.js Secret (generate via: openssl rand -base64 32)
AUTH_SECRET="replace-with-secure-random-secret"
AUTH_TRUST_HOST="true"
```

---

## 4. Authentication & RBAC Design

### 4.1 Auth.js (NextAuth v5) Credentials Flow
* **Session Strategy:** `jwt` (stateless, fast, works seamlessly on Vercel Edge/Serverless without extra DB session lookups).
* **Login Identifier:** The login form accepts `identifier` (Email **or** Phone) and `password`.
* **Authorize Logic:**
  1. Normalize `identifier` (trim whitespace; lowercase if email).
  2. Query `prisma.user.findFirst({ where: { OR: [{ email: identifier }, { phone: identifier }] } })`.
  3. Reject if user does not exist or `user.isActive === false`.
  4. Verify `password` against `user.passwordHash` using `bcryptjs.compare`.
  5. Return `{ id, name: user.fullName, email: user.email, role: user.role }`.
* **JWT & Session Callbacks:** Attach `user.id` and `user.role` to both the JWT token and `session.user`.

### 4.2 Server-Side Authorization Guards (`src/lib/auth-guard.ts`)
Every Server Action and protected Route Handler must call one of these helpers as its very first line:
* `requireAuth()`: Verifies an active session exists and the user is still `isActive` in the database; returns `{ id, fullName, role }` or throws an Unauthorized error.
* `requireAdmin()`: Calls `requireAuth()` and verifies `role === "ADMIN"`; throws Forbidden otherwise.

### 4.3 Middleware (`src/middleware.ts`)
* Protects all routes under `/(dashboard)` and `/receipts`.
* Redirects unauthenticated requests to `/login`.
* Redirects authenticated users away from `/login` to `/`.

---

## 5. Server Action Contracts & Data Flow

### 5.1 Standardized Return Type
All Server Actions return a predictable discriminated union so the UI can handle errors cleanly without uncaught exceptions:

```ts
export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };
```

### 5.2 Core Action Modules

| Module | Key Actions | Access |
| :--- | :--- | :--- |
| `staff.actions.ts` | `createStaff`, `updateStaff`, `toggleStaffStatus`, `resetStaffPassword` | `ADMIN` |
| `area.actions.ts` | `createArea`, `updateArea`, `toggleAreaStatus` | `ADMIN` |
| `package.actions.ts` | `createPackage`, `updatePackage`, `togglePackageStatus` | `ADMIN` |
| `subscriber.actions.ts` | `createSubscriber`, `updateSubscriber`, `updateSubscriberStatus`, `softDeleteSubscriber` (`ADMIN` only) | `ADMIN` / `CASHIER` |
| `bill.actions.ts` | `generateBulkMonthlyBills`, `createAdHocBill`, `voidBill` (`ADMIN` only) | `ADMIN` / `CASHIER` |
| `payment.actions.ts` | `recordPayment`, `voidPayment` (`ADMIN` only) | `ADMIN` / `CASHIER` |
| `setting.actions.ts` | `updateCompanySettings` | `ADMIN` |

### 5.3 CSV Export Route Handler
* `GET /api/reports/overdue/export?month=YYYY-MM&areaId=...&status=...`
* Validates session via `requireAuth()`.
* Queries matching unpaid/partial bills and returns a `text/csv` attachment with `Content-Disposition: attachment; filename="overdue-YYYY-MM.csv"`.

---

## 6. Financial Integrity & Decimal Handling

### 6.1 Prisma `Decimal` Serialization Rule
Next.js cannot pass raw Prisma `Decimal` objects directly from Server Components to Client Components.
* **Rule:** All monetary `Decimal` fields must be converted to `number` (or formatted `string`) in a dedicated serializer/DTO mapper before passing to Client Components.
* All financial calculations on the server must use Prisma `Decimal` arithmetic (`new Prisma.Decimal(...)`) before persisting to PostgreSQL.

### 6.2 Atomic Payment Recording (`recordPayment`)
Executed inside `prisma.$transaction`:
1. Fetch the target `Bill` and verify `status !== "VOID"` and `status !== "PAID"`.
2. Compute `remaining = bill.totalAmount.minus(bill.paidAmount)`.
3. Validate `amount > 0` and `amount <= remaining`.
4. Generate sequential `receiptNumber` (`RCP-YYYYMM-XXXX`).
5. Insert `Payment` with **`collectedById: session.user.id`** (never accepted from client input).
6. Update `Bill`: `paidAmount = bill.paidAmount + amount`; set `status = "PAID"` if `paidAmount == totalAmount`, else `"PARTIAL"`.
7. Insert `AuditLog` (`action: "PAYMENT_RECORDED"`).
8. Revalidate affected paths (`revalidatePath("/bills")`, `/payments`, `/subscribers/[id]`, `/`).

### 6.3 Atomic Bulk Billing (`generateBulkMonthlyBills`)
1. Query all `Subscriber` records where `status = "ACTIVE"` and `isDeleted = false`, including their `package`.
2. Query existing non-voided `MONTHLY` bills for `billingMonth` to build a `Set<string>` of already-billed `subscriberId`s.
3. Filter out already-billed subscribers.
4. Determine the starting sequence number for `INV-YYYYMM-XXXX`.
5. Build the batch array using `customPrice ?? package.monthlyPrice` and insert via `prisma.bill.createMany({ data, skipDuplicates: true })`.
6. Write a single `AuditLog` (`action: "BULK_BILLS_GENERATED"`) recording `billingMonth`, `generatedCount`, and `skippedCount`.

---

## 7. Receipt Generation Architecture

### 7.1 A4 PDF Download (`@react-pdf/renderer`)
* Component: `src/components/receipts/ReceiptPdfDocument.tsx` (Client Component).
* Triggered via a **Download PDF** button on the Payment Confirmation Modal, Payments Table, or Subscriber Ledger.
* Renders directly in the user's browser using `@react-pdf/renderer`'s `pdf(<ReceiptPdfDocument ... />).toBlob()` and triggers a file download (`Receipt-RCP-202612-0001.pdf`).
* **Why client-side:** Avoids Puppeteer/Chromium bundle size limits and cold-start timeouts on Vercel's free tier.

### 7.2 80mm Thermal Printer View
* Route: `/receipts/[id]/print` (clean layout without sidebar or navigation).
* Uses strict print CSS:
  ```css
  @media print {
    @page { size: 80mm auto; margin: 2mm; }
    .no-print { display: none !important; }
  }
  ```
* Includes a top toolbar (`.no-print`) with **Print Receipt** (`window.print()`) and **Back** buttons.

---

## 8. Vercel Production Deployment Strategy

* **Build Command:** `npx prisma generate && next build`
* **Database Migrations:** Run `npx prisma migrate deploy` against the production Neon/Supabase PostgreSQL database before or during deployment.
* **Connection Pooling:** Use Neon/Supabase's pooled `DATABASE_URL` for runtime queries and `DIRECT_URL` (optional in `schema.prisma`) for migrations if required by the provider.
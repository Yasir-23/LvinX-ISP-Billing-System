# LvinX ISP Billing System

A standalone full-stack **ISP Billing, Arrears Tracking & Cash Recovery** web application built for local Internet Service Providers. It manages subscribers, service areas, internet packages, monthly bulk & manual billing, carried-forward arrears, atomic payment collection with collector accountability, 80mm thermal receipts, CSV financial reports, and Admin audit logs.

---

## Key Features

- **Role-Based Access Control (RBAC):**
  - Strictly single **Admin** account with full access to Staff management, Areas, Packages, Company Settings, Bill/Payment voiding, All-Staff Collection Reports, and Audit Logs.
  - **Cashier** accounts can manage subscribers, generate monthly/manual bills, record payments (automatically attributed to the logged-in collector), print receipts, export overdue lists, and view their own collections.
- **Session Security:**
  - Auth.js v5 JWT sessions with email or phone login (`bcryptjs` password hashing) and **24-hour maximum session lifetime**.
  - Client-side **1-hour inactivity auto-logout** (`SessionTimeoutGuard`) with friendly timeout notice on `/login`.
- **Subscribers & Connection Details:**
  - Server-paginated directory (`25 / 50 / 100` rows per page) with search by Name, Phone, or PPPoE Username and filters by Area, Package, and Status (`ACTIVE`, `SUSPENDED`, `DISCONNECTED`).
  - Optional per-subscriber custom price overrides, connection details (PPPoE, MAC, ONU Serial, Static IP), and full billing/payment history ledger on `/subscribers/[id]`.
- **Billing Engine & Arrears Carry-Forward:**
  - Idempotent **Bulk Monthly Billing** for all `ACTIVE` subscribers using database partial unique indexes (`INV-YYYYMM-XXXX`), honoring custom price overrides.
  - **Manual Bills** for installation fees, router replacements, or extra charges with discount validation.
  - **Option A Ledger Arrears:** Automatically computes prior unpaid/partial balances (`previousBalance`) without double-counting into current bill totals.
  - Admin-only bill voiding with mandatory reason (blocked if active payments exist).
- **Payments & 80mm Printable Receipts:**
  - Atomic payment recording (`RCP-YYYYMM-XXXX`) binding `collectedById` to the authenticated user, supporting full and partial payments (`UNPAID` → `PARTIAL` → `PAID`) and blocking overpayment or payments on voided bills.
  - Quick **Pay** button directly on `/bills` rows and **+ Record Payment** modal on `/payments`.
  - Standalone 80mm thermal print-ready receipt view (`/receipts/[id]/print` and `/payments/[id]/receipt`) with company branding, collector name, voided watermark, and `@media print` styling.
  - Admin-only payment voiding that reverses collected amounts and reverts bill status accurately.
- **Financial Reports, CSV Exports & Audit Logs:**
  - Tabbed `/reports` view: **Collections** (date range, collector handover breakdown, method summary), **Defaulters / Pending** (area & minimum balance filters), and **Monthly Summary** (per-area collection rate breakdown).
  - Protected `GET /api/reports/export` CSV downloads with RFC 4180 escaping and spreadsheet formula-injection protection (`=`, `+`, `-`, `@`).
  - Admin-only `/audit-logs` viewer with search, Actor/Action/Record filters, formatted JSON detail modal, and pagination.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack, TypeScript)
- **Authentication:** Auth.js v5 (`next-auth@5` Credentials provider, JWT strategy)
- **Database & ORM:** PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`, `pg`)
- **Validation:** Zod
- **UI & Styling:** Tailwind CSS v4, Shadcn / Base UI primitives (`@base-ui/react`), Lucide icons, Sonner toasts
- **Testing:** Vitest + React Testing Library (`jsdom`)

---

## Local Setup

### 1. Prerequisites

- **Node.js** 20+ and **npm**
- **Docker** (for local PostgreSQL 16) or a managed PostgreSQL instance

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and set your database URL and auth secret:

```bash
cp .env.example .env
```

Required variables in `.env`:

```env
DATABASE_URL="postgresql://isp_user:isp_password@localhost:5432/isp_billing?schema=public"
AUTH_SECRET="replace-with-secure-random-secret"
AUTH_TRUST_HOST="true"
NEXT_PUBLIC_APP_NAME="ISP Billing Portal"
```

Generate a strong secret for `AUTH_SECRET`:

```bash
openssl rand -base64 32
```

### 4. Start PostgreSQL & Run Migrations + Seed

```bash
docker compose up -d
npx prisma migrate deploy
npx prisma db seed
```

### 5. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Default Seeded Credentials

`npx prisma db seed` creates the following starter accounts:

| Role | Name | Email | Phone | Default Password |
| :--- | :--- | :--- | :--- | :--- |
| `ADMIN` | System Admin | `admin@isp.local` | `03001111111` | `Admin@123` |
| `CASHIER` | Ejaz | `ejaz@isp.local` | `03002222222` | `Staff@123` |

> **Security Note:** Change the default Admin and Cashier passwords immediately in production (or update them before deploying).

---

## Testing & Production Build

Run the full automated test suite (Vitest backend integration + jsdom UI component tests):

```bash
npm test
```

Run TypeScript type-checking and build for production:

```bash
npx tsc --noEmit
npm run build
npm start
```

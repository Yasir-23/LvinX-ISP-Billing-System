# LvinX ISP Billing System — v2 Specification (Multi-Tenant + Super Admin)

## 1. Goal & Scope
Upgrade LvinX from a single-ISP billing app to a **Multi-Tenant SaaS** platform with a **3-tier RBAC hierarchy** (`SUPER_ADMIN`, `ADMIN`, `CASHIER`). Multiple ISPs share one Next.js app and one PostgreSQL database with strict `organizationId` data isolation.

**Git & Deployment Rule:**
- All development and testing MUST happen on a new feature branch (e.g., `feat/v2-multi-tenant`) against the local Docker PostgreSQL database.
- Do **NOT** push to `main` or touch the production Neon database until every batch is verified locally.

---

## 2. 3-Tier RBAC Hierarchy

| Role | `organizationId` | Access Scope |
| :--- | :--- | :--- |
| **`SUPER_ADMIN`** | `null` | Platform-wide control via `/super-admin`. Can create ISPs (Organizations), create/manage ISP Admins, suspend/activate an ISP, and view cross-ISP staff & billing summaries. Redirected from `/` to `/super-admin`. |
| **`ADMIN`** | Required (`org.id`) | Full control **strictly within their own Organization** (`/`, `/subscribers`, `/bills`, `/payments`, `/reports`, `/areas`, `/packages`, `/staff`, `/settings`, `/audit-logs`). Zero visibility into other ISPs. |
| **`CASHIER`** | Required (`org.id`) | Operational access **strictly within their own Organization** (`/`, `/subscribers`, `/bills`, `/payments`, `/reports` scoped to own collections). Blocked from admin-only routes. |

---

## 3. Database Schema Changes (`prisma/schema.prisma`)

### 3.1 New Enum & Model
- Add `SUPER_ADMIN` to `enum Role` (`SUPER_ADMIN`, `ADMIN`, `CASHIER`).
- Add `enum OrganizationStatus { ACTIVE, SUSPENDED }`.
- Add `model Organization`:
  - `id String @id @default(cuid())`
  - `name String`
  - `slug String @unique`
  - `status OrganizationStatus @default(ACTIVE)`
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - Relations: `settings CompanySetting?`, `users User[]`, `areas Area[]`, `packages Package[]`, `subscribers Subscriber[]`, `bills Bill[]`, `payments Payment[]`, `auditLogs AuditLog[]`.

### 3.2 Tenant Scoping (`organizationId`) & Unique Constraints
Add `organizationId` foreign key (`onDelete: Restrict`) and update unique constraints as follows:

| Model | `organizationId` | Unique Constraint Change |
| :--- | :--- | :--- |
| **`CompanySetting`** | `String @unique` (Required) | Change `id` from `@default("default")` to `@default(cuid())`. Query by `organizationId` instead of `id: "default"`. |
| **`User`** | `String?` (Nullable: `null` for `SUPER_ADMIN`) | Keep `email` and `phone` globally `@unique` so login works without selecting an ISP first. |
| **`Area`** | `String` (Required) | Change `name @unique` → `@@unique([organizationId, name])`. |
| **`Package`** | `String` (Required) | Change `name @unique` → `@@unique([organizationId, name])`. |
| **`Subscriber`** | `String` (Required) | Change `pppoeUsername @unique` → `@@unique([organizationId, pppoeUsername])`. |
| **`Bill`** | `String` (Required) | Change `billNumber @unique` → `@@unique([organizationId, billNumber])`. Keep raw SQL partial index `unique_active_monthly_bill`. |
| **`Payment`** | `String` (Required) | Change `receiptNumber @unique` → `@@unique([organizationId, receiptNumber])`. |
| **`AuditLog`** | `String` (Required) | Add `@@index([organizationId, createdAt])`. |

### 3.3 Safe Migration Strategy (Zero Data Loss for Existing Production Data)
Because ISP #1 already has 286 live subscribers in Neon, migrations MUST be production-safe:
1. Migration SQL creates `Organization`, adds `SUPER_ADMIN` to `Role`, adds `organizationId` as nullable first, inserts ISP #1 (`slug: "default-isp"`, name from existing `CompanySetting.ispName`), backfills `organizationId` on all existing rows, and then enforces `NOT NULL` + composite unique constraints in the same migration (or a clean 2-step migration).
2. Update `prisma/seed.ts` to seed a `SUPER_ADMIN` account plus a demo Organization with its `CompanySetting`, `ADMIN`, `CASHIER`, `Area`, `Package`, and `Subscriber` records.

---

## 4. Auth, Session & Proxy (`src/auth*.ts`, `src/proxy.ts`, `src/lib/auth-helpers.ts`)

1. **JWT & `session.user` (`src/types/next-auth.d.ts`, `src/auth.config.ts`):**
   - Add `organizationId: string | null` and `organizationName: string | null`.
2. **Active Organization Check (`verifyCredentials` & `requireAuth`):**
   - When `user.role !== Role.SUPER_ADMIN`, verify `user.organization?.status === "ACTIVE"`. If an ISP is `SUSPENDED`, block login and invalidate active requests immediately.
3. **Auth Helpers (`src/lib/auth-helpers.ts`):**
   - `requireSuperAdmin()`: verifies `role === Role.SUPER_ADMIN`.
   - `requireTenantAuth()`: verifies `role` is `ADMIN` or `CASHIER`, `organizationId` is non-null, and `organization.status === "ACTIVE"`. Returns `{ user, organizationId }`.
   - `requireTenantAdmin()`: same as above + `role === Role.ADMIN`.
4. **Route Proxy (`src/proxy.ts`):**
   - `/super-admin` & `/super-admin/*`: allow `SUPER_ADMIN` only; redirect others to `/`.
   - `SUPER_ADMIN` visiting `/` (or tenant operational routes): redirect to `/super-admin`.
   - `ADMIN_ONLY_ROUTES` (`/staff`, `/settings`, `/audit-logs`, `/areas`, `/packages`): allow `ADMIN` only.
5. **Login Page (`src/app/(auth)/login/page.tsx`):**
   - Remove the `CompanySetting` (`"default"`) DB query on `/login`; display generic platform branding (`"LvinX ISP Billing"`).

---

## 5. Tenant Data Isolation (Server Actions, Libs, Pages & API)

Every tenant query and mutation MUST derive `organizationId` strictly from the authenticated session (`requireTenantAuth()` / `requireTenantAdmin()`), **never** from client-supplied form/query parameters:
- **Lib helpers (`src/lib/`):** Update `dashboard.ts`, `subscribers.ts`, `bills.ts`, `payments.ts`, `reports.ts` to accept `organizationId: string` and include `organizationId` in every `where` clause and every `CompanySetting` lookup (`where: { organizationId }`).
- **Server Actions (`src/actions/`):** Update `areas.ts`, `packages.ts`, `staff.ts`, `settings.ts`, `subscribers.ts`, `bills.ts`, `payments.ts` to scope all reads, writes, `findFirst`/`findUnique` ownership checks, and `AuditLog` entries by `organizationId`.
- **API Route (`src/app/api/reports/export/route.ts`):** Use `requireTenantAuth()` and pass `organizationId` into all report helpers and `CompanySetting` lookup.
- **Standalone Receipt Pages (`/receipts/[id]/print`, `/payments/[id]/receipt`):** Verify the payment belongs to `session.user.organizationId` (or allow `SUPER_ADMIN`).
- **Layout (`src/app/(dashboard)/layout.tsx`):** Fetch `CompanySetting` by `organizationId` for tenant users; show `"LvinX Platform"` for `SUPER_ADMIN`.

---

## 6. Super Admin Portal (`/super-admin`)

### 6.1 Navigation (`Sidebar.tsx`)
- When `role === "SUPER_ADMIN"`, show dedicated Super Admin navigation:
  - **Overview / ISPs** (`/super-admin`)
  - *(Hide tenant-only links like Subscribers, Bills, Payments, Areas, Packages, Settings.)*

### 6.2 Super Admin Pages & Server Actions (`src/actions/super-admin.ts`)
1. **`/super-admin` (Platform Dashboard):**
   - KPI Cards: Total ISPs, Active ISPs, Total Subscribers (all ISPs), Total Revenue Collected (all ISPs).
   - **Organizations Table:** ISP Name, Slug, Status badge (`ACTIVE` / `SUSPENDED`), Admin count, Staff count, Subscriber count, Total Billed / Collected, Created Date, and Actions (**View Details**, **Suspend / Activate**).
   - **Create New ISP Modal:** Form for ISP Name, Slug, Currency Symbol (default `Rs.`), plus initial Admin Name, Email, Phone, and Password. Atomically creates `Organization` + `CompanySetting` + `User (ADMIN)`.
2. **`/super-admin/organizations/[id]` (ISP Detail View):**
   - Shows ISP profile, status toggle, and billing summary (Total Subscribers, Active Subscribers, Unpaid Bills, Total Collected).
   - **Admins & Staff Table:** Lists all `ADMIN` and `CASHIER` users in that ISP with ability to **Add New Admin**, **Toggle User Active/Inactive**, and **Reset Password**.

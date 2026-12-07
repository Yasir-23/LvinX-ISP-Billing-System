# Software Requirements Specification (SRS)

## Standalone ISP Billing & Recovery Web Application (Phase 1)

## 1. Purpose & Scope

This document defines the exact functional rules, mathematical formulas, role permissions, validation constraints, and non-functional requirements for the Standalone ISP Billing & Recovery Web Application. It serves as the technical contract for database design (`03-DATABASE-SCHEMA.md`) and system implementation (`04-SDD.md`).

---

## 2. Authentication, Staff Accounts & Collector Accountability

### FR-1.1 Staff Account Provisioning (Admin Only)
* Only an `ADMIN` can create, edit, deactivate, or reset passwords for staff accounts (`ADMIN` or `CASHIER`).
* Public self-registration is strictly disabled.
* Required fields when creating a staff member:
  * **Full Name** (e.g., `Ejaz Ahmed`)
  * **Email** (unique, optional if phone is provided, or both required—at least one unique login identifier must exist)
  * **Phone Number** (unique, normalized string)
  * **Password** (set by Admin; hashed using `bcrypt` with cost factor $\ge 10$ before storage)
  * **Role** (`ADMIN` or `CASHIER`)
  * **Status** (`ACTIVE` or `INACTIVE`)

### FR-1.2 Staff Login (Email or Phone)
* Staff members log in via a single identifier field (**Email or Phone**) plus their **Password**.
* Deactivated (`INACTIVE`) staff accounts must be immediately blocked from logging in, while preserving all historical payment records they previously collected.
* Staff accounts are **never hard-deleted** if they have any associated payment or audit records.

### FR-1.3 Strict Collector Attribution ("Who Holds the Money")
* Every payment recorded in the system **must** automatically capture `collectedById` from the authenticated server-side session (`session.user.id`).
* The frontend **must not** allow a `CASHIER` to spoof or select a different collector when marking a bill as paid.
* The collector's identity (Full Name + Timestamp) must be visibly displayed in:
  1. The **Subscriber's Billing History / Ledger** (e.g., *"Paid Rs. 2,000 — Collected by Ejaz on 05 Dec 2026"*).
  2. The **Bill Details View**.
  3. The **Printable/Downloadable Receipt** (A4 PDF & 80mm Thermal).
  4. The **Daily Cash Collection & Handover Report** (grouped by staff member so the Admin knows the exact cash-in-hand each staff member owes the office).

---

## 3. Role-Based Access Control (RBAC) Matrix

All permissions must be enforced **server-side** (in Server Actions and Route Handlers), not just hidden in the UI.

| Capability / Module | `ADMIN` | `CASHIER` |
| :--- | :---: | :---: |
| Login / Logout / View Own Profile | Yes | Yes |
| Manage Staff Accounts (Create, Edit, Deactivate, Reset Password) | Yes | No |
| Manage Company Settings (ISP Name, Logo, Address, Currency, Receipt Footer) | Yes | No |
| Manage Areas / Zones (Create, Edit, Archive) | Yes | Read-Only |
| Manage Internet Packages (Create, Edit, Activate/Deactivate) | Yes | Read-Only |
| Subscribers (Create, Edit, Change Status) | Yes | Yes |
| Subscribers (Delete) | Soft-Delete Only | No |
| Trigger Bulk Monthly Bill Generation | Yes | Yes |
| Create Manual / Ad-Hoc Bill | Yes | Yes |
| Void / Cancel a Bill or Adjust Amount | Yes | No |
| Record Full or Partial Payment | Yes | Yes |
| Delete / Reverse a Recorded Payment | Void with Reason Only | No |
| Download A4 PDF / Print 80mm Thermal Receipt | Yes | Yes |
| Export Overdue / Unpaid List (CSV) | Yes | Yes |
| View Daily Cash Collection Report (All Staff) | Yes | Own Collections Only |
| View System Audit Logs | Yes | No |

---

## 4. Core Functional Requirements

### FR-2: Area / Zone & Package Management
* **Areas:** Each area has a unique `name` (e.g., `Sector G-11`, `Main Market`). Areas with assigned subscribers cannot be hard-deleted; they can only be deactivated.
* **Packages:** Each package has a `name` (e.g., `20 Mbps Fiber`), `speedLabel` (e.g., `20 Mbps`), `monthlyPrice` (non-negative decimal), and `isActive` flag. Updating a package's price affects **future** generated bills only and must never retroactively alter past bills.

### FR-3: Subscriber Directory
* Required fields: `fullName`, `phone`, `areaId`, `packageId`, `status` (`ACTIVE`, `SUSPENDED`, `DISCONNECTED`).
* Optional fields: `cnicOrNationalId`, `address`, `customPrice` (overrides package price if set), `connectionDate`, `notes`.
* Plain-text Network Reference fields (for manual handoff to network team): `pppoeUsername` (unique if provided), `macAddress`, `onuSerial`, `staticIp`.
* Search & Filter: Staff must be able to search subscribers instantaneously by Name, Phone, or `pppoeUsername`, and filter by `Area`, `Package`, and `Status`.

### FR-4: Billing Engine & Arrears Carry-Forward Math

#### 4.1 Monthly Bulk Generation
* Staff selects a `billingMonth` in `YYYY-MM` format (e.g., `2026-12`) and a `dueDate`.
* The system queries all subscribers with `status = ACTIVE` who do **not** already have a `MONTHLY` bill for that `billingMonth`.
* **Idempotency Rule:** Re-running bulk generation for the same `YYYY-MM` must skip subscribers who already have a bill for that month and only generate bills for newly added `ACTIVE` subscribers. It must never create duplicates.

#### 4.2 Exact Financial Formulas
All monetary values must be stored using exact decimal precision (`DECIMAL(12, 2)`), never floating-point numbers.

For a subscriber's new monthly bill:
1. **Base Charge ($C_{\text{base}}$):**
   $$C_{\text{base}} = \text{subscriber.customPrice} \neq \text{null} \;?\; \text{subscriber.customPrice} : \text{package.monthlyPrice}$$
2. **Previous Arrears ($A_{\text{prev}}$):**
   Calculated as the sum of unpaid balances from all prior non-voided bills for that subscriber:
   $$A_{\text{prev}} = \sum (\text{priorBill.remainingBalance})$$
   *(Note: To prevent double-counting arrears across multiple open bills, when a new monthly bill carries forward prior unpaid balances, the system must track arrears via a clean ledger or mark carried-forward balances explicitly. The exact mechanism is locked in `03-DATABASE-SCHEMA.md`: **Option A — Bill-Level Ledger**, where each bill tracks its own `totalAmount`, `paidAmount`, and `remainingBalance`, and the subscriber's **Total Outstanding Balance** is the sum of `remainingBalance` across all `UNPAID` / `PARTIAL` bills, while the printed receipt displays `Previous Unpaid Balance` + `Current Bill` = `Total Payable`.)*
3. **Bill Total ($T_{\text{bill}}$):**
   $$T_{\text{bill}} = C_{\text{base}} + \text{extraCharges} - \text{discount}$$
4. **Remaining Balance ($R_{\text{bill}}$):**
   $$R_{\text{bill}} = T_{\text{bill}} - \text{paidAmount}$$

#### 4.3 Bill Status Transitions
A bill's `status` is automatically derived from `paidAmount` and `T_bill`:
* `UNPAID`: $\text{paidAmount} = 0$
* `PARTIAL`: $0 < \text{paidAmount} < T_{\text{bill}}$
* `PAID`: $\text{paidAmount} = T_{\text{bill}}$
* `VOID`: Explicitly cancelled by an `ADMIN` with a mandatory `voidReason`. Voided bills are excluded from all revenue and arrears calculations.

#### 4.4 Ad-Hoc / Manual Bills
* Staff can create one-off bills (`billType = AD_HOC`) for installation fees, router hardware, or cable charges with a custom description and amount.

### FR-5: Payment Recording & Partial Payments
* Staff selects an `UNPAID` or `PARTIAL` bill and enters:
  * `amount` (must be $> 0$ and $\le \text{bill.remainingBalance}$)
  * `paymentMethod` (`CASH`, `BANK_TRANSFER`, `MOBILE_WALLET`, `CHEQUE`)
  * `referenceNumber` (optional, e.g., Bank/Wallet Trx ID)
  * `notes` (optional)
* **Atomic Execution:** Recording a payment must run inside a single database transaction that:
  1. Inserts the `Payment` record with `collectedById = session.user.id` and a unique sequential `receiptNumber` (e.g., `RCP-202612-0001`).
  2. Increments `bill.paidAmount` and recalculates `bill.status` (`PARTIAL` or `PAID`).
  3. Writes an `AuditLog` entry.
* Overpayment beyond `remainingBalance` is rejected with a clear validation error.

### FR-6: Receipts (A4 PDF & 80mm Thermal)
* Every recorded payment generates a verifiable receipt accessible immediately after payment and anytime later from the Payments or Subscriber Ledger page.
* **Mandatory Receipt Fields:**
  * ISP Company Name, Phone, Address (from Company Settings)
  * Unique Receipt Number & Payment Date/Time
  * Subscriber Name, Phone, Area, and `pppoeUsername`
  * Billing Month / Description
  * Bill Amount, Previous Balance (if any), **Amount Paid Now**, and **Remaining Balance**
  * Payment Method & Reference Number
  * **Collected By:** Staff Full Name (e.g., `Ejaz Ahmed`)
* **Output Modes:**
  * **Download A4 PDF:** Generated cleanly via `@react-pdf/renderer`.
  * **Print 80mm Thermal:** Dedicated print-optimized view using CSS `@media print` (`@page { size: 80mm auto; margin: 0; }`).

### FR-7: Reports & Exports
1. **Overdue / Unpaid List:**
   * Filter by `billingMonth`, `areaId`, and `status` (`UNPAID`, `PARTIAL`).
   * Displays Subscriber Name, Phone, `pppoeUsername`, Area, Bill Amount, Paid, Remaining Due.
   * One-click **Export to CSV** for handoff to the network admin.
2. **Daily Cash Collection & Staff Handover Report:**
   * Filter by `dateRange` (defaults to Today), `collectedById` (Staff Member), and `paymentMethod`.
   * Displays summary cards per staff member: **Total Cash Collected**, **Total Bank/Wallet Collected**, and **Grand Total Collected**.
   * Lists every individual payment transaction under that staff member so the Admin can verify cash-in-hand line by line.

### FR-8: Audit Logging
* The system must maintain an immutable `AuditLog` table recording:
  * `PAYMENT_RECORDED`
  * `PAYMENT_VOIDED`
  * `BILL_VOIDED`
  * `BULK_BILLS_GENERATED`
  * `STAFF_CREATED` / `STAFF_UPDATED` / `STAFF_DEACTIVATED`
* Each log captures `actorId`, `action`, `entityType`, `entityId`, `metadata` (JSON snapshot), and `createdAt`.

---

## 5. Non-Functional Requirements (NFR)

* **Data Integrity:** All financial mutations use PostgreSQL ACID transactions (`prisma.$transaction`). Foreign keys prevent orphaned records.
* **Security:**
  * Passwords hashed with `bcrypt`.
  * Sessions managed via signed, HTTP-only cookies (Auth.js).
  * Input validation on every Server Action / API endpoint using `Zod`.
* **Performance:**
  * Bulk bill generation for 1,000+ active subscribers must complete in under 5 seconds using batched database operations (`createMany`).
  * All list views (Subscribers, Bills, Payments) must implement server-side pagination (default 25 rows per page).
* **Environment Portability:**
  * Local development runs against a containerized PostgreSQL 16 instance via `docker-compose.yml`.
  * Production deploys with zero code changes to Vercel (Next.js) + Neon/Supabase (PostgreSQL) via standard `DATABASE_URL` environment variables.
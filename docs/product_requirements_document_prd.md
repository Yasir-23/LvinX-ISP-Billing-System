# Product Requirements Document (PRD)
## Standalone ISP Billing & Recovery Web Application (Phase 1)

---

## 1. Product Overview & Vision
This application is a standalone, browser-based **ISP Billing & Cash Recovery Portal** designed for small-to-medium Internet Service Providers (ISPs). 

It serves as the **single source of truth for subscribers, monthly billing, arrears tracking, cash collection, and receipt generation**, replacing error-prone spreadsheets and paper registers. By intentionally decoupling financial billing from live network hardware in Phase 1, the system eliminates network outage risks while solving the primary operational pain point: revenue leakage and cash reconciliation.

---

## 2. Target Users & Roles
The system is strictly an internal staff portal with two defined roles:

| Role | Description | Primary Responsibilities |
| :--- | :--- | :--- |
| **Admin (Owner / Manager)** | Full system access | Manage staff accounts, configure areas/zones and internet packages, void/adjust bills, review daily cash handovers, and view full financial reports. |
| **Cashier (Billing / Recovery Staff)** | Restricted operational access | Add/edit subscribers, generate monthly bills, record full/partial payments, download/print receipts, and export overdue lists. **Cannot** delete past payment records or modify system settings. |

---

## 3. Core Business Workflows

1. **Subscriber Onboarding:** Staff registers a customer with personal details, Area/Zone, assigned Internet Package, custom price override (if applicable), and plain-text network references (PPPoE username, Router/ONU MAC or Serial, Static IP).
2. **Monthly Bulk Billing:** At the start of each billing cycle, staff triggers one-click bulk bill generation for all `ACTIVE` subscribers. The system prevents duplicate bills for the same month and automatically carries forward any unpaid balance (arrears) from prior periods.
3. **Payment Collection & Receipting:** When a subscriber pays (Cash, Bank Transfer, Mobile Wallet, or Cheque), staff records a full or partial payment, adds an optional transaction reference/note, and immediately downloads an **A4 PDF receipt** or prints an **80mm thermal counter receipt**.
4. **Overdue Disconnection Handoff:** After the monthly due date, staff filters the **Unpaid / Overdue List** by Month and Area/Zone and exports it (CSV/PDF) to hand off to the network administrator for manual disconnection in MikroTik/OLT.
5. **Service Restoration:** Once a suspended subscriber clears their dues, staff marks the bill paid, updates the subscriber status back to `ACTIVE`, and notifies the network team to re-enable the connection.
6. **End-of-Day Cash Reconciliation:** Admin reviews the **Daily Cash Collection Report** grouped by Cashier and Payment Method to verify physical cash-in-hand against bank/wallet transfers.

---

## 4. Phase 1 Feature Scope (In-Scope)

### 4.1 Authentication & Staff Management
* Email/password login for internal staff stored locally in PostgreSQL (no external auth providers).
* Role-based access control (`ADMIN`, `CASHIER`).
* Automatic attribution of every payment and bill action to the logged-in staff member (`collectedBy`).

### 4.2 Area / Zone Management
* CRUD for geographic service areas, sectors, or neighborhoods to organize subscribers for field recovery agents.

### 4.3 Internet Packages Management
* CRUD for broadband/fiber plans (e.g., Plan Name, Download/Upload Speed label, Monthly Price, Active/Inactive status).

### 4.4 Subscriber Directory
* Complete subscriber profiles: Full Name, Phone, National ID/CNIC, Street Address, Area/Zone, Package, Custom Price Override, Connection Date.
* Plain-text Network Reference fields: `pppoeUsername`, `macAddress`, `onuSerial`, `staticIp`.
* Connection Statuses: `ACTIVE`, `SUSPENDED`, `DISCONNECTED` (only `ACTIVE` subscribers are included in bulk monthly billing).

### 4.5 Billing Engine
* **One-Click Bulk Monthly Generation:** Generates bills for all `ACTIVE` subscribers for a selected `YYYY-MM` billing period with idempotency (no duplicate bills per subscriber per month).
* **Automatic Arrears Carry-Forward:** Unpaid balances from previous bills roll into the current bill's total due.
* **Ad-Hoc / Manual Bills:** Support for one-time charges (installation fee, router purchase, cable charges).

### 4.6 Payments & Receipts
* Support for **Full** and **Partial** payments against any unpaid/partially paid bill.
* Payment method tagging (`CASH`, `BANK_TRANSFER`, `MOBILE_WALLET`, `CHEQUE`) + optional reference number and notes.
* **Downloadable A4 PDF Receipt** (generated client-side/browser-safe) and **80mm Thermal Receipt** print layout containing: ISP Company Name/Logo, Receipt #, Date/Time, Customer Name, PPPoE ID, Billing Month, Previous Arrears, Current Charges, Amount Paid, Remaining Balance, and Cashier Name.

### 4.7 Dashboards & Reporting
* **Overview Dashboard:** Total Active Subscribers, Current Month Billed, Current Month Collected, Total Pending Arrears, and Recent Payments.
* **Overdue / Unpaid Report:** Filterable by Month, Area/Zone, and Status, with CSV export for network team handoff.
* **Daily Cash Collection Report:** Filterable by Date Range, Cashier, and Payment Method.

---

## 5. Strict Non-Goals (Out of Scope for Phase 1)
To keep Phase 1 fast, reliable, and zero-cost, the following are **explicitly excluded**:
* **No Network/Router Integrations:** No MikroTik RouterOS API, FreeRADIUS, CoA, or OLT provisioning.
* **No Third-Party Payment Gateways:** No Stripe, JazzCash, Easypaisa, or automated bank webhooks.
* **No Automated Messaging:** No paid SMS, WhatsApp Business API, or SMTP email automation.
* **No Customer Self-Service Portal:** Subscribers do not log in; all operations are performed by ISP staff.

---

## 6. Technical & Deployment Context
* **Framework:** Next.js (App Router) + TypeScript (unified frontend and backend via Server Actions / Route Handlers).
* **Database:** PostgreSQL.
  * **Local Development:** Containerized PostgreSQL via Docker (`docker-compose.yml`).
  * **Production Hosting:** Free-tier PostgreSQL (Neon or Supabase) paired with **Vercel** free-tier deployment.
* **ORM:** Prisma ORM (strict schema and versioned migrations).
* **Authentication:** Auth.js (NextAuth) with Credentials Provider (bcrypt password hashing).
* **UI Stack:** Tailwind CSS + Shadcn UI.
* **Receipts:** `@react-pdf/renderer` (A4 PDF downloads) + CSS `@media print` (80mm thermal receipts).

---

## 7. Phase 1 Success Criteria
* Staff can onboard a subscriber, generate a monthly bill, collect a partial or full payment, and print/download a receipt in under 60 seconds.
* Bulk monthly billing accurately carries forward unpaid arrears and never creates duplicate bills for the same month.
* Admin can reconcile end-of-day cash per cashier with 100% accuracy.
* The entire application runs locally with a single Docker PostgreSQL container and deploys cleanly to Vercel's free tier with zero paid third-party dependencies.
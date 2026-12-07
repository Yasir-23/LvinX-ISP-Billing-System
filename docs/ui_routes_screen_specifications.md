# UI Routes & Screen Specifications

## Standalone ISP Billing & Recovery Web Application (Phase 1)

## 1. Navigation & Route Map

All routes under `/(dashboard)` share the authenticated Sidebar + Topbar layout. Routes marked **Admin Only** must be hidden from `CASHIER` navigation *and* blocked server-side.

| Route | Screen Name | Access | Sidebar Group |
| :--- | :--- | :--- | :--- |
| `/login` | Staff Login | Public (Unauthenticated) | None |
| `/` | Overview Dashboard | `ADMIN`, `CASHIER` | Main |
| `/subscribers` | Subscriber Directory | `ADMIN`, `CASHIER` | Main |
| `/subscribers/[id]` | Subscriber Profile & Ledger | `ADMIN`, `CASHIER` | Main |
| `/bills` | Bills & Bulk Generation | `ADMIN`, `CASHIER` | Billing |
| `/payments` | Payment History & Receipts | `ADMIN`, `CASHIER` | Billing |
| `/reports` | Overdue & Cash Handover Reports | `ADMIN`, `CASHIER`* | Reports |
| `/areas` | Areas / Zones Management | `ADMIN` Only | Administration |
| `/packages` | Internet Packages Management | `ADMIN` Only | Administration |
| `/staff` | Staff & Collectors Management | `ADMIN` Only | Administration |
| `/settings` | ISP Company Settings | `ADMIN` Only | Administration |
| `/audit-logs` | System Audit Logs | `ADMIN` Only | Administration |
| `/receipts/[id]/print` | 80mm Thermal Receipt Print | `ADMIN`, `CASHIER` | Standalone (No Shell) |

*\*Note: On `/reports`, `CASHIER` can view the Overdue List (with CSV export) and only their **own** Daily Cash Collection summary. `ADMIN` can view all staff collections.*

---

## 2. Screen-by-Screen Specifications

### 2.1 Staff Login (`/login`)
* **Layout:** Centered card on a clean neutral background displaying the ISP Company Name/Logo (fetched from `CompanySetting`).
* **Form Fields:**
  * `Email or Phone` (text input, required)
  * `Password` (password input with show/hide toggle, required)
  * Submit button: **Sign In**
* **Error Handling:** Inline alert for invalid credentials or deactivated staff account. No "Sign Up" or "Forgot Password" self-service links (passwords are reset by Admin).

---

### 2.2 Overview Dashboard (`/`)
* **Top Action Bar:** Quick action buttons: **+ Add Subscriber**, **Generate Monthly Bills**, and **Record Payment** (quick search modal).
* **KPI Summary Cards (4-column grid):**
  1. **Active Subscribers:** Count of `ACTIVE` subscribers (with sub-label showing `SUSPENDED` count).
  2. **Current Month Billed:** Total billed amount for current `YYYY-MM`.
  3. **Current Month Collected:** Total payments received in current `YYYY-MM` (with collection % badge).
  4. **Total Pending Arrears:** Sum of all remaining unpaid balances across all non-voided bills.
* **Recent Payments Table (Latest 10):**
  * Columns: `Receipt #`, `Date/Time`, `Subscriber`, `Amount`, `Method`, `Collected By` (staff badge), `Actions` (Download PDF / Print Thermal).

---

### 2.3 Subscriber Directory (`/subscribers`)
* **Header & Controls:**
  * Search input (instant debounced search by Name, Phone, or `pppoeUsername`).
  * Filter dropdowns: `Area`, `Package`, `Status` (`All`, `ACTIVE`, `SUSPENDED`, `DISCONNECTED`).
  * Primary CTA: **+ Add Subscriber** (opens Slide-over Sheet or Modal).
* **Data Table (Server-Paginated, 25/page):**
  * Columns: `Subscriber` (Name + Phone), `PPPoE Username`, `Area`, `Package & Rate`, `Status` (colored badge), `Outstanding Due` (highlighted red if $> 0$), `Actions` (`View Ledger`, `Edit`, `Change Status`).
* **Add / Edit Subscriber Form:**
  * **Personal Info:** Full Name*, Phone*, CNIC/National ID, Address, Area*.
  * **Plan & Billing:** Package*, Custom Price Override (optional), Connection Date, Status*.
  * **Network Reference (Plain Text):** PPPoE Username, MAC Address, ONU Serial, Static IP, Notes.

---

### 2.4 Subscriber Profile & Ledger (`/subscribers/[id]`)
* **Top Summary Header:**
  * Subscriber Name, Status Badge, Area, Package, Phone, and **Total Outstanding Balance** callout card.
  * Quick Actions: **Edit Profile**, **Create Ad-Hoc Bill**, **Record Payment** (if unpaid bills exist).
* **Network Details Strip:** Read-only copyable chips for `PPPoE Username`, `MAC`, `ONU Serial`, and `Static IP` for quick handoff to the network admin.
* **Tabbed History:**
  * **Tab 1 — Bills:** Lists all Monthly & Ad-Hoc bills (`Bill #`, `Month/Description`, `Total`, `Paid`, `Remaining`, `Status`, `Due Date`, `Actions`: *Pay*, *Void [Admin]*).
  * **Tab 2 — Payments & Receipts:** Lists every payment made by this subscriber (`Receipt #`, `Date/Time`, `Bill #`, `Amount`, `Method & Ref`, **`Collected By` [Staff Name]**, `Actions`: *Download A4 PDF*, *Print 80mm*).

---

### 2.5 Bills & Bulk Generation (`/bills`)
* **Header & Controls:**
  * Filters: `Billing Month` (YYYY-MM selector), `Area`, `Status` (`All`, `UNPAID`, `PARTIAL`, `PAID`, `VOID`), Search (Subscriber Name / Bill # / PPPoE).
  * Primary CTAs: **Generate Monthly Bills** and **+ Add Ad-Hoc Bill**.
* **Bulk Monthly Generation Modal:**
  * Fields: `Billing Month` (defaults to current `YYYY-MM`), `Due Date` (date picker).
  * Info banner explaining idempotency: *"Generates bills for all ACTIVE subscribers who do not already have a bill for this month."*
  * Result feedback toast/summary: *"Generated 142 bills (Skipped 3 already billed)."*
* **Create Ad-Hoc Bill Modal:**
  * Fields: `Subscriber` (searchable combobox), `Description` (e.g., "New Router"), `Amount`, `Due Date`.
* **Bills Table (Server-Paginated):**
  * Columns: `Bill #`, `Subscriber & PPPoE`, `Area`, `Month / Description`, `Total`, `Paid`, `Remaining`, `Status`, `Actions` (**Mark Paid / Collect**, *Void [Admin]*).

---

### 2.6 Record Payment Modal (Triggered from `/bills`, `/subscribers/[id]`, or Dashboard)
* **Read-Only Bill Summary:** Subscriber Name, PPPoE, Bill #, Total Amount, Already Paid, **Remaining Due**.
* **Collector Banner:** Clearly displays *"Recording as: **[Logged-in Staff Name]**"* (non-editable, bound server-side).
* **Form Fields:**
  * `Amount` (defaults to full `Remaining Due`; editable for partial payments).
  * `Payment Method` (`CASH`, `BANK_TRANSFER`, `MOBILE_WALLET`, `CHEQUE`).
  * `Reference / Trx ID` (optional).
  * `Notes` (optional).
* **Post-Payment Confirmation State:** Immediately after saving, the modal switches to a success view displaying the generated `Receipt #` with two prominent buttons: **Download A4 PDF** and **Print 80mm Thermal**, plus **Done**.

---

### 2.7 Payments History (`/payments`)
* **Filters:** Date Range, `Payment Method`, `Collected By` (Staff dropdown — visible to Admin), Search (Receipt # / Subscriber).
* **Table (Server-Paginated):**
  * Columns: `Receipt #`, `Date/Time`, `Subscriber`, `Bill #`, `Amount`, `Method & Ref`, **`Collected By`**, `Status` (`Active` / `Voided`), `Actions` (`Download A4 PDF`, `Print 80mm`, `Void [Admin]`).

---

### 2.8 Reports (`/reports`)
Organized into two clean tabs:

#### Tab A: Overdue / Unpaid List (Disconnection Handoff)
* **Filters:** `Billing Month`, `Area`, `Status` (`UNPAID` / `PARTIAL`).
* **Top Action:** **Export CSV** button (calls `/api/reports/overdue/export`).
* **Table:** `Subscriber Name`, `Phone`, `PPPoE Username`, `Area`, `Bill #`, `Total`, `Paid`, `Remaining Due`, `Due Date`.

#### Tab B: Daily Cash Collection & Staff Handover
* **Filters:** `Date Range` (defaults to Today), `Staff Member` (Admin only; Cashier locked to self), `Payment Method`.
* **Staff Handover Summary Cards:** One card per staff member who collected money in the selected range, showing:
  * **Staff Name** (e.g., `Ejaz Ahmed`)
  * **Cash in Hand** (highlighted)
  * **Bank / Wallet / Cheque**
  * **Total Collected** & Transaction Count
* **Itemized Breakdown Table:** Every individual payment under the selected filters so the Admin can verify cash handover line by line.

---

### 2.9 Administration Pages (`ADMIN` Only)
* **Areas (`/areas`):** Simple table (`Area Name`, `Active Subscribers Count`, `Status`, `Actions`) + Add/Edit Modal.
* **Packages (`/packages`):** Simple table (`Package Name`, `Speed`, `Monthly Price`, `Subscribers Count`, `Status`, `Actions`) + Add/Edit Modal.
* **Staff (`/staff`):**
  * Table: `Full Name`, `Email`, `Phone`, `Role`, `Status`, `Actions` (`Edit`, `Reset Password`, `Deactivate/Activate`).
  * **Add Staff Modal:** `Full Name`, `Email`, `Phone`, `Password` (set by Admin), `Role` (`CASHIER` / `ADMIN`).
* **Company Settings (`/settings`):** Single form for `ISP Name`, `Phone`, `Address`, `Currency Symbol` (e.g., `Rs.`), `Receipt Footer`, and `Logo URL`.
* **Audit Logs (`/audit-logs`):** Read-only paginated table (`Timestamp`, `Staff Actor`, `Action`, `Entity`, `Details JSON`).

---

### 2.10 Standalone 80mm Thermal Print (`/receipts/[id]/print`)
* Renders a clean, fixed-width (`80mm`) monochrome receipt with dashed dividers:
  * ISP Name, Phone, Address
  * `RECEIPT #: RCP-...` & Date/Time
  * Customer Name, Phone, Area, PPPoE ID
  * Description / Billing Month
  * Bill Total, Previous Arrears, **Paid Now**, **Remaining Balance**
  * Payment Method & Ref #
  * **Collected By: [Staff Name]**
  * Receipt Footer
* Top `.no-print` toolbar with **Print Receipt** (`window.print()`) and **Close / Back**.
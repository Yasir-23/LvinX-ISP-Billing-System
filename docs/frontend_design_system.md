# Frontend Design System & UI Guidelines

## Standalone ISP Billing & Recovery Web Application (Phase 1)

## 1. Design Philosophy

This application is an **operational financial tool** used daily by ISP office staff and cashiers. The interface must prioritize **speed, clarity, and zero-mistake readability** over decorative visuals.

* **Aesthetic Direction:** Clean, modern B2B SaaS (inspired by Stripe Dashboard and Linear) — crisp borders, generous whitespace around forms, and high-density scannable data tables.
* **Theme:** Light Mode first (optimal for bright office counters and printing).
* **Information Hierarchy:** Monetary figures, payment statuses, and collector identities must be immediately scannable at a glance.

## 2. Color Palette (Tailwind CSS / Shadcn UI)

Use a refined **Slate** neutral scale paired with a trustworthy **Blue/Indigo** primary accent and strict semantic status colors.

### Base & Surface Colors
* **App Background:** `bg-slate-50` (`#F8FAFC`)
* **Card / Table Surface:** `bg-white` (`#FFFFFF`) with `border border-slate-200`
* **Sidebar Surface:** `bg-slate-900` (`#0F172A`) with `text-slate-300` (dark sidebar provides strong visual anchor against the light workspace)
* **Primary Brand Action:** `bg-blue-600 hover:bg-blue-700 text-white` (`#2563EB`)
* **Primary Text:** `text-slate-900` (`#0F172A`)
* **Secondary / Muted Text:** `text-slate-500` (`#64748B`)

### Semantic Status Badges (Strict Consistency)
Every status badge must use soft tinted backgrounds with high-contrast text and a subtle border (`rounded-full px-2.5 py-0.5 text-xs font-medium`):

| Entity | Status | Tailwind Classes |
| :--- | :--- | :--- |
| **Bill** | `PAID` | `bg-emerald-50 text-emerald-700 border border-emerald-200` |
| **Bill** | `PARTIAL` | `bg-amber-50 text-amber-700 border border-amber-200` |
| **Bill** | `UNPAID` | `bg-rose-50 text-rose-700 border border-rose-200` |
| **Bill** | `VOID` | `bg-slate-100 text-slate-500 border border-slate-200 line-through` |
| **Subscriber** | `ACTIVE` | `bg-emerald-50 text-emerald-700 border border-emerald-200` |
| **Subscriber** | `SUSPENDED` | `bg-amber-50 text-amber-700 border border-amber-200` |
| **Subscriber** | `DISCONNECTED` | `bg-slate-100 text-slate-600 border border-slate-200` |
| **Role** | `ADMIN` | `bg-indigo-50 text-indigo-700 border border-indigo-200` |
| **Role** | `CASHIER` | `bg-sky-50 text-sky-700 border border-sky-200` |

## 3. Typography & Numeric Formatting

* **UI Font:** `Inter` (loaded via `next/font/google`).
* **Monospace Font:** `JetBrains Mono` (or system `font-mono`) for `Receipt #`, `Bill #`, `PPPoE Username`, `MAC Address`, and `Static IP`.
* **Tabular Numbers (CRITICAL):** All currency amounts, table counts, and KPI metrics **must** use `tabular-nums` so decimal points and digits align vertically in tables.
* **Currency Display:** Always prefix with the configured `currencySymbol` from `CompanySetting` (e.g., `Rs. 2,500.00`), right-aligned in data tables.

## 4. Application Shell & Responsive Layout

* **Desktop Sidebar:** Fixed width `w-64` (`256px`) on `lg:` screens, organized into clear section headers (`MAIN`, `BILLING`, `REPORTS`, `ADMINISTRATION`). Active nav item uses `bg-blue-600/15 text-blue-400 font-medium border-l-2 border-blue-500`.
* **Mobile / Tablet Navigation:** Collapses into a Shadcn `Sheet` drawer triggered from the topbar hamburger menu so field staff can use the portal on phones/tablets.
* **Topbar (`h-16`):** Sticky white header (`bg-white border-b border-slate-200`) showing:
  * Left: Current Page Title / Breadcrumb.
  * Right: Logged-in Staff Pill showing **Staff Name** + **Role Badge** (e.g., `Ejaz Ahmed · Cashier`) and a Logout dropdown.
* **Main Content Area:** `max-w-7xl mx-auto p-4 md:p-6 lg:p-8 space-y-6`.

## 5. Core UI Component Patterns (Shadcn UI)

### 5.1 KPI Summary Cards
* Clean white cards (`rounded-xl border border-slate-200 bg-white p-5 shadow-xs`).
* Top row: Muted label (`text-sm font-medium text-slate-500`) + subtle Lucide icon in a tinted circle.
* Bottom row: Large bold figure (`text-2xl font-bold tracking-tight text-slate-900 tabular-nums`) + optional contextual subtext.

### 5.2 Data Tables (Subscribers, Bills, Payments, Reports)
* Wrapped in a bordered white card (`rounded-xl border border-slate-200 bg-white overflow-hidden`).
* **Filter Toolbar:** Positioned directly above the table with search input on the left, dropdown filters in the middle, and primary action buttons on the right.
* **Table Header:** `bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500`.
* **Table Rows:** `hover:bg-slate-50/80 transition-colors`, comfortable row height (`py-3 px-4`).
* **Right-Aligned Numerics & Actions:** Money columns and the `Actions` column are always right-aligned.
* **Pagination Footer:** Shows `Showing 1–25 of 142` on the left and `Previous / Next` controls on the right.

### 5.3 Collector Attribution Pill ("Who Holds the Money")
* Whenever `Collected By` is displayed in a table or ledger, render a subtle user pill with a small avatar initial + staff name (e.g., `[E] Ejaz Ahmed`) so the Admin can visually scan who collected each payment without hunting through text.

### 5.4 Forms, Modals & Feedback
* Use **Shadcn `Dialog`** for focused actions (Record Payment, Bulk Generate Bills, Void Confirmation, Add Area/Package/Staff).
* Use **Shadcn `Sheet` (Slide-over)** for larger multi-section forms (Add/Edit Subscriber).
* **Submit States:** Every submit button must disable and show a Lucide `Loader2` spinner while the Server Action is executing to prevent double-submissions (especially critical for payments).
* **Notifications:** Use `sonner` toast notifications (bottom-right) for all success/error feedback.
* **Empty States:** Every table must display a clean empty state (muted icon, short explanation, and a primary CTA button) when zero records match.

## 6. Receipt Visual Guidelines

### 6.1 A4 PDF Receipt (`@react-pdf/renderer`)
* **Layout:** Clean, single-page corporate invoice/receipt with `32pt` page padding.
* **Header:** ISP Name (bold, `18pt`), Phone, and Address on the left; `PAYMENT RECEIPT` title + `Receipt #` and `Date` on the right.
* **Two-Column Meta Box:** Left = Subscriber Details (`Name`, `Phone`, `Area`, `PPPoE ID`); Right = Payment Details (`Method`, `Ref #`, **`Collected By: [Staff Name]`**).
* **Line-Item Summary Table:** Description / Billing Month, Bill Total, Previous Arrears, **Amount Paid Now (bold highlight)**, and **Remaining Balance**.
* **Footer:** Configured `receiptFooter` message centered at the bottom.

### 6.2 80mm Thermal Receipt (`/receipts/[id]/print`)
* **Width:** Fixed `76mm` content width inside an `80mm` print page (`font-mono text-[11px] leading-tight text-black bg-white`).
* **Dividers:** Pure CSS dashed borders (`border-t border-dashed border-black my-2`) — no background colors or heavy graphics (thermal printers print crisp monochrome text best).
* **Key-Value Rows:** Flex `justify-between` for `Bill Total`, `Paid Now`, `Remaining`, and `Collected By`.
* **Highlight:** `PAID NOW` row rendered in `text-sm font-bold`.
# Operations Dashboard Redesign — Design Spec

- **Date:** 2026-12-14
- **Branch:** `feat/ui-polish`
- **Scope:** Redesign `OperationsDashboardPage` into a two-column operational layout modeled on the reference mockup (Option A, without the New Buyers KPI card), powered 100% by real `lng-web-be` endpoints.

---

## 1. Intent & Why

The current `OperationsDashboardPage` lays out hero cards, channel lists, daily cash-flow table, recent orders, and top sellers in a flat single-column flow that forces vertical scrolling and buries high-signal visual hierarchy (revenue trend, channel share, monthly target progress, and top sellers).

The redesign aligns the screen with the target two-column executive/operational dashboard layout while staying strictly grounded in real POD FBM backend data — no mocked counts, no synthetic order goals, and no invented traffic sources.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals

- **Two-column desktop layout (~72% left main / ~28% right aside)** that collapses cleanly on `< 1200px` screens.
- **100% real backend data** across every KPI, sparkline, chart, gauge, ranking card, and table row.
- **Consistent financial semantics:** Revenue KPI card, Summary dual-line chart, and Channel Donut all report gross `revenueAmount` (consistent label and formula across the screen; multi-currency never summed blindly).
- **Real server-side Recent Orders filtering & CSV export** (`GET /api/orders/workbench` + `GET /api/orders/export.csv`), plus finance CSV export (`GET /api/reports/export.csv`) on the Summary chart.
- **Real Monthly Target last-month comparison** (`+X%` vs same-window last month MTD) alongside Target, MTD Revenue, Today's Revenue, and icon-triggered target editing.
- **Full AntD v6 theme token support** (Light & Dark mode per `DESIGN.md`), EN/VI i18n parity, and RBAC permission gating.

### Non-Goals

- No backend API changes or new backend endpoints.
- No new npm packages (reuse Ant Design v6, Recharts, dayjs, `@/shared/ui`, SCSS Modules).
- No New Buyers / Customers KPI card (explicitly removed by user decision).
- No daily `Revenue & Profit` cash-flow table on the Dashboard (Option A; detailed cash flow stays on Finance/Reports screens).
- No sidebar/navigation icon changes (out of scope for this screen redesign).

### Anti-Goals

- Never fabricate placeholder goals, fake percentages, or mock sparkline data when backend data is empty or permission-restricted.
- Never silently mix net-after-fees and gross revenue under the same `"Revenue"` label.
- Never force `salesChannelCode=amazon` in links when `"All"` channels is selected, or emit blank `dateFrom=&dateTo=` query params.
- Never exceed the CI gzip bundle budget (`1,367 KB` gzip) by adding unnecessary eager imports.

---

## 3. Approaches Considered

| Approach                                     | Description                                                                                                                                                                                                                                                       | Trade-offs                                                                                                                                             | Decision                                                             |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **Option A — Two-Column Focused (Selected)** | Left column: Header → 3 KPI cards (Revenue, Orders, Listings) → Summary dual-line chart + Sales by Channel segmented Donut → Recent Orders table. Right aside: Monthly Target gauge + Top Sellers 2×2 pastel grid. Drops `Revenue & Profit` table from Dashboard. | Cleanest visual match to reference mockup; fits above the fold with zero redundant financial table duplication (already available in Reports/Finance). | **Selected** (with New Buyers KPI card removed → 3 roomy KPI cards). |
| **Option B — Two-Column + Cash Flow Table**  | Same two-column structure as Option A, plus retains the 10-row `Revenue & Profit` cash-flow table below `Recent Orders`.                                                                                                                                          | Keeps daily cash-flow rows inline, but lengthens the page and duplicates the dedicated Finance/Reports views.                                          | Rejected by user.                                                    |

---

## 4. Layout & Component Specification

### Overall Grid

- Desktop (`>= 1200px`): CSS Grid `minmax(0, 1fr) 336px` (or `~72% / 28%`, `gap: 16px`, `align-items: start`).
- Tablet / Mobile (`< 1200px`): Single column; right aside stacks cleanly below left main column.

### Left Main Column

#### 4.1 Header

- Left: Page title (`Dashboard`) + formatted date range subtitle (and comparison range hint when active).
- Right: `DateRangePicker` (default last 7 days via `getDateRangePreset(7)`), Channel `Segmented` (`ALL` | `AMAZON` | `ETSY`), primary CTA `+ Add Product` (`navigate('/portal/catalog')`, gated by `canCatalog`).

#### 4.2 Row 1 — 3 Hero KPI Cards (`repeat(3, minmax(0, 1fr))`, 1-col on `< 768px`)

1. **Total Revenue** (gated by `canFinance || canReports`; renders placeholder/omitted cleanly when no finance access):
   - Source: `GET /api/reports/finance/daily-profit` (current & previous window).
   - Displays primary currency total (`USD` preferred or first available single currency; shows `—` / currency indicator if multi-currency cannot be merged), period `%` delta pill (`PeriodChangeIcon`), and compact interactive daily bar sparkline (`MiniBars` built from daily `timelinePoints` revenue).
2. **Orders** (gated by `canOrders`):
   - Source: `GET /api/orders/summary` (current & previous window).
   - Displays `ALL` order total, period `%` delta pill (`PeriodChangeIcon`), real fulfillment progress bar computing `(SHIPPED + DELIVERED) / ALL` (0% when `ALL === 0`), and link arrow to `/portal/orders` carrying active `dateFrom`, `dateTo`, and `salesChannelCode` (only when non-empty / not `ALL`).
3. **Active Listings** (highlighted soft green tinted card using `color-mix()` over AntD tokens; gated by `canCatalog`):
   - Source: `GET /api/catalog/listings/summary` + `GET /api/catalog/listings?sort=quantitySoldDesc&limit=8`.
   - Displays `totalListingCount`, `approvedShare%` (`approvedCount / totalListingCount`), `noPsdCount` hint, real top-listing product thumbnails (`productImageUrl`, up to 2), and `View All Listings` button linking to `/portal/listing/<channel>` (when `AMAZON`/`ETSY` selected) or `/portal/catalog` (when `ALL`).

#### 4.3 Row 2 — Charts Side-by-Side (`minmax(0, 7fr) minmax(0, 5fr)`, stacked `< 1024px`)

1. **Summary (Dual-Line Trend Chart)** (`SummaryLineChart` in full non-compact mode):
   - Source: `GET /api/reports/finance/daily-profit` (`timelinePoints`: daily `revenue` + `grossProfit`).
   - Styling: Solid orange curve (`#f97316` / primary accent) for Revenue, dashed indigo/secondary curve for Gross Profit (only rendered when profit data exists), Recharts hover tooltip, bottom legend, and header `Download Report` button wired to `useReportCsv(reportFilters)` (`GET /api/reports/export.csv`, gated by `canReports`).
   - Removes old hover-expand compact hack from the hero row.
2. **Sales by Channel (Segmented Donut)** (`ChannelCharts` refactored to render `TrafficSourcesDonut`):
   - Source: `GET /api/reports/finance/daily-profit` (Revenue) & `GET /api/reports/ads/daily` (Ad Spend, Attributed Sales).
   - Header: Title + compact `Segmented` metric switch (`Revenue` | `Ad Spend` | `Ad Sales` — or `Revenue` | `Ad Spend`) + `View All` link to `/portal/reports/finance` (when `canReports`).
   - Body: Recharts segmented Donut (`paddingAngle`, orange-to-amber palette mapped by channel code rather than display string, centered total with `clamp(13px, ..., 18px)` fluid typography so long totals never clip or become unreadable, Recharts interactive hover tooltip) + 2-column legend showing channel name, formatted amount, share `%`, and period delta.
   - Fix `formatSalesChannel` in `operationsDashboardFormatters.ts` to recognize BE's `TIKTOK_SHOP` enum alongside `TIKTOK`.

#### 4.4 Row 3 — Recent Orders (`RecentOrdersTable`)

- Source: `GET /api/orders/workbench` (gated by `canOrders`).
- Header controls: `Download Report` button wired to real `downloadOrdersCsv` (`GET /api/orders/export.csv` with active date/channel/status/search filters), Status `Select` (`ALL`, `IMPORTED`, `PROCESSING`, `PARTIALLY_SHIPPED`, `SHIPPED`, `CANCELLED`, `REFUNDED`, `ON_HOLD` — matching real BE order statuses), and debounced `SearchInput`.
- Server-side filtering: Pass `status` (when not `'all'`) and `search` (trimmed) directly to `listOrderWorkbench` (extend `OrderWorkbenchParams` with optional `status?: string` and `sort?: string`, default `-orderedAt`).

---

### Right Aside Column (`336px` desktop)

#### 4.5 Monthly Target (`MonthlyTargetSection` / `MonthlyTargetCard`)

- Source: `GET/PUT /api/finance/monthly-revenue-targets/:month` + `GET /api/reports/finance/daily-profit` for:
  1. Current month MTD (`monthStart..today`, `currency: 'USD'`, `dateBasis: 'ORDERED_AT'`) → computes `revenueAmount` (MTD) and `todayAmount` (`row.date === todayKey`).
  2. Previous month same-window MTD (`prevMonthStart..min(sameDayLastMonth, prevMonthEnd)`, `currency: 'USD'`) → computes real **`lastMonthDeltaPercent`** badge (`+X% Last Month` / `-X% Last Month`) and dynamic summary line comparing today/MTD against last month.
- Header: Title `Monthly Target`, subtle month/currency subtitle (`Tháng 12/2026 · USD`), and compact icon edit button (`EditOutlined`, shown when `target.canEditTarget`).
- Modal: Clarifies target applies globally across all channels in USD; retains decimal cents validation and save mutation.
- Displays `missingSnapshotCount` warning banner when `> 0`, and hides cleanly when `!canRead || isForbidden`.

#### 4.6 Top Sellers (`TopSellersRanking`)

- Source: `GET /api/reports/finance/by-seller?includeSellerAvatars=true` (current & previous window).
- Card header: Title `Top Sellers` + `View All` button (opens `DetailModal` / `PopupModal` showing the full sorted seller list for the selected period).
- Body: **2×2 pastel-tinted card grid** (using `color-mix()` over `var(--ant-color-bg-container)` for dark-mode safety) displaying top 4 sellers with `EmployeeAvatar` (`size={52}`), trophy badge, seller name, formatted revenue, `PeriodChangeIcon`, and item count.

---

## 5. Permissions, Edge Cases & Technical Decisions

- **Dashboard access guard:** `canViewDashboard = canOrders || canCatalog || canFinance || canReports`. Finance/report queries (`finance`, `adsDaily`, `sellerPerformance`) enable when `canFinance || canReports` (matching BE `REPORTS:READ` routes).
- **Empty / partial states:** Every card and chart handles empty arrays, `null` totals, `0` denominators, and query errors gracefully (`FeedbackAlert` for partial load errors, empty state copy via i18n).
- **Strict styling & conventions (`DESIGN.md` & `CONVENTIONS.md`):**
  - Use AntD CSS tokens (`--ant-color-*`, `--ant-border-radius-*`) and `color-mix()` for pastel cards; no hardcoded hex-only backgrounds that break dark mode.
  - No hardcoded English strings in JSX (fix existing `subLabel="Orders"` in `OperationsDashboardCharts.tsx` to use i18n).
  - Use `useId()` for any SVG/accessibility IDs instead of static string IDs.
  - Reuse existing `@ant-design/icons` already in the bundle to keep gzip size under the `1,367 KB` CI threshold.
- **Test coverage:** Update `src/test/features/foundation/OperationsDashboardPage.test.tsx`, `DashboardVisual.test.tsx`, and `operationsDashboardComparison.test.ts` to cover:
  - 3 Hero KPI cards (Revenue + sparkline, Orders + real shipped progress, Listings green card) — no New Buyers card, no Revenue & Profit table.
  - Summary full dual-line chart + CSV export button.
  - Channel Donut + metric toggle + `TIKTOK_SHOP` mapping.
  - Recent Orders server-side `status`/`search` params + real `downloadOrdersCsv` button.
  - Monthly Target last-month delta + icon edit modal.
  - Top Sellers 2×2 grid + `View All` modal.

---

## 6. Left to the Builder

- Exact SCSS spacing/breakpoints and visual polish details inside `FoundationPage.module.scss` (staying faithful to `dashboard-mockup.html` and `DESIGN.md`).
- Debounce timing for Recent Orders server-side search (e.g., 300ms via existing shared hook or `SearchInput` behavior).
- Clean decomposition of any oversized component files if needed while keeping feature code cohesive under `src/features/foundation/`.

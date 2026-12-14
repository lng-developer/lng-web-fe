# Operations Dashboard Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign `OperationsDashboardPage` into the approved two-column operational layout (Option A, 3 Hero KPI cards without New Buyers, no daily cash-flow table) backed 100% by real `lng-web-be` endpoints.

**Architecture:** Keep the feature cohesive under `src/features/foundation/` by upgrading the data hook (`useOperationsDashboard`, `useMonthlyRevenueTarget`), pure finance/link/date helpers, chart and list subcomponents, SCSS Module layout/tokens, and EN/VI i18n keys. Remove dead `RevenueProfitTable` + `dailyDetails` waterfall queries so the Dashboard loads faster and stays under the bundle budget.

**Tech Stack:** React 19, TypeScript, Ant Design v6, Recharts, TanStack Query v5, dayjs (timezone `Asia/Ho_Chi_Minh`), react-i18next, SCSS Modules, Vitest + React Testing Library.

**Spec:** [docs/superpowers/specs/2026-12-14-operations-dashboard-redesign-design.md](../specs/2026-12-14-operations-dashboard-redesign-design.md)

## Global Constraints

- **100% real BE data:** No mocked counts, no synthetic order goals, no invented traffic sources, no BE changes.
- **Financial consistency:** Revenue KPI card, Summary dual-line chart, and Channel Donut all report gross `revenueAmount` (never silently mix net-after-fees with gross under `"Revenue"`). Multi-currency groups are never summed blindly across currencies.
- **No new npm packages & bundle budget:** Reuse AntD v6, Recharts, `@/shared/ui`, and existing `@ant-design/icons`; production build must stay `<= 1,367 KB` gzip.
- **Theming & i18n (`DESIGN.md` & `CONVENTIONS.md`):** Use AntD CSS tokens (`--ant-color-*`) + `color-mix()` for pastel tints (Light & Dark mode safe); all user-facing copy in symmetric EN & VI `common.json`; no static DOM `id`s (use `useId()`).
- **Safe links:** Never force `salesChannelCode=amazon` when `ALL` is selected, and never emit empty `dateFrom=&dateTo=` query params.

## Review Focus

1. **End-of-month clamping in Monthly Target last-month comparison:** On March 31 (`2026-03-31`), previous-month MTD must clamp to `2026-02-28` (not overflow into March) and compute `lastMonthDeltaPercent = null` when previous MTD revenue is `0`. _(Pinned in Task 1 unit tests.)_
2. **Multi-currency finance rows:** When `daily-profit` returns both `USD` and `EUR` rows, the Revenue KPI card must NOT sum across currencies (render single primary currency or `—` without corrupting totals) and Channel Donut keeps currency-scoped totals. _(Pinned in Task 1 & Task 4 tests.)_
3. **Link construction with `ALL` channel or missing dates:** `buildDashboardOrdersLink('ALL', dateFrom, dateTo)` must omit `salesChannelCode`, and undefined/empty dates must omit `dateFrom`/`dateTo` completely. _(Pinned in Task 1 unit tests.)_
4. **Zero-denominator / empty states:** When `orderTotal === 0`, `shippedOrderRate` must be `null` (never `NaN%`); when `monthlyTarget` is `0`/null or returns `403`, Monthly Target handles gracefully without throwing. _(Pinned in Task 1 & Task 4 tests.)_
5. **Server-side Recent Orders filtering & export:** Changing status or search passes `status` / `search` to `listOrderWorkbench` (omitting `status` when `'all'`), and clicking Download Report calls `downloadOrdersCsv` with those same filters. _(Pinned in Task 4 UI tests.)_

---

### Task 1: Data Layer, Formatters, Links & Hook Upgrades

**Files:**

- Modify: `src/features/portal/orders/api/orderApi.ts:5-30`
- Modify: `src/features/foundation/operationsDashboardFormatters.ts`
- Modify: `src/features/foundation/operationsDashboardFinance.ts`
- Modify: `src/features/foundation/monthly-target/useMonthlyRevenueTarget.ts`
- Modify: `src/features/foundation/useOperationsDashboard.tsx`
- Test: `src/test/features/foundation/operationsDashboardComparison.test.ts`

**Interfaces:**

- Consumes: `listOrderWorkbench`, `downloadOrdersCsv`, `getOrderSummary`, `listFinanceDailyProfit`, `listAdsDaily`, `listFinanceBySeller`, `getListingSummary`, `listListings`, `getMonthlyRevenueTarget`, `saveMonthlyRevenueTarget`.
- Produces:
  - `OrderWorkbenchParams`: adds optional `status?: string` and `sort?: string`.
  - `formatSalesChannel(code?: string | null): string` (maps `TIKTOK_SHOP` and `TIKTOK` -> `'TikTok Shop'` / `'TikTok'`).
  - `getPreviousMonthMtdRange(today: Dayjs): { dateFrom: string; dateTo: string; month: string; endDayKey: string }`.
  - `buildDashboardOrdersLink(salesChannelCode: 'ALL' | 'AMAZON' | 'ETSY', dateFrom?: string, dateTo?: string): string`.
  - `buildDashboardListingsLink(salesChannelCode: 'ALL' | 'AMAZON' | 'ETSY'): string`.
  - `ChannelSplit`: `data: Array<{ code: string; name: string; value: number }>` (adds normalized `code` alongside `name`). Removes unused `buildCashFlowRows` / `CashFlowRow` / `DailyDetails`.
  - `useMonthlyRevenueTarget(enabled: boolean)`: adds `lastMonthRevenueAmount: number | null` and `lastMonthDeltaPercent: number | null`.
  - `useOperationsDashboard(dateFrom?: string, dateTo?: string, salesChannelCode?: string)`:
    - `canViewDashboard: canOrders || canCatalog || canFinance || canReports`
    - `canFinanceData: canFinance || canReports`
    - `shippedOrderCount: number | null`, `shippedOrderRate: number | null`
    - `revenueSparkline: ChartDatum[]` (daily gross revenue points from `timelinePoints`)
    - `allSellers: TopSeller[]` (full sorted list) and `topSellers: TopSeller[]` (top 4)
    - `exportOrdersCsv` mutation calling `downloadOrdersCsv` with active filters
    - Removes `cashFlowRows` and `dailyDetails` queries; passes `status`, `search`, `sort: '-orderedAt'` to `listOrderWorkbench`.

- [ ] **Step 1: Write failing unit tests in `src/test/features/foundation/operationsDashboardComparison.test.ts`**

Add tests covering:

- `getPreviousMonthMtdRange(dayjs('2026-03-31'))` clamps end date to `2026-02-28` (`month: '2026-02'`, `endDayKey: '2026-02-28'`).
- `getPreviousMonthMtdRange(dayjs('2026-12-14'))` returns `2026-11-01` through `2026-11-14`.
- `buildDashboardOrdersLink('ALL', '2026-12-08T00:00:00.000Z', '2026-12-14T23:59:59.999Z')` omits `salesChannelCode` and includes `dateFrom` & `dateTo`.
- `buildDashboardOrdersLink('AMAZON', undefined, undefined)` returns `/portal/orders?salesChannelCode=amazon` with no empty date params.
- `buildDashboardListingsLink('ALL')` returns `/portal/catalog`; `buildDashboardListingsLink('ETSY')` returns `/portal/listing/etsy`.
- `formatSalesChannel('TIKTOK_SHOP')` returns `'TikTok Shop'`.
- `buildChannelSplits` returns `code` (`'AMAZON'`, `'TIKTOK_SHOP'`) alongside display `name` and keeps separate currency buckets (`USD` vs `EUR`).

- [ ] **Step 2: Run unit test to verify it fails**

Run: `npx vitest run --project unit src/test/features/foundation/operationsDashboardComparison.test.ts`
Expected: FAIL (missing exports `getPreviousMonthMtdRange`, `buildDashboardOrdersLink`, `buildDashboardListingsLink`, and `TIKTOK_SHOP` mismatch).

- [ ] **Step 3: Implement API param types, pure helpers, and dashboard hooks**

- Update `OrderWorkbenchParams` in `src/features/portal/orders/api/orderApi.ts` with `status?: string` and `sort?: string`.
- Implement `getPreviousMonthMtdRange`, `buildDashboardOrdersLink`, `buildDashboardListingsLink`, and update `formatSalesChannel` in `src/features/foundation/operationsDashboardFormatters.ts`.
- Update `buildChannelSplits` in `src/features/foundation/operationsDashboardFinance.ts` to include normalized `code`, and remove unused `buildCashFlowRows`, `CashFlowRow`, `DailyDetails`.
- Update `useMonthlyRevenueTarget.ts` to fetch previous-month MTD (`listFinanceDailyProfit`) when `enabled && target.isSuccess` and compute `lastMonthRevenueAmount` + `lastMonthDeltaPercent` (`Math.round(((revenueAmount - prev) / prev) * 100)` when `prev > 0`, else `null`).
- Update `useOperationsDashboard.tsx`:
  - Expand `canFinanceData = canFinance || canReports` and `canViewDashboard = canOrders || canCatalog || canFinanceData`.
  - Remove `incompleteChannels`, `dailyDetails`, and `cashFlowRows`.
  - Compute `shippedOrderCount = numberOf(tabCounts.SHIPPED) + numberOf(tabCounts.DELIVERED)` and `shippedOrderRate = orderTotal > 0 ? Math.min(100, Math.round((shippedOrderCount / orderTotal) * 100)) : null`.
  - Build `revenueSparkline` from `timelinePoints` (`{ label: point.displayDate, value: point.revenue }`).
  - Expose `allSellers` (all sorted qualifying sellers) and `topSellers = allSellers.slice(0, 4)`.
  - Pass `status: selectedStatus === 'all' ? undefined : selectedStatus`, `search: searchQuery.trim() || undefined`, `sort: '-orderedAt'` to `listOrderWorkbench` (remove duplicate client-side filtering) and wire `exportOrdersCsv` via `useMutation` calling `downloadOrdersCsv`.

- [ ] **Step 4: Run unit tests to verify pass**

Run: `npx vitest run --project unit src/test/features/foundation/operationsDashboardComparison.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 1**

`git add src/features/portal/orders/api/orderApi.ts src/features/foundation/operationsDashboardFormatters.ts src/features/foundation/operationsDashboardFinance.ts src/features/foundation/monthly-target/useMonthlyRevenueTarget.ts src/features/foundation/useOperationsDashboard.tsx src/test/features/foundation/operationsDashboardComparison.test.ts`
`git commit -m "feat(dashboard): upgrade real BE hooks, link builders, and last-month target delta"`

---

### Task 2: Charts, Channel Donut, Right-Aside Panels & EN/VI i18n

**Files:**

- Modify: `src/features/foundation/OperationsDashboardCharts.tsx`
- Modify: `src/features/foundation/OperationsDashboardFinancePanels.tsx`
- Modify: `src/features/foundation/monthly-target/MonthlyTargetCard.tsx`
- Modify: `src/features/foundation/OperationsDashboardLists.tsx`
- Modify: `src/shared/i18n/locales/en/common/common.json`
- Modify: `src/shared/i18n/locales/vi/common/common.json`

**Interfaces:**

- Consumes: `ChannelChartsData`, `ChannelSplit` (with `code`), `TopSeller`, `TimelinePoint`, `useMonthlyRevenueTarget` (with `lastMonthDeltaPercent`), `formatCurrency`, `money`.
- Produces:
  - `SummaryLineChart`: full-height dual-line Recharts chart (solid orange Revenue line, dashed secondary Gross Profit line, legend, no hover-expand compact hacks).
  - `TrafficSourcesDonut`: segmented donut with interactive Recharts `Tooltip`, fluid CSS-var center typography (`clamp(...)`), and 2-column legend supporting optional period deltas. `DonutChart` replaces hardcoded `"Orders"` with `t('foundation.portalDashboard.ordersShort')`.
  - `ChannelCharts({ charts, previousCharts, comparisonRange, financeLoading, adsLoading, canReports })`: renders `TrafficSourcesDonut` using a channel-code color map (`AMAZON`, `ETSY`, `SHOPIFY`, `TIKTOK_SHOP`, `WALMART`, `CUSTOM`), metric `Segmented`, and `View All` link to `/portal/reports/finance` (when `canReports`). Removes unused `RevenueProfitTable`.
  - `MonthlyTargetCard`: renders compact `EditOutlined` icon button in header, `lastMonthDeltaPercent` pill (`+X% Last Month`) on `MonthlyTargetGauge`, dynamic today-revenue summary text, and clear all-channels USD modal title/subtitle.
  - `TopSellersRanking({ sellers, allSellers, comparisonRange })`: renders a `SectionCard` with `View All` button (when `allSellers.length > 0`), 2×2 pastel card grid for top 4 sellers, and `PopupModal` showing full `allSellers` ranking.
  - `RecentOrdersTable`: adds `onExportCsv` + `exportLoading` (`Download Report` button in header toolbar), real BE status filter options (`IMPORTED`, `ON_HOLD`, `PROCESSING`, `PARTIALLY_SHIPPED`, `SHIPPED`, `CANCELLED`, `REFUNDED`), and server-side search/status controls.

- [ ] **Step 1: Add symmetric EN and VI i18n keys**

Add matching keys under `foundation.portalDashboard` in both `en/common/common.json` and `vi/common/common.json` for:

- `totalRevenue`, `ordersShort`, `fulfilledProgress` (`"{{shipped}} / {{total}} shipped"`), `viewAll`, `viewAllListings`, `allSellersTitle`, `summarySubtitle`, `monthlyTargetLastMonth` (`"{{change}} last month"`), `monthlyTargetTodaySummary` (`"Earned {{today}} today across all channels"`), `monthlyTargetModalTitle` (`"Edit Monthly Target (All channels · USD)"`), `downloadOrdersCsv` (`"Download Report"`), `salesByChannel`.

- [ ] **Step 2: Upgrade `OperationsDashboardCharts.tsx` and `OperationsDashboardFinancePanels.tsx`**

- Update `SummaryLineChart` styling: solid `#f97316` Revenue curve, dashed `#6366f1` Gross Profit curve (`strokeDasharray="5 4"`), height `256` (non-compact default), inline bottom legend, and theme-token tooltip styling.
- Update `TrafficSourcesDonut`: add interactive `<RechartsTooltip />`, pass CSS `--donut-total-len` custom property so `.donutCenterText > strong` scales via `clamp(13px, calc(120px / var(--donut-total-len)), 19px)`, fix hardcoded `"Orders"` in `DonutChart`.
- Refactor `ChannelCharts` in `OperationsDashboardFinancePanels.tsx` to map channel colors by `code` (not display name), render `TrafficSourcesDonut` + channel legend with `PeriodChangeIcon`, add `View All` link to `/portal/reports/finance` when `canReports`, and remove unused `RevenueProfitTable`.

- [ ] **Step 3: Upgrade `MonthlyTargetCard.tsx` and `OperationsDashboardLists.tsx`**

- In `MonthlyTargetCard.tsx`: replace text edit button with compact `EditOutlined` icon button (`aria-label={editLabel}`), pass `trendBadge` when `lastMonthDeltaPercent != null`, pass dynamic `todayAmount` summary in `trendText`, and clarify modal title is all-channels USD.
- In `OperationsDashboardLists.tsx`:
  - Wrap `TopSellersRanking` in `SectionCard` with `View All` button opening `PopupModal` displaying `allSellers`, and style the top 4 as a 2×2 pastel grid (`data-rank="1".."4"`).
  - Add `onExportCsv?: () => void` and `exportLoading?: boolean` props to `RecentOrdersTable`, wire `Download Report` button in header extra/filter bar, and align status options with real BE order statuses (`IMPORTED`, `ON_HOLD`, `PROCESSING`, `PARTIALLY_SHIPPED`, `SHIPPED`, `CANCELLED`, `REFUNDED`).

- [ ] **Step 4: Run typecheck to verify interfaces compile cleanly**

Run: `npm run typecheck`
Expected: 0 errors (or only `OperationsDashboardPage.tsx` prop mismatches resolved in Task 3).

- [ ] **Step 5: Commit Task 2**

`git add src/features/foundation/OperationsDashboardCharts.tsx src/features/foundation/OperationsDashboardFinancePanels.tsx src/features/foundation/monthly-target/MonthlyTargetCard.tsx src/features/foundation/OperationsDashboardLists.tsx src/shared/i18n/locales/en/common/common.json src/shared/i18n/locales/vi/common/common.json`
`git commit -m "feat(dashboard): upgrade charts, channel donut, monthly target, and sellers panels"`

---

### Task 3: Two-Column Page Composition & SCSS Design Tokens

**Files:**

- Modify: `src/features/foundation/OperationsDashboardPage.tsx`
- Modify: `src/features/foundation/FoundationPage.module.scss`

**Interfaces:**

- Consumes: All Task 1 hook fields & helpers (`buildDashboardOrdersLink`, `buildDashboardListingsLink`, `revenueSparkline`, `shippedOrderCount`, `shippedOrderRate`, `allSellers`, `exportOrdersCsv`) and all Task 2 components (`SummaryLineChart`, `ChannelCharts`, `MonthlyTargetCard`, `TopSellersRanking`, `RecentOrdersTable`).
- Produces: Redesigned `OperationsDashboardPage` matching Option A two-column mockup (`~72% / 28%`) with 3 Hero KPI cards (Revenue + sparkline, Orders + real shipped progress, Active Listings green hero card), Summary + Channel Donut row, Recent Orders table, and right aside (Monthly Target + Top Sellers 2×2).

- [ ] **Step 1: Compose two-column `OperationsDashboardPage.tsx`**

- Header: Title + date range subtitle on left; `DateRangePicker`, Channel `Segmented` (`ALL` | `AMAZON` | `ETSY`), and primary `+ Add Product` CTA (gated by `canCatalog`) on right.
- Left main column:
  - **Row 1 — 3 Hero KPI Cards**:
    1. `Total Revenue` (`data-metric="revenue"`): formatted gross revenue + `PeriodChangeIcon` + `MiniBars` sparkline (hidden when `!value.canFinanceData`).
    2. `Orders` (`data-metric="orders"`): `displayedOrderTotal` + `PeriodChangeIcon` + real fulfillment progress bar (`shippedOrderCount / displayedOrderTotal`, `shippedOrderRate%`) + `Link` using `buildDashboardOrdersLink(...)` (hidden when `!value.canOrders`).
    3. `Active Listings` (`data-metric="catalog"`): green-tinted hero card with `listingTotal`, `approvedShare%`, `noPsdCount`, up to 2 real product thumbnails, and `View All Listings` link using `buildDashboardListingsLink(...)` (hidden when `!value.canCatalog`).
  - **Row 2 — Charts (`7fr / 5fr`)**:
    - `SectionCard` `"Summary"` with `Download Report` button (`exportCsv`, gated by `canReports`) + full `SummaryLineChart` (no compact hover-expand).
    - `ChannelCharts` (segmented Donut + legend + `View All`).
  - **Row 3 — `RecentOrdersTable`**: wired with `onExportCsv={() => value.exportOrdersCsv.mutate()}`, `exportLoading={value.exportOrdersCsv.isPending}`, server-side `searchQuery` & `selectedStatus`.
- Right aside column (`<aside className={styles.dashboardAside}>`):
  - `MonthlyTargetCard`
  - `TopSellersRanking` (`sellers={value.topSellers}`, `allSellers={value.allSellers}`, `comparisonRange={value.comparisonRangeLabel}`)

- [ ] **Step 2: Update `FoundationPage.module.scss` for two-column layout & Dark/Light tokens**

- Add `.dashboardTwoCol` (`grid-template-columns: minmax(0, 1fr) 336px; gap: 16px; align-items: start;`, collapsing to `1fr` at `@media (max-width: 1199px)`).
- Update `.gxonHeroCards` to `repeat(3, minmax(0, 1fr))` (collapsing to `1fr` below `768px`).
- Style `.heroCardListings` (soft green tint via `color-mix(in srgb, var(--ant-color-success) 14%, var(--ant-color-bg-container))`), `.ordersProgressBar`, `.gxonChartsRow` (`minmax(0, 7fr) minmax(0, 5fr)`), `.donutCenterText > strong` (`font-size: clamp(13px, calc(120px / var(--donut-total-len, 6)), 19px)`), and `.sellerRanking` 2×2 pastel cards (`color-mix()` per rank 1..4 so both Light & Dark themes stay crisp).
- Remove obsolete CSS rules for `.cashFlowCard`, `.cashFlowTable`, and `.gxonHeroCardSummaryExpanded`.

- [ ] **Step 3: Run typecheck & lint**

Run: `npm run typecheck; npm run lint`
Expected: 0 errors, 0 warnings.

- [ ] **Step 4: Commit Task 3**

`git add src/features/foundation/OperationsDashboardPage.tsx src/features/foundation/FoundationPage.module.scss`
`git commit -m "feat(dashboard): redesign OperationsDashboardPage into two-column Option A layout"`

---

### Task 4: Comprehensive UI Tests & Full Quality Gate Verification

**Files:**

- Modify: `src/test/features/foundation/OperationsDashboardPage.test.tsx`

**Interfaces:**

- Consumes: Final `OperationsDashboardPage` and all mocked APIs (`orderApi`, `catalogApi`, `reportApi`, `monthlyRevenueTargetApi`).
- Produces: Passing unit + UI tests covering all spec requirements and Review Focus edge cases, plus clean lint, typecheck, and production build within gzip budget.

- [ ] **Step 1: Update & expand `src/test/features/foundation/OperationsDashboardPage.test.tsx`**

Update mock for `@/features/portal/orders/api/orderApi` to include `downloadOrdersCsv: vi.fn()`, and verify:

1. Two-column layout renders 3 Hero KPI cards (Revenue + sparkline, Orders + real shipped progress `SHIPPED+DELIVERED/ALL`, Active Listings green card) — no New Buyers card and no `Revenue and Profit` table.
2. Summary chart renders full dual-line chart with `Download Report` calling `exportReportCsv`.
3. Channel Donut switches between Revenue / Ad Spend / Ad Sales and formats `TIKTOK_SHOP` cleanly; multi-currency finance rows do not sum across currencies on the Revenue KPI card.
4. Recent Orders passes `status` and `search` server-side to `listOrderWorkbench` and `Download Report` calls `downloadOrdersCsv`.
5. Orders link omits `salesChannelCode` when `ALL` is selected and includes `salesChannelCode=etsy` when `ETSY` is selected.
6. Monthly Target fetches current-month MTD + previous-month MTD, displays real `%` last-month delta pill, opens modal via edit icon, and handles `0` previous MTD / `403` forbidden gracefully.
7. Top Sellers renders 2×2 grid and opens `View All` modal with full seller list.

- [ ] **Step 2: Run targeted foundation tests**

Run: `npx vitest run --project unit src/test/features/foundation/operationsDashboardComparison.test.ts; npx vitest run --project ui src/test/features/foundation/OperationsDashboardPage.test.tsx src/test/features/foundation/DashboardVisual.test.tsx`
Expected: All tests PASS.

- [ ] **Step 3: Run full local verification gates & check bundle gzip size**

Run: `npm run typecheck; npm run lint; npm run build; npm run performance:bundle`
Expected: 0 TypeScript errors, 0 ESLint errors, clean Vite production build, and gzip bundle size `<= 1,367 KB`.

- [ ] **Step 4: Visual smoke check on running local dev server**

Inspect `http://localhost:5173/` (already running against local BE) to verify real BE data renders cleanly without console/network errors in Light & Dark modes.

- [ ] **Step 5: Commit Task 4**

`git add src/test/features/foundation/OperationsDashboardPage.test.tsx`
`git commit -m "test(dashboard): update UI tests for two-column Option A dashboard redesign"`

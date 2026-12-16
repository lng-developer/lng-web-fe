# Global Export / Import / Batch Progress Tray — Design Spec

**Date:** 2026-12-16  
**Branch:** `feat/global-activity-progress` (cut from `origin/develop` @ `56759650`)  
**Scope:** Unified floating bottom-right activity progress tray (`GlobalActivityTray`) mounted in `AppShell`, backed by a single Zustand store and shared transfer/batch tracking helpers covering all Export, Import, Media multi-download, and long-running Batch/Async Job flows across `lng-web-fe` (100% FE, no BE changes required).

---

## 1. Intent & Why

Currently:

- 14+ CSV/XLSX/XLS exports show only a button spinner (and `PayrollPage` has neither loading nor error feedback) with a 15s `apiClient` timeout risk.
- 6+ Import flows show no upload byte progress; modal-scoped async job progress bars (`ImportJobPanel`, `FinanceImportBatchDetail`, `FulfillmentTrackingRecheck`, `PendingVendorRecheck`, `ProductionRecheckBatchModal`, `SellerMappingActivationModal`) disappear or abort when the user closes the modal or navigates away.
- Heavy synchronous batches (`Finance Bulk Recalculate`, `Mapping Unmatched Recheck`, `Production PSD-Blocked Recheck`, `Shipment Tracking Sync`, `Vendor Catalog Syncs`, `HR Payroll Run/Email`, `Fulfillment Manual Tracking Batch Export/Save`) have no unified progress indicator.

A single shared bottom-right activity tray (Option 1 — Google Drive style) gives operators consistent, non-blocking, cross-page visibility into every active Export, Import, and long-running Batch without duplicating progress UI across features.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals

- **One global floating tray** (`GlobalActivityTray`, bottom-right `356px`, collapsible, mounted in `AppShell`) that persists seamlessly across route navigation.
- **One shared Zustand store** (`useActivityStore` in `src/shared/activity/`) supporting concurrent tasks, determinate (`0–100%`), indeterminate, live `loadedBytes` display, multi-stage labels, optional navigation/action link, retry callback, clear-completed, and auto-dismiss of completed tasks (after 5s; errored tasks remain sticky until dismissed or retried).
- **One shared download helper** (`downloadExportBlob` / upgraded `downloadCsv`) with **120s timeout** and Axios `onDownloadProgress`, automatically tracking every file export.
- **One shared upload/batch helper** (`trackActivity` / `trackUploadActivity`) with **120s timeout** and Axios `onUploadProgress` for multipart imports and heavy batches.
- **Real progress only:** Show `0–100%` ONLY from real upload bytes, real `Content-Length`, real item/page loops (`completed / total`), or real BE async job polling percentages; use an animated indeterminate bar (plus live KB when available) for gzip/chunked CSV exports and synchronous BE loops.
- **Full theme & i18n compliance:** AntD v6 CSS tokens (Light/Dark + all 8 Appearance accent presets), `prefers-reduced-motion`, symmetric EN & VI keys in `common.json`, zero new npm packages, and production bundle `<= 1,367 KB` gzip.

### Non-Goals

- No backend API changes.
- Do **not** attach the tray to fast 1-shot DB bulk updates (`< 500ms`) such as Bulk Assign Access, Bulk Assign Designer, Bulk Assign Product Type Group, HR Bulk Adjustments/Finalize/Mark Paid, Mark All Read, or single-row recheck (keep existing button spinner + toast to avoid UI noise).

### Anti-Goals

- Never fake percentage ticks when the server does not report total bytes or item counts.
- Never auto-close failed tasks before the operator sees the error.
- Never duplicate global toast spam if a flow already triggers its own toast (tray shows progress/completion cleanly without interfering with existing error handling).

---

## 3. Approaches Considered

| Approach                                                      | Description                                                                                                                                                                                   | Trade-offs                                                                                                                              | Decision                                                              |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Option 1 — Floating Bottom-Right Activity Tray (Selected)** | Google Drive-style `356px` floating card anchored bottom-right in `AppShell`, collapsible, shows concurrent tasks with real progress bars, stage copy, error retry, and "View details" links. | Clear multi-task & multi-stage visibility; persists cleanly across page switches; unobtrusive when idle (hidden completely when empty). | **Selected by user** (validated via `activity-progress-mockup.html`). |
| **Option 2 — Top Header Thin Bar + Dropdown Pill**            | 3px indeterminate bar under header + compact pill that opens a popover list.                                                                                                                  | Uses zero bottom-right space, but hides concurrent progress details and error messages behind an extra click.                           | Rejected by user.                                                     |

---

## 4. Architecture & Shared Public API (`src/shared/activity/`)

### 4.1 Store (`activityStore.ts`)

```ts
export type ActivityKind = 'export' | 'import' | 'batch'
export type ActivityStatus = 'running' | 'done' | 'error'

export interface ActivityTask {
  readonly id: string
  readonly kind: ActivityKind
  readonly title: string
  readonly status: ActivityStatus
  readonly percent: number | null // null => indeterminate
  readonly detail?: string
  readonly loadedBytes?: number
  readonly routeTo?: string
  readonly routeLabel?: string
  readonly onRetry?: () => void
  readonly updatedAt: number
}
```

Actions:

- `startTask(input): string` (creates/updates task by optional stable `id`, auto-expands tray if collapsed on new task)
- `updateTask(id, patch)` (updates `percent`, `detail`, `loadedBytes`, `status`, `routeTo`)
- `completeTask(id, detail?)` (sets `status: 'done'`, `percent: 100`, schedules auto-dismiss after 5s unless other tasks or hover keeps tray open; actually auto-removes individual completed item after 5s cleanly)
- `failTask(id, errorMessage, onRetry?)` (sets `status: 'error'`, sticky until dismissed/retried)
- `dismissTask(id)`, `clearCompleted()`, `setCollapsed(collapsed)`

### 4.2 Shared Helpers (`trackActivity.ts`, upgraded `downloadCsv.ts`)

- **`downloadExportBlob({ path, params, filename, title, timeout = 120_000, client = apiClient })`**:
  - Starts an `'export'` task in `useActivityStore`.
  - Runs `client.get(path, { params: compactParams(params), responseType: 'blob', timeout, onDownloadProgress })`.
  - In `onDownloadProgress`: if `event.total && event.total > 0` sets `percent = Math.min(99, Math.round((event.loaded / event.total) * 100))`; else keeps `percent = null` and updates `loadedBytes = event.loaded`.
  - Triggers browser file download, calls `completeTask` with final blob size (`formatBytes(blob.size)`), or `failTask` on error and rethrows so callers' error handling remains intact.
- **`downloadCsv(path, filters, filename, title?)`**: delegates directly to `downloadExportBlob` so existing callers automatically gain progress tracking.
- **`trackActivity<T>({ id?, kind, title, detail?, routeTo?, routeLabel?, run })`**:
  - Wraps any async import/batch operation with `{ setProgress(percent, detail?), onUploadProgress }` callbacks; calls `completeTask` / `failTask` automatically and rethrows errors.

### 4.3 UI Component (`GlobalActivityTray.tsx` + `GlobalActivityTray.module.scss`)

- Mounted once inside `AppShell.tsx` (sibling to `<Layout>`). Returns `null` when `tasks.length === 0`.
- Header: status pulse dot + localized summary (`Processing N tasks` / `N failed` / `Completed`), `Clear` button (when completed items exist), collapse/expand toggle (`DownOutlined`/`UpOutlined`), and close button (`CloseOutlined`, collapses if running tasks exist, clears all if none running).
- Row: kind icon (`DownloadOutlined` / `UploadOutlined` / `SyncOutlined`), truncated title with tooltip, `%` or status tag (`Done`/`Error`), thin progress bar (`determinate` width transition or smooth CSS `indeterminate` animation respecting `prefers-reduced-motion`), stage/detail text, optional route link (`navigate(routeTo)`), `Retry` button on error, dismiss `×` on non-running tasks.
- Accessible: `role="region"`, `aria-label`, `aria-live="polite"`, `role="progressbar"` with `aria-valuenow` when determinate.

---

## 5. Rollout Coverage (All Verified Flows)

### Exports (15 BE/hybrid flows + Media ZIP)

1. **Audit Log** (`auditApi.ts` → `exportAuditEventsCsv`)
2. **HR Payroll** (`hrTimeApi.ts` → `exportPayrollResults` + wire proper loading/error handling in `PayrollPage.tsx`)
3. **Catalog Listings** (`catalogApi.ts` → `exportListingsCsv`)
4. **Customers** (`customerApi.ts` → `exportCustomersCsv`)
5. **Design PSD Tasks `.xlsx` & Design Files CSV** (`designApi.ts` → `downloadPsdTasksXlsx`, `downloadDesignFilesCsv`)
6. **Finance Snapshots** (`financeApi.ts` → `exportFinanceSnapshotsCsv`)
7. **Orders** (`orderApi.ts` → `downloadOrdersCsv` — covers both `OrderWorkbenchPage` & `OperationsDashboardPage`)
8. **Production Tasks CSV & QC `.xls`** (`productionApi.ts` → `exportProductionTasksCsv`, `exportProductionQcTasks`)
9. **Reports CSV** (`reportApi.ts` → `exportReportCsv` — covers both `ReportWorkspacePage` & `OperationsDashboardPage`)
10. **Shipments CSV** (`shipmentApi.ts` → `exportShipmentsCsv`)
11. **Vendor Submissions CSV** (`vendorSubmissionApi.ts` → `exportVendorSubmissionsCsv`)
12. **Fulfillment Pending-Tracking Export by Vendor** (`manualTrackingApi.ts` → `pendingByVendor` pagination loop `page / totalPages`)
13. **Media Multi-Asset ZIP Download** (`mediaApi.ts` → `downloadMediaAssets` sequential loop `downloaded / total` + zipping stage)

### Imports (7 groups)

1. **External Order Import** (`integrationApi.ts` → `uploadManualExcel`, `uploadEtsySoldItems` with 120s timeout + `onUploadProgress` `0–100%`) + link to global async job tracker (`useImportJobPolling.ts` mirrors active job stages `Parsing → Importing → Done` to the tray with link to `/portal/integrations`).
2. **Finance Import & Reprocess** (`financeApi.ts` → `importFinanceFile`, `reprocessImportBatch` with 120s timeout + `onUploadProgress`) + `useFinanceImportPolling.ts` mirrors recalculation `completed / total`.
3. **Vendor 3-File Template Import** (`vendorApi.ts` → `importVendorTemplate`).
4. **Vendor Products & Cost Centers CSV Import** (`vendorApi.ts` → `importVendorProducts`, `importVendorCostCenters`).
5. **Vendor 6 Provider Catalog Sync Imports** (`vendorApi.ts` → Beeful, Merchize, Mangotee, Burgerprints, Twinklprint, Printway).
6. **Fulfillment Manual Tracking Spreadsheet Upload & Batch Save** (`manualTrackingApi.ts` → `readTrackingFile` `.xlsx` upload + `useManualWrites` sequential save `completed / total`).

### Long-Running Batches & Async Jobs (8 flows)

1. **Finance Bulk Order Recalculate** (`ReportOrderCostPage.tsx` / `useFinanceMutations.ts` → `POST /api/finance/orders/recalculate-bulk`).
2. **Mapping Unmatched Recheck** (`MappingWorkbenchPage.tsx` → `POST /api/mapping/recheck-unmatched`).
3. **Production PSD-Blocked Recheck** (`ProductionWorkbenchPage.tsx` → `POST /api/production/tasks/recheck-psd-blocked`).
4. **Shipment Auto Tracking Sync & Submitted Batch Recheck** (`shipmentApi.ts` → `runTrackingSync`, `recheckSubmittedVendorTracking`).
5. **HR Payroll Run & Payslip Email Batch** (`hrTimeApi.ts` → `runPayroll`, `sendPayrollEmails`).
6. **Fulfillment Tracking Recheck Async Job** (`FulfillmentTrackingRecheck.tsx` mirrors `processed / total` to tray with link to `/portal/fulfillment`).
7. **Shipment Pending-Vendor Chunked Recheck** (`PendingVendorRecheck.tsx` mirrors `completed / totalBatches` to tray).
8. **Order Production Recheck Batch** (`ProductionRecheckBatchModal.tsx` mirrors `finished / eligible` to tray) & **Seller Mapping Backfill** (`SellerMappingActivationModal.tsx` mirrors processed counts) & **Listing Image Sync** (`useListingImageSync.ts` mirrors active sync job `processed / total`).

---

## 6. Verification Plan

- Unit tests for `activityStore` (start, determinate/indeterminate updates, auto-dismiss on done, sticky on error, retry, clearCompleted) and `downloadExportBlob` (`onDownloadProgress` with & without `total`, 120s timeout, error state).
- UI tests for `GlobalActivityTray` (renders bottom-right tray, collapse/expand, error retry, dismiss, hidden when empty, accessible `progressbar` attributes).
- Full local quality gate before PR: `npm run typecheck`, `npm run lint`, targeted unit + UI tests, `npm run build`, and `npm run performance:bundle` (`<= 1,367 KB` gzip).

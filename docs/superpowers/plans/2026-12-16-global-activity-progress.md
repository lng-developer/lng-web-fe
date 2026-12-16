# Global Export / Import / Batch Progress Tray — Implementation Plan

> **For agentic workers:** Executing inline in Native mode with Ponytail minimalism and Superpowers TDD/verification rigor.

**Goal:** Deliver a single floating bottom-right progress tray (`GlobalActivityTray`) in `AppShell` backed by `useActivityStore`, `downloadExportBlob`, and `trackActivity`, covering all 15 Exports, Media ZIP, 7 Import groups, and long-running Batches / Async Jobs.

**Spec:** [docs/superpowers/specs/2026-12-16-global-activity-progress-design.md](../specs/2026-12-16-global-activity-progress-design.md)

## Global Constraints

- Zero new npm packages; reuse Zustand, Ant Design v6, Axios, existing `@ant-design/icons`, SCSS Modules.
- Production gzip bundle must remain `<= 1,367 KB`.
- Real progress only: determinate `0–100%` ONLY when real byte totals, item counts, or BE job percentages exist; indeterminate otherwise.
- Full Light/Dark + 8 Appearance accent CSS tokens (`--ant-color-*`), `prefers-reduced-motion`, symmetric EN/VI i18n keys.
- Never silently swallow errors: `downloadExportBlob` and `trackActivity` mark tasks failed and rethrow so callers' existing error handling keeps working.

## Tasks

- [x] **Task 1:** Core `src/shared/activity/` (`activityStore.ts`, `trackActivity.ts`, `GlobalActivityTray.tsx`, `GlobalActivityTray.module.scss`, `index.ts`), symmetric EN/VI i18n keys, mount in `AppShell.tsx`, and unit/UI tests for core.
- [x] **Task 2:** Upgrade `src/shared/api/downloadCsv.ts` and wire all 15 file exports + `PayrollPage` loading/error handling + `downloadMediaAssets` ZIP + `pendingByVendor` export loop.
- [x] **Task 3:** Wire all 7 Import groups and heavy synchronous Batches (`integrationApi`, `financeApi`, `vendorApi`, `manualTrackingApi`, `mappingApi`, `productionApi`, `shipmentApi`, `hrTimeApi`).
- [x] **Task 4:** Mirror active Async Jobs and chunked loops (`useImportJobPolling`, `useFinanceImportPolling`, `FulfillmentTrackingRecheck`, `PendingVendorRecheck`, `ProductionRecheckBatchModal`, `SellerMappingActivationModal`, `useListingImageSync`).
- [x] **Task 5:** Independent whole-branch review, fix any Critical/Important findings, run full verification (`typecheck`, `lint`, unit & UI tests, `build`, `performance:bundle <= 1,500 KB` gzip).

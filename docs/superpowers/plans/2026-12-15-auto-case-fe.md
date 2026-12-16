# Auto Case Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho CS và vận hành thấy mọi Case theo đơn, phân biệt cảnh báo với chặn và thao tác đúng item, đúng quyền.

**Architecture:** Mở rộng Orders, dùng modal chọn nhiều Case theo danh sách và một chi tiết đang chọn. Một hàng chờ lọc theo Case dùng lại editor. Giữ API cũ, bổ sung adapter và query key cho bộ lọc, dùng cache TanStack Query.

**Tech Stack:** React, TypeScript, Ant Design v6, SCSS Modules, TanStack Query, i18next, Vitest và Testing Library.

**Spec:** `lng-web-be/docs/order/2026-12-15-auto-case-design.md` · [mở khi hai repo nằm cạnh nhau](../../../../lng-web-be/docs/order/2026-12-15-auto-case-design.md). Hợp đồng chính thức khi thực thi là `lng-web-be/docs/order/ORDER_API.md` sau B04. FE `bfe5976c`.

## Global Constraints

- Ngày lập 15/12/2026. Đây là tài liệu triển khai dự kiến. Các đoạn mã mô tả giao diện và hành vi cho test, chưa thay đổi ứng dụng.
- Tạo worktree độc lập từ origin/develop mới nhất khi được giao code. So lại diff với mốc ghi trong spec. Giữ nguyên thay đổi của người khác. Không commit trực tiếp develop/main. Không tự merge, deploy hay backfill.
- Mỗi task có vòng test đỏ → thay đổi nhỏ nhất → test xanh → review diff → commit đúng phạm vi. Thực hiện từng ô, tách các ca test thành vòng riêng nếu cần. Chạy lệnh tại root repo tương ứng. Không dùng dữ liệu cá nhân, credential hay API vendor thật trong test.
- Ghi kết quả và SHA vào PR. Đọc AGENTS.md, .github/CI.md và hướng dẫn phát triển tại repo trước khi code. Không thêm dependency. Các đường dẫn ghi trong từng task tính từ root repo trừ khi có chỉ dẫn khác.

- File tính từ root FE. Ký hiệu `O/` = `src/features/portal/orders/` và `T/` = `src/test/portal/orders/`. Đặt test mới trong T, import bằng alias `@/features/...`. Dùng `@/shared/ui`, API client, compactParams, modalQueryOptions, query keys và canUseScopedPermission hiện có. Đọc DESIGN.md, CONVENTIONS.md và quy tắc UI của AGENTS.md, dùng taste-skill khi triển khai giao diện.
- Tiếng Việt/Anh đồng bộ qua `src/shared/i18n/locales/vi/orders/orders.json` và `src/shared/i18n/locales/en/orders/orders.json`. Không hardcode bản dịch trong JSX. Các ví dụ bên dưới dùng fixture vi hoặc tên hàm đề xuất, không phải API đang có.
- Giữ nút thao tác và tab OPEN_CASE. Mọi thao tác ghi phải được BE kiểm tra. Không lấy role làm permission, không giả lập đã xác nhận giao hàng, không bật schedule, không tự gửi lại vendor hay Amazon.
- Xây trên base mới trong worktree riêng khi thực thi. Kế hoạch FE có thể phát triển với fixture từ spec sau B04. Chỉ bật bảng lọc mới khi endpoint hỗ trợ bộ lọc server. Bản API cũ vẫn xem được Case cũ.

## Bố cục và đường đi của người vận hành

1. **Orders** hiển thị số Case, số chặn và tooltip lý do. Người có quyền đọc mở chi tiết không cần quyền sửa. Không tải danh sách cho từng dòng.
2. **Hàng chờ Case** mở từ tab OPEN_CASE qua nút “Xem theo Case”. Giữ danh sách đơn cũ và các bộ lọc khi quay lại. Dùng drawer/bảng theo Case để xem cả lịch sử đã đóng, không giới hạn theo 7 ngày tạo đơn mặc định. Yêu cầu chọn shop nếu người dùng đang ở chế độ gộp và BE chưa trả thông tin scope từng dòng.
3. **Chi tiết** chọn một Case theo ID, hiển thị item, SKU, vendor, product code, nguyên nhân, thời gian và điều kiện gỡ. Khi chuyển từ hàng chờ vào chi tiết, dùng lại component đọc Case theo ID, không bắt buộc Case đó nằm trên trang 1 của order.
4. **Khắc phục** mở đúng luồng hiện có, sau đó re-fetch Case và trạng thái workflow. Giữ lịch sử, không tự đóng do request đã được nhận.

| Mốc        | Nội dung                               | Phụ thuộc                    |
| ---------- | -------------------------------------- | ---------------------------- |
| FE-1       | F01–03 schema, cột, danh sách/chi tiết | B01–04 và dữ liệu mẫu cũ/mới |
| FE-2       | F04–06 bộ lọc, hành động, cache        | B03–09, quyền trên staging   |
| Nghiệm thu | F07 E2E, i18n, kiểm tra rollout        | B10–11 chạy shadow           |

Các đoạn mã là lõi assertion cho test. Dùng fixture/mock sẵn của suite tương ứng, đặt thời gian giả và kiểm soát network qua API mock. Chạy UI với provider i18n, QueryClient mới mỗi test và retry=false.

### Mẫu triển khai cho F01, F02 và F06

Thêm các field sau vào kiểu đọc, sau đó đối chiếu với DTO thực của B04. Dùng type hiện có cho status, caseType, severity. Đổi chữ ký field đang có thay vì khai báo trùng. Không đưa các field chỉ đọc vào OrderCaseInput. Bổ sung `orderExternalId` và `shopId` đã scope cho dòng hàng chờ, không dùng orderId nội bộ thay cho mã đơn hiển thị.

```ts
type CaseSource = 'SYSTEM' | 'MANUAL' | 'LEGACY'
type CaseAction =
  | 'VALIDATE_ADDRESS'
  | 'REMAP'
  | 'RETRY_VENDOR'
  | 'RECHECK_TRACKING'
  | 'REVIEW_AMAZON'
  | 'COMMENT'
  | 'RESOLVE'
  | 'CANCEL'
  | 'EDIT'
type CaseScope = 'ORDER' | 'ITEM' | 'SUBMISSION' | 'SHIPMENT'
type CaseReadFields = {
  shopId?: string
  orderExternalId?: string | null
  source?: CaseSource
  reasonCode?: string | null
  blocking?: boolean
  scopeType?: CaseScope | null
  scopeId?: string | null
  vendorId?: string | null
  vendorName?: string | null
  sku?: string | null
  productCode?: string | null
  vendorSubmissionId?: string | null
  shipmentId?: string | null
  firstDetectedAt?: string | null
  lastDetectedAt?: string | null
  resolvedAt?: string | null
  resolvedSource?: CaseSource | null
  allowedActions?: CaseAction[]
}
type CaseSummary = {
  caseStatus: string | null
  openCaseCount?: number
  blockingCaseCount?: number
  hasBlockingCase?: boolean
  hasOrderLevelBlock?: boolean
  blockingOrderItemIds?: string[]
}

function readCaseSource(row: Pick<CaseReadFields, 'source'>): CaseSource {
  return row.source ?? 'LEGACY'
}

function caseIndicator(order: CaseSummary) {
  if (order.caseStatus !== 'OPEN') return { open: 0, blocked: 0, tone: 'none' } as const
  const { openCaseCount: open, blockingCaseCount: blocked } = order
  if (open == null || blocked == null) return { open: null, blocked: null, tone: 'legacy' } as const
  return { open, blocked, tone: blocked > 0 ? 'blocking' : 'warning' } as const
}
```

Ví dụ cho F06 với `QueryClient` từ TanStack Query và `orderKeys` đã có. Khi mutation có thể đổi nhiều Case, lấy lại detail đang xem trong cùng order bằng ID hiện tại.

```ts
async function invalidateOrderCases(
  client: QueryClient,
  { orderId, caseId }: { orderId: string; caseId?: string },
) {
  const keys = [
    orderKeys.cases(orderId),
    [...orderKeys.all, 'case-queue'],
    [...orderKeys.all, 'timeline', orderId],
    [...orderKeys.all, 'workbench'],
    [...orderKeys.all, 'summary'],
    ...(caseId ? [orderKeys.caseDetail(caseId)] : []),
  ]
  await Promise.all(
    keys.map((queryKey) => client.invalidateQueries({ queryKey, refetchType: 'active' })),
  )
}
```

### F01 · Contract, kiểu dữ liệu và cache key

**Files**

- Sửa O/api/orderApi.ts, O/api/orderKeys.ts, O/components/orderTypes.ts. Tạo O/api/orderCaseFilters.ts nếu cần chia type và serialize filter
- Test — T/api/orderApi.test.ts và tạo T/api/orderCaseFilters.test.ts

**Interfaces** — Mở rộng OrderCase, OrderWorkbenchRow.order. `listOrderCases(orderId,page,limit)` tiếp tục hoạt động. Bổ sung `queryOrderCases(filters: OrderCaseFilters)` trả cùng envelope, dùng chung request GET /api/orders/cases. Tách payload mutation khỏi read DTO.

- [ ] Viết test trước. Giữ false và phân biệt trang, shop, source trong query key. Test fixture thiếu metadata.

```tsx
const f = { shopId: 'a', page: 1, limit: 20, blocking: false, minAgeHours: 48 }
expect(caseParams(f)).toMatchObject({ blocking: false, minAgeHours: 48 })
expect(orderKeys.caseQueue(f)).not.toEqual(orderKeys.caseQueue({ ...f, page: 2 }))
expect(orderKeys.caseQueue(f)).not.toEqual(orderKeys.caseQueue({ ...f, shopId: 'b' }))
expect(readCaseSource({})).toBe('LEGACY')
```

- [ ] Chạy `npm run test:unit -- src/test/portal/orders/api`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Bổ sung VENDOR_SUBMISSION vào union đọc, tách loại user được tạo khỏi enum đọc. Thêm fields theo spec mục 4 dưới dạng tương thích ngược, phân biệt missing và false. Source rỗng dùng LEGACY. Cho phép hiển thị mã reason chưa biết trong dữ liệu BE, không tự tạo action.
- [ ] Dùng compactParams và query key prefix `[...orderKeys.all,'case-queue']`. Với modal dùng `[...orderKeys.cases(orderId),compactParams(filters)]`, giữ prefix cũ cho invalidation. Không thay đổi cấu trúc query đang dùng chỉ để thêm bộ lọc.
- [ ] Payload tạo/chỉnh chỉ cho phép trường user được sửa gồm title, description, severity, caseType và blocking khi hợp đồng cho phép. Không gửi allowedActions, deduplicationKey, source hoặc scope kỹ thuật.
- [ ] Chạy lại đúng lệnh trên. PASS GET giữ false, query/pagination không va chạm, payload không chứa trường server.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "feat(orders): type scoped case data and paginated filters"`.

### F02 · Tách cảnh báo khỏi chặn trên Orders

**Files**

- Sửa O/pages/OrderWorkbenchPage.tsx, O/pages/OrderWorkbenchPage.module.scss, O/pages/orderPresentation.ts, O/pages/OrderInlinePanel.tsx và hai file locale Orders
- Test — T/pages/orderPresentation.test.ts, T/pages/OrderWorkbenchPage.test.tsx và T/pages/OrderInlinePanel.test.tsx

**Interfaces** — `caseIndicator(order) → {open:number|null, blocked:number|null, tone:'none'|'warning'|'blocking'|'legacy'}`. Dùng summary đã lấy từ order. Không suy blocker từ severity.

- [ ] Viết test trước. Test legacy chỉ có caseStatus, 2 warning, 1 blocker + 1 warning, và không còn Case.

```tsx
expect(caseIndicator({ caseStatus: 'OPEN' }).tone).toBe('legacy')
expect(caseIndicator({ caseStatus: 'OPEN', openCaseCount: 2, blockingCaseCount: 0 })).toMatchObject(
  { open: 2, blocked: 0, tone: 'warning' },
)
expect(caseIndicator({ caseStatus: 'OPEN', openCaseCount: 2, blockingCaseCount: 1 }).tone).toBe(
  'blocking',
)
expect(caseIndicator({ caseStatus: 'NONE' }).tone).toBe('none')
```

- [ ] Chạy `npm run test:unit -- src/test/portal/orders/pages/orderPresentation.test.ts`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Giữ cột hẹp hiện có, dùng biểu tượng và số tổng kèm aria-label/tooltip có số chặn. Legacy hiển thị “Có Case mở” khi chưa có count. Không tự điền 1. Thêm nút xem cho người có quyền đọc, giữ tạo mới cho người có quyền quản lý.
- [ ] Dùng trạng thái task thật của inline panel. Dòng chỉ warning vẫn cho phép thao tác hiện có nếu quyền và workflow cho phép. Không tắt nút chỉ vì caseStatus OPEN. Đảm bảo các cột cố định không đè lên icon.
- [ ] Chạy `npm run test:ui -- src/test/portal/orders/pages/OrderWorkbenchPage.test.tsx src/test/portal/orders/pages/OrderInlinePanel.test.tsx`. So sánh số request 1 và 50 dòng, không phát sinh GET Case theo hàng.
- [ ] Chạy lại đúng lệnh trên. PASS unit và UI với read-only, quyền quản lý, keyboard và fallback cũ.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "feat(orders): display warning and blocker counts independently"`.

### F03 · Thay thao tác lấy Case đầu tiên bằng chọn ID

**Files**

- Sửa O/components/OrderCaseModal.tsx, O/components/OrderActionModalsContainer.tsx. Tạo O/components/cases/CaseSelector.tsx, O/components/cases/CaseDetails.tsx, O/components/cases/CaseDetails.module.scss và O/hooks/useOrderCases.ts
- Test — Tạo T/components/OrderCaseModal.test.tsx và sửa T/components/OrderActionModalsContainer.test.tsx

**Interfaces** — `selectedCaseId: string | null` giữ selection. `mode: 'view' | 'create'` tách khỏi trạng thái chưa tải. Chi tiết gọi getOrderCase(id) khi modal mở. Giữ editor hiện có và thao tác comment.

- [ ] Viết test trước. Dùng hai Case OPEN cùng loại khác item, một Case RESOLVED, mock trang thứ hai. Chọn B, request A trả muộn, rồi mở đơn mới.

```tsx
await user.click(screen.getByRole('button', { name: /SKU-B/ }))
await waitFor(() => expect(getOrderCase).toHaveBeenCalledWith('case-b'))
expect(await screen.findByText('MUG-11')).toBeVisible()
expect(screen.queryByText('SKU-A detail')).not.toBeInTheDocument()
expect(getOrderCase).not.toHaveBeenCalledWith('')
```

- [ ] Chạy `npm run test:ui -- src/test/portal/orders/components/OrderCaseModal.test.tsx src/test/portal/orders/components/OrderActionModalsContainer.test.tsx`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Thay `items.find(status === OPEN)` làm nguồn duy nhất bằng danh sách phân trang và ID. Mặc định ưu tiên blocker rồi warning trong trang, có mục lịch sử. Khi mở từ hàng chờ dùng ID truyền vào và kiểm tra orderId của kết quả. Không tự chuyển sang tạo mới nếu query lỗi hoặc không thấy ở trang hiện tại.
- [ ] Giữ query detail theo ID, reset form qua key orderId + caseId khi đổi đơn. Chuyển trạng thái trong lúc xem vẫn giữ được lịch sử và lý do kết thúc. Phân biệt loading, empty, 403, 404 và lỗi retry. Không hiển thị kết quả trang trước cho shop mới.
- [ ] Hiển thị reason, nguồn, mức độ, tác động, thời gian, ghi chú, SKU, sản phẩm, vendor, bằng chứng rút gọn và điều kiện tự đóng. Không hiển thị raw error HTML. Có thể mở Case tay khi đã có Case hệ thống. Xác nhận trước khi bỏ nội dung form đang sửa.
- [ ] Chạy lại đúng lệnh trên. PASS với 51 dòng, hai Case cùng loại, đổi shop, đóng/mở lại modal và comment đúng Case.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "feat(orders): navigate multiple open and historical cases by id"`.

### F04 · Hàng chờ, tìm kiếm và lọc server

**Files**

- Sửa O/pages/OrderWorkbenchFilterBar.tsx, O/pages/OrderWorkbenchPage.tsx, O/hooks/useOrderCases.ts. Tạo O/components/cases/CaseQueueDrawer.tsx và O/components/cases/CaseQueueDrawer.module.scss. Cập nhật hai locale Orders.
- Test — Tạo T/components/cases/CaseQueueDrawer.test.tsx

**Interfaces** — Dùng queryOrderCases và orderKeys.caseQueue từ F01. Drawer phân trang server, chọn cặp orderId + caseId để mở CaseDetails. Không thay đổi tab và bộ lọc đơn khi quay lại.

- [ ] Viết test trước. Mock shop có 63 Case, trang 2 đang mở. Lọc cảnh báo, kiểm page=1 và boolean false.

```tsx
await user.click(screen.getByRole('radio', { name: 'Cảnh báo' }))
await waitFor(() =>
  expect(queryOrderCases).toHaveBeenCalledWith(
    expect.objectContaining({ shopId: 'shop-1', page: 1, blocking: false }),
  ),
)
expect(screen.getByText('63')).toBeVisible()
```

- [ ] Chạy `npm run test:ui -- src/test/portal/orders/components/cases/CaseQueueDrawer.test.tsx`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Dùng Drawer, Table, Select và Radio theo shared UI hiện có. Mặc định OPEN. Bộ lọc gồm tất cả trạng thái, nguồn, chặn/cảnh báo, vendor, reason, mức độ, tuổi, quá Ship By và q. Không áp ngày tạo đơn 7 ngày của workbench vào Case. Lọc block độc lập severity.
- [ ] Đổi filter reset page=1. Đổi shop reset selection, bỏ filter vendor không còn hợp lệ, không trộn cache. Tổng lấy từ pagination.total đã scope. Không tải hàng nghìn Case để lọc local. Hiển thị mã đơn bên ngoài đã được cấp quyền, SKU và thông tin liên quan từ DTO.
- [ ] Hỗ trợ history cả RESOLVED và CANCELLED. Khi endpoint cũ chưa có bộ lọc, ẩn điểm vào hàng chờ mới theo rollout FE, giữ modal cũ có thể đọc. Test loading, empty, lỗi 403 và phục hồi focus khi quay lại.
- [ ] Chạy lại đúng lệnh trên. PASS trang 2 và bộ lọc chéo không lộ dữ liệu shop khác, không tạo query khi đóng drawer.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "feat(orders): add shop-scoped case queue and server filters"`.

### F05 · Hành động theo quyền, không tự gửi lại

**Files**

- Sửa O/components/OrderCaseModal.tsx, O/components/cases/CaseDetails.tsx, O/components/orderTypes.ts, O/hooks/useOrderActionsMutation.ts. Tạo O/components/cases/CaseActions.tsx
- Dùng lại src/features/portal/vendor-submissions/api/vendorSubmissionApi.ts, src/features/portal/vendor-submissions/hooks/useVendorSubmissionQueries.ts, src/features/portal/shipments/api/shipmentApi.ts và src/features/portal/shipments/hooks/useShipmentQueries.ts
- Test — Tạo T/components/cases/CaseActions.test.tsx và sửa T/hooks/useOrderActionsMutation.test.tsx

**Interfaces** — Hiện action khi giao giữa allowedActions, quyền theo shop, ID và trạng thái hợp lệ. Resolve, cancel, edit qua caseId. Comment theo quyền ghi. Các action khắc phục mở luồng hiện hữu theo scope.

- [ ] Viết test trước. Dùng fixture R07 và R04, user read-only, user có quyền sai shop, user được retry sau đối soát, thiếu submissionId.

```tsx
expect(screen.queryByRole('button', { name: 'Gửi lại vendor' })).toBeNull()
expect(retryVendorSubmission).not.toHaveBeenCalled()
// Fixture R04 được cấp quyền, mở form retry và nhập lý do
await user.click(screen.getByRole('button', { name: 'Xác nhận thử lại' }))
expect(retryVendorSubmission).toHaveBeenCalledTimes(1)
expect(resolveOrderCase).not.toHaveBeenCalled()
```

- [ ] Chạy `npm run test:ui -- src/test/portal/orders/components/cases/CaseActions.test.tsx src/test/portal/orders/hooks/useOrderActionsMutation.test.tsx`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Tách test R07 read-only và R04 có quyền. Không cho kích hoạt retry khi chưa xác định vendor đã tạo đơn. Không mặc định resend=true. Chuyển tới flow đối soát nếu đang NEEDS_REVIEW. Không tự thanh toán, resubmit hay mua label.
- [ ] R01–03 → validate/override qua modal Address, R04–06 → sửa mapping hoặc retry đúng submission, R07 → review. R08–12 và R14 → recheckShipment khi có shipmentId hoặc recheckVendorTracking khi đúng tham chiếu. R13 → xem kết quả theo dòng ở luồng Amazon. R15–16 → nhân sự đối soát.
- [ ] Create/edit/resolve/cancel cần quyền quản lý Case và shop. COMMENT theo ORDERS:WRITE. Với API cũ thiếu allowedActions chỉ dùng khả năng CRUD cũ đúng quyền, không hiện hành động mới. Không mở khóa dựa riêng vào canWriteOrder. Giữ quyền backend quyết định cuối cùng.
- [ ] Yêu cầu lý do cho thay đổi thủ công. Chặn click đôi trong khi đang gửi, không tự retry mutation gây tác dụng phụ. Nếu cần chuyển màn hình, truyền ID nội bộ đã kiểm tra, không nhận URL tự do từ phản hồi vendor.
- [ ] Chạy lại đúng lệnh trên. PASS cả quyền đọc, quyền ghi, quyền quản lý, sai shop, stale và dialog hủy. Resolve không gọi do retry được nhận.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "feat(orders): gate case remediation by permission and scope"`.

### F06 · Đồng bộ sau thao tác và sự kiện tự đóng

**Files**

- Sửa O/api/orderKeys.ts, O/hooks/useOrderActionsMutation.ts, O/hooks/useOrderCases.ts và O/components/OrderActionModalsContainer.tsx. Tạo O/hooks/invalidateOrderCases.ts để dùng chung cho mutation liên quan nếu chưa có helper tương đương.
- Test — T/hooks/useOrderActionsMutation.test.tsx và tạo T/hooks/useOrderCases.test.tsx

**Interfaces** — `invalidateOrderCases(client, {orderId,caseId}) → Promise<void>` dùng prefix list, queue, detail, timeline, summary, workbench. Giới hạn refetch vào query đang hoạt động.

- [ ] Viết test trước. Mock Case tự đóng trong lúc người dùng còn mở modal. Trả 409 khi resolve lại.

```tsx
await invalidateOrderCases(client, { orderId: 'o1', caseId: 'c1' })
expect(client.getQueryState(orderKeys.caseDetail('c1'))?.isInvalidated).toBe(true)
expect(client.getQueryState(orderKeys.caseDetail('c2'))?.isInvalidated).toBe(false)
```

- [ ] Chạy `npm run test:ui -- src/test/portal/orders/hooks/useOrderCases.test.tsx src/test/portal/orders/hooks/useOrderActionsMutation.test.tsx`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Seed hai query detail không có observer bằng setQueryData trước assertion. Sau thành công invalidation theo ID và prefix, cho phép refetch trang đang xem và tổng. Comment cập nhật đúng chi tiết. Action vendor, địa chỉ và tracking làm mới cả trạng thái liên quan khi hoàn tất.
- [ ] Khi modal mở dùng refresh/focus theo convention hiện tại. Tận dụng cơ chế refresh sẵn có, tránh polling từng dòng. Với 409 hiển thị thông báo, refetch đúng Case, giữ phần ghi chú chưa lưu và không gửi mutation lại. Với 403 xóa khả năng thao tác, không rò dữ liệu shop cũ.
- [ ] Nếu Case đã resolve làm trang hiện tại trống, clamp page hợp lệ và giữ lịch sử chi tiết. Test 2 OPEN → 1 warning → 0. Cache cho order khác không bị xóa.
- [ ] Chạy lại đúng lệnh trên. PASS không tự chuyển form sang item khác, không có mutation lặp, số chặn và summary được cập nhật.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "fix(orders): refresh case detail and workbench on lifecycle changes"`.

### F07 · i18n, trạng thái cũ và nghiệm thu hai phía

**Files**

- Sửa src/shared/i18n/locales/vi/orders/orders.json, src/shared/i18n/locales/en/orders/orders.json, O/pages/orderPresentation.ts. Tạo T/components/cases/AutoCaseJourney.test.tsx và T/fixtures/autoCase.ts
- Test — src/test/shared/i18n/locales.test.ts và T/components/cases/AutoCaseJourney.test.tsx

**Interfaces** — Fixture từ B04 gồm OrderCase cũ, mới, user read-only, đơn có 2 shipment, 1 blocker và 1 warning. Kiểm đủ nhãn 16 reason cùng thông điệp gỡ.

- [ ] Viết test trước. Bắt đầu với locale vi, hai Case. Giả lập trạng thái BE mới sau khi địa chỉ hợp lệ, warning vẫn mở.

```tsx
await user.click(screen.getByRole('button', { name: 'Làm mới' }))
expect(await screen.findByLabelText('1 Case mở, 0 Case chặn')).toBeVisible()
expect(screen.queryByText('ADDRESS_INVALID')).toBeNull()
expect(screen.getByText('Chờ tracking quá 48 giờ')).toBeVisible()
```

- [ ] Chạy `npm run test:ui -- src/test/portal/orders/components/cases/AutoCaseJourney.test.tsx`. Xác nhận thất bại đúng hành vi hoặc thiếu export mới, không phải do lỗi môi trường.
- [ ] Bổ sung cặp key vi/en cho reason, nguồn, badge, điều kiện gỡ, error 403/409, action và xác nhận. Dùng fallback cho mã mới chưa dịch. Tooltip không phải cách duy nhất để đọc lỗi. Hiển thị thời gian theo timezone hiện tại, FE không tự quyết định quá hạn.
- [ ] Chạy `npm run test:unit -- src/test/shared/i18n/locales.test.ts src/test/portal/orders` và `npm run test:ui -- src/test/portal/orders`. Kiểm tra thực tế bằng bàn phím và hai locale ở 1366×768, 1440×900, 1920×1080. Xác nhận modal không che thao tác, giữ focus, bảng không vỡ khi SKU dài.
- [ ] Chạy `npm run typecheck`, `npm run lint`, `npm run build`. Ghi kết quả thật, ảnh chụp trên dữ liệu giả và mã revision vào PR.
- [ ] Chạy lại đúng lệnh trên. PASS đầy đủ unit/UI/typecheck/lint/build. Người chỉ đọc không thấy action ghi, hai ngôn ngữ không thiếu key.
- [ ] Kiểm tra `git diff --check`, `git diff`, stage đúng các file của task và xem `git diff --cached`. Commit dự kiến `git commit -m "test(orders): verify multilingual auto case journeys"`.

## Kịch bản nghiệm thu chung BE + FE

Dùng shop fixture cô lập và adapter giả. Bắt đầu ở chế độ off, so sánh shadow trước khi bật live trên develop. Chỉ mô phỏng API Amazon/vendor.

| ID  | Thiết lập và thao tác                                               | Kỳ vọng trên BE và màn hình                                                                           |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| E01 | Validate sai, tạo thêm ADDRESS tay, đổi sang hợp lệ                 | R01–03 tự gỡ đúng Case SYSTEM, Case tay vẫn mở                                                        |
| E02 | Lỗi submit ở A, warning ở B, còn address blocker cấp order          | Retry A bị từ chối cho đến khi address hợp lệ, sau xác nhận gửi thì chỉ R04–06 của A gỡ               |
| E03 | Vendor báo hold ba lần từ poll và webhook, sau đó báo sản xuất lại  | Một R08, một lần thông báo. Chỉ gỡ khi tín hiệu mới hợp lệ. R09 ưu tiên khi failed rõ ràng            |
| E04 | Hai kiện cùng đơn, quá 48h và quá Ship By, chỉ A có mã              | B còn cảnh báo. A thiếu carrier sau fallback có R12. Không tự gửi Amazon                              |
| E05 | Báo cáo Amazon một dòng thành công, một dòng lỗi, một dòng không rõ | R13 chỉ trên kiện lỗi xác định. Đánh dấu thủ công không xóa lỗi. Retry được xác nhận đúng kiện mới gỡ |
| E06 | Carrier báo exception, webhook cũ rồi delivered                     | R14 chờ tín hiệu mới. Trạng thái delivered gỡ Case đúng kiện                                          |
| E07 | Hủy một phần sau submit, có refund và Case tay                      | Hủy Case vận hành hết hiệu lực, R15–16 và phần đang xử lý còn nguyên                                  |
| E08 | Legacy, 51 Case, lọc false, đổi shop và role, đóng ở tab khác       | Phân trang đúng, quyền đúng, không lộ chi tiết, handle 409 không tự retry                             |
| E09 | Rebuild mapping hoặc replacement, vendor callback thế hệ cũ         | Không gỡ nhầm blocker của submission mới. R07 chỉ gỡ sau đối soát                                     |
| E10 | Chuyển off/shadow/live và chạy lại backfill                         | Không mất lịch sử, không duplicate, không có request ghi do render hoặc xem preview                   |

## Phát hành

- [ ] Kiểm tra contract B04 và test E01–10 với BE trên develop. Cả hai repo có PR riêng. Chỉ đề nghị merge sau khi có CI và diff đúng phạm vi. Không gộp thay đổi từ nhánh khác ngoài ý muốn.
- [ ] Bật FE đọc trước writer. Kiểm tra cùng một order qua bảng, drawer, chi tiết, timeline và Production. Theo dõi 403, 409, request/trang, số blocker không khớp, thời gian tải. Tách lỗi thực và xung đột hợp lệ.
- [ ] Khi cần rollback, tắt writer bằng kế hoạch BE B10/B11, giữ khả năng đọc Case mới. Chỉ ẩn drawer/khắc phục mới nếu đã kiểm tra đường xem thay thế. Không rollback về modal chỉ xem Case đầu tiên trên đơn có nhiều blocker.

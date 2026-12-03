# Triển khai chuẩn hóa LNG Web FE

Baseline `develop` tại `756ec1e8`, đo ngày 03/12/2026. Phạm vi rà soát gồm 10 nhóm feature cấp cao và các module Portal. Quét source để tìm điểm lệch và kiểm tra hành vi ở các màn hình có thay đổi.

## Chuẩn áp dụng

- Dữ liệu server nằm trong TanStack Query. Query khóa theo các điều kiện ảnh hưởng đến kết quả và truyền `AbortSignal` qua adapter cho danh sách có bộ lọc.
- Tham số cần gửi qua link nằm trên URL. State của form, cửa sổ chi tiết và thao tác tạm thời nằm gần màn hình sở hữu.
- Trạng thái lỗi có nút thử lại đúng phạm vi. Kết quả rỗng và giá trị 0 chỉ xuất hiện khi có kết quả hợp lệ.
- Thành phần dùng chung nhận token từ Ant Design hoặc CSS variables. Nhãn tiếng Việt và tiếng Anh dùng hai từ điển đối ứng, gồm tên hỗ trợ đọc màn hình.
- Trên màn hình hẹp, giữ thao tác và bộ lọc chính trong vùng nhìn thấy. Các bảng rộng có thể cuộn trong vùng bảng.

## Rà soát theo nhóm module

| Module                                                     | Đã áp dụng                                                                                                                                                 | Việc còn lại cần kiểm chứng                                                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Reports                                                    | Lỗi tải và Retry theo từng truy vấn. Hủy request khi đổi điều kiện lọc, tránh refresh Order Cost lặp lại.                                                  | Đối chiếu cách nhóm đa tiền tệ trong KPI Ads với API contract.                                                |
| Production                                                 | Phân trang theo total của task, ghi rõ đơn vị khi bảng gộp task theo đơn. Dùng hooks query có sẵn để hủy request cũ.                                       | Đo với 50/100 task và dữ liệu có một đơn trải qua nhiều trang trước khi đổi cơ chế gom nhóm.                  |
| Finance                                                    | Bộ lọc nâng cao thu gọn trên màn hình hẹp. Hủy request cũ cho Order P&L, Cash Flow, Settlements, Transactions. Giữ cache Ads độc lập khi tính lại Finance. | Kiểm thử trên dữ liệu develop với quyền theo shop và nhiều loại tiền tệ.                                      |
| Orders                                                     | Stage lấy trực tiếp từ URL, xóa stage giữ nguyên channel.                                                                                                  | Rà nhóm bộ lọc có cần chia sẻ URL, tập trung shop/vendor/ngày. Kiểm tra hành vi Back/Forward theo từng luồng. |
| Catalog và Vendors                                         | Catalog có trạng thái lỗi/Retry riêng cho biến thể listing. Vendor Cost Center dùng signal, localize nhãn clone và sửa dependency của memo.                | Kiểm tra bảng lồng và biến thể trạng thái trước khi chuyển sang component bảng chung.                         |
| Design và Integrations                                     | Đưa copy ở các modal thao tác PSD, gán Ads và nhãn tab được chọn vào từ điển.                                                                              | Rà tiếp tooltip và thông báo ở cột PSD, lịch Automation và Extension Operations.                              |
| Organization, Auth, HR, Audit                              | Rà điểm truy vấn và dùng chung component. Organization có mẫu truyền signal hiện hữu. Auth nạp SDK Microsoft khi cần.                                      | Ưu tiên filter-driven query ở Accounts, bảng Attendance/Payroll, sau đó test ma trận quyền hiện hành.         |
| Foundation, Monitoring, Notifications, System, Integration | Rà điểm vào, polling và các component dùng chung.                                                                                                          | Đo cold load và luồng reconnect trên develop trước khi điều chỉnh chu kỳ polling.                             |
| Portal còn lại                                             | Đã kiểm kê Customers, Customization, Chat, Extensions, Mapping, Media, Shipments, Shops, Team Tasks, Vendor Submissions và Work Scores.                    | Rà luồng có tần suất thao tác cao trước, bắt đầu ở Shipments, Mapping và Extensions.                          |

## Hiệu năng

Mốc tháng 12 cho script tải từ HTML gồm module chính và các `modulepreload`. Tách biểu đồ ra khỏi nhóm nạp đầu và tải SDK Microsoft theo nhu cầu. CI theo dõi riêng tổng JS nạp từ HTML và tổng bundle. Ngân sách cho phần nạp từ HTML là 705 KiB gzip. Ngân sách tổng là 1.360 KiB gzip để dành chỗ cho phần tách chunk và các bản sửa trên.

Số đo kích thước build không bao gồm thời gian render, gọi API hay các module được gọi qua dynamic import sau khi ứng dụng chạy. Đo những phần đó trên môi trường develop với dữ liệu đại diện.

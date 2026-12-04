# Triển khai chuẩn hóa LNG Web FE

Baseline `develop` tại `756ec1e8`, đo ngày 03/12/2026. Phạm vi rà soát gồm 10 nhóm feature cấp cao và các module Portal. Quét source để tìm điểm lệch và kiểm tra hành vi ở các màn hình có thay đổi.

## Chuẩn áp dụng

- Dữ liệu server nằm trong TanStack Query. Query khóa theo các điều kiện ảnh hưởng đến kết quả và truyền `AbortSignal` qua adapter cho danh sách có bộ lọc.
- Tham số cần gửi qua link nằm trên URL. State của form, cửa sổ chi tiết và thao tác tạm thời nằm gần màn hình sở hữu.
- Trạng thái lỗi có nút thử lại đúng phạm vi. Kết quả rỗng và giá trị 0 chỉ xuất hiện khi có kết quả hợp lệ.
- Thành phần dùng chung nhận token từ Ant Design hoặc CSS variables. Nhãn tiếng Việt và tiếng Anh dùng hai từ điển đối ứng, gồm tên hỗ trợ đọc màn hình.
- Trên màn hình hẹp, giữ thao tác và bộ lọc chính trong vùng nhìn thấy. Các bảng rộng có thể cuộn trong vùng bảng.

## Rà soát theo nhóm module

| Module                                                                                                      | Đã áp dụng và kiểm tra cục bộ                                                                                                                                | Kiểm chứng tiếp trên develop                                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Reports và Finance                                                                                          | Tách lỗi tải khỏi số 0. Retry theo truy vấn. Hủy request cũ. Ads tính tiền, ROAS và CPA theo từng tiền tệ. Bộ lọc Finance thu gọn trên màn hình hẹp.         | Đối chiếu các kỳ đa tiền tệ, dữ liệu thiếu giá vốn và quyền theo shop với dữ liệu đại diện.                                     |
| Orders                                                                                                      | Tab, stage, shop, vendor và khoảng ngày khôi phục từ URL. Giữ mã đơn mở theo link và kênh bán. Từ khóa tự do nằm trong state cục bộ.                         | Chạy lại các luồng dùng link từ thông báo và Reports với quyền theo shop.                                                       |
| Production và Shipments                                                                                     | Phân trang theo số task hoặc vận đơn từ API dù UI gộp theo đơn. Dùng AbortSignal ở danh sách và tổng hợp. Shipments tách Retry của bảng và số liệu tổng hợp. | Đo luồng với 50/100 task và một đơn trải qua nhiều trang. Việc gom toàn bộ đơn xuyên trang cần hợp đồng phân trang phía server. |
| Mapping                                                                                                     | Hủy truy vấn queue, tìm vendor candidate và danh sách rule. Cache summary có scope. Lỗi queue giữ bộ lọc và cung cấp Retry.                                  | Xác minh luồng preview và recheck theo shop với dữ liệu có nhiều blocker.                                                       |
| Accounts, Attendance và Payroll                                                                             | Hủy truy vấn khi đổi tài khoản, team hoặc thời gian. Các test giữ tách quyền cá nhân và quyền quản lý.                                                       | Chạy ma trận quyền trên develop với tài khoản đại diện.                                                                         |
| Customers, Vendors, Catalog và Vendor Submissions                                                           | Chuẩn hóa lỗi tải, nhãn và hủy các truy vấn đổi theo bộ lọc hoặc drawer. Đếm đơn đã hủy trong Vendor Submissions khi tất cả submission trong nhóm đã hủy.    | Kiểm tra các nhóm submission nhiều vendor với dữ liệu thực.                                                                     |
| Design, Integrations và Extensions                                                                          | Localize các hành động PSD, gán Ads và các điều khiển Extension được kiểm tra. Đồng bộ trạng thái thao tác với khả năng thực thi.                            | Kiểm tra extension thật và đường chạy Automation Tracking trước khi nối thêm hành động ghi.                                     |
| Chat, Notifications và App Shell                                                                            | Hủy các lượt tải danh sách, lịch sử chat và inbox bị thay thế. App Shell dùng token dark mode, đồng thời cập nhật metadata ngôn ngữ.                         | Đo reconnect, unread polling và luồng Microsoft OAuth trên môi trường develop.                                                  |
| Work Scores, Organization, Foundation, Monitoring, Audit, System, Customization, Media, Shops và Team Tasks | Rà điểm vào, luồng đọc và thành phần dùng chung. Work Scores và Organization đã hỗ trợ hủy ở các truy vấn danh sách được rà.                                 | Theo dõi bằng các điểm đo trong đợt rollout. Ưu tiên màn hình có độ trễ hoặc lỗi lặp lại.                                       |

## Hiệu năng

Mốc tháng 12 cho script tải từ HTML gồm module chính và các `modulepreload`. Tách biểu đồ ra khỏi nhóm nạp đầu và tải SDK Microsoft theo nhu cầu. CI theo dõi riêng tổng JS nạp từ HTML và tổng bundle. Ngân sách cho phần nạp từ HTML là 705 KiB gzip. Ngân sách tổng là 1.360 KiB gzip để dành chỗ cho phần tách chunk và các bản sửa trên.

Số đo kích thước build không bao gồm thời gian render, gọi API hay các module được gọi qua dynamic import sau khi ứng dụng chạy. Đo những phần đó trên môi trường develop với dữ liệu đại diện.

## Xác minh trên Chrome với dữ liệu giả lập

| Route     | JS gzip trước | JS gzip sau | Request nghiệp vụ              |
| --------- | ------------: | ----------: | ------------------------------ |
| Login     |     886,4 KiB |   722,7 KiB | Không có request Shipments     |
| Shipments |     895,7 KiB |   732,0 KiB | 2 GET khi mở trang, cả hai bản |

Mỗi lần đo mở route với cache trình duyệt tắt. Bảng trên cộng kích thước gzip của các tệp JS cùng origin tải trong lần mở đó, gồm cả dynamic import đã chạy. Login và Shipments đều giảm khoảng 18%. Biểu đồ và SDK Microsoft chỉ xuất hiện trong các request của bản baseline ở hai lần đo này.

Fixture Shipments có 100 vận đơn và 50 vận đơn mỗi trang. Trang đầu gộp thành 25 dòng hiển thị, bộ đếm vẫn báo 1–50 trên 100 và yêu cầu mở trang 2 gửi đúng tham số. Viewport 390 px giữ chiều ngang của document ở 390 px và cuộn trong bảng. Kết quả dùng để kiểm chứng luồng, còn số đo p75, tải thực tế và quyền theo tài khoản cần kiểm chứng trên develop.

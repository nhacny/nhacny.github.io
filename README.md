# Nhạc Ny — Thư phòng Văn sử & Truyện Edit

Giao diện blog mới thiết kế riêng cho **Nhạc Ny** theo phong cách **Cổ phong Hiện đại** (*Giấy Tuyên · Mực Tàu · Chu Sa · Vàng Đồng*), hoàn toàn miễn phí, không quảng cáo và tối ưu trải nghiệm đọc lâu.

## Điểm nổi bật
- **3 chế độ đọc:** Giấy Tuyên (Sáng) · Cổ Thư (Vàng ấm) · Đêm Thư Phòng (Tối) + chỉnh cỡ chữ `A− / A+`.
- **Mục lục Sử Thanh gọn gàng:** Thay thế menu 3 cấp dài dòng bằng 3 quyển mục lục có ô lọc tức thì (*Hậu cung*, *Tông thất*, *Kỳ nhân*).
- **Kho Đồng nhân Harry Potter:** Lọc theo từng CP (*VolHar*, *SevHar*, *DraHar*) và tìm kiếm theo tên truyện.
- **Trình đọc chuẩn sách in:** Có thanh tiến độ đọc, tự động tạo mục lục bài dài, khung riêng cho trích dẫn Hán văn.
- **0 thư viện nặng:** `node build.mjs` biên dịch toàn bộ blog trong chưa tới 0.1 giây.

## Xem thử ngay trên máy
```powershell
node build.mjs
```
Sau đó mở file `dist/index.html` trên trình duyệt (hoặc chạy server cục bộ).

## Nhập toàn bộ bài cũ từ WordPress.com
1. Vào trang quản trị WordPress.com → **Công cụ (Tools) → Xuất (Export)** → tải file `.xml`.
2. Chạy lệnh:
```powershell
node import-wordpress.mjs ten-file-export.xml
node build.mjs
```
Script tự động dọn sạch các dòng dấu chấm `.` thừa và sửa link trung gian `l.facebook.com`.

## Đưa lên mạng miễn phí & viết bài dễ như WordPress
1. Đẩy thư mục này lên một kho **GitHub** (miễn phí).
2. Đăng nhập **Cloudflare Pages** (miễn phí, không giới hạn băng thông) → chọn kho GitHub:
   - Build command: `node build.mjs`
   - Build output directory: `dist`
3. Đăng nhập **Pages CMS** (`https://pagescms.org`) bằng tài khoản GitHub → chọn kho này. File `.pages.yml` đã được cấu hình sẵn, bạn chỉ việc mở trình duyệt, gõ bài mới (in đậm, nghiêng, chèn ảnh, chọn chuyên mục) rồi bấm **Save** — web tự cập nhật trong ~15 giây!

# TitanFire AI

Web tĩnh (không cần build) và proxy Cloudflare Workers.

## 1. Backend (nên làm trước)
1. Trong `worker/wrangler.toml`, sửa `ALLOWED_ORIGIN` (chỉ gồm `https://tên.github.io`, không kèm tên repo) và `UPSTREAM_BASE` (API tương thích OpenAI).
2. Chạy:

       cd worker
       npx wrangler login
       npx wrangler secret put UPSTREAM_KEY     # API Key của nhà cung cấp
       npx wrangler secret put ACCESS_TOKEN     # chuỗi ngẫu nhiên dài do bạn đặt
       npx wrangler deploy

## 2. GitHub Pages
1. Tạo repository, tải toàn bộ thư mục này lên nhánh `main`.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
3. Mọi đường dẫn đều tương đối nên chạy được dưới `/tên-repo/`.

## 3. Cấu hình trong web
Cài đặt → Base URL `https://titanfire-proxy.<tài-khoản>.workers.dev/v1`, khóa = `ACCESS_TOKEN`, bấm **Kiểm tra kết nối**, chọn Model ID.

## Chạy thử trên máy
`npx serve .` (không mở trực tiếp file index.html). Thêm origin localhost vào `ALLOWED_ORIGIN` khi thử.

## Tên miền riêng
Settings → Pages → Custom domain, trỏ CNAME tới `tên.github.io`, rồi cập nhật `ALLOWED_ORIGIN`.

## Lưu ý bảo mật
- Ai có `ACCESS_TOKEN` đều dùng được hạn mức của bạn. Đặt giới hạn chi tiêu ở nhà cung cấp, thêm Rate Limiting trong Cloudflare.
- Lịch sử (kể cả nội dung tệp đính kèm) nằm trong localStorage, không mã hóa.

## Chưa có
Tài khoản, đồng bộ, Admin, PDF/DOCX, hình ảnh, công thức toán, trang giới thiệu riêng, PWA, tìm kiếm Internet.

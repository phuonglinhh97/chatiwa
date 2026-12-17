# Real-Time Chat Application

Ứng dụng nhắn tin thời gian thực hoàn chỉnh với đầy đủ các tính năng theo yêu cầu đề bài:
- **Authentication**: Đăng ký, đăng nhập bảo mật bằng mật khẩu băm (`bcryptjs`) và xác thực `JWT Token`.
- **Sockets Communication**: Giao tiếp thời gian thực 2 chiều với Socket.io (Tin nhắn, Typing indicator, Trạng thái Online/Offline, Đánh dấu đã xem `Seen`).
- **Private Messages**: Nhắn tin 1-1 giữa 2 người dùng bất kỳ.
- **Group Chats**: Tạo nhóm chat nhiều thành viên, gửi tin nhắn nhóm với tên người gửi hiển thị trực quan.
- **File Sharing**: Chia sẻ tệp đính kèm và hình ảnh qua Multer, hỗ trợ xem trước ảnh và tải file trực tiếp trong chat.
- **Notifications**: Âm thanh thông báo, số badge tin nhắn chưa đọc, và thông báo màn hình máy tính (Web Notification API).

---

## 🚀 Hướng Dẫn Chạy Ứng Dụng

### Bước 1: Khởi động Server (Backend)
Mở một cửa sổ Terminal (hoặc tab PowerShell):
```bash
cd server
npm run dev
```
Server sẽ chạy tại `http://localhost:5000` với SQLite Database (`dev.db`).

### Bước 2: Khởi động Frontend
Mở một cửa sổ Terminal thứ hai tại thư mục gốc:
```bash
npm run dev
```
Truy cập vào liên kết hiển thị (thường là `http://localhost:5173`).

---

## 👥 Tài Khoản Test Nhanh (Mật khẩu chung: `123456`)

Trên màn hình Đăng nhập có sẵn các nút **1-Click** để đăng nhập ngay mà không cần gõ:

1. **Nguyễn Văn An** (`an@chat.test`)
2. **Hoàng Tuấn** (`tuan@chat.test`)
3. **Mai Linh** (`linh@chat.test`)
4. **Minh Đức** (`duc@chat.test`)

> 💡 **Mẹo kiểm tra Real-time:** 
> - Mở 1 tab trình duyệt bình thường (đăng nhập tài khoản **Nguyễn Văn An**).
> - Mở 1 tab trình duyệt ẩn danh (Incognito) (đăng nhập tài khoản **Hoàng Tuấn**).
> - Gửi tin nhắn, hình ảnh hoặc file giữa 2 tab để kiểm chứng ngay tính năng tức thì (Socket.IO, Typing, Seen, Notifications)!

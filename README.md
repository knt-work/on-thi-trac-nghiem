# Ôn tập trắc nghiệm

Trang web tĩnh bằng HTML, CSS và JavaScript, chứa 300 câu trắc nghiệm từ **BỘ CÂU HỎI TRẮC NGHIỆM.pdf**. Không cần cài thư viện hay build để sử dụng.

## Sử dụng

Mở `index.html` trực tiếp, hoặc chạy máy chủ cục bộ trong thư mục dự án:

```sh
python -m http.server 8080
```

Truy cập `http://localhost:8080`. Khi đổi địa chỉ truy cập hoặc trình duyệt, dữ liệu đã lưu không được chuyển theo.

- **Theo thứ tự:** câu 1–300.
- **Ngẫu nhiên:** xáo trộn cả 300 câu, mỗi câu xuất hiện một lần trong lượt.
- **Theo miền:** nhập hai đầu mút, ví dụ 40–80 (41 câu), xáo trộn trong miền.
- **Switch “Xáo trộn”:** mặc định tắt. Khi bật, đổi vị trí các đáp án A/B/C/D trong cả ba chế độ. Thứ tự đáp án được lưu trong lượt ôn, giữ nguyên khi quay lại câu hoặc tải lại trang. Tiến độ của hai trạng thái bật/tắt được lưu riêng; bật/tắt không xóa lượt đang có.
- Chọn A/B/C/D để hiện ngay đáp án đúng. Câu trả lời được khóa sau khi chọn.
- Mỗi lần chọn sai, giám thị hoạt hình xuất hiện cùng lời nhắn “Cố lên Má Hương” trong 3 giây. Không phát lại khi xem câu cũ hoặc tải lại trang; nhân vật không chặn thao tác làm bài.
- Hiện số câu đúng trên tổng số câu, số đã trả lời, số sai và độ chính xác.
- Có thể quay lại câu đã làm để xem, không thay đổi đáp án.
- Hết lượt sẽ hiện kết quả và danh sách xem lại câu sai hoặc tất cả câu.
- Lượt mới của chế độ ngẫu nhiên/miền không bắt đầu bằng câu cuối lượt trước, trừ miền có duy nhất một câu.
- Tự lưu tiến độ riêng cho từng chế độ và từng miền bằng `localStorage`. Đóng/mở lại sẽ trở về màn hình đang xem. “Làm lại lượt ôn” xóa lượt hiện tại sau khi xác nhận.
- Phím 1–4 để chọn; Enter để tiếp tục. Nút và liên kết cũng sử dụng được bằng bàn phím.

Tiến độ lưu trên thiết bị/trình duyệt hiện tại, không đồng bộ giữa các thiết bị. Xóa dữ liệu trang web sẽ xóa tiến độ. Nếu trình duyệt chặn lưu trữ, trang sẽ thông báo và vẫn cho ôn trong phiên hiện tại.

## Đưa lên GitHub Pages

Đưa các tệp vào nhánh `main` của repository `knt-work/on-thi-trac-nghiem`. Trong **Settings → Pages**, chọn **Deploy from a branch**, nhánh **main**, thư mục **/ (root)** rồi lưu. Khi GitHub hoàn thành triển khai, địa chỉ mặc định là:

https://knt-work.github.io/on-thi-trac-nghiem/

Tệp `.nojekyll` cho phép phục vụ trực tiếp các tệp tĩnh. PDF gốc chỉ lưu trên máy, được loại khỏi Git và không công khai trên website. Dữ liệu 300 câu hỏi và đáp án được đóng gói trong `questions.js`.

## Nguồn dữ liệu

PDF gốc chia thành 3 nhóm và đánh lại số câu trong từng nhóm. Website đánh số liên tục:

| Số trên web | Nhóm trong PDF | Số câu gốc |
| --- | --- | --- |
| 1–170 | Lịch sử Đảng bộ và nhân vật lịch sử | 1–170 |
| 171–242 | Di tích, văn hóa, vùng đất và con người | 1–72 |
| 243–300 | Thành tựu, địa giới hành chính và Đại hội Đảng bộ | 1–58 |

Mỗi câu giữ thông tin nhóm, số câu gốc và số trang PDF. Nội dung câu hỏi và đáp án lấy từ tài liệu. Khi bật “Xáo trộn”, chữ cái đáp án đúng và bài làm được hiển thị theo vị trí mới, chấm điểm theo nội dung gốc.

Để trích xuất lại khi thay PDF, đặt bản PDF gốc tên `BỘ CÂU HỎI TRẮC NGHIỆM.pdf` trong thư mục dự án trên máy, cài `pdfplumber`, `pypdf` rồi chạy:

```sh
python scripts/extract_questions.py
```

Script kiểm tra đủ 300 câu, đúng 170/72/58 câu mỗi nhóm, đủ bốn lựa chọn, và đối chiếu toàn bộ đáp án bằng hai thư viện đọc PDF độc lập.

## Kiểm tra

Cần Node.js 18 trở lên (không cần `npm install`):

```sh
node --test tests/quiz-core.test.cjs
node --check app.js
```

Các kiểm tra bao phủ dữ liệu, miền hợp lệ, xáo trộn không lặp, ranh giới giữa hai lượt, khóa đáp án, chấm điểm và phục hồi dữ liệu lưu.

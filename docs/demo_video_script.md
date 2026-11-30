# Kịch Bản Video Demo (CP4) — ~2 phút

- **Tệp đích:** `docs/demo_video.mp4`
- **Độ phân giải:** 1920×1080 (hoặc 1440×900), 30 fps, có tiếng nói hoặc phụ đề.
- **Công cụ:** Windows + `Win + G` (Xbox Game Bar) hoặc OBS Studio. Quay toàn màn hình trình duyệt, ẩn thanh bookmark.
- **Chuẩn bị trước khi quay**

```powershell
# 1) TiTiler (cửa sổ riêng, giữ mở)
scripts\run_titiler.bat
# 2) Web tĩnh tại gốc repo
python -m http.server 5500 --bind 127.0.0.1
# 3) Mở sẵn 3 tab để chuyển cảnh nhanh
#    http://127.0.0.1:5500/web/
#    http://127.0.0.1:5500/web/?layer=ndvi
#    http://127.0.0.1:5500/web/?popup=1
```

> Đóng các cửa sổ chat/email. Phóng trình duyệt 100 %. Tắt thông báo Windows (`Win + N` → Focus assist).

---

## Phân cảnh

| # | Thời lượng | Hình ảnh | Lời thoại / phụ đề |
| :---: | :---: | :--- | :--- |
| 1 | 0:00–0:15 | Tab `/web/`, rê chuột qua tiêu đề, sidebar, chip “TiTiler trực tuyến” | “WebGIS UAV đa phổ cho đồn điền cọ dầu Divo, Côte d'Ivoire. Ảnh trực giao 5 band, độ phân giải 4,1 cm, phủ 2,51 ha.” |
| 2 | 0:15–0:35 | Kéo thanh **Độ mờ ảnh UAV** từ 100 % xuống 40 % rồi lại 100 % | “Lớp ảnh UAV phủ trực tiếp lên nền Google Satellite, có thanh độ mờ để đối chiếu với thực địa.” |
| 3 | 0:35–1:00 | Bật lần lượt **CIR** → **NDVI** → **NDRE**, rê chuột vào legend | “Bốn lớp ảnh: RGB màu tự nhiên, CIR hồng ngoại giả, NDVI và NDRE. Mỗi lớp có legend riêng; thảm thực vật khỏe hiện xanh đậm trên NDVI.” |
| 4 | 1:00–1:20 | Chuyển tab `?popup=1`, zoom vào một tán, bấm popup | “Nhánh AI phát hiện 289 tán cọ dầu bằng YOLOv8n fine-tune. Popup hiển thị mã, độ tin cậy, toạ độ GPS và đường kính tán ước tính.” |
| 5 | 1:20–1:35 | Cuộn sidebar xuống: biểu đồ vòng, bảng 4 lớp, 4 thẻ thống kê | “Thống kê lớp phủ: cây xanh tốt 39 %, thảm cỏ 30 %, thực vật thưa 11,5 %, đất trống 19,4 %. Mật độ 115 cây/ha, đường kính tán trung bình 4,49 m.” |
| 6 | 1:35–1:50 | Cuộn tiếp: biểu đồ phân bố confidence | “Phân bố độ tin cậy: 196 trong 289 hộp đạt từ 0,50 trở lên; ngưỡng xuất là 0,25.” |
| 7 | 1:50–2:05 | Thu nhỏ cửa sổ còn ~420 px (hoặc mở DevTools responsive) | “Giao diện responsive: trên điện thoại, sidebar thu thành drawer, bản đồ vẫn đầy đủ chức năng.” |
| 8 | 2:05–2:15 | Chuyển sang notebook đã chạy (`04_demo_pipeline.ipynb`), cuộn nhanh 4 hình | “Notebook demo chạy toàn bộ pipeline dưới 30 giây, xuất 6 hình cho báo cáo.” |

---

## Lời thoại đầy đủ (đọc liền mạch)

> “Đây là WebGIS UAV đa phổ của nhóm, xây dựng cho đồn điền cọ dầu Divo, Côte d'Ivoire. Ảnh trực giao gồm 5 band, độ phân giải 4,1 cm, diện tích 2,51 ha.
>
> Bản đồ nền là Google Satellite, lớp ảnh UAV phủ trực tiếp lên trên. Thanh độ mờ cho phép đối chiếu nhanh với thực địa.
>
> Hệ thống có bốn lớp ảnh: RGB màu tự nhiên, CIR hồng ngoại giả, NDVI và NDRE. Legend đổi theo từng lớp, giúp đọc mức độ sinh trưởng của thảm thực vật.
>
> Nhánh AI dùng YOLOv8n fine-tune, phát hiện 289 tán cọ dầu. Bấm vào một tán sẽ thấy mã, độ tin cậy, toạ độ GPS và đường kính tán ước tính.
>
> Phần thống kê lớp phủ cho thấy cây xanh tốt chiếm 39 %, thảm cỏ 30 %, thực vật thưa 11,5 % và đất trống 19,4 %. Mật độ 115 cây trên hecta, đường kính tán trung bình 4,49 mét.
>
> Độ tin cậy của mô hình: 196 trong 289 hộp đạt từ 0,50 trở lên, ngưỡng xuất là 0,25.
>
> Giao diện responsive, dùng được trên điện thoại. Notebook demo chạy toàn bộ pipeline dưới 30 giây và xuất sẵn 6 hình cho báo cáo.”

---

## Checklist sau khi quay

- [ ] Video 1080p, dài 1,5–2,5 phút, không có thông báo hệ thống.
- [ ] Thấy rõ chip **“TiTiler trực tuyến”** (chứng minh tile chạy thật).
- [ ] Thấy đủ 4 lớp ảnh + popup + biểu đồ.
- [ ] Có tiếng hoặc phụ đề tiếng Việt.
- [ ] Xuất `docs/demo_video.mp4` (H.264 + AAC), dung lượng < 50 MB; nếu lớn hơn thì để trên Drive và ghi link trong README.
- [ ] Kiểm tra lại bằng cách mở file trên máy khác.

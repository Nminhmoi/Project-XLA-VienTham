# WebGIS Dashboard (Leaflet) — hướng dẫn chạy

Dashboard tĩnh (HTML/CSS/JS thuần) đọc dữ liệu đã sinh bởi pipeline: tile TiTiler, GeoJSON YOLO và các file JSON thống kê. Không cần build, không cần Node.

## 1. Chạy

```powershell
# 1) Sinh cấu hình tile (một lần, hoặc mỗi khi đổi COG)
python scripts\make_titiler_urls.py

# 2) Chạy TiTiler (cửa sổ riêng, giữ mở)
scripts\run_titiler.bat

# 3) Chạy web server tại thư mục gốc repo (chỉ mở trên máy, không phơi ra LAN)
python -m http.server 5500 --bind 127.0.0.1
```

Mở <http://127.0.0.1:5500/web/>.

> Phải mở qua HTTP: mở trực tiếp `index.html` bằng `file://` sẽ bị trình duyệt chặn `fetch`.
> Có thể dùng `python -m http.server 5500 -d web --bind 127.0.0.1` rồi vào <http://127.0.0.1:5500>, nhưng khi đó
> phải chép `detections.geojson` / `lulc_summary.json` / `palm_stats.json` vào `web/data/outputs/`
> (JS tự dò cả hai vị trí).

## 2. Tính năng

| Nhóm | Nội dung |
| :--- | :--- |
| Nền bản đồ | Google Satellite, OpenStreetMap |
| Ảnh UAV | RGB (3,2,1), CIR (5,3,2), NDVI, NDRE — tile TiTiler, chọn một lớp tại một thời điểm |
| Điều khiển | Thanh độ mờ 20–100 %, nút “Về vùng ảnh”, toạ độ con trỏ, thang tỉ lệ |
| Vectơ | `detections.geojson` (289 cọ dầu): popup mã, độ tin cậy, toạ độ GPS, ô ảnh, Ø tán ước tính |
| Dashboard | Biểu đồ vòng lớp phủ + bảng diện tích/tỷ lệ (`lulc_summary.json`), thẻ số cây/mật độ/diện tích, biểu đồ phân bố độ tin cậy |
| Trạng thái | Chip TiTiler tự chuyển “trực tuyến / ngoại tuyến / thiếu tiles.json” |
| Chia sẻ | `?layer=ndvi` (hoặc `rgb`, `cir`, `ndre`) mở thẳng một lớp; `?popup=<id>` mở sẵn popup một cây (tiện chụp ảnh báo cáo) |
| Responsive | < 980 px: sidebar thành drawer, có nút ☰ và backdrop |

## 3. Cấu trúc

```text
web/
├─ index.html       # khung giao diện
├─ css/style.css    # theme tối, layout, responsive
├─ js/main.js       # Leaflet, layer control, popup, Chart.js
├─ tiles.json       # sinh bởi scripts/make_titiler_urls.py (không commit)
└─ README.md
```

## 4. Ghi chú kỹ thuật

- `tiles.json` chứa **đường dẫn tuyệt đối** tới COG nên chỉ đúng trên máy đã sinh ra nó → file này bị `.gitignore`, ai chạy cũng phải sinh lại.
- Tile được giới hạn bằng `bounds` của COG để Leaflet không gọi tile ngoài vùng ảnh (tránh 404).
- `maxNativeZoom = 22` (độ phân giải gốc 0,0413 m); zoom sâu hơn sẽ phóng tile z22 thay vì gọi tile không tồn tại.
- GeoJSON YOLO là EPSG:4326, tile là EPSG:3857 — Leaflet tự chiếu, không đổi toạ độ thủ công.
- Bảng màu LULC trong `main.js` phải khớp `LULC_COLORS` của `scripts/03_spectral_ndvi_analysis.py` (bảng nâu–xanh an toàn cho người mù màu).
- Leaflet và Chart.js nạp từ CDN; máy không có Internet cần tải sẵn 2 thư viện vào `web/vendor/`.

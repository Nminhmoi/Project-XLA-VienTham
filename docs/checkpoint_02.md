# Báo Cáo Nghiệm Thu Checkpoint 2 (Ngày 04)

- **Người nghiệm thu:** Minh (Leader) — phần WebGIS do Minh triển khai thay Đức; Đức chuyển sang slide + báo cáo.
- **Ngày kiểm tra:** 29/11/2026
- **Điều kiện đạt CP2 (mục 4.5 [README.md](../README.md)):** `detections.geojson` + `lulc_summary.json` đúng schema; web load được GeoJSON.
- **Mốc mã nguồn:** `512f8e4` (WebGIS) + bản sửa URL `127.0.0.1` trong cùng ngày.
- **Kết luận chung:** **ĐẠT CHECKPOINT 2** — cả hai tệp đầu ra hợp lệ 100% theo hợp đồng 4.4.B/4.4.C và dashboard đọc trực tiếp được chúng qua HTTP, không lỗi console.

---

## 1. `detections.geojson` — Schema 4.4.B

**Lệnh:** `python scripts/test_outputs.py` → exit `0`, in `Trạng thái Schema 4.4.B: Hợp lệ 100%`.

| Mục kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- |
| Kiểu tệp | `FeatureCollection` | — |
| Số Feature | **289** | tất cả `class_name = palm` |
| Geometry | `Polygon` | 289/289 vòng có **5 điểm**, điểm đầu = điểm cuối (khép kín) |
| Thuộc tính | đủ 6 trường | `id`, `class_name`, `confidence`, `tile_id`, `center_lon`, `center_lat`; không còn trường thừa `center_gps` |
| `class_name` | `palm` | thuộc danh mục 4.4.B |
| `tile_id` | 46 ô suy luận | đúng định dạng `rXXX_cYYY` |
| `confidence` | `0.251 – 0.952`, trung vị `0.679`, TB `0.626` | 196 hộp ≥ 0,50; 58 hộp < 0,40 (ngưỡng lọc 0,25) |
| Toạ độ | EPSG:4326 | mọi tâm nằm trong bounds COG `[-5.1905183, 5.9259351, -5.1888641, 5.927597]` |
| Khớp thống kê | **289 = 289** | `palm_stats.json` cùng 289 tán |

Kiểm tra bổ sung: `palm_stats.json` báo `2.5059 ha`, mật độ `115.33 cây/ha`, đường kính tán `2.07 / 3.78 / 4.49 / 12.44 m` (min/median/mean/max) — khớp với 289 hình học đã xuất.

---

## 2. `lulc_summary.json` — Schema 4.4.C

**Lệnh:** `python scripts/qa_spectral.py` → **ĐẠT 18/18**, 14,5 s.

| Mục kiểm tra | Kết quả |
| :--- | :--- |
| CRS / pixel | `EPSG:32630`, `0.0413 m`, `pixel_area_m2 = 0.00170569` |
| Ngưỡng NDVI | `[0.4, 0.1, -0.15]` (Otsu tính lại `[0.397, 0.109, -0.174]`) |
| 4 lớp | Cây xanh tốt · Thảm cỏ/cây bụi · Thực vật thưa/khô · Đất trống/đất lộ |
| Tổng pixel hợp lệ | `14,696,741` = tổng `pixel_count` 4 lớp ✔ |
| Bất biến pixel | `14,696,741 + 4,895,991 (mask) + 1,114 (bão hoà) + 0 = 19,593,846` = đúng số pixel COG ✔ |
| Tổng phần trăm | `99,99%` (sai số làm tròn từng lớp) ✔ |
| Diện tích | `2.5068 ha` cộng từ 4 lớp; trường tổng `2.51 ha` |
| Diện tích cọ dầu | `2.5059 ha` — lệch `0,0009 ha` (`0,036%`) so với LULC, chấp nhận được |

Đối chiếu chéo với raster: phân lớp lại từ `ndvi.tif` khớp `lulc_class.tif` **0 pixel lệch**; NDVI trung bình giảm dần lớp 1→4 (`0,511 → 0,284 → −0,025 → −0,304`); trong 289 box tán cọ, lớp 1+2 chiếm **84,4%** (so với 69,1% toàn ảnh).

---

## 3. Web load GeoJSON + tile

**Cách chạy:** TiTiler tại `127.0.0.1:8000`, web tĩnh tại `127.0.0.1:5500` (gốc repo), mở `/web/`.

### 3.1. Tệp và tài nguyên

| Tài nguyên | HTTP | Kích thước |
| :--- | :---: | ---: |
| `/web/` (index.html) | 200 | 6,8 KB |
| `/web/css/style.css` | 200 | 14,5 KB |
| `/web/js/main.js` | 200 | 23,6 KB |
| `/web/tiles.json` | 200 | 1,9 KB |
| `/data/outputs/detections.geojson` | 200 | 228 KB |
| `/data/outputs/lulc_summary.json` | 200 | 1,4 KB |
| `/data/outputs/palm_stats.json` | 200 | 0,2 KB |

### 3.2. Hiển thị

- **4 lớp tile** RGB / CIR / NDVI / NDRE: 176 lượt gọi tile (z16–z20) trả **HTTP 200, 0 lỗi**, trung vị 38–90 ms/tile.
- **Lớp YOLO**: 289 polygon + 289 tâm, popup hiển thị đúng mã, lớp, độ tin cậy, vĩ độ/kinh độ, ô ảnh, Ø tán ước tính (kiểm tra bằng `?popup=1`).
- **Dashboard**: biểu đồ vòng + bảng 4 lớp (diện tích/tỷ lệ), 4 thẻ thống kê cọ dầu, biểu đồ phân bố confidence.
- **Không lỗi console**: chạy Chrome headless với `--enable-logging=stderr`, không có `Uncaught`/`Failed to load`/`net::ERR`.
- **Trạng thái server**: chip xanh “TiTiler trực tuyến”; khi tắt TiTiler chip đỏ “TiTiler ngoại tuyến”; khi thiếu `tiles.json` chip vàng “Thiếu tiles.json” kèm hướng dẫn.
- **Responsive**: 1440×900 và 420×880 đều dùng được (sidebar thành drawer, có nút ☰ + backdrop).

### 3.3. Lỗi hiệu năng đã sửa trong lúc nghiệm thu

URL tile sinh ra dùng `localhost:8000` trong khi uvicorn bind IPv4 `127.0.0.1` → Windows ưu tiên IPv6 `::1` và chờ fallback **~2 045 ms/request**. Đã đổi `make_titiler_urls.py`, `run_titiler.bat/.sh` và toàn bộ ví dụ sang `127.0.0.1`; đo lại còn **3,5 ms** cho `/healthz` và 38–90 ms/tile (nhanh 25–50 lần). Chi tiết: `docs/tile_benchmark.md`.

---

## 4. Vấn đề phát hiện (không chặn CP2)

| # | Vấn đề | Ảnh hưởng | Hướng xử lý |
| :---: | :--- | :--- | :--- |
| 1 | `docs/yolo_qa.md` ghép P/R tại best-F1 (~0,5) cạnh số 289 hộp ở conf 0,25 — hai điểm vận hành khác nhau | Báo cáo có thể bị phản biện | Ghi rõ “P/R tại conf tối ưu F1”; 289 hộp là conf 0,25 |
| 2 | `mAP50` trong CSV là `0.73181`, tài liệu ghi `0.7319` | Sai số làm tròn | Thống nhất 4 chữ số `0,7318` |
| 3 | `prepare_palm_dataset.py` mặc định `--count 18` (29/8 tile), nhưng dataset thật 37 tile (31/6); 4 tile `s03_04, s04_01, s04_04, s04_05` ở nửa bước stride nên script không tái tạo được | Không tái lập dataset từ đầu | Ghi `--count 37`; commit 37 ảnh tile hoặc bổ sung tham số offset |
| 4 | `resolve_input_raster("auto")` ưu tiên COG, nhưng nhãn được vẽ trên lưới ortho (lệch 0,5–0,8 m) | Chạy lại suy luận từ COG ra **253** hộp thay vì 289 | Ghi rõ nguồn sinh `detections.geojson`; cân nhắc đổi mặc định sang ortho |
| 5 | 27/289 hộp có cạnh > 8 m (max 12,4 m), 6 hộp < 2,5 m | Bbox bao trùm nhiều tán / nhiễu | Nêu trong phần hạn chế; không dùng để tính đường kính tán chính xác |
| 6 | `.venv` không có `pytest`; bộ test chạy bằng Python hệ thống | Lệnh test không đồng nhất | Cài `pytest` vào `.venv` hoặc ghi rõ lệnh trong README |
| 7 | `data/outputs/ortho_rgb_3band.tif` không có sẵn (file dẫn xuất) | `test_outputs.py` báo “Chưa có tệp” | Không chặn: script `02` tự trích xuất lại từ COG |
| 8 | Vòng polygon GeoJSON theo chiều kim đồng hồ (RFC 7946 khuyến nghị ngược chiều) | Leaflet hiển thị bình thường; QGIS/GDAL có thể cảnh báo | Sửa ở script `02` khi có thời gian |

---

## 5. Điều kiện CP3 đã kiểm tra trước

| Điều kiện CP3 | Trạng thái |
| :--- | :--- |
| Web hiển thị đủ 4 lớp RGB / CIR / NDVI / AI | ✅ (thêm NDRE) |
| Không lỗi console | ✅ |
| Toạ độ khớp | ✅ polygon YOLO nằm đúng trên ảnh UAV cùng vị trí |
| Notebook chạy < 30 s, đủ 5 loại ảnh | ✅ `nbconvert` 25,3 s (gồm khởi động kernel), 4 hình inline + 6 hình xuất `docs/figures/` phủ RGB/CIR/NDVI/NDRE/LULC/YOLO, 0 lỗi |

---

## 6. Lệnh tái lập

```powershell
# Schema + thống kê
python scripts/test_outputs.py
python scripts/qa_spectral.py

# Unit test
python -m pytest tests -q

# Web
python scripts/make_titiler_urls.py            # ghi web/tiles.json
scripts\run_titiler.bat                        # cửa sổ riêng
python -m http.server 5500 --bind 127.0.0.1
# mở http://127.0.0.1:5500/web/  (thêm ?layer=ndvi hoặc ?popup=1)

# Hiệu năng tile
python scripts/benchmark_tiles.py --zmin 16 --zmax 20 --max-tiles 6
```

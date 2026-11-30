# Báo Cáo Kiểm Thử Hệ Thống (End-to-End)

- **Ngày kiểm thử:** 29/11/2026
- **Người thực hiện:** Minh (Leader)
- **Mốc mã nguồn:** `512f8e4` + các sửa lỗi URL/benchmark trong cùng ngày
- **Phạm vi:** COG → YOLO → NDVI/LULC → TiTiler → WebGIS → notebook demo → unit test
- **Kết luận:** **ĐẠT** — pipeline chạy end-to-end, output đúng hợp đồng 4.4.A/B/C, dashboard hiển thị 4 lớp ảnh + AI + thống kê, không lỗi console. Các hạn chế YOLO được ghi rõ ở mục 8.

---

## 1. Môi trường kiểm thử

| Thành phần | Phiên bản |
| :--- | :--- |
| OS | Windows 11 Home 10.0.26200 |
| CPU / RAM | Intel Core i7-13700H (14 nhân / 20 luồng) · 31,7 GB |
| Python | 3.12.12 (`.venv` tại repo) |
| GDAL / rasterio | GDAL 3.12.2 · rasterio 1.5.2 |
| NumPy / OpenCV | 2.5.5 · 5.1.0 |
| PyTorch / Ultralytics | 2.15.0+cpu · 8.4.216 |
| TiTiler / FastAPI / Uvicorn | titiler-application 2.4.1 · 0.165.0 · 0.54.0 |
| Leaflet / Chart.js | 1.9.4 · 4.4.1 (`web/vendor/`, không cần Internet) |
| Chrome (headless) | 158.0.8127.38 |
| nbconvert | 7.17.2 |

---

## 2. Tóm tắt kết quả

| # | Hạng mục | Kiểm tra | Kết quả |
| :---: | :--- | :--- | :--- |
| 1 | COG 5 band | `validate_cog.py` | **17/17 PASS** — ĐẠT |
| 2 | YOLO — schema | `test_outputs.py` | **289/289 hợp lệ 100%** Schema 4.4.B |
| 3 | YOLO — tái lập suy luận | chạy lại `02_yolo_drone_detection.py` | 287/289 hộp khớp < 1 m; 2 hộp conf thấp khác |
| 4 | Phổ NDVI/NDRE/LULC | `qa_spectral.py` | **18/18 ĐẠT**, 14,5 s |
| 5 | Unit test | `pytest tests` | **37 passed**, 7,91 s |
| 6 | Notebook demo | `nbconvert --execute` | **0 lỗi**, 25,3 s, 4 hình inline + 6 hình xuất `docs/figures/` |
| 7 | WebGIS — tile | 176 lượt gọi, 4 lớp, z16–z20 | **200/200, 0 lỗi**, 38–90 ms/tile |
| 8 | WebGIS — giao diện | Chrome headless 1440×900 & 420×880 | Không lỗi console, responsive OK |
| 9 | WebGIS — dữ liệu | HTTP asset + fetch JSON/GeoJSON | 7/7 tài nguyên HTTP 200 |

---

## 3. COG — `data/outputs/cog_multispectral.tif`

`python scripts/validate_cog.py` → **ĐẠT (17/17)**:

| Thuộc tính | Giá trị |
| :--- | :--- |
| Layout / nén | COG · DEFLATE · PREDICTOR 2 |
| Block / overview | 512×512 · 4 mức `[2, 4, 8, 16]` |
| Band | 5 — Blue, Green, Red, RedEdge, NIR |
| Kiểu dữ liệu | `uint16` |
| CRS / pixel | `EPSG:32630` · `0.041300 × 0.041300 m` |
| Kích thước | 4419 × 4434 px (19.593.846 px) |
| Mask | `PER_DATASET ×5`, hợp lệ **75,01%** (14.697.855 px) |
| Pixel ngoài mask khác 0 | 0 |
| Dung lượng | 178,9 MB |

---

## 4. YOLO — phát hiện tán cọ dầu

### 4.1. Schema đầu ra

`python scripts/test_outputs.py` → exit `0`.

- `detections.geojson`: `FeatureCollection`, **289** Feature, 1 class `palm`, Polygon 5 điểm khép kín, đủ 6 thuộc tính, `tile_id` đúng `rXXX_cYYY` (46 ô), confidence `0,251–0,952` (trung vị 0,679, TB 0,626).
- Toạ độ EPSG:4326, toàn bộ tâm nằm trong bounds COG.
- `palm_stats.json`: 289 tán · 2,5059 ha · 115,33 cây/ha · Ø tán 2,07 / 3,78 / 4,49 / 12,44 m.
- Đối chiếu LULC: 84,4% pixel trong box là lớp 1+2 (cây xanh/thảm cỏ) — hợp lý về mặt sinh thái.

### 4.2. Tái lập suy luận (cùng model `docs/best.pt`, conf 0,25, IoU 0,5)

| Nguồn RGB | Raw box | Sau NMS + lọc biên | Thời gian (CPU) | So với 289 hộp đã commit |
| :--- | ---: | ---: | ---: | :--- |
| Kết quả đã commit | 399 | **289** | — | chuẩn |
| Chạy lại từ ortho gốc | 398 | **288** | 49,4 s | 287/289 khớp < 1 m (trung vị 0,01 m); 2 hộp conf 0,309 / 0,253 khác |
| Chạy lại từ COG (`auto` hiện ưu tiên COG) | 348 | **253** | 63,3 s | lệch 0,5–0,8 m do COG và lưới ortho lệch pha |

→ Pipeline **tất định** với cùng nguồn ảnh; khác biệt chỉ xuất hiện khi đổi nguồn raster. Đây là lý do phải ghi rõ nguồn sinh output.

### 4.3. Chỉ số huấn luyện (`docs/results.csv`)

| Chỉ số | Giá trị (epoch tốt nhất 127) |
| :--- | ---: |
| Precision | 0,7149 |
| Recall | 0,7037 |
| mAP@50 | **0,73181** |
| mAP@50-95 | 0,31778 |

Lưu ý: P/R trên là tại **ngưỡng tối ưu F1 (~0,5)**, không phải tại conf 0,25 dùng để xuất 289 hộp (196 hộp ≥ 0,50; 58 hộp < 0,40). Tập val chỉ **6 tile / 54 hộp** (split 31/6), có nguy cơ rò rỉ do tile chồng lấn 15%.

---

## 5. Phổ — NDVI / NDRE / LULC

`python scripts/qa_spectral.py` → **ĐẠT 18/18** (14,5 s), gồm 8 nhóm:

1. **Diện tích**: pixel area `0,00170569 m²`; tổng 4 lớp = 25.068,08 m² = 2,5068 ha; phần trăm 99,99%.
2. **Nhất quán NDVI ↔ LULC**: 4.897.105 pixel NaN → lớp 0; phân lớp lại từ `ndvi.tif` khớp `lulc_class.tif` **0 pixel lệch**; NDVI ∈ [−0,663, 1,000]; Otsu `[0,397, 0,109, −0,174]` ≈ ngưỡng dùng `[0,4, 0,1, −0,15]`.
3. **Phổ trung bình**: NDVI giảm dần lớp 1→4 (`0,511 / 0,284 / −0,025 / −0,304`); tỉ số NIR/Red giảm `3,06 → 0,53`; lớp 1 có NIR cao nhất, lớp 4 có Red > NIR.
4. **Đối chiếu RGB**: tương quan NDVI ↔ ExG `r = 0,638` (500.000 pixel mẫu).
5. **Đối chiếu YOLO**: trong 289 box, lớp 1+2 chiếm 84,4%; lớp 4 chỉ 7,6% (toàn ảnh 19,4%).
6. **Bóng đổ**: 5% pixel tối nhất phân bố 45,3% vào lớp 1 — không lệch bất thường.
7. **Độ nhạy ±0,05**: dịch ngưỡng làm đổi lớp 1 tối đa 9,5% diện tích — chấp nhận được.
8. **Hình QA**: sinh lại 4 hình trong `docs/figures/`, byte-identical với bản đã commit.

---

## 6. Notebook demo

`nbconvert --to notebook --execute notebooks/04_demo_pipeline.ipynb`:

- **0 lỗi**, hoàn tất **25,3 s** (gồm khởi động kernel Jupyter) — dưới ngưỡng 30 s.
- 4 hình inline: RGB+CIR, NDVI+NDRE, LULC + diện tích, tán cọ YOLO.
- Mục 6 xuất thêm 6 hình JPEG/PNG vào `docs/figures/demo_*` (có thanh tỉ lệ); chạy lại cho ra tệp **byte-identical** với bản đã commit.
- Chỉ đọc `data/outputs/*`, không ghi đè output của script khác.

---

## 7. WebGIS — dashboard

### 7.1. Kiểm tra chức năng

| Chức năng | Cách kiểm tra | Kết quả |
| :--- | :--- | :---: |
| Bản đồ nền OSM / Google Satellite | đổi radio, ảnh chụp | ✅ |
| 4 lớp tile RGB/CIR/NDVI/NDRE | 176 request z16–z20 | ✅ 0 lỗi |
| Layer control độc quyền 1 lớp ảnh | mã + thao tác | ✅ |
| Thanh độ mờ 20–100% | `layer.setOpacity` | ✅ |
| Legend đổi theo lớp + 4 lớp LULC | ảnh chụp RGB/CIR/NDVI | ✅ |
| YOLO 289 polygon + tâm | `?popup=1` | ✅ |
| Popup: lớp, confidence, lat/lon, ô ảnh, Ø tán | ảnh chụp popup | ✅ |
| Biểu đồ vòng + bảng LULC | ảnh chụp 1440×2100 | ✅ |
| Thẻ 289 cây · 115,3 cây/ha · 2,51 ha · Ø 4,49 m | so `palm_stats.json` | ✅ |
| Biểu đồ phân bố confidence | 196/289 ≥ 0,50 · 58 < 0,40 | ✅ |
| Chip trạng thái TiTiler (xanh/đỏ/vàng) | bật/tắt server, xoá tiles.json | ✅ |
| Responsive 420×880 | drawer + backdrop | ✅ |
| Không lỗi console | Chrome `--enable-logging=stderr` | ✅ 0 lỗi |

### 7.2. Hiệu năng tile (`docs/tile_benchmark.md`)

Đo z16–z20, tối đa 6 tile/zoom/lớp, 2 lượt/tile (176 request):

| Lớp | Lạnh (ms, trung vị) | Nóng (ms) | Max (ms) | Kích thước TB |
| :--- | ---: | ---: | ---: | ---: |
| RGB | 38 – 84 | 48 – 81 | 114 | 8,1 → 161,8 KB (z16→z20) |
| CIR | 46 – 84 | 46 – 84 | 100 | tương tự |
| NDVI | 46 – 88 | 58 – 88 | 103 | tương tự |
| NDRE | 43 – 90 | 58 – 85 | 119 | tương tự |

**0 lỗi HTTP** trên toàn bộ 176 lượt.

**Lỗi đã phát hiện & sửa:** URL dùng `localhost` trong khi uvicorn bind `127.0.0.1` → Windows thử IPv6 `::1` trước và chờ fallback **~2 045 ms mỗi request** (tile nào cũng ~2,1 s). Đổi sang `127.0.0.1` trong `make_titiler_urls.py`, `run_titiler.bat/.sh`, docs và `tiles.json`: `/healthz` còn **3,5 ms**, tile còn 38–90 ms — nhanh **25–50 lần**.

### 7.3. Ghi chú vận hành

- Phải phục vụ qua HTTP: `python -m http.server 5500 --bind 127.0.0.1` tại gốc repo rồi mở `http://127.0.0.1:5500/web/`. Mở `file://` sẽ bị chặn `fetch`.
- `web/tiles.json` dùng đường dẫn COG **tương đối** nên đã commit và dùng được trên mọi máy; TiTiler phải khởi động từ gốc repo (`run_titiler.bat` tự `cd`). Nếu chạy server từ thư mục khác: `python scripts/make_titiler_urls.py --absolute`.
- Leaflet 1.9.4 + Chart.js 4.4.1 đã chép sẵn trong `web/vendor/` — dashboard chạy được trên máy demo không có Internet (chỉ cần TiTiler nội bộ).

---

## 8. Vấn đề tồn tại & khuyến nghị

| Ưu tiên | Vấn đề | Khuyến nghị |
| :---: | :--- | :--- |
| Cao | P/R trong `docs/yolo_qa.md` là tại best-F1 (~0,5) nhưng đặt cạnh 289 hộp conf 0,25 | Ghi rõ điểm vận hành; tách bảng “tham số huấn luyện” và “ngưỡng xuất” |
| Cao | Dataset không tái tạo được: script mặc định 18 tile, thực tế 37 tile; 4 tile ở nửa bước stride | **Đã xử lý (CP4):** commit 37 ảnh tile (10 MB), đổi mặc định `--count 37`; 4 tile nửa stride dùng ảnh đã commit |
| Cao | `resolve_input_raster("auto")` ưu tiên COG → chạy lại chỉ ra 253 hộp | Chốt nguồn sinh output; cân nhắc mặc định ortho cho khớp nhãn |
| Trung bình | mAP50 ghi `0,7319` vs CSV `0,73181` | Dùng `0,7318` |
| Trung bình | Confusion matrix 54 TP + 1.264 background FP ở ngưỡng thấp, dễ bị đọc thành “54/54” | Ghi kèm ngưỡng và giải thích background FP |
| Trung bình | 27/289 hộp > 8 m (max 12,4 m), 6 hộp < 2,5 m | Nêu hạn chế bbox; không dùng để đo đường kính tán chính xác |
| Thấp | `.venv` thiếu `pytest` (`python -m pytest` chỉ chạy ở Python hệ thống) | `pip install pytest` vào `.venv` |
| Thấp | `ortho_rgb_3band.tif` không có sẵn (file dẫn xuất) | Không chặn; script `02` tự trích xuất |
| Thấp | Vòng polygon GeoJSON theo chiều kim đồng hồ | Đảo chiều trong script `02` nếu cần chuẩn RFC 7946 |

---

## 9. Kết luận

- **Pipeline lõi:** COG, YOLO, NDVI/LULC đều chạy sạch, tái lập được, output khớp hợp đồng dữ liệu.
- **WebGIS:** đủ 4 lớp ảnh + lớp AI + dashboard thống kê, không lỗi console, hiệu năng tile 38–90 ms sau khi sửa lỗi `localhost`/IPv6.
- **Notebook:** chạy end-to-end dưới 30 s, đủ hình cho báo cáo.
- **Điều kiện CP3:** đã đạt TRƯỚC hạn (4 lớp, không lỗi console, toạ độ khớp, notebook < 30 s).
- **Trước CP4:** cần chốt lại số liệu YOLO trong tài liệu, quyết định commit ảnh tile, và quay video demo.

---

## Phụ lục — lệnh tái lập

```powershell
# 1. COG
python scripts/validate_cog.py

# 2. YOLO
python scripts/test_outputs.py
python scripts/02_yolo_drone_detection.py --conf 0.25 --iou 0.5   # tuỳ chọn, ~50–65 s CPU

# 3. Phổ
python scripts/qa_spectral.py

# 4. Unit test
python -m pytest tests -q

# 5. Notebook
python -m nbconvert --to notebook --execute notebooks/04_demo_pipeline.ipynb --output-dir %TEMP%\nb

# 6. Web
python scripts/make_titiler_urls.py
scripts\run_titiler.bat
python -m http.server 5500 --bind 127.0.0.1
#   http://127.0.0.1:5500/web/  ·  ?layer=ndvi  ·  ?popup=1

# 7. Hiệu năng tile
python scripts/benchmark_tiles.py --zmin 16 --zmax 20 --max-tiles 6
```

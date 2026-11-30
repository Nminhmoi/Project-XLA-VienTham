# Báo Cáo Nghiệm Thu Checkpoint 3 (Cuối Ngày 05)

- **Người nghiệm thu:** Minh (Leader) + cả nhóm — đối chiếu với `docs/test_report.md`.
- **Ngày kiểm tra:** 29/11/2026
- **Điều kiện đạt CP3 (mục 4.5 [README.md](../README.md)):** web hiển thị đủ 4 lớp (RGB, CIR, NDVI, AI), không lỗi console, tọa độ khớp; notebook chạy dưới 30 giây và hiển thị đủ 5 loại ảnh.
- **Mốc mã nguồn:** `8f428ed` (`origin/main`).
- **Kết luận chung:** **ĐẠT CHECKPOINT 3** — cả 5 điều kiện đều thỏa, có số đo lặp lại được. Hai hạng mục còn lại của Ngày 06–07 (video demo, báo cáo Word) không thuộc điều kiện CP3.

---

## 1. Đối chiếu điều kiện

| # | Điều kiện CP3 | Kết quả | Bằng chứng |
| :---: | :--- | :---: | :--- |
| 1 | Web hiển thị đủ **4 lớp**: RGB, CIR, NDVI, AI | ✅ | 176 request tile z16–z20 cho 4 lớp (thêm NDRE) — HTTP 200, 0 lỗi |
| 2 | **Không lỗi console** | ✅ | Chrome headless `--enable-logging=stderr`: 0 `Uncaught` / `Failed to load` / `net::ERR` |
| 3 | **Tọa độ khớp** | ✅ | 289 tâm polygon nằm trong bounds COG; polygon phủ đúng tán trên ảnh UAV cùng vị trí |
| 4 | Notebook **< 30 giây** | ✅ | `nbconvert --execute` 25,3 s (gồm khởi động kernel); notebook tự báo 13,2 s |
| 5 | Notebook hiển thị **đủ 5 loại ảnh** | ✅ | RGB+CIR (1 hình), NDVI+NDRE (1 hình), LULC (1 hình), YOLO overlay (1 hình) + 6 hình xuất `docs/figures/demo_*` |

---

## 2. Web — 4 lớp ảnh

**Cách chạy:** TiTiler `http://127.0.0.1:8000`, web tĩnh `http://127.0.0.1:5500` (gốc repo), mở `/web/`.

| Lớp | Nguồn | Kiểm tra | Kết quả |
| :--- | :--- | :--- | :--- |
| RGB (màu tự nhiên) | `bidx=3,2,1` | ảnh chụp z18 | ✅ đúng màu, không lệch |
| CIR (hồng ngoại màu) | `bidx=5,3,2` | ảnh chụp | ✅ thảm thực vật đỏ tươi |
| NDVI | `expression=(b5-b3)/(b5+b3)` + `rdylgn` | ảnh chụp | ✅ dải màu + legend khớp |
| NDRE | `(b5-b4)/(b5+b4)` | ảnh chụp | ✅ chọn được qua layer control |
| AI (YOLO) | `detections.geojson` | `?popup=1` | ✅ 289 polygon + 289 tâm, popup đúng thuộc tính |

- **Layer control độc quyền**: chỉ 1 lớp ảnh bật tại một thời điểm, tránh chồng màu sai.
- **Thanh độ mờ 20–100 %** và **legend đổi theo lớp** hoạt động ở cả 4 lớp.
- **Trạng thái server**: chip xanh khi TiTiler sống, đỏ khi tắt, vàng khi thiếu `tiles.json` (có hướng dẫn sửa).
- **Responsive**: 1440×900 và 420×880 (sidebar thành drawer + backdrop ☰).

### 2.1. Hiệu năng tile

Sau khi sửa lỗi `localhost`/IPv6 → `127.0.0.1` (chi tiết `docs/tile_benchmark.md`):

| Lớp | Lạnh (ms, trung vị) | Nóng (ms) | Max (ms) |
| :--- | ---: | ---: | ---: |
| RGB | 38 – 84 | 48 – 81 | 114 |
| CIR | 46 – 84 | 46 – 84 | 100 |
| NDVI | 46 – 88 | 58 – 88 | 103 |
| NDRE | 43 – 90 | 58 – 85 | 119 |

**0 lỗi HTTP / 176 request.** Trước khi sửa: ~2 045 ms mỗi request (Windows thử IPv6 `::1` rồi mới fallback IPv4).

---

## 3. Tọa độ khớp

- GeoJSON dùng **EPSG:4326**; Leaflet tự chiếu sang EPSG:3857, không đổi toạ độ trong dữ liệu.
- **289/289** tâm tán nằm trong bounds COG `[-5.1905183, 5.9259351, -5.1888641, 5.927597]`.
- Polygon 5 điểm khép kín, phủ đúng vị trí tán trên ảnh RGB ở z19–z21 (kiểm tra bằng ảnh chụp `?popup=1`).
- Không phát hiện lệch hệ toạ độ; sai khác duy nhất từng ghi nhận là **0,5–0,8 m** khi suy luận lại từ COG thay vì ảnh ortho gốc — thuộc nguồn sinh output, không phải lỗi hiển thị (xem `docs/test_report.md` mục 4.2).

---

## 4. Notebook demo

`python -m nbconvert --to notebook --execute notebooks/04_demo_pipeline.ipynb`

| Mục | Giá trị |
| :--- | :--- |
| Thời gian (wall, gồm kernel) | **25,3 s** < 30 s ✔ |
| Thời gian notebook tự báo | 13,2 s |
| Lỗi cell | **0** |
| Hình inline | **4**: RGB+CIR · NDVI+NDRE · LULC + diện tích · tán cọ YOLO |
| Hình xuất cho báo cáo | **6** tệp `docs/figures/demo_{rgb,cir,ndvi,ndre,lulc,palm_overlay}` (có thanh tỉ lệ) |
| Tính tất định | chạy lại cho 6 hình **byte-identical** — git không phát sinh thay đổi |
| Nguyên tắc | chỉ đọc `data/outputs/*`, không ghi đè output; chỉ xuất hình vào `docs/figures/` |

Notebook đã sửa quy tắc 1 cho khớp với `EXPORT_FIGURES = True` (commit `8f428ed`).

---

## 5. Vấn đề phát hiện trong lúc nghiệm thu

| # | Vấn đề | Ảnh hưởng CP3 | Hướng xử lý |
| :---: | :--- | :---: | :--- |
| 1 | URL tile dùng `localhost` → chậm ~2 s/request trên Windows | Không (đã sửa) | Đã đổi sang `127.0.0.1` trong script + docs + `tiles.json` |
| 2 | Notebook tự mâu thuẫn: “không ghi file nào” nhưng mục 6 ghi 6 hình | Không (đã sửa) | Sửa quy tắc 1 (`8f428ed`) |
| 3 | `web/tiles.json` chứa đường dẫn tuyệt đối, bị gitignore | Không — nhưng ảnh hưởng CP4 | **Đã xử lý (CP4):** dùng đường dẫn tương đối + commit `tiles.json` |
| 4 | Leaflet/Chart.js nạp từ CDN | Không — nhưng ảnh hưởng CP4 (máy không Internet) | **Đã xử lý (CP4):** chép sẵn vào `web/vendor/` |
| 5 | Video demo `docs/demo_video.mp4` chưa quay | Không thuộc CP3 | Quay trước CP4 |

---

## 6. Lệnh tái lập

```powershell
# 1. Sinh cấu hình tile + chạy server
python scripts/make_titiler_urls.py
scripts\run_titiler.bat
python -m http.server 5500 --bind 127.0.0.1

# 2. Mở dashboard
#    http://127.0.0.1:5500/web/            (mặc định RGB)
#    http://127.0.0.1:5500/web/?layer=ndvi (CIR / NDVI / NDRE)
#    http://127.0.0.1:5500/web/?popup=1    (mở sẵn popup 1 cây)

# 3. Notebook demo
python -m nbconvert --to notebook --execute notebooks/04_demo_pipeline.ipynb --output-dir %TEMP%\nb

# 4. Đo hiệu năng tile
python scripts/benchmark_tiles.py --zmin 16 --zmax 20 --max-tiles 6
```

# Kiểm Tra Sẵn Sàng Checkpoint 4

- **Ngày kiểm tra:** 30/11/2026
- **Mốc mã nguồn:** `8bab341` (`origin/main`)
- **Điều kiện CP4 (mục 4.5 [README.md](../README.md)):** báo cáo hoàn chỉnh + web demo và notebook chạy end-to-end, **không phụ thuộc máy cá nhân**.
- **Kết luận:** phần **kỹ thuật đã đạt** (đã kiểm bằng bản clone sạch); còn **báo cáo Word** và **video demo**.

---

## 1. Kết quả kiểm tra trên bản clone sạch

Quy trình: `git clone` repo → chỉ chép thêm 5 tệp dữ liệu lớn từ "Drive nhóm" (mô phỏng máy khác) → chạy toàn bộ pipeline bằng Python trong `.venv`.

```powershell
git clone <repo> clone_cp4
cd clone_cp4
# chép từ Drive: data/outputs/{cog_multispectral,ndvi,ndre,lulc_class}.tif + ndvi_preview.png
```

| # | Hạng mục | Lệnh | Kết quả |
| :---: | :--- | :--- | :--- |
| 1 | COG hợp lệ | `python scripts/validate_cog.py` | **ĐẠT 17/17** |
| 2 | Schema GeoJSON + thống kê | `python scripts/test_outputs.py` | exit 0, **289 tán / 2,5059 ha / 115,33 cây/ha**, hình `detections_palm.jpg` hợp lệ |
| 3 | Unit test | `python -m pytest tests -q` | **37 passed**, 1,74 s (đã cài `pytest` vào `.venv`) |
| 4 | QA phổ | `python scripts/qa_spectral.py` | **ĐẠT 18/18**, 10,5 s |
| 5 | Notebook demo | `python -m nbconvert --execute notebooks/04_demo_pipeline.ipynb` | exit 0, xuất **6 hình** |
| 6 | Không làm bẩn repo | `git status --short` | **rỗng** — mọi output tái lập byte-identical, ảnh không đổi |

→ Pipeline **không phụ thuộc đường dẫn máy cá nhân**: mọi script dùng `Path(__file__).parents[1]`, dữ liệu lớn lấy từ Drive, output tất định.

## 2. Web trên bản clone

- TiTiler khởi động **từ gốc clone** bằng `scripts/run_titiler.bat`; `web/tiles.json` đã commit dùng đường dẫn **tương đối** `data/outputs/cog_multispectral.tif`.
- `python -m http.server 5502 --bind 127.0.0.1` tại gốc clone → mở `http://127.0.0.1:5502/web/`.
- **4 lớp tile** (RGB / CIR / NDVI / NDRE) trả **HTTP 200** với URL sinh từ `tiles.json` đã commit.
- Chrome headless **chặn `unpkg.com` + `cdn.jsdelivr.net`** (mô phỏng máy không Internet): dashboard vẫn render đủ bản đồ, legend, popup, biểu đồ vòng và 289 polygon — nhờ `web/vendor/` (Leaflet 1.9.4 + Chart.js 4.4.1).
- Lưu ý: **ảnh nền Google/OSM** vẫn cần Internet; riêng 4 lớp UAV + dữ liệu AI chạy offline hoàn toàn.

## 3. Việc còn lại để đạt CP4

| # | Hạng mục | Trạng thái | Ghi chú |
| :---: | :--- | :---: | :--- |
| 1 | `docs/BaoCao_DoAn.docx` | ❌ chưa có | Đã có 3 bản thảo Markdown (Nam Anh – GĐ2/TiTiler, Quang Anh – GĐ4, Hinh – tán cây); **thiếu mục WebGIS** (Đức) và mục YOLO dạng báo cáo |
| 2 | `docs/demo_video.mp4` | ❌ chưa quay | Kịch bản chi tiết: `docs/demo_video_script.md` |
| 3 | Số liệu YOLO trong docs | ⚠️ lệch | P/R tại best-F1 (~0,5) đặt cạnh 289 hộp conf 0,25; `--count 18` vs 37 tile; 4 tile nửa stride |
| 4 | Tái lập dataset YOLO | ✅ | 37 ảnh tile (10 MB) đã commit; `prepare_palm_dataset.py` mặc định `--count 37` |
| 5 | `pytest` trong `.venv` | ✅ | Đã cài 9.2.0, `python -m pytest` chạy đúng |

## 4. Lệnh kiểm tra nhanh trước khi nộp

```powershell
# Trong repo sạch
python scripts\validate_cog.py
python scripts\test_outputs.py
python scripts\qa_spectral.py
python -m pytest tests -q
python -m nbconvert --to notebook --execute notebooks\04_demo_pipeline.ipynb --output-dir %TEMP%\nb

# Web
scripts\run_titiler.bat
python -m http.server 5500 --bind 127.0.0.1
# http://127.0.0.1:5500/web/
```

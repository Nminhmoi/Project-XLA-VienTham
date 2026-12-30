# BÁO CÁO ĐỒ ÁN
## Xử lý ảnh UAV đa phổ: COG, phát hiện tán cọ dầu bằng YOLO, phân tích NDVI/NDRE – LULC và WebGIS

- **Nhóm thực hiện:** XLA — Viễn thám
- **Thành viên:** Minh (nhóm trưởng), Nam Anh, Hinh, Quang Anh, Đức
- **Dữ liệu:** plot_B03 — đồn điền cọ dầu Divo, Côte d'Ivoire
- **Ngày hoàn thiện bản nháp:** 30/11/2026
- **Mã nguồn:** `https://github.com/Nminhmoi/Project-XLA-VienTham`

> *Bản Markdown này là bản tổng hợp để xuất `BaoCao_DoAn.docx`. Nội dung chuyên môn lấy từ bản thảo của Nam Anh (Giai đoạn 2 + TiTiler), Quang Anh (NDVI/NDRE/LULC) và Hinh (YOLO), đối chiếu lại với output thực tế trong `data/outputs/`.*

---

## Mục lục

1. Mở đầu
2. Dữ liệu và tiền xử lý ảnh
3. Phân tích ảnh: YOLO, NDVI/NDRE và LULC
4. TiTiler và dashboard WebGIS
5. Kiểm thử và kết luận

Phụ lục A — Lệnh tái lập
Phụ lục B — Danh mục hình

---

# Chương 1. Mở đầu

## 1.1. Bối cảnh

Ảnh UAV đa phổ ngày càng phổ biến trong nông – lâm nghiệp vì cho phép quan sát đồng ruộng ở độ phân giải centimét với chi phí thấp. Tuy nhiên, để biến ảnh thô thành thông tin dùng được, cần một chuỗi xử lý hoàn chỉnh: chuẩn hóa ảnh về hệ tọa độ mét, phát hiện đối tượng bằng học sâu, tính chỉ số thực vật, phân lớp lớp phủ và cuối cùng là trực quan hóa trên bản đồ web.

Đồ án xây dựng chuỗi xử lý đó trên một bộ dữ liệu UAV đa phổ thực tế (plot_B03, Divo, Côte d'Ivoire) gồm 5 band Blue, Green, Red, RedEdge, NIR. Kết quả cuối cùng là một **dashboard WebGIS** hiển thị ảnh RGB/CIR/NDVI/NDRE, 289 tán cọ dầu do YOLO phát hiện và thống kê lớp phủ theo diện tích.

## 1.2. Mục tiêu

1. Chuẩn hóa orthomosaic về **COG 5 band, EPSG:32630**, có mask nội bộ, đọc được từng phần.
2. **Fine-tune YOLO** nhận diện tán cọ dầu trên ảnh UAV, xuất GeoJSON theo hợp đồng dữ liệu 4.4.B.
3. Tính **NDVI, NDRE**, phân lớp lớp phủ (LULC) 4 lớp và tính diện tích từng lớp.
4. Phục vụ tile động bằng **TiTiler** và xây dựng **dashboard Leaflet** đọc trực tiếp output.
5. Kiểm thử end-to-end và bảo đảm kết quả **tái lập được trên máy khác**.

## 1.3. Phạm vi

| Hạng mục | Giới hạn |
| :--- | :--- |
| Khu vực | Một lô duy nhất plot_B03, ~2,51 ha |
| Thời điểm | Một lần bay, một bộ ảnh |
| Dữ liệu bức xạ | DN thô, **chưa hiệu chuẩn phản xạ** (không có ảnh tấm chuẩn) |
| Đối tượng AI | 1 class `palm`; kết quả zero-shot `person/vehicle` giữ làm phụ lục phản chứng |
| Kiểm định LULC | Chưa có ground truth thực địa; kiểm định gián tiếp bằng 18 phép kiểm tra |

## 1.4. Kiến trúc hệ thống

```
Ảnh Metashape (EPSG:4326, 6 band)
        │  01_gdal_cog_preprocessing.py
        ▼
COG 5 band (EPSG:32630, mask nội bộ)
        ├──────────────► 02_yolo_drone_detection.py ──► detections.geojson
        │                                               palm_stats.json
        ├──────────────► 03_spectral_ndvi_analysis.py ─► ndvi.tif, ndre.tif
        │                                               lulc_class.tif, lulc_summary.json
        └──────────────► TiTiler ──► tile RGB/CIR/NDVI/NDRE ──► WebGIS (Leaflet)
```

---

# Chương 2. Dữ liệu và tiền xử lý ảnh

## 2.1. Khu vực

- **Vị trí:** Divo, Côte d'Ivoire — khoảng 5,927°N, 5,189°W.
- **Đặc điểm:** đồn điền cọ dầu xen rừng; phía tây bắc có một khoảnh đất đã phát quang. Bề mặt gồm thực vật ở nhiều mức che phủ và đất trống, **không có mặt nước và nhà cửa** trong khung ảnh.
- **Diện tích hợp lệ:** 2,5068 ha (14.696.741 pixel × 0,00170569 m²).

## 2.2. Ảnh đầu vào

| Thuộc tính | Giá trị |
| :--- | :--- |
| Tệp gốc | `multispectral_ortho.tif` (Agisoft Metashape Pro 2.3.2) |
| Kích thước | 4396 × 4411 px, 6 band `uint16` |
| CRS | EPSG:4326, pixel ≈ 3,73 × 10⁻⁷ độ |
| Band | 1 Blue, 2 Green, 3 Red, 4 RedEdge, 5 NIR, 6 Alpha |
| Vùng hợp lệ | Alpha > 0: 75,61% |

## 2.3. Quy ước band và hệ tọa độ

- Band luôn được gọi **theo tên trong metadata `Description`**, không suy ra từ số lượng band.
- Hệ chiếu làm việc: **EPSG:32630 (WGS 84 / UTM 30N)**. Số múi tính theo kinh độ: ⌊(−5,190 + 180)/6⌋ + 1 = 30, bán cầu Bắc.
- Ở UTM, pixel có kích thước mét: 0,0413 × 0,0413 m → diện tích pixel 0,00170569 m². Đây là cơ sở tính diện tích LULC.

---

## 2.4. Chuẩn hóa dữ liệu và Cloud-Optimized GeoTIFF

## 2.5. Vì sao phải chuẩn hóa

Orthomosaic xuất từ Metashape chưa dùng trực tiếp được vì ba lý do:

1. Ở EPSG:4326, kích thước pixel tính bằng **độ**, không đổi ra diện tích được.
2. Có **band Alpha thứ 6** lẫn với 5 band phổ.
3. Cấu trúc lưu trữ (tile 256, nén LZW, overview đặt sau ảnh gốc) không phù hợp để đọc từng phần qua mạng.

## 2.6. Quy trình

Script `scripts/01_gdal_cog_preprocessing.py` (rasterio + GDAL) thực hiện tuần tự:

1. **Chọn CRS:** chiếu lại sang EPSG:32630.
2. **Tách mask:** band Alpha → mask nhị phân 0/255, gắn vào COG dưới dạng **mask nội bộ (PER_DATASET)**; pixel nền ghi 0 ở cả 5 band.
3. **Nội suy có ý thức mask:** mask dùng *nearest*; dữ liệu phổ dùng *bilinear* kèm khai báo band alpha nguồn để GDAL bỏ qua pixel nền. Pixel rìa không có nguồn hợp lệ bị loại khỏi mask để tránh NDVI = 0/0.
4. **Ghi COG:** tile 512 × 512, nén DEFLATE + PREDICTOR=2, overview 2/4/8/16.

Script chạy lại cho ra tệp **giống hệt từng byte**, không phụ thuộc OSGeo4W.

## 2.7. Kết quả

| Thuộc tính | Giá trị |
| :--- | :--- |
| Kích thước | 4419 × 4434 px (~182,5 × 183,1 m; 19.593.846 px) |
| Band | 5: Blue, Green, Red, RedEdge, NIR (`uint16`) |
| CRS / pixel | EPSG:32630 / 0,0413 m |
| Mask | PER_DATASET, **75,01%** pixel hợp lệ (14.697.855 px) |
| Nén / layout | DEFLATE + PREDICTOR=2 / COG, tile 512 |
| Overview | 4 mức (2, 4, 8, 16) |
| Dung lượng | 178,9 MB (nguồn 280 MB) |

Tỷ lệ hợp lệ giảm 75,61% → 75,01% vì lưới UTM xoay nhẹ so với lưới địa lý, thêm một dải pixel rìa. Mọi phép tính diện tích dùng tỷ lệ của COG.

## 2.8. Kiểm tra

`python scripts/validate_cog.py` → **ĐẠT 17/17**: `rio cogeo validate`, cấu trúc COG, CRS, pixel size, tên band, mask, và hai bất biến (ngoài mask = 0; không có pixel hợp lệ nào bằng 0 ở cả 5 band).

---

# Chương 3. Phân tích ảnh: YOLO, NDVI/NDRE và LULC

## 3.1. Từ zero-shot sang fine-tune

Hướng ban đầu dùng YOLO pre-train COCO để tìm `person`/`vehicle`. Kết quả chỉ 12 box và sau kiểm tra đều là **false positive** do domain gap: ở GSD ~4,3 cm, một người cao 0,5 m chỉ chiếm ~12 pixel — quá nhỏ so với vùng kích thước mà YOLO xử lý tốt.

Chuyển sang **fine-tune cho tán cọ dầu**: tán 2–5 m tương đương 50–120 pixel, đúng mục đích của bộ dữ liệu (Lammoglia et al., 2024 — *"detect and count individual trees"*). Pipeline kỹ thuật giữ nguyên: tiling → inference → NMS → affine pixel→GPS → GeoJSON → Leaflet; chỉ đổi model, class và nguồn nhãn. Kết quả `person` cũ được giữ ở `data/outputs/detections_person_baseline.geojson` làm **phụ lục phản chứng**.

## 3.2. Bộ dữ liệu huấn luyện

| Hạng mục | Giá trị |
| :--- | :--- |
| Tile | **37** ảnh 640 × 640, stride 544 px (chồng lấp 15%) |
| Chia tập | **31 train / 6 val**, chia theo tile để tránh rò rỉ |
| Nhãn | **318 box** được kiểm tra trực quan (264 train / 54 val) |
| Tile âm | 4 tile không có tán (đất trống/bụi) với file nhãn rỗng |
| Class | 1 class `palm` |

Ảnh tile và nhãn **đã commit vào git** (10 MB), nên dataset tái lập được trên máy khác. Bốn tile `s03_04, s04_01, s04_04, s04_05` nằm ở nửa bước stride nên script cắt tile không tạo lại đúng; dùng ảnh đã commit.

Quy tắc gán nhãn: box ôm sát mép lá ngoài cùng; mỗi tán một box; không gán tán nhòe, bị che > 50%, cây con < 1,5 m hoặc box gom nhiều tán.

![Hình 3.1](figures/detections_palm.jpg)

*Hình 3.1. 289 tán cọ dầu phát hiện bằng YOLO, chồng lên ảnh RGB toàn vùng.*

## 3.3. Huấn luyện

| Thông số | Giá trị |
| :--- | :--- |
| Base model | `yolo11n.pt` — **2.604.883 tham số** |
| `imgsz` / `batch` / `epochs` | 640 / 4 / 150 (`patience=35`, `close_mosaic=15`) |
| Thiết bị | CPU Apple M1 Pro (0,222 giờ) |
| Trọng số | `docs/best.pt` |

`batch=4` thay vì 16 vì tập train chỉ 31 tile: batch lớn cho 1 bước cập nhật gradient mỗi epoch, model không hội tụ.

## 3.4. Suy luận toàn ảnh

`python scripts/02_yolo_drone_detection.py --model docs/best.pt --conf 0.25 --iou 0.50`

1. Cắt cửa sổ trượt 640 × 640, chồng lấp 15%.
2. Dự đoán từng tile. Ultralytics nhận ndarray theo **BGR**, nên ảnh RGB được đảo kênh `patch[:, :, ::-1]` trước khi đưa vào model — lỗi này từng làm bỏ sót tán sẫm màu.
3. **NMS class-agnostic** với IoU 0,50.
4. Loại **mảnh box bị cắt ở mép tile** (`suppress_tile_edge_fragments`) để không đếm trùng giữa hai tile chồng lấp.
5. Chuyển tâm box từ pixel sang toạ độ địa lý EPSG:4326 bằng phép biến đổi affine của raster.

Thời gian suy luận CPU: **2,81 s** cho 66/81 ô hợp lệ (42,7 ms/ô).

## 3.5. Kết quả YOLO

| Chỉ số | Giá trị |
| :--- | ---: |
| Số tán phát hiện | **289** (khớp 100% giữa NMS và GeoJSON) |
| Diện tích tán | **2,5059 ha** |
| Mật độ | **115,33 cây/ha** |
| Đường kính tán (min / median / mean / max) | 2,07 / 3,78 / **4,49** / 12,44 m |
| Độ tin cậy (min / median / max) | 0,251 / 0,679 / 0,952 |
| Hộp có conf ≥ 0,50 | 196/289 |
| Hộp có conf < 0,40 | 58/289 |

Chỉ số trên tập validation (epoch tốt nhất 127, `docs/results.csv`):

| Precision | Recall | mAP@50 | mAP@50-95 |
| ---: | ---: | ---: | ---: |
| 0,7149 | 0,7037 | **0,7318** | 0,3178 |

![Hình 3.2](confusion_matrix.png)

*Hình 3.2. Ma trận nhầm lẫn trên tập validation (54 box).*

**Lưu ý cách đọc số:** P/R ở trên đo tại **ngưỡng tối ưu F1 (~0,50)**, còn 289 hộp xuất bản dùng **conf 0,25** để không bỏ sót tán thưa. Hai con số thuộc hai điểm vận hành khác nhau, không nên ghép cạnh nhau như cùng một cấu hình.

## 3.6. Hạn chế

- Tập val chỉ **6 tile / 54 box**; các tile chồng lấp 15% nên có nguy cơ rò rỉ giữa train và val, mAP có thể lạc quan hơn thực tế.
- **27/289 hộp có cạnh > 8 m** (max 12,44 m) và 6 hộp < 2,5 m: box bao nhiều tán hoặc dính nhiễu. Vì vậy đường kính tán suy từ bbox chỉ là ước lượng, không dùng để đo chính xác.
- Kết quả suy luận phụ thuộc nguồn raster: chạy lại từ COG cho **253 hộp** thay vì 289, do nhãn được vẽ trên lưới ortho gốc và COG lệch pha 0,5–0,8 m. `detections.geojson` hiện tại sinh từ ảnh ortho — cần ghi rõ nguồn khi tái lập.
- Chưa xác nhận loài 100%: hình thái tán là palm, gần như chắc chắn là cọ dầu (*Elaeis guineensis*).

---

## 3.7. Phân tích phổ NDVI/NDRE và phân lớp lớp phủ

## 3.8. Cơ sở lý thuyết

Lá xanh hấp thụ mạnh vùng đỏ (~650 nm) và tán xạ mạnh vùng cận hồng ngoại (~840 nm); rìa đỏ (~700–750 nm) là vùng chuyển tiếp nhạy với hàm lượng diệp lục. Đất trống không có bước nhảy này. Hai chỉ số dùng trong đồ án:

$$\text{NDVI} = \frac{\rho_{NIR} - \rho_{Red}}{\rho_{NIR} + \rho_{Red}} = \frac{B_5 - B_3}{B_5 + B_3} \tag{3.1}$$

$$\text{NDRE} = \frac{\rho_{NIR} - \rho_{RedEdge}}{\rho_{NIR} + \rho_{RedEdge}} = \frac{B_5 - B_4}{B_5 + B_4} \tag{3.2}$$

NDVI chuẩn hóa theo tổng độ sáng nên ít phụ thuộc điều kiện chiếu sáng, nhưng **bão hòa** ở tán dày. NDRE ít bão hòa hơn, nhạy với diệp lục, nhưng khoảng giá trị hẹp hơn. Đồ án dùng **NDVI để phân lớp**, NDRE làm chỉ số bổ trợ.

**Ảnh hưởng của dữ liệu chưa hiệu chuẩn:** công thức định nghĩa trên độ phản xạ, nhưng dữ liệu là DN thô. NDVI trên DN giữ đúng thứ tự tương đối nhưng thang giá trị bị dịch: đất trống cho NDVI khoảng −0,3 thay vì 0–0,2. Vì vậy không dùng được ngưỡng lý thuyết mà phải chọn ngưỡng theo phân bố của chính ảnh.

## 3.9. Quy trình

`scripts/03_spectral_ndvi_analysis.py` chạy toàn ảnh trong ~8 s:

```
COG 5 band → kiểm tra CRS phẳng → đọc band 3,4,5 + mask
           → xác định pixel hợp lệ → NDVI, NDRE (float32, NaN = không hợp lệ)
           → phân lớp theo ngưỡng NDVI → đếm pixel × diện tích pixel
           → ndvi.tif, ndre.tif, lulc_class.tif, lulc_summary.json, spectral_stats.json
```

**Pixel hợp lệ** phải thoả đồng thời: nằm trong mask (loại 4.895.991 px), không bão hòa band 3/4/5 < 65535 (loại 1.114 px), mẫu số khác 0 (0 px). Còn lại **14.696.741 pixel**.

Dữ liệu `uint16` được ép sang `float32` **trước** phép trừ để tránh tràn số; pixel không hợp lệ gán **NaN** thay vì 0.

## 3.10. Hệ thống lớp và ngưỡng

| Mã | Lớp |
| :---: | :--- |
| 1 | Cây xanh tốt / tán dày |
| 2 | Thảm cỏ / cây bụi |
| 3 | Thực vật thưa / khô |
| 4 | Đất trống / đất lộ |
| 0 | Không có dữ liệu |

Histogram NDVI có hai đỉnh rõ (đất ~−0,33; thực vật ~0,45). Đồ án dùng **Otsu phân tầng**: toàn ảnh → *t₂* = 0,109; trong nhóm thực vật → *t₁* = 0,397; trong nhóm không thực vật → *t₃* = −0,174. Làm tròn bội số 0,05:

| Lớp | Điều kiện |
| :--- | :--- |
| 1 Cây xanh tốt | NDVI > 0,40 |
| 2 Thảm cỏ / cây bụi | 0,10 < NDVI ≤ 0,40 |
| 3 Thực vật thưa / khô | −0,15 ≤ NDVI ≤ 0,10 |
| 4 Đất trống / đất lộ | NDVI < −0,15 |

Ba phương án đã so sánh:

| Phương án | *t₁ / t₂ / t₃* | Lớp 1 | Lớp 2 | Lớp 3 | Lớp 4 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| A — ngưỡng lý thuyết | 0,45 / 0,20 / 0,00 | 29,5% | 33,7% | 10,6% | 26,3% |
| B — k-means 4 cụm | 0,42 / 0,17 / −0,14 | 35,3% | 29,8% | 14,9% | 19,9% |
| **C — Otsu phân tầng** | **0,40 / 0,10 / −0,15** | **39,0%** | **30,1%** | **11,5%** | **19,4%** |

Phương án C được chọn: tán dày được xếp trọn vào lớp 1 thay vì bị xé lốm đốm; B và C — hai phương pháp độc lập — cho kết quả gần nhau, chứng tỏ ngưỡng ổn định.

## 3.11. Kết quả phổ và LULC

| Chỉ số | min | p2 | median | mean | p98 | max |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| NDVI | −0,663 | −0,422 | 0,331 | 0,223 | 0,647 | 1,000 |
| NDRE | −0,253 | −0,111 | 0,037 | 0,034 | 0,181 | 0,532 |

![Hình 3.3](figures/demo_rgb.jpg)

*Hình 3.3. Ảnh trực giao màu tự nhiên (band 3-2-1, kéo giãn 2–98% từng band). Dữ liệu là DN thô chưa hiệu chuẩn phản xạ nên màu chỉ mang tính minh hoạ, không dùng để đọc màu thực địa.*

![Hình 3.4](figures/demo_cir.jpg)

*Hình 3.4. Ảnh màu giả hồng ngoại CIR (band 5-3-2): NIR hiển thị bằng kênh đỏ nên thực vật hiện màu đỏ tươi.*

![Hình 3.5](figures/demo_ndvi.jpg)

*Hình 3.5. Bản đồ NDVI. Khu phát quang phía tây bắc có NDVI âm; tán cọ hình sao nổi rõ với NDVI cao.*

![Hình 3.6](figures/demo_ndre.jpg)

*Hình 3.6. Bản đồ NDRE. Khoảng giá trị hẹp hơn NDVI; phân biệt rõ hơn mức độ xanh giữa các tán.*

![Hình 3.7](figures/demo_lulc.png)

*Hình 3.7. Bản đồ lớp phủ 4 lớp (ngưỡng NDVI 0,40 / 0,10 / −0,15).*

| Lớp | Số pixel | Diện tích (m²) | Diện tích (ha) | Tỉ lệ |
| :--- | ---: | ---: | ---: | ---: |
| 1 Cây xanh tốt | 5.732.176 | 9.777,32 | 0,9777 | 39,00% |
| 2 Thảm cỏ / cây bụi | 4.416.859 | 7.533,79 | 0,7534 | 30,05% |
| 3 Thực vật thưa / khô | 1.692.116 | 2.886,23 | 0,2886 | 11,51% |
| 4 Đất trống / đất lộ | 2.855.590 | 4.870,75 | 0,4871 | 19,43% |
| **Tổng** | **14.696.741** | **25.068,08** | **2,5068** | **100%** |

Thực vật (lớp 1 + 2) chiếm ~69% diện tích, tập trung ở nửa đông và nam; đất trống tập trung ở khoảnh phát quang phía tây bắc.

![Hình 3.8](figures/spectral_qa_histogram.png)

*Hình 3.8. Histogram NDVI toàn ảnh và ba ngưỡng Otsu; màu cột theo lớp.*

## 3.12. Kiểm định chất lượng

`python scripts/qa_spectral.py` → **18/18 ĐẠT** (14–19 s tuỳ máy):

| Nhóm | Nội dung | Kết quả |
| :--- | :--- | :--- |
| Diện tích (6) | Diện tích pixel; số pixel phân lớp = mask − bão hòa; JSON = raster; tổng 4 lớp | Khớp tuyệt đối |
| Nhất quán (4) | NaN NDVI ↔ lớp 0; phân lớp lại = `lulc_class.tif`; NDVI ∈ [−1, 1]; Otsu tính lại | **0 pixel lệch** |
| Phổ từng lớp (5) | NDVI và NIR/Red giảm dần lớp 1 → 4; lớp 1 NIR cao nhất; lớp 4 Red > NIR | Đúng lý thuyết |
| Đối chiếu RGB (1) | Tương quan NDVI với ExG | Pearson **r = 0,638** |
| Đối chiếu YOLO (2) | Thành phần lớp trong 289 box tán cọ | **84,4%** là lớp 1 + 2 |

Bất biến pixel: 14.696.741 + 4.895.991 (mask) + 1.114 (bão hòa) = **19.593.846** = đúng số pixel COG. Tổng phần trăm 99,99% (sai số làm tròn).

![Hình 3.9](figures/spectral_qa_profile.png)

*Hình 3.9. Phổ DN trung bình của 4 lớp.*

**Đối chiếu với nhánh AI.** Rasterize 289 box lên lưới LULC: lớp 1 chiếm 51,7% trong box (toàn ảnh 39,0%), lớp đất chỉ 7,6% (toàn ảnh 19,4%). Phần ~15% không phải thực vật hợp lý vì box chữ nhật bao quanh tán tròn.

![Hình 3.10](figures/spectral_qa_palm.png)

*Hình 3.10. Thành phần lớp phủ trong box tán cọ so với toàn ảnh.*

**Độ nhạy ±0,05:** *t₂* và *t₃* nằm ở thung lũng histogram nên diện tích chỉ đổi ±2,4–2,7 điểm phần trăm; *t₁* sát đỉnh thực vật nên nhạy hơn (±8,3–9,5 điểm), chỉ chuyển diện tích giữa lớp 1 và 2. Tổng thực vật (1 + 2) không đổi khi dịch *t₁*.

**Bóng đổ:** trong 5% pixel tối nhất, 45,3% thuộc lớp 1, 29,6% lớp 2, chỉ 8,7% lớp đất — NDVI là tỉ số nên vẫn nhận diện được thực vật dưới bóng.

![Hình 3.11](figures/spectral_qa_crops.png)

*Hình 3.11. Đối chiếu RGB – NDVI – LULC trên ba vùng 29 × 29 m.*

## 3.13. Hạn chế

- Chưa hiệu chuẩn phản xạ → NDVI/NDRE chỉ có ý nghĩa tương đối, ngưỡng gắn với ảnh này.
- Chưa có ground truth → chưa tính được Overall Accuracy/Kappa; kiểm định hiện tại là gián tiếp.
- Ranh giới lớp 1/2 mềm: diện tích nên đọc kèm sai số ±8–10 điểm phần trăm.
- Phân lớp theo pixel gây hiệu ứng lốm đốm ở mép tán.

---

# Chương 4. TiTiler và dashboard WebGIS

## 4.1. Vì sao dùng tile động

Cách truyền thống là cắt sẵn hàng nghìn PNG cho mỗi cấp zoom và mỗi cách hiển thị. TiTiler chỉ giữ **một COG** và sinh tile khi có yêu cầu; tổ hợp band, công thức chỉ số và bảng màu truyền qua tham số URL.

Một yêu cầu `GET /cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png` được xử lý: tính khung tile trong EPSG:3857 → chọn overview gần nhất → đọc các block 512 × 512 giao khung → chiếu sang Web Mercator 256 × 256 → áp mask nội bộ → chọn band/tính biểu thức → rescale → colormap → mã hóa PNG.

## 4.2. Bốn lớp ảnh

| Lớp | Tham số |
| :--- | :--- |
| RGB | `bidx=3&bidx=2&bidx=1`, `rescale` phân vị 2–98% từng band |
| CIR | `bidx=5&bidx=3&bidx=2`; thực vật hiện màu đỏ |
| NDVI | `expression=(b5-b3)/(b5+b3)`, `rescale=-0.2,0.8`, `colormap_name=rdylgn` |
| NDRE | `expression=(b5-b4)/(b5+b4)`, `rescale=0,0.5`, `colormap_name=rdylgn` |

`scripts/make_titiler_urls.py` đọc COG, tính phân vị 2–98% từng band, sinh `web/tiles.json` (4 URL + bounds + rescale). Từ CP4, script ghi **đường dẫn COG tương đối** (`data/outputs/cog_multispectral.tif`) nên `tiles.json` commit được và chạy trên mọi máy; TiTiler chỉ cần khởi động từ gốc repo.

## 4.3. Dashboard

Dashboard tĩnh (HTML/CSS/JS, không cần build) gồm:

| Nhóm | Nội dung |
| :--- | :--- |
| Nền bản đồ | Google Satellite, OpenStreetMap |
| Ảnh UAV | 4 lớp RGB/CIR/NDVI/NDRE, chọn một lớp tại một thời điểm |
| Điều khiển | Thanh độ mờ 20–100%, nút “Về vùng ảnh”, toạ độ con trỏ, thang tỉ lệ |
| Vectơ | 289 polygon cọ dầu: popup mã, độ tin cậy, toạ độ, ô ảnh, Ø tán |
| Dashboard | Biểu đồ vòng + bảng 4 lớp, 4 thẻ thống kê cọ dầu, biểu đồ phân bố confidence |
| Trạng thái | Chip TiTiler trực tuyến/ngoại tuyến/thiếu `tiles.json` |
| Chia sẻ | `?layer=rgb|cir|ndvi|ndre`, `?popup=<id>` |
| Responsive | < 980 px: sidebar thành drawer + backdrop |
| Offline | Leaflet 1.9.4 + Chart.js 4.4.1 trong `web/vendor/` |

![Hình 4.1](figures/demo_palm_overlay.jpg)

*Hình 4.1. 289 box tán cọ do YOLO phát hiện, vẽ trên ảnh RGB trực giao (notebook).*

![Hình 4.2](figures/webgis_dashboard.png)

*Hình 4.2. Dashboard WebGIS ở lớp NDVI: chip “TiTiler trực tuyến”, layer control, legend, thanh độ mờ, 289 polygon và phần thống kê lớp phủ.*

![Hình 4.3](figures/webgis_popup.png)

*Hình 4.3. Popup của một tán cọ: mã, độ tin cậy, toạ độ GPS, ô ảnh gốc và đường kính tán ước tính.*

## 4.4. Hiệu năng và lỗi đã sửa

Đo `scripts/benchmark_tiles.py` ở z16–z20, tối đa 6 tile/zoom/lớp, 2 lượt/tile (**176 request**):

| Lớp | Lạnh (ms) | Nóng (ms) | Max (ms) |
| :--- | ---: | ---: | ---: |
| RGB | 38 – 84 | 48 – 81 | 114 |
| CIR | 46 – 84 | 46 – 84 | 100 |
| NDVI | 46 – 88 | 58 – 88 | 103 |
| NDRE | 43 – 90 | 58 – 85 | 119 |

**0 lỗi HTTP.** Lỗi lớn đã phát hiện: URL dùng `localhost` trong khi uvicorn bind IPv4 `127.0.0.1`; Windows thử IPv6 `::1` trước rồi chờ fallback **~2.045 ms/request**. Đổi sang `127.0.0.1`: `/healthz` còn 3,5 ms, tile 38–90 ms — nhanh 25–50 lần.

## 4.5. Vấn đề kỹ thuật khác

- TiTiler 2.x bỏ tham số `bands=` → phải dùng `bidx`.
- Dấu `+` trong biểu thức phải encode `%2B`, nếu không bị hiểu là dấu cách.
- Dữ liệu `uint16` cần `rescale`, nếu không tile ra gần như đen.
- CORS giữa cổng 5500 (web) và 8000 (TiTiler) đã kiểm tra preflight.
- Phải phục vụ qua HTTP; mở `file://` sẽ bị chặn `fetch`.

---

# Chương 5. Kiểm thử và kết luận

## 5.1. Môi trường

| Thành phần | Phiên bản |
| :--- | :--- |
| OS | Windows 11 Home 10.0.26200 |
| CPU / RAM | Intel Core i7-13700H (14 nhân / 20 luồng) · 31,7 GB |
| Python | 3.12.12 (`.venv`) |
| GDAL / rasterio | GDAL 3.12.2 · rasterio 1.5.2 |
| NumPy / OpenCV | 2.5.5 · 5.1.0 |
| PyTorch / Ultralytics | 2.15.0+cpu · 8.4.216 |
| TiTiler | titiler-application 2.4.1 · FastAPI 0.165.0 · Uvicorn 0.54.0 |
| Leaflet / Chart.js | 1.9.4 / 4.4.1 (`web/vendor/`) |
| Chrome headless | 158.0.8127.38 |

## 5.2. Kết quả

| # | Hạng mục | Công cụ | Kết quả |
| :---: | :--- | :--- | :--- |
| 1 | COG 5 band | `validate_cog.py` | **17/17 ĐẠT** |
| 2 | YOLO — schema | `test_outputs.py` | **289/289 hợp lệ** Schema 4.4.B |
| 3 | YOLO — tái lập suy luận | chạy lại script 02 | 287/289 hộp khớp < 1 m từ ortho gốc |
| 4 | Phổ NDVI/NDRE/LULC | `qa_spectral.py` | **18/18 ĐẠT** |
| 5 | Unit test | `pytest tests` | **37 passed** |
| 6 | Notebook demo | `nbconvert --execute` | **0 lỗi**, 25,3 s (nội bộ 13,2 s), 4 hình + 6 hình xuất |
| 7 | Web — tile | 176 request, 4 lớp, z16–z20 | **200/200, 0 lỗi** |
| 8 | Web — giao diện | Chrome headless 1440×900, 420×880 | 0 lỗi console, responsive |
| 9 | Web — dữ liệu | HTTP asset + JSON/GeoJSON | 7/7 tài nguyên 200 |

## 5.3. Kiểm tra trên bản clone sạch

Clone repo, chỉ chép 5 tệp dữ liệu lớn từ Drive (COG + 3 GeoTIFF phổ + preview), chạy lại toàn bộ: `validate_cog` ĐẠT, `test_outputs` 289 tán, `pytest` 37 passed, `qa_spectral` 18/18, notebook exit 0 + 6 hình; `git status` rỗng — mọi output tái lập byte-identical. Web chạy với `tiles.json` đã commit và render đầy đủ khi **chặn CDN** (`unpkg.com`, `cdn.jsdelivr.net`).

## 5.4. Vấn đề còn lại

| Ưu tiên | Vấn đề | Hướng xử lý |
| :---: | :--- | :--- |
| Trung bình | P/R ghi tại best-F1 nhưng đặt cạnh 289 hộp conf 0,25 | Báo cáo đã tách hai điểm vận hành (mục 3.5) |
| Trung bình | Chạy lại từ COG ra 253 hộp thay vì 289 | Ghi rõ nguồn sinh `detections.geojson` |
| Trung bình | 27/289 hộp > 8 m | Nêu hạn chế bbox (mục 3.6) |
| Thấp | Vòng polygon GeoJSON theo chiều kim đồng hồ | Leaflet hiển thị đúng; sửa nếu cần chuẩn RFC 7946 |
| Thấp | Ảnh nền Google/OSM cần Internet | Demo offline vẫn xem được 4 lớp UAV + AI |

---

## 5.5. Kết quả đạt được

1. **COG chuẩn hóa:** 5 band, EPSG:32630, mask nội bộ, 178,9 MB, đạt 17/17 tiêu chí và tái lập byte-identical.
2. **YOLO tán cọ:** 289 tán, mật độ 115,33 cây/ha, mAP@50 **0,7318** trên tập val; GeoJSON đúng hợp đồng 4.4.B.
3. **NDVI/NDRE/LULC:** 4 lớp với ngưỡng Otsu có cơ sở thống kê, tổng diện tích 2,5068 ha, 18/18 kiểm tra đạt.
4. **WebGIS:** 4 lớp tile động + 289 polygon + dashboard thống kê, 176 request 0 lỗi, 38–90 ms/tile, chạy offline.
5. **Tái lập:** clone sạch + dữ liệu từ Drive chạy lại toàn bộ, output không đổi.

## 5.6. Hạn chế

- Ảnh chưa hiệu chuẩn phản xạ → chỉ số phổ và ngưỡng LULC chỉ có ý nghĩa trong phạm vi ảnh này.
- Tập validation YOLO nhỏ (6 tile/54 box) và có nguy cơ rò rỉ do tile chồng lấn.
- Chưa có ground truth LULC; chưa đánh giá được Overall Accuracy.
- Bbox tán cọ chưa chính xác với tán lớn/dính; đường kính tán chỉ là ước lượng.
- Triển khai một máy: TiTiler đọc file cục bộ, chưa có cache tile.

## 5.7. Hướng phát triển

- Hiệu chuẩn phản xạ bằng tấm chuẩn; lấy mẫu thực địa và lập ma trận nhầm lẫn cho LULC.
- Thử SAVI/MSAVI/EVI, phân loại có giám sát (Random Forest) trên 5 band.
- Tăng tập nhãn YOLO, tách val theo vùng địa lý để loại rò rỉ, thử `yolo11s`.
- Tính NDVI/NDRE trung bình từng tán để đánh giá sức khỏe cây.
- Đưa COG lên object storage (S3/HTTP), bật cache tile để phục vụ nhiều người dùng.

---

# Phụ lục A — Lệnh tái lập

```powershell
# 1. Chuẩn hóa ảnh → COG
python scripts/01_gdal_cog_preprocessing.py
python scripts/validate_cog.py

# 2. YOLO
python scripts/02_yolo_drone_detection.py --model docs/best.pt --conf 0.25 --iou 0.50
python scripts/test_outputs.py

# 3. Phổ và LULC
python scripts/03_spectral_ndvi_analysis.py
python scripts/qa_spectral.py

# 4. Unit test + notebook
python -m pytest tests -q
python -m nbconvert --to notebook --execute notebooks/04_demo_pipeline.ipynb --output-dir %TEMP%\nb

# 5. WebGIS
scripts\run_titiler.bat
python -m http.server 5500 --bind 127.0.0.1
#   http://127.0.0.1:5500/web/
```

# Phụ lục B — Danh mục hình

| Hình | Tệp | Nguồn |
| :--- | :--- | :--- |
| 3.1 | `figures/detections_palm.jpg` | `02_yolo_drone_detection.py` |
| 3.2 | `confusion_matrix.png` | huấn luyện YOLO |
| 3.3 | `figures/demo_rgb.jpg` | notebook |
| 3.4 | `figures/demo_cir.jpg` | notebook |
| 3.5 | `figures/demo_ndvi.jpg` | notebook |
| 3.6 | `figures/demo_ndre.jpg` | notebook |
| 3.7 | `figures/demo_lulc.png` | notebook |
| 3.8 | `figures/spectral_qa_histogram.png` | `qa_spectral.py` |
| 3.9 | `figures/spectral_qa_profile.png` | `qa_spectral.py` |
| 3.10 | `figures/spectral_qa_palm.png` | `qa_spectral.py` |
| 3.11 | `figures/spectral_qa_crops.png` | `qa_spectral.py` |
| 4.1 | `figures/demo_palm_overlay.jpg` | notebook |
| 4.2 | `figures/webgis_dashboard.png` | dashboard WebGIS |
| 4.3 | `figures/webgis_popup.png` | dashboard WebGIS |

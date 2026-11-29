# Đo hiệu năng tile TiTiler

- Server: `http://127.0.0.1:8000` — COG: `data/outputs/cog_multispectral.tif`
- Zoom 16–20, tối đa 6 tile/zoom quanh tâm ảnh, mỗi tile gọi 2 lượt (lạnh = lần đầu, nóng = lần lặp). Thời gian là trung vị, tính bằng ms, đo từ phía client.
- Dùng `127.0.0.1` thay cho `localhost`: trên Windows, `localhost` phân giải ưu tiên IPv6 `::1` trong khi uvicorn bind IPv4 → mỗi request trễ thêm ~2 s chờ fallback (đo trước khi sửa: 2 045 ms/request, sau khi sửa: 3,5 ms).
- Thời điểm đo: 2026-11-29 18:34

| Lớp | Zoom | Số tile | Lạnh (ms) | Nóng (ms) | Max (ms) | Kích thước TB (KB) | Lỗi |
| :--- | :---: | :---: | ---: | ---: | ---: | ---: | :---: |
| rgb | 16 | 2 | 44 | 50 | 51 | 8.1 | 0 |
| rgb | 17 | 2 | 38 | 54 | 55 | 29.1 | 0 |
| rgb | 18 | 6 | 46 | 48 | 59 | 31.6 | 0 |
| rgb | 19 | 6 | 60 | 63 | 89 | 82.2 | 0 |
| rgb | 20 | 6 | 84 | 81 | 114 | 161.8 | 0 |
| cir | 16 | 2 | 70 | 65 | 70 | 8.2 | 0 |
| cir | 17 | 2 | 61 | 46 | 63 | 29.4 | 0 |
| cir | 18 | 6 | 57 | 57 | 71 | 31.9 | 0 |
| cir | 19 | 6 | 51 | 64 | 79 | 82.2 | 0 |
| cir | 20 | 6 | 84 | 84 | 100 | 159.7 | 0 |
| ndvi | 16 | 2 | 46 | 62 | 69 | 8.0 | 0 |
| ndvi | 17 | 2 | 62 | 61 | 65 | 27.1 | 0 |
| ndvi | 18 | 6 | 62 | 63 | 69 | 28.4 | 0 |
| ndvi | 19 | 6 | 71 | 77 | 90 | 69.9 | 0 |
| ndvi | 20 | 6 | 87 | 88 | 103 | 128.6 | 0 |
| ndre | 16 | 2 | 65 | 59 | 67 | 6.2 | 0 |
| ndre | 17 | 2 | 43 | 66 | 75 | 19.2 | 0 |
| ndre | 18 | 6 | 62 | 58 | 72 | 19.3 | 0 |
| ndre | 19 | 6 | 67 | 69 | 110 | 43.9 | 0 |
| ndre | 20 | 6 | 90 | 85 | 119 | 80.0 | 0 |

**Tổng số lỗi (khác HTTP 200): 0**

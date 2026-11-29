/* ==========================================================================
   WebGIS UAV đa phổ — Leaflet + dashboard
   Dữ liệu: web/tiles.json (TiTiler), detections.geojson, lulc_summary.json,
            palm_stats.json
   Trang chạy được cả khi phục vụ từ thư mục gốc repo (…/web/) hoặc -d web.
   ========================================================================== */

(function () {
  "use strict";

  if (typeof L === "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      const el = document.getElementById("toast");
      if (el) {
        el.textContent = "Không tải được thư viện Leaflet — kiểm tra kết nối mạng.";
        el.classList.add("is-visible", "toast--error");
      }
    });
    return;
  }

  /* ----------------------------- Hằng số ----------------------------- */

  // [west, south, east, north] — lấy từ COG, dùng khi chưa có tiles.json
  const AOI_FALLBACK = [-5.1905183, 5.9259351, -5.1888641, 5.927597];

  // Thử lần lượt: phục vụ -d web (có web/data/) rồi phục vụ từ gốc repo
  const SOURCES = {
    tiles: ["tiles.json"],
    detections: ["data/outputs/detections.geojson", "../data/outputs/detections.geojson"],
    lulc: ["data/outputs/lulc_summary.json", "../data/outputs/lulc_summary.json"],
    palms: ["data/outputs/palm_stats.json", "../data/outputs/palm_stats.json"],
  };

  // Bảng màu LULC đồng bộ scripts/03_spectral_ndvi_analysis.py (thân thiện mù màu)
  const LULC_COLORS = ["#01665e", "#5ab4ac", "#e9d8a6", "#8c510a"];
  const PALM_COLOR = "#ffca4b";

  const NDVI_STOPS =
    "linear-gradient(90deg,#a50026 0%,#d73027 18%,#fdae61 38%,#fee08b 52%,#a6d96a 68%,#1a9850 100%)";
  const NDRE_STOPS =
    "linear-gradient(90deg,#f46d43 0%,#fdae61 30%,#fee08b 50%,#a6d96a 70%,#1a9850 100%)";

  const RASTER_LEGENDS = {
    rgb: {
      note: "Tổ hợp màu tự nhiên: R = band 3 (Red), G = band 2 (Green), B = band 1 (Blue).",
    },
    cir: {
      note: "Hồng ngoại giả: R = NIR (band 5), G = Red, B = Green — thực vật khỏe hiện đỏ tươi.",
    },
    ndvi: {
      gradient: NDVI_STOPS,
      ticks: ["-0,2", "0", "0,3", "0,6", "0,8"],
      note: "NDVI = (NIR − Red) / (NIR + Red), thang RdYlGn.",
    },
    ndre: {
      gradient: NDRE_STOPS,
      ticks: ["0", "0,1", "0,25", "0,4", "0,5"],
      note: "NDRE = (NIR − RedEdge) / (NIR + RedEdge), nhạy với tán lá dày.",
    },
  };

  /* ------------------------------ Tiện ích ---------------------------- */

  const $ = (id) => document.getElementById(id);

  const nf = (digits) =>
    new Intl.NumberFormat("vi-VN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  /** Tải JSON từ danh sách đường dẫn dự phòng, trả về object đầu tiên đọc được. */
  async function fetchFirst(paths) {
    for (const path of paths) {
      try {
        const res = await fetch(path, { cache: "no-cache" });
        if (res.ok) return { data: await res.json(), path };
      } catch (_) {
        /* thử đường dẫn tiếp theo */
      }
    }
    throw new Error(`Không tải được: ${paths.join(" | ")}`);
  }

  /** Diện tích polygon (m²) — xấp xỉ mặt phẳng cục bộ, đủ tốt cho vùng ~200 m. */
  function polygonAreaM2(ring) {
    if (!Array.isArray(ring) || ring.length < 4) return null;
    const R = 6378137;
    const rad = Math.PI / 180;
    let latSum = 0;
    for (const p of ring) latSum += p[1];
    const lat0 = latSum / ring.length;
    const kx = R * rad * Math.cos(lat0 * rad);
    const ky = R * rad;
    let acc = 0;
    for (let i = 0; i < ring.length - 1; i += 1) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[i + 1];
      acc += x1 * kx * (y2 * ky) - x2 * kx * (y1 * ky);
    }
    return Math.abs(acc / 2);
  }

  /* ------------------------------- Trạng thái -------------------------- */

  const state = {
    opacity: 1,
    activeRaster: null,
    raster: {},          // id -> { meta, layer, checkbox }
    cfg: null,
    yoloGroup: null,
    palmStats: null,
    lulc: null,
    tileOk: 0,
    tileErr: 0,
  };

  /* ------------------------------- Bản đồ ----------------------------- */

  const map = L.map("map", {
    zoomControl: false,
    preferCanvas: true,
    minZoom: 3,
    maxZoom: 23,
    center: [5.92677, -5.18969],
    zoom: 18,
    attributionControl: true,
  });

  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.control.scale({ position: "bottomleft", imperial: false, maxWidth: 120 }).addTo(map);

  const baseLayers = {
    satellite: L.tileLayer("https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
      subdomains: ["mt0", "mt1", "mt2", "mt3"],
      maxZoom: 21,
      attribution: "Ảnh nền © Google",
    }),
    osm: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }),
  };
  baseLayers.satellite.addTo(map);

  document.querySelectorAll('input[name="basemap"]').forEach((input) => {
    input.addEventListener("change", () => {
      Object.values(baseLayers).forEach((l) => map.removeLayer(l));
      if (baseLayers[input.value]) baseLayers[input.value].addTo(map);
    });
  });

  /* --------------------------- Trạng thái server ----------------------- */

  const statusEl = $("server-status");

  function setStatus(kind, label) {
    statusEl.className = `chip chip--${kind}`;
    statusEl.querySelector(".chip__label").textContent = label;
  }

  function markTileOk() {
    state.tileOk += 1;
    if (state.tileOk === 1) setStatus("ok", "TiTiler trực tuyến");
  }

  function markTileErr() {
    state.tileErr += 1;
    if (state.tileErr >= 6 && state.tileOk === 0) {
      setStatus("error", "TiTiler ngoại tuyến");
    }
  }

  /* -------------------------------- Toast ------------------------------ */

  let toastTimer = null;
  function toast(message, kind) {
    const el = $("toast");
    el.innerHTML = message;
    el.className = `toast is-visible${kind ? ` toast--${kind}` : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 6500);
  }

  /* --------------------------- Lớp ảnh TiTiler ------------------------- */

  async function loadRasterLayers() {
    const fieldset = $("raster-layers");
    const hint = $("raster-hint");

    let cfg;
    try {
      const { data } = await fetchFirst(SOURCES.tiles);
      cfg = data;
    } catch (err) {
      hint.innerHTML =
        "Chưa có <code>web/tiles.json</code>. Chạy <code>scripts\\run_titiler.bat</code> " +
        "rồi tải lại trang.";
      setStatus("warn", "Thiếu tiles.json");
      toast(
        "Không tìm thấy <code>web/tiles.json</code> — chỉ hiển thị nền và lớp YOLO. " +
        "Chạy <code>scripts\\run_titiler.bat</code> để bật ảnh UAV.",
        "warn"
      );
      return;
    }

    state.cfg = cfg;
    const [w, s, e, n] = cfg.bounds_wgs84 || AOI_FALLBACK;

    if (hint) hint.remove();

    (cfg.layers || []).forEach((meta) => {
      const layer = L.tileLayer(meta.url, {
        bounds: [[s, w], [n, e]],
        minZoom: cfg.minZoom || 14,
        maxNativeZoom: cfg.maxNativeZoom || 22,
        maxZoom: 23,
        tileSize: 256,
        crossOrigin: true,
        opacity: state.opacity,
        className: `raster raster--${meta.id}`,
        attribution: "Ảnh UAV · TiTiler",
      });

      layer.on("tileload", markTileOk);
      layer.on("tileerror", markTileErr);
      layer.on("load", () => {
        if (state.tileErr >= 6 && state.tileOk === 0) {
          setStatus("error", "TiTiler ngoại tuyến");
        }
      });

      const label = document.createElement("label");
      label.className = "check-row";
      label.innerHTML = `
        <input type="checkbox" data-raster="${escapeHtml(meta.id)}" />
        <span class="check-row__text">${escapeHtml(meta.name)}</span>
        <span class="swatch swatch--${escapeHtml(meta.id)}" aria-hidden="true"></span>`;
      fieldset.appendChild(label);

      const checkbox = label.querySelector("input");
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) activateRaster(meta.id);
        else {
          checkbox.checked = false;
          map.removeLayer(layer);
          state.activeRaster = null;
          renderLegend();
        }
      });

      state.raster[meta.id] = { meta, layer, checkbox };
    });

    // ?layer=ndvi|rgb|cir|ndre để chia sẻ đúng lớp đang xem
    const wanted = new URLSearchParams(window.location.search).get("layer");
    const initial = wanted && state.raster[wanted] ? wanted : (cfg.layers[0] && cfg.layers[0].id);
    if (initial) activateRaster(initial);

    if (state.tileOk === 0) setStatus("warn", "Đang tải tile…");
  }

  function activateRaster(id) {
    Object.entries(state.raster).forEach(([key, item]) => {
      const on = key === id;
      item.checkbox.checked = on;
      if (on && !map.hasLayer(item.layer)) item.layer.addTo(map);
      if (!on && map.hasLayer(item.layer)) map.removeLayer(item.layer);
    });
    state.activeRaster = id;
    renderLegend();
  }

  /* ------------------------------- Chú giải ---------------------------- */

  function renderLegend() {
    const box = $("legend");
    const active = state.activeRaster;
    const parts = [];

    if (active && state.raster[active]) {
      const meta = state.raster[active].meta;
      const spec = RASTER_LEGENDS[active];
      if (spec && spec.gradient) {
        parts.push(`
          <div class="legend__gradient" style="background:${spec.gradient}"></div>
          <div class="legend__ticks">${spec.ticks.map((t) => `<span>${t}</span>`).join("")}</div>
          <p class="legend__note" style="margin-top:10px">${escapeHtml(spec.note)}</p>`);
      } else if (spec) {
        parts.push(`<p class="legend__note">${escapeHtml(spec.note)}</p>`);
      } else {
        parts.push(`<p class="legend__note">${escapeHtml(meta.name)}</p>`);
      }
    } else {
      parts.push('<p class="legend__note">Chưa bật lớp ảnh UAV nào.</p>');
    }

    if (state.lulc && Array.isArray(state.lulc.classes)) {
      parts.push('<p class="legend__item legend__item--sub">Lớp phủ theo NDVI:</p>');
      parts.push('<ul class="legend__list">');
      state.lulc.classes.forEach((cls, i) => {
        parts.push(`
          <li class="legend__item">
            <i style="background:${LULC_COLORS[i % LULC_COLORS.length]}"></i>
            <span>${escapeHtml(cls.name)}</span>
          </li>`);
      });
      parts.push("</ul>");
    }

    box.innerHTML = parts.join("");
  }

  /* ------------------------------ Độ mờ --------------------------------- */

  const opacityInput = $("opacity");
  const opacityOut = $("opacity-value");

  opacityInput.addEventListener("input", () => {
    const pct = Number(opacityInput.value);
    state.opacity = pct / 100;
    opacityOut.textContent = `${pct}%`;
    Object.values(state.raster).forEach((item) => item.layer.setOpacity(state.opacity));
  });

  /* ---------------------------- Lớp YOLO -------------------------------- */

  function palmPopup(feature) {
    const p = feature.properties || {};
    const ring = feature.geometry && feature.geometry.coordinates && feature.geometry.coordinates[0];
    const area = polygonAreaM2(ring);
    const diameter = area ? 2 * Math.sqrt(area / Math.PI) : null;
    const conf = Number(p.confidence);
    const confPct = Number.isFinite(conf) ? (conf * 100).toFixed(1) : "—";
    const lon = Number.isFinite(Number(p.center_lon))
      ? Number(p.center_lon)
      : ring
      ? ring.reduce((s, c) => s + c[0], 0) / ring.length
      : null;
    const lat = Number.isFinite(Number(p.center_lat))
      ? Number(p.center_lat)
      : ring
      ? ring.reduce((s, c) => s + c[1], 0) / ring.length
      : null;

    return `
      <p class="popup__title">🌴 Cọ dầu <span class="popup__badge">${escapeHtml(p.class_name || "palm")}</span></p>
      <dl class="popup__grid">
        <dt>Mã</dt><dd>#${escapeHtml(p.id)}</dd>
        <dt>Độ tin cậy</dt><dd>${confPct}%</dd>
        <dt>Vĩ độ</dt><dd>${lat != null ? lat.toFixed(6) : "—"}</dd>
        <dt>Kinh độ</dt><dd>${lon != null ? lon.toFixed(6) : "—"}</dd>
        <dt>Ô ảnh</dt><dd>${escapeHtml(p.tile_id || "—")}</dd>
        <dt>Ø tán ước tính</dt><dd>${diameter ? `${nf(2).format(diameter)} m` : "—"}</dd>
      </dl>
      <div class="popup__conf"><span style="width:${Number.isFinite(conf) ? Math.round(conf * 100) : 0}%"></span></div>
    `;
  }

  function buildYoloLayer(geojson) {
    const byId = new Map();

    const polygons = L.geoJSON(geojson, {
      style: () => ({
        color: "#07110f",
        weight: 1,
        opacity: 0.85,
        fillColor: PALM_COLOR,
        fillOpacity: 0.32,
      }),
      onEachFeature: (feature, layer) => {
        layer.bindPopup(() => palmPopup(feature), { maxWidth: 260 });
        layer.on("mouseover", () => layer.setStyle({ weight: 2, fillOpacity: 0.6 }));
        layer.on("mouseout", () =>
          layer.setStyle({ weight: 1, fillOpacity: 0.32 })
        );
        if (feature.properties && feature.properties.id != null) {
          byId.set(String(feature.properties.id), layer);
        }
      },
    });

    const centers = L.layerGroup();
    geojson.features.forEach((f) => {
      const p = f.properties || {};
      if (Number.isFinite(Number(p.center_lat)) && Number.isFinite(Number(p.center_lon))) {
        L.circleMarker([Number(p.center_lat), Number(p.center_lon)], {
          radius: 2.4,
          color: "#07110f",
          weight: 1,
          fillColor: "#fff3d0",
          fillOpacity: 0.9,
          interactive: false,
        }).addTo(centers);
      }
    });

    return {
      group: L.layerGroup([polygons, centers]),
      openPopup(id) {
        const layer = byId.get(String(id));
        if (!layer) return false;
        const bounds = layer.getBounds();
        map.setView(bounds.getCenter(), Math.max(map.getZoom(), 21));
        layer.openPopup();
        return true;
      },
    };
  }

  async function loadYoloLayer() {
    const toggle = $("toggle-yolo");
    const counter = $("yolo-count");

    let geojson;
    try {
      ({ data: geojson } = await fetchFirst(SOURCES.detections));
    } catch (err) {
      toggle.checked = false;
      toggle.disabled = true;
      counter.textContent = "không tải được";
      toast(
        "Không tải được <code>detections.geojson</code>. Mở trang qua HTTP " +
        "(<code>python -m http.server 5500</code>) thay vì <code>file://</code>.",
        "error"
      );
      return;
    }

    const features = Array.isArray(geojson.features) ? geojson.features : [];
    const built = buildYoloLayer(geojson);
    state.yoloGroup = built.group;
    state.yoloGroup.addTo(map);
    counter.textContent = `${nf(0).format(features.length)} đối tượng`;

    toggle.addEventListener("change", () => {
      if (toggle.checked) state.yoloGroup.addTo(map);
      else map.removeLayer(state.yoloGroup);
    });

    // ?popup=<id> mở sẵn popup một cây (tiện chụp ảnh báo cáo/demo)
    const popupId = new URLSearchParams(window.location.search).get("popup");
    if (popupId) setTimeout(() => built.openPopup(popupId), 400);

    // Thống kê độ tin cậy từ chính features
    const confs = features
      .map((f) => Number(f.properties && f.properties.confidence))
      .filter((v) => Number.isFinite(v));

    if (confs.length) {
      const mean = confs.reduce((a, b) => a + b, 0) / confs.length;
      $("conf-mean").textContent = `${(mean * 100).toFixed(1)}%`;
      $("conf-bar").style.width = `${Math.round(mean * 100)}%`;

      const ge50 = confs.filter((c) => c >= 0.5).length;
      const lt40 = confs.filter((c) => c < 0.4).length;
      $("conf-note").textContent =
        `${nf(0).format(ge50)}/${nf(0).format(confs.length)} hộp ≥ 0,50 · ` +
        `${nf(0).format(lt40)} hộp < 0,40 (ngưỡng lọc 0,25).`;

      renderConfChart(confs);
    }
  }

  /* ----------------------------- Dashboard ----------------------------- */

  async function loadLulc() {
    const tbody = $("lulc-table").querySelector("tbody");

    let data;
    try {
      ({ data } = await fetchFirst(SOURCES.lulc));
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="3" class="muted">Không tải được lulc_summary.json.</td></tr>';
      return;
    }

    state.lulc = data;
    renderLegend();

    const classes = Array.isArray(data.classes) ? data.classes : [];
    $("lulc-total").textContent = `${nf(2).format(data.total_valid_area_ha || 0)} ha`;

    tbody.innerHTML = classes
      .map((cls, i) => `
        <tr>
          <td>
            <span class="class-cell">
              <i style="background:${LULC_COLORS[i % LULC_COLORS.length]}"></i>
              ${escapeHtml(cls.name)}
            </span>
          </td>
          <td>${nf(3).format(cls.area_ha || 0)} ha</td>
          <td>${nf(2).format(cls.percent || 0)}%</td>
        </tr>`)
      .join("");

    const t = Array.isArray(data.ndvi_thresholds) ? data.ndvi_thresholds : [];
    if (t.length === 3) {
      $("lulc-thresholds").textContent =
        `Ngưỡng NDVI (Otsu): > ${nf(2).format(t[0])} · ${nf(2).format(t[1])}–${nf(2).format(t[0])} · ` +
        `${nf(2).format(t[2])}–${nf(2).format(t[1])} · ≤ ${nf(2).format(t[2])}. ` +
        `Diện tích hợp lệ ${nf(2).format(data.total_valid_area_ha || 0)} ha.`;
    }

    renderLulcChart(classes);
  }

  async function loadPalmStats() {
    let data;
    try {
      ({ data } = await fetchFirst(SOURCES.palms));
    } catch (err) {
      return; // đã có số liệu từ GeoJSON
    }

    state.palmStats = data;
    $("palm-total").textContent = nf(0).format(data.total_palms || 0);
    $("palm-density").innerHTML = `${nf(1).format(data.density_per_ha || 0)}<small>cây/ha</small>`;
    $("palm-area").innerHTML = `${nf(2).format(data.valid_area_ha || 0)}<small>ha</small>`;
    const crown = data.crown_diameter_m || {};
    $("palm-diameter").innerHTML = `${nf(2).format(crown.mean || 0)}<small>m</small>`;
  }

  /* ------------------------------- Biểu đồ ----------------------------- */

  const charts = {};

  function chartReady() {
    return typeof window.Chart !== "undefined";
  }

  function baseChartOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600 },
      plugins: { legend: { display: false }, tooltip: { padding: 9, cornerRadius: 8 } },
    };
  }

  function renderLulcChart(classes) {
    if (!chartReady() || !classes.length) {
      document.querySelector(".chart-wrap").style.display = "none";
      return;
    }

    const ctx = $("lulc-chart");
    charts.lulc?.destroy();
    charts.lulc = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: classes.map((c) => c.name),
        datasets: [
          {
            data: classes.map((c) => c.area_ha),
            backgroundColor: classes.map((_, i) => LULC_COLORS[i % LULC_COLORS.length]),
            borderColor: "#0f1e1b",
            borderWidth: 2,
            hoverOffset: 5,
          },
        ],
      },
      options: {
        ...baseChartOptions(),
        cutout: "68%",
        plugins: {
          ...baseChartOptions().plugins,
          tooltip: {
            ...baseChartOptions().plugins.tooltip,
            callbacks: {
              label: (item) => {
                const cls = classes[item.dataIndex];
                return ` ${cls.name}: ${nf(3).format(cls.area_ha)} ha (${nf(2).format(cls.percent)}%)`;
              },
            },
          },
        },
      },
    });
  }

  function renderConfChart(confs) {
    if (!chartReady()) {
      document.querySelector(".chart-wrap--bar").style.display = "none";
      return;
    }

    const edges = [0.25, 0.4, 0.55, 0.7, 0.85, 1.0001];
    const counts = new Array(edges.length - 1).fill(0);
    confs.forEach((c) => {
      for (let i = 0; i < edges.length - 1; i += 1) {
        if (c >= edges[i] && c < edges[i + 1]) {
          counts[i] += 1;
          break;
        }
      }
    });

    const labels = ["0,25–0,40", "0,40–0,55", "0,55–0,70", "0,70–0,85", "≥ 0,85"];
    const ctx = $("conf-chart");
    charts.conf?.destroy();
    charts.conf = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: counts,
            backgroundColor: ["#f26d6d", "#f0a63a", "#ffca4b", "#7ad9a8", "#2dd4bf"],
            borderRadius: 4,
            barPercentage: 0.72,
          },
        ],
      },
      options: {
        ...baseChartOptions(),
        scales: {
          x: {
            grid: { display: false },
            border: { color: "#23403a" },
            ticks: { color: "#8fa8a2", font: { size: 9 }, maxRotation: 0 },
          },
          y: {
            beginAtZero: true,
            grid: { color: "rgba(35,64,58,0.5)" },
            border: { display: false },
            ticks: { color: "#8fa8a2", font: { size: 9 }, precision: 0, maxTicksLimit: 4 },
          },
        },
        plugins: {
          ...baseChartOptions().plugins,
          tooltip: {
            ...baseChartOptions().plugins.tooltip,
            callbacks: { label: (item) => ` ${item.parsed.y} hộp` },
          },
        },
      },
    });
  }

  /* ------------------------- Tương tác giao diện ----------------------- */

  // Toggle sidebar trên mobile
  const sidebar = $("sidebar");
  const backdrop = $("sidebar-backdrop");
  const toggleBtn = $("sidebar-toggle");

  function setSidebar(open) {
    sidebar.classList.toggle("is-open", open);
    toggleBtn.setAttribute("aria-expanded", String(open));
    backdrop.hidden = !open;
    if (open) setTimeout(() => map.invalidateSize(), 260);
  }

  toggleBtn.addEventListener("click", () => setSidebar(!sidebar.classList.contains("is-open")));
  backdrop.addEventListener("click", () => setSidebar(false));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setSidebar(false);
  });
  map.on("click", () => {
    if (window.matchMedia("(max-width: 980px)").matches) setSidebar(false);
  });

  // Nút về vùng ảnh
  $("btn-fit").addEventListener("click", () => {
    const b = state.cfg && state.cfg.bounds_wgs84;
    const [w, s, e, n] = b || AOI_FALLBACK;
    map.fitBounds([[s, w], [n, e]], { padding: [24, 24] });
  });

  // Toạ độ con trỏ
  const coordEl = $("coord");
  map.on("mousemove", (e) => {
    coordEl.textContent = `${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
  });
  map.on("mouseout", () => {
    coordEl.textContent = "—";
  });

  /* ------------------------------- Khởi động --------------------------- */

  async function init() {
    const [w, s, e, n] = AOI_FALLBACK;
    map.fitBounds([[s, w], [n, e]], { padding: [20, 20] });

    // song song: layer tile, vector, hai nguồn số liệu
    await Promise.allSettled([
      loadRasterLayers(),
      loadYoloLayer(),
      loadLulc(),
      loadPalmStats(),
    ]);

    if (state.cfg && state.cfg.bounds_wgs84) {
      const [cw, cs, ce, cn] = state.cfg.bounds_wgs84;
      map.fitBounds([[cs, cw], [cn, ce]], { padding: [20, 20] });
    }

    renderLegend();
  }

  init();
})();

(() => {
  "use strict";

  const config = window.PMTILES_CONFIG;
  const $ = (id) => document.getElementById(id);
  const state = { map: null, bounds: null, layers: {}, generation: 0 };
  const layerIds = {
    polygon: ["campus-fill", "campus-outline"],
    line: ["campus-paths"],
    point: ["campus-points"],
    basemap: ["basemap"]
  };

  const setConnection = (text, kind) => {
    $("connection").textContent = text;
    $("connection").dataset.kind = kind;
  };
  const setDiagnostic = (text, error = false) => {
    $("diagnostic").textContent = text;
    $("diagnostic").dataset.error = String(error);
  };
  const setOverlay = (title, text) => {
    $("empty-map").querySelector("h2").textContent = title;
    $("empty-map").querySelector("p").textContent = text;
    $("empty-map").hidden = false;
  };

  function setObjectInfo(feature) {
    const box = $("object-info");
    box.replaceChildren();
    if (!feature) {
      const text = document.createElement("p");
      text.className = "muted";
      text.textContent = "Klik objek pada peta untuk melihat informasi.";
      box.append(text);
      return;
    }
    const props = feature.properties || {};
    const category = document.createElement("div");
    category.className = "category";
    category.textContent = props.kategori || feature.geometry?.type || "Objek";
    const title = document.createElement("h3");
    title.textContent = props.name || "Objek geografis";
    const desc = document.createElement("p");
    desc.textContent = props.deskripsi || "Tidak ada informasi tambahan.";
    box.append(category, title, desc);
    const facts = [];
    if (props.luas_perkiraan_m2 != null) facts.push("Luas perkiraan " + Number(props.luas_perkiraan_m2).toLocaleString("id-ID") + " m²");
    if (props.panjang_perkiraan_m != null) facts.push("Panjang perkiraan " + Number(props.panjang_perkiraan_m).toLocaleString("id-ID") + " m");
    if (facts.length) {
      const note = document.createElement("p");
      note.textContent = facts.join(" · ");
      box.append(note);
    }
  }

  function popupElement(feature) {
    const props = feature.properties || {};
    const el = document.createElement("div");
    const title = document.createElement("div");
    title.className = "popup-title";
    title.textContent = props.name || "Objek geografis";
    const category = document.createElement("div");
    category.className = "popup-category";
    category.textContent = props.kategori || "GeoJSON";
    const desc = document.createElement("div");
    desc.className = "popup-desc";
    desc.textContent = props.deskripsi || "";
    el.append(title, category, desc);
    return el;
  }

  function setLayerVisibility(group) {
    if (!state.map || !state.map.isStyleLoaded()) return;
    for (const id of layerIds[group]) {
      if (state.map.getLayer(id)) state.map.setLayoutProperty(id, "visibility", $("toggle-" + group).checked ? "visible" : "none");
    }
  }

  function makeStyle(url, sourceLayer) {
    return {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          maxzoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
        },
        campus: { type: "vector", url: "pmtiles://" + url }
      },
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#e0e9e4" } },
        { id: "basemap", type: "raster", source: "osm", paint: { "raster-opacity": 0.82, "raster-saturation": -0.25 } },
        { id: "campus-fill", type: "fill", source: "campus", "source-layer": sourceLayer,
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: { "fill-color": "#068f88", "fill-opacity": 0.4 } },
        { id: "campus-outline", type: "line", source: "campus", "source-layer": sourceLayer,
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: { "line-color": "#00776e", "line-width": 2 } },
        { id: "campus-paths", type: "line", source: "campus", "source-layer": sourceLayer,
          filter: ["==", ["geometry-type"], "LineString"],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#dc8b26", "line-width": 4 } },
        { id: "campus-points", type: "circle", source: "campus", "source-layer": sourceLayer,
          filter: ["==", ["geometry-type"], "Point"],
          paint: { "circle-color": "#a43c85", "circle-radius": 7, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } }
      ]
    };
  }

  async function probeRange(url) {
    const response = await fetch(url, { headers: { Range: "bytes=0-126" }, cache: "no-store" });
    if (response.status !== 206) {
      // Prevent accidental download of a complete large archive.
      await response.body?.cancel();
      throw new Error("Server memberi HTTP " + response.status + ", bukan 206 Partial Content. Pastikan URL publik mendukung HTTP Range Request.");
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== 127 || String.fromCharCode(...bytes.slice(0, 7)) !== "PMTiles" || bytes[7] !== 3) {
      throw new Error("File tidak memiliki header PMTiles versi 3 yang valid.");
    }
    return response.headers.get("Content-Range");
  }

  function fitArea() {
    if (state.map && state.bounds) state.map.fitBounds(state.bounds, { padding: 70, maxZoom: 18, duration: 700 });
  }

  let protocol;
  function registerProtocol() {
    if (!window.maplibregl || !window.pmtiles) throw new Error("Pustaka MapLibre atau PMTiles gagal dimuat. Periksa koneksi internet.");
    if (!protocol) {
      protocol = new pmtiles.Protocol();
      maplibregl.addProtocol("pmtiles", protocol.tile);
    }
  }

  async function loadArchive(rawUrl) {
    const generation = ++state.generation;
    $("load-source").disabled = true;
    $("recenter").disabled = true;
    setConnection("Memuat", "loading");
    setDiagnostic("Menguji HTTP Range Request…");
    $("map-status").textContent = "Membaca arsip PMTiles";
    setOverlay("Memuat peta", "Membaca header dan metadata arsip.");
    if (state.map) { state.map.remove(); state.map = null; }
    state.bounds = null;
    setObjectInfo(null);
    for (const id of ["metric-format", "metric-zoom", "metric-layer", "metric-tiles"]) $(id).textContent = "—";

    try {
      registerProtocol();
      const url = new URL(rawUrl, window.location.href);
      if (!["https:", "http:"].includes(url.protocol)) throw new Error("Gunakan URL HTTP(S) yang valid.");
      $("source-url").value = url.href;
      const range = await probeRange(url.href);
      const archive = new pmtiles.PMTiles(url.href);
      const [header, metadata] = await Promise.all([archive.getHeader(), archive.getMetadata()]);
      if (generation !== state.generation) return;
      // Only vector tiles (MVT) may be drawn by the vector source.
      if (header.tileType !== 1) throw new Error("Arsip bukan Mapbox Vector Tiles (MVT).");
      const availableLayers = (metadata.vector_layers || []).map((layer) => layer.id);
      const sourceLayer = availableLayers.includes(config.sourceLayer) ? config.sourceLayer : availableLayers[0];
      if (!sourceLayer) throw new Error("Metadata tidak berisi vector_layers.");
      protocol.add(archive);
      $("metric-format").textContent = "MVT · v3";
      $("metric-zoom").textContent = header.minZoom + "–" + header.maxZoom;
      $("metric-layer").textContent = sourceLayer;
      $("metric-tiles").textContent = Number(header.numAddressedTiles ?? 0).toLocaleString("id-ID");
      setDiagnostic("HTTP 206 Partial Content — berhasil membaca 127 byte header." + (range ? " " + range : ""));
      setConnection("Terhubung", "ok");

      const center = Number.isFinite(header.centerLon) && Number.isFinite(header.centerLat) ? [header.centerLon, header.centerLat] : config.center;
      state.bounds = [[header.minLon, header.minLat], [header.maxLon, header.maxLat]];
      const map = new maplibregl.Map({
        container: "map",
        center,
        zoom: Math.min(17, header.maxZoom),
        maxZoom: 22,
        style: makeStyle(url.href, sourceLayer)
      });
      state.map = map;
      map.addControl(new maplibregl.NavigationControl(), "top-right");
      map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
      const interactive = ["campus-fill", "campus-outline", "campus-paths", "campus-points"];
      map.on("load", () => {
        if (generation !== state.generation) return;
        for (const group of Object.keys(layerIds)) setLayerVisibility(group);
        $("empty-map").hidden = true;
        $("map-status").textContent = "PMTiles / " + sourceLayer + " · siap dieksplorasi";
        $("recenter").disabled = false;
        fitArea();
      });
      map.on("mousemove", (event) => {
        $("coords").textContent = "Longitude " + event.lngLat.lng.toFixed(6) + " · Latitude " + event.lngLat.lat.toFixed(6);
        if (!map.isStyleLoaded()) return;
        const features = map.queryRenderedFeatures(event.point, { layers: interactive });
        map.getCanvas().style.cursor = features.length ? "pointer" : "";
      });
      map.on("click", (event) => {
        if (!map.isStyleLoaded()) return;
        const features = map.queryRenderedFeatures(event.point, { layers: interactive });
        if (!features.length) { setObjectInfo(null); return; }
        const feature = features[0];
        setObjectInfo(feature);
        new maplibregl.Popup({ maxWidth: "280px" })
          .setLngLat(event.lngLat)
          .setDOMContent(popupElement(feature))
          .addTo(map);
      });
      map.on("error", (event) => {
        if (state.map !== map) return;
        console.warn(event.error || event);
        $("map-status").textContent = "Sebagian sumber peta mengalami gangguan.";
      });
    } catch (error) {
      if (generation !== state.generation) return;
      console.error(error);
      setConnection("Gagal", "err");
      setDiagnostic(error.message + " Periksa URL, CORS, dan akses publik bucket.", true);
      $("map-status").textContent = "Arsip belum terhubung";
      setOverlay("Peta belum tersedia", "Gunakan server lokal Node.js atau masukkan URL publik PMTiles dari Supabase.");
    } finally {
      if (generation === state.generation) $("load-source").disabled = false;
    }
  }

  $("source-url").value = new URL(config.archiveUrl, window.location.href).href;
  $("source-form").addEventListener("submit", (event) => {
    event.preventDefault();
    loadArchive($("source-url").value.trim());
  });
  for (const group of Object.keys(layerIds)) $("toggle-" + group).addEventListener("change", () => setLayerVisibility(group));
  $("recenter").addEventListener("click", fitArea);
  loadArchive(config.archiveUrl);
})();

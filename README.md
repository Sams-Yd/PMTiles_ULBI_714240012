# ULBI Vector Atlas — PMTiles MVT

**Penulis:** Samshi Yudha (714240012), D4 Teknik Informatika 3A, ULBI.

WebGIS statis dengan MapLibre GL JS dan PMTiles. Peta membaca bagian-bagian arsip
MVT menggunakan HTTP Range Request, tanpa server tile khusus. Node.js hanya
digunakan saat pengembangan lokal; untuk produksi, frontend berada di GitHub Pages
dan arsip berada di Supabase Storage.

## Alur sistem

```
data/kampus.geojson → Python (pilih atribut) → Tippecanoe → tiles/kampus-ulbi.pmtiles
                                                                    ↓
                                                          Supabase Storage
                                                                    ↓ HTTP Range (206)
                                                       GitHub Pages + MapLibre
```

Data asli berisi 19 fitur (12 Polygon, 3 LineString, 4 Point). Arsip mencakup satu
vector layer bernama `kampus` pada zoom 13–19. Geometri merupakan perkiraan
digitasi referensi publik, bukan hasil survei lapangan; perlu diverifikasi
sebelum digunakan sebagai data resmi. Sumber asli dipertahankan di data/kampus.geojson.

## 1. Jalankan di komputer (VS Code)

1. Ekstrak ZIP, buka folder proyek yang berisi index.html.
2. Pastikan Node.js tersedia: `node --version`.
3. Buka terminal pada folder proyek, lalu jalankan:

   ```bash
   npm start
   ```

4. Buka http://127.0.0.1:8000/ pada browser. Tidak perlu npm install.
5. Peta memerlukan internet untuk CDN MapLibre, PMTiles, dan tile dasar OpenStreetMap.

Server Node.js khusus pengembangan ini sudah mendukung byte-range. Live Server
atau python -m http.server belum tentu memberikan HTTP 206, jadi gunakan npm start.

Untuk menguji Range di Git Bash (server lokal harus berjalan):

```bash
curl -s -D - -o /dev/null -H "Range: bytes=0-126" http://127.0.0.1:8000/tiles/kampus-ulbi.pmtiles
```

Harus ada HTTP 206 Partial Content. Di dashboard, informasi format, layer, zoom,
dan jumlah tile diambil dari header PMTiles, bukan angka statis. Jumlah tile tidak
sama dengan jumlah fitur karena geometri dibagi ke beberapa tile dan zoom.

## 2. Upload PMTiles ke Supabase Storage

1. Buka https://supabase.com/dashboard dan buat proyek jika belum punya.
2. Masuk ke Storage, buat bucket bernama `pmtiles` dan aktifkan Public bucket.
3. Unggah file `tiles/kampus-ulbi.pmtiles`.
4. Salin public URL objek tersebut, contohnya:

   ```
   https://PROJECT_REF.supabase.co/storage/v1/object/public/pmtiles/kampus-ulbi.pmtiles
   ```

   Ganti PROJECT_REF dengan milik Anda; gunakan URL yang benar-benar disalin
   dari dashboard. Karena data dipublikasikan, jangan unggah file pribadi.
5. Cek dukungan byte-range (ganti URL dengan milik Anda):

   ```bash
   curl -s -D - -o /dev/null -H "Range: bytes=0-126" "URL_PUBLIK_PMFILES_ANDA"
   ```

   Target: status HTTP 206 dan Content-Range bytes 0-126/[ukuran file].
   Supabase harus bisa diakses publik, dan respons harus dapat dibaca oleh browser
   melalui CORS. Jika mendapat 200, 403, 404, atau error CORS, perbaiki URL/pengaturan
   bucket atau gunakan penyimpanan yang mendukung range dan CORS; jangan mengklaim
   arsitektur Range Request berfungsi sebelum pengecekan ini lulus.
6. Di `config.js`, ganti archiveUrl dengan URL publik Anda, contohnya:

   ```js
   window.PMTILES_CONFIG = {
     archiveUrl: "https://PROJECT_REF.supabase.co/storage/v1/object/public/pmtiles/kampus-ulbi.pmtiles",
     sourceLayer: "kampus",
     center: [107.57614, -6.87329],
     zoom: 17
   };
   ```

   Aplikasi juga menerima URL melalui form di sidebar untuk pengujian.
   Jangan pernah memasukkan password, access token, anon/service_role key ke
   repository. Akses data publik tidak membutuhkan key.

## 3. Push ke GitHub

Buat repository baru bernama `PMTiles_ULBI_714240012`, public jika ingin
menggunakan GitHub Pages. Biarkan repository baru kosong agar perintah berikut
tidak mengalami konflik:

```bash
git init
git add .
git commit -m "Implementasi WebGIS PMTiles dan MVT"
git branch -M main
git remote add origin https://github.com/Sams-Yd/PMTiles_ULBI_714240012.git
git push -u origin main
```

Pastikan URL remote sesuai akun dan repository Anda. Jika repository sudah
punya origin, gunakan git remote -v dan git remote set-url origin jika perlu.

## 4. Aktifkan GitHub Pages

Settings → Pages → Source: Deploy from a branch → main → /(root) → Save.
Tunggu proses deployment. Jika nama repo dan akun di atas sesuai,
alamatnya akan menjadi:

https://sams-yd.github.io/PMTiles_ULBI_714240012/

Website memakai URL Supabase yang ditulis di config.js. Tanpa URL Supabase,
GitHub Pages hanya dapat memakai arsip lokal jika hosting memberi HTTP Range 206.
Node.js tidak berjalan di GitHub Pages.

## 5. Buat ulang PMTiles (GitHub Actions)

Arsip awal sudah disertakan. Untuk membangun ulang setelah mengubah GeoJSON:
Actions → Build PMTiles → Run workflow. GitHub Actions akan menyiapkan atribut,
mengompilasi Tippecanoe v2.53.0, lalu menyediakan artifact kampus-ulbi-pmtiles.
Unduh artifact tersebut, ekstrak PMTiles, unggah ke Supabase dan perbarui URL.
Workflow tidak memerlukan secret dan tidak mengunggah otomatis ke Supabase.

Alternatif di Linux/WSL jika Tippecanoe versi 2.17+ sudah terpasang:

```bash
python3 scripts/prepare_geojson.py
tippecanoe -f -o tiles/kampus-ulbi.pmtiles -l kampus -Z 13 -z 19 -r1 --no-feature-limit --no-tile-size-limit data/kampus-tiles.geojson
```

Untuk dataset besar, evaluasi batas ukuran tile dan aturan generalisasi terlebih dahulu.

## Struktur

- index.html: struktur aplikasi
- style.css: tampilan responsif
- config.js: URL arsip PMTiles
- app.js: Range Request, PMTiles protocol, MapLibre dan popup
- server.mjs: server Node.js lokal dengan dukungan HTTP Range
- package.json: perintah npm
- data/kampus.geojson: data sumber (dengan referensi)
- data/kampus-tiles.geojson: data atribut ringkas untuk pembuatan tile
- tiles/kampus-ulbi.pmtiles: arsip MVT siap diunggah
- scripts/prepare_geojson.py: proses seleksi atribut
- .github/workflows/build-pmtiles.yml: build otomatis

## Dokumentasi
- https://docs.protomaps.com/pmtiles/maplibre
- https://docs.protomaps.com/pmtiles/create
- https://maplibre.org/maplibre-gl-js/docs/examples/pmtiles-source-and-protocol/
- https://supabase.com/docs/guides/storage/serving/downloads
- https://github.com/felt/tippecanoe
- https://www.openstreetmap.org/copyright

// Untuk deployment: ubah archiveUrl menjadi URL publik file PMTiles dari Supabase Storage.
// Jangan memasukkan service_role key, password, atau token privat di file ini.
window.PMTILES_CONFIG = {
  archiveUrl: "https://itwuuznzlwbizyhypyxv.supabase.co/storage/v1/object/public/pmtiles/kampus-ulbi.pmtiles",
  sourceLayer: "kampus",
  center: [107.57614, -6.87329],
  zoom: 17
};

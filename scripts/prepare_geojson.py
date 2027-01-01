"""Siapkan atribut yang akan masuk tile, tanpa mengubah geometri atau sumber asli."""
from pathlib import Path
import json
from collections import Counter

root = Path(__file__).resolve().parents[1]
original = json.loads((root / "data/kampus.geojson").read_text(encoding="utf-8"))
assert original["type"] == "FeatureCollection"
fields = ("name", "kategori", "deskripsi", "luas_perkiraan_m2", "panjang_perkiraan_m")
features = []
for feature in original["features"]:
    geom = feature["geometry"]
    kind = geom["type"]
    if kind == "Polygon":
        for ring in geom["coordinates"]:
            assert len(ring) >= 4 and ring[0] == ring[-1], "Ring Polygon tidak tertutup"
    elif kind == "LineString":
        assert len(geom["coordinates"]) >= 2
    elif kind != "Point":
        raise ValueError("Jenis geometri di luar skema proyek: " + kind)
    props = feature.get("properties", {})
    features.append({
        "type": "Feature",
        "geometry": geom,
        "properties": {**{k: props[k] for k in fields if k in props}, "feature_id": feature.get("id", "")}
    })
target = root / "data/kampus-tiles.geojson"
target.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"{len(features)} fitur; {dict(Counter(f['geometry']['type'] for f in features))}")

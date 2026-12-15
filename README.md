# AER by H. Rishabraj: 3D walkthrough

H. Rishabraj internal material. Confidential. Do not share publicly without approval.

Redevelopment of Raj Nandan C.H.S. Ltd., Borivali (E), Mumbai. Wings A and B.

- `app/`: web walkthrough (Vite + React + react-three-fiber), started from the Ram Sai Towers engine.
- `data/cad/levels.json`: levels table read from the building sections (slab level and height per floor).
- `data/cad/plan_index.json`: where each floor plan sits in the furniture sign-off DWG (mm).
- `scripts/cad/`: DWG reading. Build LibreDWG 0.13.3, run `dwgread -O JSON file.dwg`, then
  `python3 scripts/cad/dwg_extract.py file.json out.geo.json.gz` and `render.py` for plan images.
- `android/`: Android TV wrapper (Capacitor), to come.

DWG files are not committed.

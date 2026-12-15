"""Builds comparison sheets between the 3D model and the source drawings.
Run from app/:  D:/tools/Python312/python.exe scripts/compare.py
Inputs: ../validation/raw/*.png (from renderViews CUSTOM run), ../references/pdf_images/*.
Outputs: ../validation/compare_*.png
"""
import json, math
import numpy as np, cv2
from shapely.geometry import Polygon

ROOT = '..'
site = json.load(open('src/config/site.json'))
S = 12.2
A = np.array([178, 637.]); B = np.array([648, 155.])
d = (B - A) / np.linalg.norm(B - A); ang = math.atan2(-d[1], -d[0])
ca, sa = math.cos(-ang), math.sin(-ang)
plot_px = [(178,637),(648,155),(922,421),(988,372),(1087,474),(1452,503),(1612,935),(1330,1195),(1290,1172),(985,1230),(497,1158),(305,872),(352,826),(356,800)]
origin = np.array(Polygon(plot_px).centroid.coords[0])

def centroid(pts):
    return Polygon(pts).centroid.coords[0]
ram_c, sai_c = centroid(site['ramPlate']), centroid(site['saiPlate'])
mid = ((ram_c[0] + sai_c[0]) / 2, (ram_c[1] + sai_c[1]) / 2)

def label(img, text, y=40, scale=1.0):
    cv2.putText(img, text, (24, y), cv2.FONT_HERSHEY_SIMPLEX, scale, (255, 255, 255), 5, cv2.LINE_AA)
    cv2.putText(img, text, (24, y), cv2.FONT_HERSHEY_SIMPLEX, scale, (30, 30, 30), 2, cv2.LINE_AA)

# ---------- 1. plan overlay: p47 drawing warped into the top view render
render = cv2.imread(f'{ROOT}/validation/raw/V1_plan_base.png'); H, W = render.shape[:2]
camH, fov = 1500.0, 7.0
s0 = H / (2 * camH * math.tan(math.radians(fov / 2)))
def affine(h):
    s = s0 * camH / (camH - h)
    # p47 px -> world: R (p - origin) / S ; world -> render: s (w - mid) + c
    R = np.array([[ca, -sa], [sa, ca]]) / S
    M = s * R
    t = -M @ origin - s * np.array(mid) + np.array([W / 2, H / 2])
    return np.hstack([M, t[:, None]])
draw = cv2.imread(f'{ROOT}/references/pdf_images/p47_0.jpeg')
for h, name in [(36.45, 'plates'), (0.0, 'ground')]:
    warped = cv2.warpAffine(draw, affine(h), (W, H), borderValue=(255, 255, 255))
    blend = cv2.addWeighted(render, 0.5, warped, 0.5, 0)
    # model plate outlines in ember for clarity
    for k in ['ramPlate', 'saiPlate'] if name == 'plates' else ['plot', 'podium']:
        sc = s0 * camH / (camH - h)
        pts = np.array([[W / 2 + (x - mid[0]) * sc, H / 2 + (y - mid[1]) * sc] for x, y in site[k]], np.int32)
        cv2.polylines(blend, [pts], True, (16, 90, 255), 2, cv2.LINE_AA)
    label(blend, f'Plan check ({name}): PDF p47 joint layout (50%) over model top view (50%). Orange = model outline.', 40, 0.8)
    label(blend, 'North up. Drawing warped by the same 12.2 px/m scale and 134.28 deg rotation used to build the model.', 78, 0.7)
    cv2.imwrite(f'{ROOT}/validation/compare_plan_overlay_{name}.png', blend)

# ---------- 2/3. side by side sheets
def side(a_path, b_path, out, ta, tb, crop_a=None):
    a = cv2.imread(a_path); b = cv2.imread(b_path)
    if crop_a: a = a[crop_a[1]:crop_a[3], crop_a[0]:crop_a[2]]
    h = 900
    a = cv2.resize(a, (int(a.shape[1] * h / a.shape[0]), h)); b = cv2.resize(b, (int(b.shape[1] * h / b.shape[0]), h))
    sheet = np.full((h + 70, a.shape[1] + b.shape[1] + 30, 3), 245, np.uint8)
    sheet[70:, :a.shape[1]] = a; sheet[70:, a.shape[1] + 30:] = b
    cv2.putText(sheet, ta, (16, 46), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (40, 40, 40), 2, cv2.LINE_AA)
    cv2.putText(sheet, tb, (a.shape[1] + 46, 46), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (40, 40, 40), 2, cv2.LINE_AA)
    cv2.imwrite(out, sheet)

side(f'{ROOT}/references/pdf_images/p44_0.jpeg', f'{ROOT}/validation/raw/V2_massing_view.png',
     f'{ROOT}/validation/compare_massing_p44.png', 'PDF p44 zoning massing (habitable floors)', 'Model, hero aerial, day', crop_a=(380, 0, 1700, 1236))
side(f'{ROOT}/references/pdf_images/p48_0.png', f'{ROOT}/validation/raw/V3_street_view.png',
     f'{ROOT}/validation/compare_street_render_p48.png', 'PDF p48 street render (agency)', 'Model, street view, evening')
print('done')

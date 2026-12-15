"""Flatten a LibreDWG JSON dump (dwgread -O JSON) into world-space 2D geometry.

Output (gzip JSON): {"segs": [[x1,y1,x2,y2,layer_idx], ...], "layers": [...],
                     "texts": [[x,y,height,text,layer_idx], ...],
                     "inserts": [[x,y,rot,sx,sy,block,layer_idx], ...]}
Units are the drawing's own (INSUNITS). Block references are expanded
recursively; entities on layer 0 inside a block inherit the INSERT's layer.
"""
import gzip, json, math, re, sys

ARC_STEP = math.radians(10)


def clean(s):
    s = re.sub(r'\\[A-Za-z][^;\\]*;', '', s)
    s = s.replace('\\P', ' ').replace('{', '').replace('}', '')
    return re.sub(r'\s+', ' ', s).strip()


def ref(h):
    return h[-1] if isinstance(h, list) and h else None


def mat_mul(a, b):  # 2D affine as (a,b,c,d,e,f): x' = a x + b y + c ; y' = d x + e y + f
    return (a[0]*b[0] + a[1]*b[3], a[0]*b[1] + a[1]*b[4], a[0]*b[2] + a[1]*b[5] + a[2],
            a[3]*b[0] + a[4]*b[3], a[3]*b[1] + a[4]*b[4], a[3]*b[2] + a[4]*b[5] + a[5])


def apply(m, x, y):
    return (m[0]*x + m[1]*y + m[2], m[3]*x + m[4]*y + m[5])


def arc_pts(cx, cy, r, a0, a1):
    while a1 <= a0:
        a1 += 2*math.pi
    n = max(2, int((a1 - a0) / ARC_STEP) + 1)
    return [(cx + r*math.cos(a0 + (a1-a0)*i/n), cy + r*math.sin(a0 + (a1-a0)*i/n)) for i in range(n+1)]


def bulge_pts(p0, p1, b):
    if abs(b) < 1e-9:
        return [p0, p1]
    (x0, y0), (x1, y1) = p0, p1
    dx, dy = x1-x0, y1-y0
    c = math.hypot(dx, dy)
    if c < 1e-12:
        return [p0, p1]
    off = (c/2) * (1 - b*b) / (2*b)
    nx, ny = -dy/c, dx/c
    cx, cy = (x0+x1)/2 + nx*off, (y0+y1)/2 + ny*off
    r = math.hypot(x0-cx, y0-cy)
    a0, a1 = math.atan2(y0-cy, x0-cx), math.atan2(y1-cy, x1-cx)
    if b > 0:
        return arc_pts(cx, cy, r, a0, a1)
    return arc_pts(cx, cy, r, a1, a0)[::-1]


def main(src, dst):
    d = json.load(open(src, encoding='utf-8', errors='replace'))
    objs = d['OBJECTS']
    byh = {}
    for x in objs:
        h = x.get('handle')
        if isinstance(h, list) and h:
            byh[h[-1]] = x
    layer_names = {h: x['name'] for h, x in byh.items() if x.get('object') == 'LAYER'}
    layers, lidx = [], {}

    def L(name):
        if name not in lidx:
            lidx[name] = len(layers)
            layers.append(name)
        return lidx[name]

    blocks = {h: x for h, x in byh.items() if x.get('object') == 'BLOCK_HEADER'}
    # vertices of old-style polylines, by owner
    verts = {}
    for x in objs:
        if x.get('entity') in ('VERTEX_2D', 'VERTEX_3D'):
            verts.setdefault(ref(x.get('ownerhandle')), []).append(x)
    attribs = {}
    for x in objs:
        if x.get('entity') == 'ATTRIB' and x.get('ownerhandle'):
            attribs.setdefault(ref(x['ownerhandle']), []).append(x)
    segs, texts, inserts = [], [], []

    def emit_poly(m, pts, li):
        w = [apply(m, *p) for p in pts]
        for a, b in zip(w, w[1:]):
            segs.append((round(a[0], 4), round(a[1], 4), round(b[0], 4), round(b[1], 4), li))

    def walk(bh, m, inherit, depth):
        if depth > 8:
            return
        for eh in bh.get('entities', []):
            e = byh.get(ref(eh))
            if not e or 'entity' not in e:
                continue
            ln = layer_names.get(ref(e.get('layer')), '0')
            if ln == '0' and inherit is not None:
                ln = inherit
            li = L(ln)
            t = e['entity']
            if t == 'LINE':
                emit_poly(m, [e['start'][:2], e['end'][:2]], li)
            elif t == 'LWPOLYLINE':
                p = [tuple(q) for q in e.get('points', [])]
                bl = e.get('bulges') or []
                closed = bool(e.get('flag', 0) & 512) or bool(e.get('flag', 0) & 1)
                if closed and p:
                    p = p + [p[0]]
                out = []
                for i in range(len(p)-1):
                    b = bl[i] if i < len(bl) else 0
                    seg = bulge_pts(p[i], p[i+1], b)
                    out.extend(seg if not out else seg[1:])
                if len(out) > 1:
                    emit_poly(m, out, li)
            elif t in ('POLYLINE_2D', 'POLYLINE_3D'):
                vs = verts.get(e['handle'][-1], [])
                p = [tuple(v['point'][:2]) for v in vs]
                if e.get('flag', 0) & 1 and p:
                    p.append(p[0])
                if len(p) > 1:
                    emit_poly(m, p, li)
            elif t == 'ARC':
                c = e['center']
                emit_poly(m, arc_pts(c[0], c[1], e['radius'], e['start_angle'], e['end_angle']), li)
            elif t == 'CIRCLE':
                c = e['center']
                emit_poly(m, arc_pts(c[0], c[1], e['radius'], 0, 2*math.pi), li)
            elif t == 'ELLIPSE':
                c, ax, ratio = e['center'], e['sm_axis'], e.get('axis_ratio', 1.0)
                a0, a1 = e.get('start_angle', 0), e.get('end_angle', 2*math.pi)
                if a1 <= a0:
                    a1 += 2*math.pi
                bx, by = -ax[1]*ratio, ax[0]*ratio
                n = 36
                pts = [(c[0] + ax[0]*math.cos(a0+(a1-a0)*i/n) + bx*math.sin(a0+(a1-a0)*i/n),
                        c[1] + ax[1]*math.cos(a0+(a1-a0)*i/n) + by*math.sin(a0+(a1-a0)*i/n)) for i in range(n+1)]
                emit_poly(m, pts, li)
            elif t == 'SPLINE':
                cp = e.get('ctrl_pts') or e.get('fit_pts') or []
                p = []
                for q in cp:
                    if isinstance(q, dict):
                        q = q.get('xyz') or q.get('point') or [v for v in q.values() if isinstance(v, list)][:1] or None
                        if q and isinstance(q[0], list):
                            q = q[0]
                    if isinstance(q, list) and len(q) >= 2 and not isinstance(q[0], list):
                        p.append((q[0], q[1]))
                if len(p) > 1:
                    emit_poly(m, p, li)
            elif t in ('TEXT', 'MTEXT', 'ATTRIB'):
                s = clean(e.get('text') or e.get('text_value') or '')
                if s:
                    p = e.get('ins_pt', [0, 0])
                    w = apply(m, p[0], p[1])
                    h = e.get('text_height') or e.get('height') or 0
                    texts.append((round(w[0], 3), round(w[1], 3), h*math.hypot(m[0], m[3]), s, li))
            elif t == 'INSERT':
                b = blocks.get(ref(e.get('block_header')))
                if not b:
                    continue
                ip, sc, rot = e['ins_pt'], e.get('scale', [1, 1, 1]), e.get('rotation', 0)
                bp = b.get('base_pt', [0, 0, 0])
                c, s = math.cos(rot), math.sin(rot)
                local = (c*sc[0], -s*sc[1], ip[0], s*sc[0], c*sc[1], ip[1])
                local = mat_mul(local, (1, 0, -bp[0], 0, 1, -bp[1]))
                mm = mat_mul(m, local)
                wp = apply(m, ip[0], ip[1])
                inserts.append((round(wp[0], 3), round(wp[1], 3), round(rot, 4), sc[0], sc[1], b['name'], li))
                for a in attribs.get(e['handle'][-1], []):
                    st = clean(a.get('text_value') or '')
                    if st:
                        w = apply(m, a['ins_pt'][0], a['ins_pt'][1])
                        texts.append((round(w[0], 3), round(w[1], 3), (a.get('height') or 0)*math.hypot(m[0], m[3]), st, li))
                walk(b, mm, ln, depth+1)

    ms = [b for b in blocks.values() if b['name'].lower() == '*model_space'][0]
    walk(ms, (1, 0, 0, 0, 1, 0), None, 0)
    with gzip.open(dst, 'wt') as f:
        json.dump({'layers': layers, 'segs': segs, 'texts': texts, 'inserts': inserts}, f)
    print(dst, 'segs', len(segs), 'texts', len(texts), 'inserts', len(inserts))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

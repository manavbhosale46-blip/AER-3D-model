import gzip, json, sys
from PIL import Image, ImageDraw
def load(p): return json.load(gzip.open(p,'rt'))
def render(g, bbox, out, W=2400, text=False, hi=()):
    x0,y0,x1,y1 = bbox; s = W/(x1-x0); H = int((y1-y0)*s)+1
    im = Image.new('RGB',(W,H),'white'); dr = ImageDraw.Draw(im)
    L = g['layers']
    def col(n):
        n=n.upper()
        if any(k in n for k in hi): return (220,0,0)
        if 'FURN' in n or 'SANIT' in n: return (40,120,200)
        if 'WALL' in n or 'COLUMN' in n: return (0,0,0)
        if 'TREE' in n or 'PLANT' in n or 'LANDSC' in n: return (40,150,60)
        return (150,150,150)
    cols = [col(n) for n in L]
    for a,b,c,d,li in g['segs']:
        if (a<x0 and c<x0) or (a>x1 and c>x1) or (b<y0 and d<y0) or (b>y1 and d>y1): continue
        dr.line([((a-x0)*s,(y1-b)*s),((c-x0)*s,(y1-d)*s)], fill=cols[li])
    if text:
        for x,y,h,t,li in g['texts']:
            if x0<x<x1 and y0<y<y1 and h*s>5: dr.text(((x-x0)*s,(y1-y)*s), t[:40], fill=(200,0,120))
    im.save(out)
if __name__=='__main__':
    g=load(sys.argv[1]); bb=[float(v) for v in sys.argv[2].split(',')]
    render(g, bb, sys.argv[3], int(sys.argv[4]) if len(sys.argv)>4 else 2400, text=len(sys.argv)>5)

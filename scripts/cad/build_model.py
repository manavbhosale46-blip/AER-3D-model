import gzip,json,sys,numpy as np,cv2
geo,plan_index,levels,out=sys.argv[1:5]
g=json.load(gzip.open(geo,'rt'))
P=json.load(open(plan_index)); idx={(p['wing'],p['title']):p for p in P}
lv=json.load(open(levels))
L=[n.upper() for n in g['layers']]; S=np.array([s[:4] for s in g['segs']]); LI=np.array([s[4] for s in g['segs']])
def cat(n):
    if n in('TDS-WALL','TDS-COLUMN','TDS-RCC','TDS-SHAFT','WALL','MS_WALL'): return 'wall'
    if n in('TDS-WINDOW',): return 'glass'
    if n in('TDS-FURNITURE','TDS-SANITARY','TDS-CAR PARKING','TDS-AC'): return 'furn'
    if n in('TDS-PLOT BOUNDARY',): return 'plot'
    if n in('TDS-RAMP','TDS-STAIR'): return 'stair'
    return ''
SC=np.array([cat(n) for n in L])[LI]
SITE={'PIT LEVEL':300000,'GROUND FLOOR':200000,'1ST PODIUM FLOOR':100000,'2ND PODIUM FLOOR':50000,'3RD PODIUM FLOOR (AMENITY)':0}
def shift(p):  # aligns every plan to the 3rd podium plan (column template match: wings -50000 at 1st floor, plans stacked 25000 apart)
    if p['wing']=='site': return SITE[p['title']]
    return -50000-(p['title_pt_mm'][1]+262610)
def take(p,cats):
    x0,y0,x1,y1=p['bbox_mm']
    m=(S[:,0]>x0)&(S[:,0]<x1)&(S[:,1]>y0)&(S[:,1]<y1)&(S[:,2]>x0)&(S[:,2]<x1)&(S[:,3]>y0)&(S[:,3]<y1)
    dy=shift(p); o={}
    for c in cats:
        s=S[m&(SC==c)].copy(); s[:,[1,3]]+=dy; o[c]=s
    return o
w=take(idx[('site','3RD PODIUM FLOOR (AMENITY)')],['wall'])['wall']
ox,oy=float(np.median(w[:,[0,2]])),float(np.median(w[:,[1,3]]))
def tom(s):
    r=np.empty_like(s); r[:,0]=(s[:,0]-ox)/1000; r[:,1]=-(s[:,1]-oy)/1000; r[:,2]=(s[:,2]-ox)/1000; r[:,3]=-(s[:,3]-oy)/1000
    return np.round(r,2).flatten().tolist()
def outline(s):
    if len(s)==0: return []
    res=100; x0,y0=s[:,[0,2]].min()-2000,s[:,[1,3]].min()-2000; x1,y1=s[:,[0,2]].max()+2000,s[:,[1,3]].max()+2000
    im=np.zeros((int((y1-y0)/res)+1,int((x1-x0)/res)+1),np.uint8)
    for a,b,c,d in s: cv2.line(im,(int((a-x0)/res),int((b-y0)/res)),(int((c-x0)/res),int((d-y0)/res)),255,3)
    im=cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((15,15),np.uint8))
    cs,_=cv2.findContours(im,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    c=max(cs,key=cv2.contourArea); c=cv2.approxPolyDP(c,2,True)[:,0,:]
    return [[round((x*res+x0-ox)/1000,2),round(-(y*res+y0-oy)/1000,2)] for x,y in c]
furnish={('A','12TH TO 17TH FLOOR'),('B','12TH TO 17TH FLOOR'),('B','18TH FLOOR'),('site','GROUND FLOOR'),('site','1ST PODIUM FLOOR'),('site','2ND PODIUM FLOOR')}
plans={}
for p in P:
    k=(p['wing'],p['title']); t=take(p,['wall','glass','stair','plot']+(['furn'] if k in furnish else []))
    e={c:tom(v) for c,v in t.items() if len(v)}; e['slab']=outline(t['wall']); plans[p['wing']+':'+p['title']]=e
model={'levels':lv['levels'],'plan_for_level':lv['plan_for_level'],'refuge':lv['refuge'],'plans':plans,'project':lv['project']}
s=json.dumps(model,separators=(',',':')); open(out,'w').write(s); print(len(s)/1e6,'MB')
for k,v in plans.items(): print(k,{c:(len(x)//4 if c!='slab' else len(x)) for c,x in v.items()})

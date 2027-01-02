import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
import numpy as np, pickle, random
from PIL import Image, ImageDraw
from shapely.geometry import Polygon,LineString,Point,box as Box
from shapely.strtree import STRtree
from shapely.ops import unary_union
from scipy import ndimage as nd
N,W,P,R=load()
X0,Z0,X1,Z1=-1120,-420,220,520
px=lambda a,b:(a*.67-1120,b*.67-420)
rails=[[xz(*N[n]) for n in ns if n in N] for t,ns in W.values() if t.get('railway')=='rail']
def rx(z,which=max):
    c=[]
    for l in rails:
        for a,b in zip(l,l[1:]):
            if (a[1]-z)*(b[1]-z)<=0 and a[1]!=b[1]: c.append(a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))
    return sorted(c)
for z in(-200,-100,-25,25,60,100,200,300,400): print(z,[round(x) for x in rx(z)])
# --- case
H=[]
for i,(t,ns) in W.items():
    if 'building' not in t or len(ns)<4 or ns[0]!=ns[-1]: continue
    q=[xz(*N[n]) for n in ns if n in N]
    p=Polygon(q)
    if not p.is_valid: p=p.buffer(0)
    if p.geom_type!='Polygon' or p.area<7: continue
    c=p.centroid
    if not(X0<c.x<X1 and Z0<c.y<Z1): continue
    p=Polygon(p.simplify(.35).exterior.coords)
    try: h=float(t.get('height','0'))
    except: h=0
    if h<1.8: h=2.6 if p.area<60 else 6.5
    H.append(dict(p=p,h=h,t=t,id=i))
print(len(H),'case', sum(len(h['p'].exterior.coords)-1 for h in H),'spigoli')
import collections
print(collections.Counter(h['t']['building'] for h in H))
for h in H:
    if h['t']['building'] not in('residential','yes') or h['t'].get('name'): print({k:v for k,v in h['t'].items() if not k.startswith('ref')}, round(h['p'].area), [round(v) for v in h['p'].centroid.coords[0]], h['h'])
for i,(t,ns) in W.items():
    if t.get('amenity')=='parking' or t.get('leisure') or t.get('landuse') in('grass','recreation_ground') or t.get('barrier') or t.get('bridge') or t.get('tunnel'):
        q=[xz(*N[n]) for n in ns if n in N]; m=np.mean(q,axis=0)
        if X0<m[0]<X1 and Z0<m[1]<Z1: print('AREA',t,[(round(a),round(b)) for a,b in q][:12])
pickle.dump(H,open('H.pkl','wb'))

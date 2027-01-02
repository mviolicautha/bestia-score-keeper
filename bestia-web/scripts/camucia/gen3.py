import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
import numpy as np, pickle, random, collections
from shapely.geometry import Polygon,LineString,Point
from shapely.strtree import STRtree
import dem
random.seed(9); rnd=random.random
N,W,P,R=load(); G=pickle.load(open('G.pkl','rb')); H=G['H']; ROADS=G['ROADS']; cover=G['cover']
ring=Polygon(G['RING']); HP=[h['p'] for h in H]; HT=STRtree(HP)
X0,Z0,X1,Z1=-1120,-420,220,520
def near_h(g,d): return any(HP[int(i)].distance(g)<d for i in HT.query(g.buffer(d)))
car=[r for r in ROADS if r['k'] not in('footway','path','track','steps','cycleway')]
SQ=Polygon([(-617,33),(-563,1),(-532,47),(-583,83)])
# --- tipo e lati di ogni casa
SHOPST={'Viale Regina Elena':1,'Via Lauretana':.75,'Viale Giacomo Matteotti':.6,'Viale Antonio Gramsci':.6,'Via Alberto Sandrelli':.5,'Via Quinto Zampagni':.3}
def outward(p,a,b):
    dx,dz=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dz); n=(dz/L,-dx/L); m=((a[0]+b[0])/2,(a[1]+b[1])/2)
    return n if not p.contains(Point(m[0]+n[0]*.05,m[1]+n[1]*.05)) else (-n[0],-n[1])
def face_road(m,n,far=13):
    best=None
    for r in car:
        q=Point(m); D=r['l'].distance(q)
        if D>far: continue
        s=r['l'].interpolate(r['l'].project(q)); vx,vz=s.x-m[0],s.y-m[1]
        if (vx*n[0]+vz*n[1])/(D or 1)>.6 and (best is None or D<best[0]): best=(D,r)
    if SQ.contains(Point(m[0]+n[0]*6,m[1]+n[1]*6)): return (3,dict(n='Piazza Sergardi',w=6))
    return best
OUT=[]
for h in H:
    p=h['p']; t=h['t']; a=p.area; b=t['building']; c=p.centroid
    kind='g' if (h['h']<4 and a<90) or b in('garage','shed','farm_auxiliary') else 'i' if b=='industrial' or t.get('shop')=='supermarket' else 's' if b=='school' else 'c' if b=='church' else 't' if b=='train_station' and a>200 else 'p' if h['h']>=8.8 or a>420 else 'v'
    if abs(c.x-54)<6 and abs(c.y+94)<6: kind='k'
    if 105<c.x<160 and -42<c.y<8: kind='w'
    q=list(p.exterior.coords)[:-1]
    ar=sum(q[i][0]*q[(i+1)%len(q)][1]-q[(i+1)%len(q)][0]*q[i][1] for i in range(len(q)))
    if ar>0: q=q[::-1]      # come le vuole il disegno: area negativa
    fl=''
    for A,B in zip(q,q[1:]+q[:1]):
        L=math.hypot(B[0]-A[0],B[1]-A[1]); n=outward(p,A,B); m=((A[0]+B[0])/2,(A[1]+B[1])/2); o=Point(m[0]+n[0]*.5,m[1]+n[1]*.5); k='n'
        near=[H[int(i)] for i in HT.query(o) if H[int(i)] is not h and HP[int(i)].contains(o)]
        if near: k='x' if max(x['h'] for x in near)>h['h']-1.2 else 'm'
        elif L<1.6: k='m'
        elif kind in'pv' and h['h']>5.5 and ring.contains(o):
            r=face_road(m,n)
            if r and rnd()<SHOPST.get(r[1]['n'],1 if r[1]['n']=='Piazza Sergardi' else .04): k='b'
        fl+=k
    h['q']=q; h['fl']=fl; h['kind']=kind
# --- di che è fatto il tetto, dalla foto: il satellite guarda di sbieco, e il tetto cade un po' più in là della pianta
from PIL import Image
FOTO=np.asarray(Image.open('foto.png').convert('RGB')).astype(float)
def tetto(h):
    g=h['p'].buffer(-.7) if h['p'].area>30 else h['p']; a,b,c,d=g.bounds; kx,kz=.28*h['h'],-.13*h['h']
    q=[FOTO[min(3759,max(0,int((z+kz-Z0)*4))),min(5359,max(0,int((x+kx-X0)*4)))] for x in np.arange(a,c,.8) for z in np.arange(b,d,.8) if g.contains(Point(x,z))]
    if len(q)<4: return 'v'
    q=np.array(q); l=q.mean(1); r,v,b=np.median(q[l>=np.percentile(l,35)],axis=0)
    if r-b<30: return 'w' if r+v+b>585 else 'n' if r+v+b<315 and h['h']>7 else 'p'     # piano, chiaro o grigio, oppure falde scure
    if r-b<44 and r-v<38: return 'b'
    if r-v>66: return 'r'                                          # tegole nuove, rosse
    if r+v+b<345: return 'b'                                       # coppi scuri
    return 'v' if r-v<40 else 'a'                                  # coppi vecchi, o arancioni
for h in H: h['tetto']=tetto(h)
print(collections.Counter(h['tetto'] for h in H))
# --- negozi: l'insegna sta sulla facciata verso la strada piu' vicina
CAT={}
def cat(t):
    a,s=t.get('amenity'),t.get('shop')
    if a in('bar','cafe'): return 'caffe'
    if a=='ice_cream': return 'gelato'
    if a in('restaurant','fast_food'): return 'pizza'
    if s in('bakery','deli','supermarket','convenience','confectionery'): return 'panino'
    if a=='pharmacy': return 'cura'
    if s in('hardware','tobacco','newsagent'): return 'colpi'
    if a in('bank','post_office','library','driving_school') or s or t.get('tourism')=='hotel' or t.get('office') in('estate_agent','energy_supplier'): return 'negozio'
EX=[('Gioielleria Violi',-586,16,'negozio')]
L=[]
for i,t in P.items():
    k=cat(t)
    if k and t.get('name') and i in N: L.append((t['name'],*xz(*N[i]),k))
for i,(t,ns) in W.items():
    k=cat(t)
    if k and t.get('name'): q=[xz(*N[n]) for n in ns if n in N]; L.append((t['name'],*np.mean(q[:-1],axis=0),k))
L+=EX
SH=[]; seen=set(); used=[]
for nm,x,z,k in L:
    key=re.sub(r'\W','',nm.lower())
    pt=Point(x,z)
    if key in seen or not ring.contains(pt): continue
    best=None
    for h in H:
        if h['kind'] not in'pvi' and h['kind']!='t' or h['h']<3.2 or HP[H.index(h)].distance(pt)>14: continue
        q=h['q']
        for e,(A,B) in enumerate(zip(q,q[1:]+q[:1])):
            l=math.hypot(B[0]-A[0],B[1]-A[1])
            if h['fl'][e] in'x' or l<3: continue
            n=outward(h['p'],A,B); ux,uz=(B[0]-A[0])/l,(B[1]-A[1])/l; s=(x-A[0])*ux+(z-A[1])*uz; wd=min(6,l-.6); s=max(wd/2+.2,min(l-wd/2-.2,s)); m=(A[0]+ux*s,A[1]+uz*s); D=math.hypot(m[0]-x,m[1]-z)
            r=face_road(m,n,26); cost=D+(0 if r else 14)+(r[0]*.25 if r else 0)+sum(9 for u in used if math.hypot(u[0]-m[0],u[1]-m[1])<5)
            if best is None or cost<best[0]: best=(cost,m,n,wd,h,e)
    if not best or best[0]>34: print('no',nm); continue
    _,m,n,wd,h,e=best; seen.add(key); used.append(m); f=list(h['fl']); f[e]='b' if h['h']>4.4 and h['kind'] in 'pv' else f[e]; h['fl']=''.join(f)
    SH.append((nm,k,m[0],m[1],math.atan2(n[0],n[1]),wd,h['h']))
print(len(SH),'negozi')
for s in SH:
    if re.search('Violi|Menchetti|Stazione|Coop|Conad|Extra',s[0]): print(s)
# --- roba
solid=STRtree(G['CG']+G['HG']); SG=G['CG']+G['HG']; TR=[(t[0],t[1]) for t in G['T']]+[(l[0],l[1]) for l in G['LAMP']]; TT=STRtree([Point(t) for t in TR])
PADS=[]
def ok(x,z,sep=5):
    g=Point(x,z); return ring.buffer(-1.5).contains(g) and not near_h(g,1) and not any(SG[int(i)].distance(g)<.9 for i in solid.query(g.buffer(1))) and not len([1 for i in TT.query(g.buffer(.95))]) and all((x-a)**2+(z-b)**2>sep*sep for _,a,b in PADS)
def spot(w,x,z,R=14,sep=5):
    for k in range(900):
        r=R*(k/900)**.5*1.0; a=k*2.4; X,Z=x+math.cos(a)*r,z+math.sin(a)*r
        if ok(X,Z,sep): PADS.append((w,X,Z)); return True
    print('niente posto',w,round(x),round(z)); return False
CEN=(-556,24)
hand=[('bombarda',-573,41),('mitra',-592,36),('doppietta',-556,30),('mitra',-944,0),('doppietta',-938,38),('bombarda',-900,140),('giubbotto',-930,-30),('bombarda',-370,202),('giubbotto',-500,-60),('mitra',-420,-180),('bombarda',-330,-160),('giubbotto',-625,212),('mitra',-385,262),('bombarda',-552,290),('doppietta',-234,441),('giubbotto',-150,470),('mitra',-690,-360),('giubbotto',-505,100),('bombarda',-470,120),('mitra',-20,120),('doppietta',100,-125)]
for w,x,z in hand: spot(w,x,z,26)
for nm,k,x,z,a,wd,hh in SH:
    w={'negozio':None,'cura':'giubbotto'}.get(k,k)
    if w: spot(w,x+math.sin(a)*2.6,z+math.cos(a)*2.6,9,3.2)
# lungo le strade, un'arma o da mangiare ogni tanto
cyc=['mitra','panino','doppietta','colpi','pizza','mitra','gelato','doppietta','caffe','colpi','giubbotto','panino','bombarda']; n=0
for r in sorted(car,key=lambda r:(r['n'],int(r['id']))):
    s=22
    while s<r['l'].length:
        p=r['l'].interpolate(s)
        if all((p.x-a)**2+(p.y-b)**2>46**2 for _,a,b in PADS) and ring.buffer(-4).contains(p) and not(-70<p.x<70 and -52<p.y<62): 
            if spot(cyc[n%len(cyc)],p.x,p.y,9): n+=1
        s+=12
print(len(PADS),'cose',collections.Counter(p[0] for p in PADS))
# --- entrate in campo: ovunque lungo le vie
SP=[]
def sp(x,z,R=12):
    for k in range(600):
        r=R*(k/600)**.5; a=k*2.4; X,Z=x+math.cos(a)*r,z+math.sin(a)*r
        if ok(X,Z,1.2) and all((X-a)**2+(Z-b)**2>14**2 for a,b in SP): SP.append((X,Z)); return
sp(-577,46)
for r in car:
    s=10
    while s<r['l'].length:
        p=r['l'].interpolate(s)
        if ring.buffer(-4).contains(p) and not(-70<p.x<70 and -52<p.y<62) and all((p.x-a)**2+(p.y-b)**2>34**2 for a,b in SP): sp(p.x,p.y,7)
        s+=10
print(len(SP),'entrate')
# --- quote, una ogni 16 metri, zero al centro di piazza Chateau-Chinon
e0=dem.el(0,0); SX,SZ,ST=-1184,-480,16; nx,nz=95,70
Q=np.array([[dem.el(SX+ST*i,SZ+ST*j)-e0 for i in range(nx)] for j in range(nz)]); Q=np.clip(np.round(Q*10),-400,1295).astype(int)
# --- si scrive
B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
dm=lambda v:str(int(round(v*10)))
def line(pts):
    o=[];px=pz=0
    for x,z in pts: a,b=int(round(x*10)),int(round(z*10)); o.append(f'{a-px},{b-pz}'); px,pz=a,b
    return ' '.join(o)
# suolo: tipo e quante caselle di fila
fl=cover.flatten(); runs=[]; i=0
while i<len(fl):
    j=i
    while j<len(fl) and fl[j]==fl[i] and j-i<1023: j+=1
    runs.append((int(fl[i]),j-i)); i=j
ss=''.join((B64[k*16+n] if n<15 else B64[k*16+15]+B64[n>>6]+B64[n&63]) for k,n in runs)
HH='\n'.join(f"{h['kind']}{dm(h['h'])}|{h['fl']}|{line(h['q'])}|{h['tetto']}" for h in H)
RR='\n'.join(f"{r['k']}|{r['w']}|{r['n']}|{line(r['l'].coords)}" for r in ROADS)
tr=' '.join(f"{t[3]}{dm(t[0])},{dm(t[1])},{dm(t[2])}" for t in G['T'])
mil=lambda a:str(int(round(math.atan2(math.sin(a),math.cos(a))*100)))
cr=' '.join(f"{dm(x)},{dm(z)},{mil(t)},{k}" for x,z,t,k in G['CARS'])
hd=' '.join(f"{dm(x)},{dm(z)},{mil(t)},{k}" for x,z,t,k in G['HED'])
lp=' '.join(f"{dm(x)},{dm(z)},{mil(t)}" for x,z,t in G['LAMP'])
sh='\n'.join(f"{n.replace('|',' ')}|{k}|{dm(x)},{dm(z)},{mil(a)},{dm(w)},{dm(hh)}" for n,k,x,z,a,w,hh in SH)
pd=' '.join(f"{w}:{dm(x)},{dm(z)}" for w,x,z in PADS)
spn=' '.join(f"{dm(x)},{dm(z)}" for x,z in SP)
RL=[[xz(*N[n]) for n in ns if n in N] for i,(t,ns) in W.items() if t.get('railway')=='rail']
def clip(l): 
    g=LineString(l).intersection(Polygon([(-1400,-600),(-500,-600),(-500,700),(-1400,700)])); return list(g.coords) if g.geom_type=='LineString' and not g.is_empty else None
rl='\n'.join(line(c) for c in map(clip,RL) if c)
js=lambda s:'`'+s.replace('\\','\\\\').replace('`','\\`').replace('${','\\${')+'`'
out=f'''/**
 * Camucia intera, in numeri: lo scrive scripts/camucia (non si tocca a mano). Case con le altezze, strade, binari e negozi da
 * OpenStreetMap (© OpenStreetMap contributors, ODbL); quote da TINITALY 1.1 (INGV, CC BY 4.0) via Mapterhorn. Prati, cortili e
 * alberi stanno dove li mostra la foto dall'alto; macchine, siepi e lampioni sono messi lungo le strade.
 * Decimetri dal centro di piazza Château-Chinon, x verso est e z verso sud; le linee sono a passi dal punto prima.
 */
/** Il giro del paese, in metri. */
export const AROUND: readonly (readonly [number, number])[] = {json_ring};
/** Una per riga: tipo e altezza | lati (x nascosto, m cieco, n con finestre, b con la bottega) | pianta | tetto visto dall'alto (a arancione, r rosso, v vecchio, b bruno, p piano grigio, w piano chiaro, n falde grigio scuro). */
export const HOUSES = {js(HH)};
/** tipo | larghezza | nome | linea. */
export const ROADS = {js(RR)};
export const RAILS = {js(rl)};
/** Dall'alto, una casella ogni due metri e mezzo: 0 lastricato, 1 prato, 2 sotto gli alberi, 3 terra. A strisce: tipo e quante di fila. */
export const COVER = {{ x: {X0}, z: {Z0}, step: 2.5, wide: {cover.shape[1]}, high: {cover.shape[0]}, rows: "{ss}" }} as const;
/** p pino, c cipresso, s scuro, f foglie; posto e altezza. */
export const TREES = "{tr}";
/** Posto, verso (centesimi di radiante) e modello. */
export const CARS = "{cr}";
/** Pezzi da quattro metri: 1 siepe, 0 muretto. */
export const HEDGES = "{hd}";
export const LAMPS = "{lp}";
/** nome | cosa ci si trova | posto sulla facciata, verso, larghezza, altezza della casa. */
export const SHOPS = {js(sh)};
/** Quello che si raccoglie. */
export const GOODS = "{pd}";
export const DOORS = "{spn}";
/** Quote in decimetri, zero al centro di piazza Château-Chinon. */
export const HEIGHTS = {{ x: {SX}, z: {SZ}, step: {ST}, wide: {nx}, rows: "{' '.join(str(v) for v in Q.flatten())}" }} as const;
'''.replace('{json_ring}','') if False else None
json_ring='['+', '.join(f'[{a}, {b}]' for a,b in G['RING'])+']'
src=open(__file__).read(); tpl=src[src.index("out=f'''")+8:src.index("'''.replace(")]
out=eval("f'''"+tpl+"'''")
p=ROOT+'/src/sparatutto/mappe/camucia-dati.ts'; open(p,'w').write(out); print(os.path.getsize(p)//1024,'KB')
import gzip; print(len(gzip.compress(out.encode()))//1024,'KB gz')

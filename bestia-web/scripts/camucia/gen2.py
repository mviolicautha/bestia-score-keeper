import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
import numpy as np, pickle, random, collections
from PIL import Image, ImageDraw
from shapely.geometry import Polygon,LineString,Point,MultiPoint
from shapely.strtree import STRtree
from shapely.affinity import translate
from scipy import ndimage as nd
import dem
random.seed(4); rnd=random.random
N,W,P,R=load()
X0,Z0,X1,Z1=-1120,-420,220,520
H=pickle.load(open('H.pkl','rb'))
RING=[(-764,400),(-668,432),(-500,462),(-395,490),(-215,500),(-168,492),(-85,466),(-105,430),(-122,392),(-75,337),(-55,290),(-33,230),(-4,170),(55,79),(73,9),(96,-95),(118,-106),(124,-124),(112,-142),(90,-144),(-18,-142),(-10,-165),(22,-239),(-18,-308),(-75,-338),(-155,-384),(-229,-390),(-350,-364),(-410,-366),(-470,-402),(-671,-412),(-697,-393),(-731,-326),(-791,-259),(-829,-222),(-932,-262),(-975,-200),(-1041,-112),(-999.5,-33),(-993.5,-25),(-966.5,25),(-930,95),(-872,200),(-818,300)]
ring=Polygon(RING); assert ring.is_valid
YARD=Polygon([(-62,-19),(-54,-46),(-50.5,-50.5),(-7,-40.5),(-4,-62),(78,-62),(74,-38),(67.5,-13),(60,18),(57.5,27.5),(55,36),(51.5,46),(47.5,54),(41,59.5),(33,61),(24,59.3),(12,55.5),(0,50),(-10,45),(-25,37.5),(-40,31),(-50,26),(-59,19.5),(-65,11),(-67,3),(-66,-5),(-64.5,-13)])
SCH=[Polygon([(7.6,-49.2),(24.5,-44.1),(29.4,-60.4),(12.5,-65.5)]),Polygon([(28.8,-43),(45.7,-38),(50.6,-54.3),(33.7,-59.3)]),Polygon([(50,-36.8),(66.9,-31.8),(71.8,-48),(54.9,-53.1)])]
# case: via quelle fuori vista e la scuola nuova (ha il suo modello)
H=[h for h in H if h['p'].distance(ring)<170 and h['t'].get('layer')!='-1' and not any(h['p'].intersection(s).area>10 for s in SCH)]
SHOW=['Viale Regina Elena','Via Lauretana','Viale Giacomo Matteotti','Viale Antonio Gramsci','Via Alberto Sandrelli','Piazza Sergardi','Via Quinto Zampagni']
ROADS=[]
WIDE=dict(primary=8.6,secondary=8,tertiary=7.4,residential=5.8,unclassified=5.6,living_street=5,service=4.2,footway=1.8,path=1.6,pedestrian=4,track=3,steps=1.6,cycleway=2)
for i,(t,ns) in W.items():
    k=t.get('highway')
    if k not in WIDE or t.get('tunnel'): continue
    q=[xz(*N[n]) for n in ns if n in N]
    if len(q)<2: continue
    l=LineString(q)
    if l.distance(ring)>160: continue
    l=l.simplify(.3); w=WIDE[k]
    nm=t.get('name',''); 
    if nm in('Viale Regina Elena',): w=8
    if nm=='Via dei Mori': w=8
    if nm=='Via Mohandas Karamchand Gandhi': w=8.5
    if t.get('oneway')=='yes' and k=='primary': w=5.2
    ROADS.append(dict(l=l,k=k,w=w,n=nm,id=i,t=t))
print(len(H),'case',len(ROADS),'strade')
car=[r for r in ROADS if r['k'] in('primary','secondary','tertiary','residential','unclassified','living_street','service')]
RT=STRtree([r['l'] for r in car])
HP=[h['p'] for h in H]; HT=STRtree(HP)
def near_h(g,d): return [int(i) for i in HT.query(g.buffer(d)) if HP[int(i)].distance(g)<d]
def near_r(g,d,skip=None): return [int(i) for i in RT.query(g.buffer(d+6)) if car[int(i)] is not skip and car[int(i)]['l'].distance(g)<d+car[int(i)]['w']/2]
# --- suolo dalla foto
M=np.asarray(Image.open('foto.png').convert('RGB')).astype(float); S=4
Hh,Ww=M.shape[:2]
sm=nd.uniform_filter(M,(5,5,1)); r,g,b=sm[...,0],sm[...,1],sm[...,2]; lum=sm.mean(2)
ex=2*g-r-b
var=nd.generic_filter if False else None
m1=nd.uniform_filter(M.mean(2),9); v1=np.sqrt(np.maximum(0,nd.uniform_filter(M.mean(2)**2,9)-m1**2))
green=(ex>6)&(g>r-2)
mask=Image.new('L',(Ww,Hh)); d=ImageDraw.Draw(mask)
f=lambda p:((p[0]-X0)*S,(p[1]-Z0)*S)
for p in HP: d.polygon([f(q) for q in p.exterior.coords],fill=255)
bm=np.asarray(mask)>0
rm=Image.new('L',(Ww,Hh)); d=ImageDraw.Draw(rm)
for q in car: d.line([f(a) for a in q['l'].coords],fill=255,width=int(q['w']*S),joint='curve')
rmm=np.asarray(rm)>0
# Le ombre dei palazzi sono scure e verdastre come gli alberi. Il sole della foto è a sud-est (azimut 146, alto 49 gradi: è dove le ombre previste
# dalle altezze combaciano meglio con quelle vere): lì vale da verde solo quello che ha anche poco blu, perché l'ombra sull'asfalto è azzurra.
SUN=(-.5,-.72); im=Image.new('L',(Ww,Hh)); d=ImageDraw.Draw(im)
for h in H:
    n=max(2,int(h['h']))
    for k in range(n+1): d.polygon([f((x+SUN[0]*h['h']*k/n,z+SUN[1]*h['h']*k/n)) for x,z in h['p'].exterior.coords],fill=255)
shade=nd.binary_dilation(np.asarray(im)>0,iterations=5)&~bm; green&=~shade|(g-b>np.maximum(5,.22*lum))
tree=green&(lum<84)&(nd.uniform_filter(v1,21)>10.5)&~bm
tree=nd.binary_opening(tree,iterations=3)
soil=(r>g+4)&(r-b>28)&(lum>90)&(lum<190)&~bm&~rmm&(v1<16)
grass=green&~tree&~bm
cl=np.zeros((Hh,Ww),np.uint8); cl[soil]=3; cl[grass]=1; cl[tree]=2
# Il suolo in ombra è come quello al sole lì accanto.
j,i=nd.distance_transform_edt((shade&(cl==0))|bm,return_distances=False,return_indices=True); near=cl[j,i]; near[near==2]=1; q=shade&(cl==0); cl[q]=near[q]
C=10 # 2.5 m
h2,w2=Hh//C,Ww//C
cnt=[ (cl[:h2*C,:w2*C]==k).reshape(h2,C,w2,C).mean((1,3)) for k in range(4)]
bf=bm[:h2*C,:w2*C].reshape(h2,C,w2,C).mean((1,3))
cnt[0]=np.maximum(0,cnt[0]-bf*.9)
st=np.stack([nd.gaussian_filter(c,.7) for c in cnt]); cover=st.argmax(0).astype(np.uint8)
cover=nd.median_filter(cover,3)
# --- alberi
dist=nd.distance_transform_edt(tree)/S
T=[]; taken=[]
cells=collections.defaultdict(list)
def free(x,z,r):
    for i in range(int((x-9)//9),int((x+9)//9)+1):
        for j in range(int((z-9)//9),int((z+9)//9)+1):
            for a,c,q in cells[i,j]:
                if (a-x)**2+(c-z)**2<(max(3.6,(r+q)*.95))**2: return False
    return True
ys,xs=np.nonzero(dist>1.35); o=np.argsort(-(dist[ys,xs]+np.random.default_rng(3).random(len(xs))*1.2))
vis=ring.buffer(75)
from shapely.prepared import prep
pv=prep(vis); SQ=Polygon([(-617,33),(-563,1),(-532,47),(-583,83)]); yb=YARD.buffer(2).union(SQ)
for k in o[::3]:
    y,x=ys[k],xs[k]; q=min(5.2,dist[y,x]+.3); X,Z=x/S+X0,y/S+Z0
    if not free(X,Z,q): continue
    pt=Point(X,Z)
    if not pv.contains(pt) or yb.contains(pt): continue
    if near_h(pt,1.3) or near_r(pt,.7): continue
    dark=lum[y,x]; kind='p' if q>3.9 and rnd()<.45 else 'c' if q<2.1 and rnd()<.1 else 's' if dark<40 or rnd()<.38 else 'f'
    ht={'p':8.5+q*.9,'c':7+rnd()*4,'s':4+q*1.7,'f':3.6+q*1.6}[kind]*(0.9+rnd()*.2)
    T.append((X,Z,ht,kind)); cells[int(X//9),int(Z//9)].append((X,Z,q))
print(len(T),'alberi',collections.Counter(t[3] for t in T), sum(ring.contains(Point(t[0],t[1])) for t in T),'dentro')
TT=STRtree([Point(t[0],t[1]) for t in T])
near_t=lambda g,d:len(TT.query(g.buffer(d)))>0
def rect(x,z,w,dd,turn): 
    c,s=math.cos(turn),math.sin(turn); return Polygon([(x+a*c+b*s,z-a*s+b*c) for a,b in((-w/2,-dd/2),(w/2,-dd/2),(w/2,dd/2),(-w/2,dd/2))])
# --- macchine
CARS=[]; CG=[]; 
def grid_free(g): return all(g.distance(q)>.35 for q in CG if abs(q.centroid.x-g.centroid.x)<7 and abs(q.centroid.y-g.centroid.y)<7)
SER=(-573,41)
def put(x,z,turn,lot=False,skip=None,van=.04):
    g=rect(x,z,1.9,4.7,turn); p=Point(x,z)
    if not ring.buffer(-3).contains(g) or yb.intersects(g): return
    if near_h(g,.8) or near_t(g,.3) or not grid_free(g): return
    if near_r(g,-.9 if not lot else -.2,skip): return
    look=100 if rnd()<van else int(rnd()*48)
    CARS.append((x,z,turn+(rnd()-.5)*.05,look)); CG.append(g)
def along(r,side,prob,off,pitch=6.1,slant=None):
    l=r['l']; s=5
    while s<l.length-5:
        a,b=l.interpolate(s-.6),l.interpolate(s+.6); tx,tz=(b.x-a.x)/1.2,(b.y-a.y)/1.2; nx,nz=-tz*side,tx*side
        if rnd()<prob:
            p=l.interpolate(s); turn=math.atan2(tx,tz)+(math.pi if side>0 else 0)+(slant or 0)
            put(p.x+nx*off,p.y+nz*off,turn,skip=r)
        s+=pitch
def lot(x,z,turn,n,prob=.8,pitch=2.6,face=0):
    # fila a pettine: avanza di traverso al muso
    for i in range(n):
        if rnd()<prob: put(x+math.cos(turn)*pitch*i,z-math.sin(turn)*pitch*i,turn+(math.pi if rnd()<.3 else 0)+face,lot=True)
# stazione, lungo il binario tronco e il piazzale
def row(a,b,prob=.85,flip=0,pitch=2.65):
    L=math.hypot(b[0]-a[0],b[1]-a[1]); tx,tz=(b[0]-a[0])/L,(b[1]-a[1])/L; turn=math.atan2(-tz,tx)+flip
    for i in range(int(L/pitch)+1):
        if rnd()<prob: put(a[0]+tx*pitch*i,a[1]+tz*pitch*i,turn+(math.pi if rnd()<.3 else 0),lot=True)
row((-992,-72),(-953,-12)); row((-973,-62),(-953,-30),.8)
row((-952,-16),(-932,-22),.7); row((-951,-7),(-931,-13),.6)
row((-905,118),(-880,116),.7); row((-905,130),(-890,152),.7)
for i,(t,ns) in W.items():
    if t.get('amenity')=='parking':
        q=Polygon([xz(*N[n]) for n in ns if n in N])
        if not ring.contains(q.centroid): continue
        mr=list(q.minimum_rotated_rectangle.exterior.coords); e=sorted([(math.hypot(b[0]-a[0],b[1]-a[1]),a,b) for a,b in zip(mr,mr[1:])],key=lambda k:-k[0])[:2]
        c=q.centroid; short=min(math.hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(mr,mr[1:]))
        for L,a,b in (e if short>14 else e[:1]):
            m=((a[0]+b[0])/2,(a[1]+b[1])/2); D=math.hypot(c.x-m[0],c.y-m[1]); ux,uz=(c.x-m[0])/D,(c.y-m[1])/D
            row((a[0]+ux*2.8,a[1]+uz*2.8),(b[0]+ux*2.8,b[1]+uz*2.8),.62)
for r in car:
    if r['k']=='service' or r['l'].length<16: continue
    m=r['l'].interpolate(.5,normalized=True); dc=math.hypot(m.x-SER[0],m.y-SER[1]); pr=.62 if dc<220 else .4 if dc<420 else .26
    if r['k']=='primary': pr*=.75 
    if r['t'].get('junction') or r['n']=='Via dei Mori': continue
    for side in(1,-1):
        if r['n']=='Viale Regina Elena': along(r,side,.72,r['w']/2+.35)
        elif r['k']=='primary': along(r,side,pr,r['w']/2+1.15)
        elif r['w']>7: along(r,side,pr*.8,r['w']/2+.5)
        elif side==(1 if int(r['id'])%2 else -1): along(r,side,pr,r['w']/2+.05)
        else: along(r,side,pr*.25,r['w']/2+1.1)
print(len(CARS),'macchine')
CT=STRtree(CG)
near_c=lambda g,d:any(CG[int(i)].distance(g)<d for i in CT.query(g.buffer(d)))
# --- siepi e muretti dei giardini, lampioni
def cov(x,z):
    i,j=int((x-X0)/2.5),int((z-Z0)/2.5); return cover[j,i] if 0<=i<w2 and 0<=j<h2 else 1
HED=[]; HG=[]; LAMP=[]; LG=[]
for r in car:
    if r['k']=='service' or r['l'].length<12: continue
    l=r['l']
    for side in(1,-1):
        s=3.2; style=0
        while s<l.length-3:
            p=l.interpolate(s); a,b=l.interpolate(s-1),l.interpolate(s+1); tx,tz=(b.x-a.x)/2,(b.y-a.y)/2; n=math.hypot(tx,tz) or 1; tx/=n; tz/=n; nx,nz=-tz*side,tx*side; off=r['w']/2+1.75
            style=(int((p.x+nx*9)//23)*7+int((p.y+nz*9)//23)*13)%5
            x,z=p.x+nx*off,p.y+nz*off; turn=math.atan2(-tz,tx)
            if style<4 and rnd()<.8 and cov(x+nx*2.4,z+nz*2.4) in(1,2) and ring.buffer(-1).contains(Point(x,z)):
                g=rect(x,z,4.05,.9,turn)
                if not near_h(g,1.2) and not near_r(g,1,r) and not near_c(g,.9) and not near_t(g,.25) and not yb.intersects(g) and not any(g.distance(q)<1.2 and abs(q.centroid.x-x)+abs(q.centroid.y-z)>1 and q.intersects(g) for q in HG[-60:]):
                    HED.append((x,z,turn,1 if style in(0,3) else 0)); HG.append(g)
            s+=4
    s=9+rnd()*10; side=1 if int(r['id'])%2 else -1
    while s<l.length-2:
        p=l.interpolate(s); a,b=l.interpolate(max(0,s-1)),l.interpolate(min(l.length,s+1)); tx,tz=b.x-a.x,b.y-a.y; n=math.hypot(tx,tz) or 1; nx,nz=-tz/n*side,tx/n*side; off=r['w']/2+.75; x,z=p.x+nx*off,p.y+nz*off; g=Point(x,z)
        if ring.buffer(25).contains(g) and not near_h(g,.5) and not near_r(g,.3,r) and not near_c(g,.35) and not yb.contains(g) and all((x-q[0])**2+(z-q[1])**2>18**2 for q in LAMP) and not any(q.distance(g)<.3 for q in HG if abs(q.centroid.x-x)<4 and abs(q.centroid.y-z)<4):
            LAMP.append((x,z,math.atan2(-nx,-nz)))
            s+=30
        else: s+=4
print(len(HED),'siepi',len(LAMP),'lampioni')
pickle.dump(dict(H=H,ROADS=ROADS,cover=cover,T=T,CARS=CARS,HED=HED,LAMP=LAMP,RING=RING,CG=CG,HG=HG),open('G.pkl','wb'))
# --- figura di prova
K=3; I=Image.new('RGB',(int((X1-X0)*K),int((Z1-Z0)*K)))
col=np.array([[170,165,155],[120,140,80],[80,100,55],[170,150,105]],np.uint8)
I=Image.fromarray(col[cover]).resize(I.size,Image.NEAREST); d=ImageDraw.Draw(I); f=lambda p:((p[0]-X0)*K,(p[1]-Z0)*K)
for r in ROADS: d.line([f(a) for a in r['l'].coords],fill=(110,110,112),width=max(1,int(r['w']*K)),joint='curve')
for h in H: d.polygon([f(q) for q in h['p'].exterior.coords],fill=(205,110,80) if h['h']>5 else (170,140,120),outline=(90,50,40))
for x,z,h,k in T: q=h*.25*K; c=f((x,z)); d.ellipse([c[0]-q,c[1]-q,c[0]+q,c[1]+q],fill=dict(p=(40,110,40),c=(20,70,40),s=(30,80,30),f=(90,150,60))[k])
for g in CG: d.polygon([f(q) for q in g.exterior.coords],fill=(240,240,255))
for (x,z,t,k),g in zip(HED,HG): d.polygon([f(q) for q in g.exterior.coords],fill=(0,60,0) if k else (200,200,120))
for x,z,t in LAMP: c=f((x,z)); d.ellipse([c[0]-3,c[1]-3,c[0]+3,c[1]+3],fill=(255,240,0))
d.polygon([f(q) for q in RING],outline=(255,0,255),width=5); d.polygon([f(q) for q in YARD.exterior.coords],outline=(0,255,255),width=3)
I.save('prova.png'); I.resize((2000,int(2000*I.size[1]/I.size[0])),Image.LANCZOS).save('prova_s.jpg',quality=85)

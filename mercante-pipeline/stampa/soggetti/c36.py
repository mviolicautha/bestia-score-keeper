"""La Papala: un berretto grande come una tettoia, e sotto ci si ripara mezza aia."""
from stampa import *
from arnesi import *
_tf=tf
def tf(P,*a,**k):
    """come tf, ma conserva gli spigoli anche nelle liste (x,y,spigolo)"""
    if isinstance(P,(str,np.ndarray)): return _tf(P,*a,**k)
    B=_tf(np.array([q[:2] for q in P],float),*a,**k); return [(b[0],b[1],len(q)>2 and bool(q[2])) for q,b in zip(P,B)]
def tube(c,ws,cap=(1,1),n=70):
    """arto: contorno attorno a una linea di mezzo, larghezze distribuite lungo il percorso"""
    q=resamp(c,n); u=np.linspace(0,1,n); w=np.interp(u,np.linspace(0,1,len(ws)),ws)
    k=np.ones(9)/9; w=np.convolve(np.pad(w,4,mode='edge'),k,'valid')/2
    t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]
    def arc(i,sg):
        a=np.linspace(0,np.pi,14)[1:-1]; return [q[i]+sg*(m[i]*math.cos(x)*w[i]+t[i]*math.sin(x)*w[i]*cap[0 if i==0 else 1]) for x in a]
    L=q+m*w[:,None]; R=(q-m*w[:,None])[::-1]
    return np.vstack([L]+[arc(-1,1)]+[R]+[arc(0,-1)])
def ell(cx,cy,a,b,rot=0,n=46):
    c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); t=np.linspace(0,2*np.pi,n+1)[:-1]
    x,y=a*np.cos(t),b*np.sin(t); return np.c_[cx+x*c-y*s,cy+x*s+y*c]
def paint(p,paths,w,cols,clip=None,k=1.0):
    """solo colore, sotto le righe incise: strisce e quadri che seguono la stoffa"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
def along(c,ws,fr,n=70):
    q=resamp(c,n); w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]
    return [q+m*(w*f)[:,None] for f in fr]
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def curl(cx,cy,s,a,f=1): return np.array([(cx+f*s*(1-t/8.5)*math.cos(t+a),cy+s*(1-t/8.5)*math.sin(t+a)) for t in np.linspace(0,7,46)])
R4=lambda x0,y0,x1,y1:f"{x0},{y0}! {x1},{y0}! {x1},{y1}! {x0},{y1}!"
def lens(q,w):
    """segno affusolato pieno (lustri)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
SK=dict(inks={'P':(.58,.35),'R':(.18,.36)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.38),'B':(0,.15)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.85)
RD=dict(inks={'R':(.92,.15),'Y':.35},gap=6.5,t0=.32,t1=1.05,duty=.64,cross=.65)
LANA=dict(inks={'W':(.55,-.4),'Y':(.42,.12),'N':(.10,.34)},gap=9,t0=.36,t1=1.08,duty=.66,cross=.68)
BT=dict(inks={'N':(.72,.3),'R':.42,'Y':.35},gap=7,t0=.16,t1=1.0,duty=.72,cross=.5)
DK=dict(inks={'N':1,'B':.75},flat=1.15,gap=6,t0=.0,t1=.75,duty=.92,cross=.4)
WA={'W':1,'B':.10}
def draw(S):
    p=Press(1080,1440,S,seed=36)
    sky(p); rain(p,0); under(p); hen(p,652,1348,.80,True,'w'); boots(p); hen(p,908,1360,.82,False,'r'); wing(p); cap(p); nose(p); visor(p); splash(p); duck(p); rain(p,1)
    return p
def sky(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; g=np.clip(1-yy/1060,0,1)
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    p.shape(full,inks={'B':.12+.62*g**.8,'N':.10+.38*g,'G':.10,'Y':.42*(1-g)**2,'W':.2*(1-g)},flat=0,tone=[(.22+.48*g,1)],gap=9,cross=None,outline=0,halo=0,t0=.16,duty=.62,n=(1,.30,0),wob=.5)
    # il soffitto di nuvole
    cl=dict(inks={'B':(.46,.4),'N':(.36,.4),'W':(.3,-.3)},n=(.2,1,.4),gap=8,t0=.16,t1=1.0,duty=.72,cross=.55,outline=5.5,halo=4)
    p.shape(lobed("-80,-90 540,-120 1160,-90 1150,110 960,180 800,120 640,150 470,130 330,190 160,250 20,230 -90,270",19,4,.75,.4),**cl)
    p.shape(lobed("-80,-90 540,-120 1160,-90 1150,10 960,60 800,16 640,40 470,10 330,70 160,96 20,90 -90,120",15,9,.8,.4),**dict(cl,inks={'B':(.30,.4),'N':(.22,.4),'W':(.5,-.4)}))
    p.shape("-30,1000! 80,960 200,980 420,1010 760,1000 960,970 1110,960! 1110,1180! -30,1180!",inks={'B':(.5,.3),'G':.35,'N':.2},n=(.2,1,.1),flat=.5,gap=8,t0=.25,outline=4.5,cross=.75)
    for x,h,a in ((62,190,-14),(14,150,-16),(1064,120,-12)):
        q=tf([(0,-h,1),(16,-h*.72),(23,-h*.4),(16,-h*.08),(0,0),(-16,-h*.08),(-23,-h*.4),(-15,-h*.72)],x,990,1,a); p.shape(q,inks={'G':(.75,.4),'B':.45},n=(.35,-1,.8),gap=6.5,t0=.1,t1=.9,outline=4,cross=.6,halo=3)
    p.shape("-30,1130! 200,1118 600,1130 1110,1112! 1110,1470! -30,1470!",inks={'N':(.52,.25),'Y':.38,'R':.16},n=(.03,1,.05),gap=10,t0=.24,outline=4.5,flat=.42,tone=[(B('0,1330 1080,1330 1080,1500 0,1500',70),.22)],cross=.85,wob=.9)
    # pozzanghere
    for q in ("20,1392 80,1366 200,1360 330,1372 380,1396 300,1420 160,1428 50,1416","860,1404 940,1384 1060,1388 1110,1410 1040,1432 920,1432"):
        p.shape(q,inks={'B':(.30,.1),'W':.45},flat=.2,n=(0,1,0),gap=8,cross=None,outline=5,halo=3)
    for x,y,a in ((92,1396,26),(92,1396,46),(980,1408,24),(980,1408,44)): e=ell(x,y,a,a*.24); p.ink([np.vstack([e,e[:2]])],3,(0,0))
def rain(p,front):
    r=rng(36+front); C=closed("20,960 40,560 190,330 420,240 600,226 800,240 990,360 1075,600 1070,960"); m=gblur(p.lowmask([C]),8/LR)
    for i in range(5 if front else 120):
        x,y=(r.uniform(20,1060),r.uniform(-20,1010)) if not front else ((82,1030),(64,1190),(96,1272),(1062,1210),(1070,1020))[i]; L=r.uniform(46,104)
        if not front and m[int(np.clip(y/LR,0,p.lh-1)),int(np.clip(x/LR,0,p.lw-1))]>.2: continue
        p.shape(tf(lens([(0,0),(-L*.13,L*.5),(-L*.26,L)],8.5),x,y),inks=WA,lines=False,outline=(1.4 if p.simple else 2.4),halo=2)
def under(p):
    """il buio sotto la papala"""
    p.shape("400,960 1010,900 1010,1120 980,1290 900,1330 560,1334 470,1300 410,1180",outline=0,halo=6,**DK)
    p.shape("330,1348 520,1330 800,1330 1000,1340 1040,1360 860,1384 520,1386 370,1372",inks={'N':.9,'B':.5},flat=.95,gap=8,n=(.05,1,0),cross=.45,outline=0,halo=0,t0=.1)
    # il gatto: solo gli occhi
    for x in (682,724): p.shape(ell(x,1070,16,18),inks={'Y':.9,'G':.25},lines=False,outline=0,halo=0); p.fillK(ell(x-5,1073,5,13))
def boots(p):
    for x,y,k,f in ((806,1296,1.12,1),(496,1306,1.22,0)):
        T=lambda s:tf(s,x,y,k)
        p.shape(T("-44,-300! 40,-300! 50,-90 46,-30! -42,-26! -50,-100"),n=(.1,1,.35),outline=6,halo=4,inks={'B':(.55,.2),'N':(.15,.3)},gap=7,t0=.22,t1=.95,duty=.76,cross=.45,tone=[(p.blob([closed(T('-90,-340 90,-340 90,-130 -90,-130'))],40),.75)])
        p.shape(T("-50,-46! 0,-34 50,-50! 54,-22! 0,-6 -52,-18!"),n=(.1,1,.4),outline=5.5,halo=2,inks={'B':(.45,.2),'W':.3,'N':.1},gap=7,t0=.3,cross=None)
        p.shape(T("40,-34! 6,-24 -36,-32! -46,-6 -80,2 -122,8 -146,30 -140,54! 48,58! 52,10"),n=(.2,1,.4),outline=6,halo=4,**BT)
        p.shape(T("-146,50! 50,54! 50,74! 14,74! 10,67! -22,68! -142,70!"),inks={'N':1,'B':.4},flat=.95,gap=5,outline=4.5,halo=0)
        p.ink([T("-44,0 -34,14 -38,34"),T("-132,22 -110,12 -86,18")],4.2,(.2,.4)); p.ink([T("-54,-10 -34,-16 -16,-10"),T("-72,2 -48,-2 -26,6"),T("-88,10 -68,8 -48,18")],5.5,(.1,.1))
HENS={'w':dict(inks={'W':(1,-.4),'N':(0,.38),'B':(0,.16)}),'r':dict(inks={'R':(.52,.25),'Y':.5,'N':(.12,.35)})}
def hen(p,x0,y0,k,flip,c):
    """gallina: zampe a terra nell'origine; di suo guarda a destra"""
    T=lambda s:tf(s,x0,y0,k,0,flip,(0,0)) if isinstance(s,str) else tf(s,x0,y0,k,0,flip)
    H=dict(gap=6.5,t0=.30 if c=='r' else .42,t1=1.08,duty=.66,cross=.8,outline=5.2,halo=4,**HENS[c]); Y_={'Y':.9,'R':.2}
    for x in (-18,20): p.strand([T(f"{x},-64 {x+2},-32 {x},-2")],8,3,(0,0),inks=Y_); p.strand([T(f"{x-6},-2 {x+14},-4 {x+34},4"),T(f"{x},-4 {x-16},0 {x-24},6")],7,3,(0,.3),inks=Y_)
    for q in ("-92,-150! -140,-190 -156,-250! -122,-236 -112,-210! -122,-256 -100,-290! -84,-250 -78,-200! -62,-236 -40,-240! -40,-190 -44,-150!",): p.shape(T(q),n=(1,.3,.4),**(dict(H,inks={'N':.62,'R':.5,'Y':.2}) if c=='r' else H))
    p.shape(T("-88,-186 -46,-168 -6,-184 20,-234 24,-284 44,-310 76,-308 90,-278 84,-224 80,-164 70,-104 30,-58 -26,-50 -76,-78 -100,-130"),n=(.3,1,.4),**H)
    p.shape(T("-60,-140 -28,-156 20,-146 40,-120! 20,-114 12,-100! -10,-100 -22,-88! -52,-100"),n=(.3,1,.4),**dict(H,halo=0)); p.ink([T(q) for q in ("-36,-136 -6,-134 20,-124","-40,-120 -16,-116 2,-106")],3.6,(.2,.4))
    p.ink([T(f"{x},{y} {x+8},{y+9} {x+17},{y+1}") for x,y in ((38,-216),(54,-194),(32,-186),(50,-166),(40,-246),(58,-228))],3.6,(.2,.3))
    p.shape(T("42,-300! 28,-324 40,-342 50,-326! 50,-352 66,-358 70,-332! 82,-348 96,-340 86,-306!"),n=(1,.4,.4),**dict(RD,outline=5,halo=3))
    p.shape(T("84,-296! 112,-314 140,-336! 136,-302 106,-280!"),inks=Y_,outline=4.6,halo=2,lines=False); p.shape(T("86,-278! 108,-276 130,-264! 106,-256 84,-262!"),inks=Y_,outline=4.6,halo=2,lines=False)
    p.shape(T("78,-260 94,-256 96,-234 82,-228 72,-242"),inks={'R':.92,'Y':.35},outline=4.4,halo=1,lines=False)
    p.shape(T(ell(62,-290,18,19)),inks={'W':1},flat=0,lines=False,outline=4.6,halo=0); q=T(ell(69,-284 if c=='w' else -297,7,8)); p.fillK(q)
def wing(p):
    """la gallina rossa saggia l'acqua con l'ala"""
    T=lambda s:tf(s,908,1360,.82); H=dict(gap=6,t0=.30,t1=1.05,duty=.66,cross=.8,outline=5.2,halo=4,**HENS['r'])
    p.shape(T("20,-150! 60,-178 110,-176 150,-196! 160,-206 176,-204 172,-188! 188,-196 200,-188 190,-174! 204,-176 210,-164 196,-154! 150,-128 90,-116 36,-122!"),n=(.3,1,.4),**H); p.ink([T("60,-150 100,-150 140,-164"),T("70,-134 110,-134 150,-146")],3.8,(.2,.4))
MER=["600,262 400,264 200,360 76,540 62,730 124,866","600,262 480,316 330,470 262,660 272,820 330,944","600,262 592,380 572,560 556,760 556,990","600,262 712,320 800,480 830,680 822,840 792,986","600,262 800,262 970,380 1052,580 1056,780 1006,934"]
G_=np.array([resamp(q,61) for q in MER])
def pt(k,t):
    """punto della papala: k -1..1 da sinistra a destra, t 0..1 dal bottone all'orlo"""
    u=np.clip((k+1)*2,0,4); i=min(int(u),3); f=u-i; P=[G_[max(i-1,0)],G_[i],G_[i+1],G_[min(i+2,4)]]
    q=.5*((2*P[1])+(-P[0]+P[2])*f+(2*P[0]-5*P[1]+4*P[2]-P[3])*f*f+(-P[0]+3*P[1]-3*P[2]+P[3])*f**3); s=t*60; j=min(int(s),59); return q[j]*(1-s+j)+q[j+1]*(s-j)
mer=lambda k,a=0,b=1,n=40:np.array([pt(k,t) for t in np.linspace(a,b,n)])
par=lambda t,a=-1,b=1,n=60:np.array([pt(k,t) for k in np.linspace(a,b,n)])
def stain(p,P,cols,clip,k=.9):
    """solo colore dentro un poligono (le strisce dei quadri)"""
    bb=p.bbox(P); a,b,c,d=bb; m=p.mask(P,bb)*p.mask(clip,bb)*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
def cap(p):
    B=p.blob
    C=np.vstack([mer(-1)[::-1],mer(1)[1:],par(1)[::-1][1:-1]]); C[:,1]-=6*np.exp(-((C[:,0]-600)/70)**2)*(C[:,1]<330)
    p.shape(C,n=(.12,1,.12),outline=0,halo=6,tone=[(B("200,840 560,960 1000,900 1020,1010 560,1060 150,960",40),.22),(B("960,340 1080,500 1080,950 960,960",60),.10)],**LANA)
    red,gr={'R':.80,'Y':.45},{'G':.80,'B':.45,'Y':.2}
    for k in (-.78,-.28,.24,.74): stain(p,np.vstack([mer(k-.075,.04),mer(k+.075,.04)[::-1]]),red,C,.88)
    for t in (.34,.60,.86): stain(p,np.vstack([par(t-.035),par(t+.035)[::-1]]),red,C,.88)
    for k in (-.78,-.28,.24,.74):   # dove si incrociano, più scuro
        for t in (.34,.60,.86): stain(p,np.vstack([par(t-.035,k-.075,k+.075,8),par(t+.035,k-.075,k+.075,8)[::-1]]),{'R':1,'B':.35,'Y':.3},C,.9)
    paint(p,[mer(k,.05) for k in (-.53,-.02,.49,.93)]+[par(t) for t in (.20,.47,.73,.97)],8,gr,C,.9)
    p.outline(C,7.5)
    # cuciture degli spicchi e pieghe sull'orlo
    p.ink([mer(k,.03,.96) for k in (-.58,.10,.66)],5,(.05,.1))
    p.ink([np.array([pt(k+d*(1-t)*2,t) for t in np.linspace(.86,.99,12)]) for k,d in ((-.40,.1),(-.16,-.1),(.02,.1),(.36,-.1),(.56,.1),(.82,.1))],5,(.6,.05))
    # orlo
    E=par(1,-.35,1,60); p.shape(tube(E,[26,34,34,30]),n=(.5,1,.4),outline=5.5,halo=2,**dict(LANA,inks={'R':(.70,.15),'Y':.42,'N':(.05,.3)}))
    # bottone
    p.shape(ell(600,250,46,24),n=(.1,1,.4),outline=6,halo=4,**dict(RD,inks={'R':(.85,.2),'Y':.4}))
def nose(p):
    B=p.blob
    # occhio che sbircia l'anatroccolo dal buio
    p.shape("402,1000 520,1000 560,1080 540,1170 470,1200 400,1190",outline=0,halo=0,tone=[(1,.45)],**dict(SK,gap=6.5))
    p.shape(ell(470,1080,42,42),inks={'W':1},flat=0,lines=False,outline=5.4,halo=1); p.fillK(ell(450,1096,14,15)); p.white(ell(445,1090,5,5)); p.ink(["432,1112 470,1132 508,1108","444,1130 474,1144 500,1130"],4,(.3,.4))
    # baffi a spazzola che escono di sotto
    M=closed("352,1196! 420,1176 500,1186 560,1226 600,1236! 560,1262 500,1262 440,1256 390,1240 346,1236!"); p.shape(M,n=(.2,1,.4),**dict(SH,outline=5.6,halo=4)); p.ink(comb(["360,1204 430,1192 500,1206 580,1236","356,1226 420,1234 490,1250 560,1254"],9,3),3,(.1,.5),clip=M)
    N=closed("300,1010 288,1060 250,1090 190,1108 140,1140 122,1188 144,1230 196,1246 250,1238 296,1244 346,1248 392,1224 404,1180 396,1130 420,1080 430,1010")
    p.shape(N,n=(.12,1,.24),outline=6.8,halo=5,tone=[(B('200,1215 390,1205 390,1250 200,1250',10),-.30)],tint={'R':B("110,1130 210,1110 240,1180 180,1250 110,1220",22)*.35},**dict(SK,puff=1.15))
    p.ink(["392,1226 356,1200 342,1160 350,1126","290,1066 270,1086 240,1098"],5.5,(.05,.5)); p.fillK(ell(292,1229,27,8,-3)); p.ink(['254,1236 262,1216 290,1208 322,1214'],4.6,(.2,.3)); p.white(lens("150,1172 162,1150 186,1136",13))
    p.ink(["212,1128 222,1134","236,1150 246,1156","180,1200 190,1206","226,1190 236,1196","270,1130 280,1134","200,1164 208,1168"],4,(0,.2))
    p.shape(ell(262,1112,13,11),**dict(SK,outline=4.4,halo=2)); p.ink(["258,1102 250,1084 254,1070","266,1102 270,1088 280,1080"],3.6,(0,.6))
    # la goccia
    p.shape("152,1232! 164,1254 162,1270 151,1276 140,1270 138,1254",inks={'W':.8,'B':(.15,.3)},n=(.2,1,.5),gap=6,t0=.4,cross=None,outline=5,halo=3); p.white(ell(147,1260,3,5))
def visor(p):
    V=closed("104,846! 220,906 380,956 566,1000! 540,1050 420,1074 250,1062 96,1006 20,922! 40,866")
    p.shape(V,n=(.15,1,.45),outline=7.5,halo=6,**dict(LANA,t0=.26,cross=.55))
    for q in ("190,880 140,960 120,1050","330,930 290,1010 290,1090","470,970 450,1040 450,1090"): paint(p,[q],44,{'R':.80,'Y':.45},V,.88)
    paint(p,["36,905 130,962 250,1000 400,1020 560,1030"],34,{'R':.86,'Y':.45,'B':.08},V,.88); paint(p,["80,850 60,930 50,1000","262,900 215,980 200,1070","400,950 372,1030 370,1090"],8,{'G':.8,'B':.45},V,.9); p.outline(V,7.5)
    p.ink(["36,930 130,994 260,1042 410,1056 536,1040"],3.4,(.1,.1)); p.ink(["104,850 220,910 380,960 562,1002"],8,(.05,.05))
def goccia(p,x,y,k,a): p.shape(tf("0,-15! 8,1 6,11 0,14 -6,11 -8,1",x,y,k,a),inks=WA,lines=False,outline=(1.8 if p.simple else 3.4),halo=2)
def splash(p):
    """la pioggia che rimbalza sulla cupola e sgocciola dagli orli"""
    r=rng(5); C=np.vstack([mer(-1,.12,.86,60)[::-1],mer(1,.12,.80,60)]); t=np.gradient(C,axis=0); t/=np.hypot(*t.T)[:,None]
    i=0
    while i<108:
        i+=r.integers(5,12)
        x,y=C[i]; n=np.array((t[i,1],-t[i,0])); a=math.degrees(math.atan2(n[0],-n[1]))
        for d,u,k in ((r.uniform(12,20),-r.uniform(12,20),r.uniform(.45,.7)),(r.uniform(24,48),r.uniform(-9,9),r.uniform(.75,1.2)),(r.uniform(10,20),r.uniform(13,20),r.uniform(.4,.65)))[:r.integers(2,4)]: goccia(p,*(C[i]+n*d+t[i]*u),k,a+u*2.2)
    for x,ys in ((24,(952,1012,1090,1180,1282)),(48,(976,1060)),(1042,(960,1022,1300)),(1004,(974,))):
        for j,y in enumerate(ys): goccia(p,x-j*2,y,1.15+.12*j,4)
    for x,y in ((16,1386),(1024,1402)):
        for a,k in ((-58,.8),(-24,1.1),(20,1.15),(56,.8)): goccia(p,x+math.sin(math.radians(a))*34,y-math.cos(math.radians(a))*30,k,a)
    goccia(p,1052,1130,1.1,4); goccia(p,1036,1172,.62,-50); goccia(p,1064,1172,.62,50)
def duck(p):
    """l'anatroccolo s'è trovato la sua tettoia"""
    T=lambda s:tf(s,240,1392,.80,8); Y_=dict(inks={'Y':(.95,.05),'R':(.02,.22),'W':.1},gap=6,t0=.42,t1=1.1,duty=.6,cross=None,outline=5.4,halo=4)
    O_=dict(inks={'R':(.62,.2),'Y':.85},gap=6,t0=.4,cross=None,outline=4.8,halo=3)
    for x in (-12,22): p.shape(T(f"{x-6},-14! {x+8},-14! {x+8},0 {x+14},10! {x-26},12! {x-8},0"),n=(.1,1,.4),**O_)
    p.shape(T("-34,-70 0,-64 40,-70 82,-96! 84,-60 64,-22 20,-8 -20,-12 -46,-36"),n=(.2,1,.4),**Y_)
    p.shape(T("0,-52! 34,-56 62,-68! 58,-40 34,-26 10,-30"),n=(.3,1,.4),**dict(Y_,halo=0,outline=4.6))
    p.shape(T(ell(-26,-94,37,36)),n=(.2,1,.4),**Y_); p.ink([T("-26,-128 -32,-142 -42,-146"),T("-20,-129 -18,-146 -8,-150")],4.4,(0,.5))
    p.fillK(closed(T("-54,-108! -96,-140! -108,-104! -50,-86!"))); p.shape(T("-50,-112! -72,-134 -100,-152! -106,-138 -82,-112 -54,-98!"),n=(.1,1,.4),**O_); p.shape(T("-54,-96! -84,-102 -112,-114! -114,-98 -86,-82 -48,-82!"),n=(.1,1,.4),**O_)
    p.shape(T(ell(-30,-104,14,15)),inks={'W':1},flat=0,lines=False,outline=4.4,halo=0); p.fillK(T(ell(-35,-110,6,7)))

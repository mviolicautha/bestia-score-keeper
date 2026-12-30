"""Piglià 'n collo: la nonna e il nipotone."""
from stampa import *
from arnesi import *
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
    """solo colore, sotto le righe incise: strisce che seguono la stoffa"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
def along(c,ws,fr,n=70):
    """righe lungo un arto fatto con tube"""
    q=resamp(c,n); w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]
    return [q+m*(w*f)[:,None] for f in fr]
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma (nuvole, polvere)"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
SK=dict(inks={'P':(.60,.35),'R':(.03,.24)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SG=dict(inks={'P':(.44,.36),'R':(.03,.20),'W':(.3,-.3)},gap=6.5,t0=.44,t1=1.18,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.35),'N':(0,.36),'B':(0,.12)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.85)
BL=dict(inks={'B':(.74,.2),'N':(.04,.3)},gap=8,t0=.28,t1=1.05,duty=.68,cross=.62)
PL=dict(inks={'R':(.62,.15),'B':(.62,.25)},gap=8,t0=.26,t1=1.0,duty=.7,cross=.6)
BT=dict(inks={'N':(.72,.3),'R':.42,'Y':.35},gap=7,t0=.16,t1=1.0,duty=.72,cross=.5)
RD={'R':.92,'Y':.35}
def draw(S):
    p=Press(1080,1440,S,seed=35)
    back(p); hen(p); granny_low(p); far_leg(p); granny_top(p); boy(p); arms(p)
    return p
def back(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(1-yy/1050,0,1)
    p.shape(full,inks={'G':.05+.16*g,'B':.05+.42*g**1.1,'Y':.32-.20*g,'W':.35*(1-g)},flat=0,tone=[(.10+.40*g,1)],gap=10,cross=None,outline=0,halo=0,t0=.18,duty=.55,n=(0,1,0),wob=.8)
    cl=dict(inks={'W':(1,-.45),'Y':(0,.25),'N':(0,.25)},n=(.3,1,.35),gap=8,t0=.42,cross=None,outline=5,halo=4)
    for q,n,sd in (("560,150 620,80 740,60 860,100 900,160 780,186 640,184",13,3),("-90,560 -40,500 40,490 96,530 110,580 30,606 -70,600",11,6)): p.shape(lobed(q,n,sd,.85,.3),**cl)
    p.shape("-30,1010! 120,940 300,960 500,1000 760,950 960,900 1110,930! 1110,1200! -30,1200!",inks={'B':(.42,.35),'G':(.25,.2),'Y':.15},n=(.25,1,.1),gap=8,t0=.3,outline=4,flat=.36,cross=.8,tone=[(B('600,960 1100,920 1100,1100 600,1100',50),.25)])
    house(p,56,985)
    for x,y,w,h in ((30,1010,32,140),(1052,962,34,96)): cypress(p,x,y,w,h)
    p.shape("-30,1080! 140,1030 340,1050 600,1086 860,1050 1110,1030! 1110,1240! -30,1240!",inks={'G':(.62,.3),'Y':.45},n=(-.15,1,.1),gap=8,t0=.28,outline=4,flat=.42,cross=.8)
    p.shape("-30,1180! 200,1160 520,1170 800,1160 1110,1176! 1110,1470! -30,1470!",inks={'Y':(.52,.1),'N':(.30,.3),'R':.20},n=(.04,1,.05),gap=10,t0=.28,outline=4.5,flat=.36,tone=[(B('0,1330 1080,1330 1080,1500 0,1500',70),.3)],cross=.95,wob=.8)
    p.shape("330,1352 520,1326 760,1326 960,1344 1010,1366 860,1388 560,1392 380,1380",inks={'R':.45,'Y':.55,'N':.8},flat=.9,gap=8,n=(.05,1,0),cross=.45,outline=0,halo=0,t0=.1)
    # la terra cede sotto le ciabatte
    for q in ("452,1352! 400,1346 352,1366! 296,1356 240,1376! 180,1370 130,1384! 186,1382 246,1390! 300,1370 356,1382! 404,1362 452,1366!","770,1352! 820,1344 866,1364! 924,1352 980,1372! 1030,1364 1070,1376! 1026,1376 976,1386! 922,1366 862,1380! 816,1358 770,1366!",
              "420,1366! 396,1390 404,1410! 380,1430 372,1460! 392,1434 418,1412! 412,1392 440,1370!","800,1364! 820,1392 806,1414! 830,1434 836,1460! 846,1430 822,1412! 838,1390 818,1362!","356,1372! 330,1400 300,1408! 336,1408 368,1380!","868,1374! 900,1400 940,1406! 896,1410 856,1384!"): p.fillK(q)
def hen(p):
    """una gallina rimasta a bocca aperta"""
    H=dict(inks={'R':(.52,.25),'Y':.5,'N':(.12,.35)},gap=6.5,t0=.30,t1=1.05,duty=.66,cross=.7,outline=5,halo=4)
    p.shape("70,1330 160,1316 260,1326 270,1340 160,1350 80,1346",inks={'R':.45,'Y':.55,'N':.8},flat=.9,gap=8,n=(.05,1,0),cross=.45,outline=0,halo=0,t0=.1)
    for x in (140,176): p.strand([f"{x},1270 {x+2},1300 {x},1330"],8,3,(0,0),inks={'Y':.9,'R':.2}); p.strand([f"{x-6},1330 {x+12},1328 {x+30},1336",f"{x},1328 {x-14},1332 {x-20},1338"],7,3,(0,.3),inks={'Y':.9,'R':.2})
    p.shape("64,1196! 26,1160 14,1110! 40,1124 48,1140! 40,1100 60,1076! 74,1104 80,1136! 92,1104 112,1096! 112,1140 116,1180!",n=(1,.3,.4),**dict(H,inks={'N':.7,'B':.6,'G':.4}))
    p.shape("70,1150 110,1166 150,1150 176,1100 180,1050 200,1024 232,1026 246,1056 240,1110 236,1170 226,1230 186,1276 130,1284 80,1256 56,1204",n=(.3,1,.45),**H)
    p.shape("96,1196 130,1180 176,1190 196,1216! 176,1222 168,1236! 146,1236 134,1248! 104,1236",n=(.3,1,.4),**dict(H,halo=0)); p.ink(["120,1200 150,1202 176,1212","116,1216 140,1220 158,1230"],3.4,(.2,.4))
    p.ink([f"{x},{y} {x+7},{y+8} {x+15},{y+1}" for x,y in ((196,1120),(212,1142),(190,1150),(208,1170),(198,1090),(216,1108))],3.4,(.2,.3))
    p.shape("198,1036! 184,1012 196,994 206,1010! 206,984 222,978 226,1004! 238,988 252,996 242,1030!",inks=RD,n=(1,.4,.4),gap=6,t0=.3,outline=4.5,halo=3)
    p.shape("240,1040! 268,1022 296,1000! 292,1034 262,1056!",inks={'Y':.9,'R':.2},outline=4,halo=2,lines=False); p.shape("242,1058! 264,1060 286,1072! 262,1080 240,1074!",inks={'Y':.9,'R':.2},outline=4,halo=2,lines=False)
    p.shape("234,1076 250,1080 252,1102 238,1108 228,1094",inks=RD,outline=4,halo=1,lines=False)
    p.shape(ell(222,1046,14,15),inks={'W':1},flat=0,lines=False,outline=4,halo=0); p.fillK(ell(227,1041,5.5,6))
def dots(p,P,seed,step=54,r=6.5):
    C=P[0] if isinstance(P,list) else P; m=p.lowmask([C]); x0,y0=C.min(0); x1,y1=C.max(0); j=0; y=y0+12
    while y<y1:
        x=x0+(step/2 if j%2 else 8)
        while x<x1:
            a,b=int(np.clip(y/LR,3,p.lh-4)),int(np.clip(x/LR,3,p.lw-4))
            if m[a-3:a+4,b-3:b+4].min()>.9: p.shape(ell(x,y,r,r,0,16),inks={'W':1},lines=False,outline=0,halo=1.5)
            x+=step
        y+=step*.62; j+=1
def granny_low(p):
    # polpacci, calzettoni calati e ciabatte
    for f in (0,1):
        T=lambda s:tf(s,0,0,1,0,bool(f),(610,0))
        p.shape(T(tube("512,1210 500,1262 500,1326",[84,80,56])),n=(.1,1,.4),outline=5,halo=3,**SG)
        p.shape(T("462,1268! 484,1280 516,1280 542,1266! 540,1296 532,1330! 476,1330! 466,1300"),n=(.1,1,.5),**dict(SH,outline=5,halo=2)); p.ink([T("468,1292 500,1302 536,1290"),T("474,1310 500,1318 532,1308")],3.6,(.2,.3))
        p.shape(T("546,1354! 548,1318 520,1310 490,1316 440,1318 404,1334 396,1354!"),inks={'R':(.75,.2),'Y':.3,'N':(.05,.3)},n=(.2,1,.5),gap=6.5,t0=.25,outline=5.5,halo=3)
        p.shape(T("394,1354! 550,1354! 548,1366! 398,1366!"),inks={'N':.8,'Y':.3},flat=.8,gap=5,outline=3.6,halo=0,cross=None)
    S_=closed("450,820 410,960 376,1100 366,1226! 420,1246 470,1232 530,1250 610,1240 690,1250 750,1232 800,1246 854,1226! 844,1100 806,960 770,820")
    p.shape(S_,n=(.08,1,.08),outline=6,halo=5,tone=[(p.blob('380,1120 850,1120 860,1260 360,1260',30),-.35)],**PL); dots(p,S_,1); p.ink(["420,1000 400,1110 404,1220","800,1000 824,1110 820,1220"],4,(.2,.3))
    p.shape("500,860! 720,860! 728,1010! 492,1010!",n=(.08,1,.1),outline=5,halo=0,**PL)
    A=closed("520,820 506,960! 470,984 446,1100 436,1190! 500,1214 610,1220 720,1214 784,1190! 774,1100 750,984 714,960! 700,820")
    p.shape(A,n=(.08,1,.05),outline=5.5,halo=3,tone=[(p.blob('440,1080 780,1080 780,1230 440,1230',36),-.42)],**SH); p.strand(["500,962 556,978 610,982 664,978 720,962"],16,3.2,(0,0),inks={"W":1}); p.ink(["520,990 500,1080 498,1190","600,1010 596,1100 600,1200","700,990 722,1080 724,1190","560,1000 552,1050 556,1110","660,1000 670,1050 668,1130"],4,(.2,.5))
def granny_top(p):
    # spalle, dietro a lui
    D=closed("470,700 510,640 570,614 650,614 730,640 790,700 830,800 800,900 460,900")
    p.shape(D,n=(.1,1,.4),outline=6,halo=5,**PL); dots(p,D,2)
    p.shape("622,520 616,600 610,650 650,680 700,650 722,600 726,520",n=(.1,1,.4),outline=5,halo=3,tone=[(p.blob("610,520 730,520 730,600 610,600",12),.4)],**SG); p.ink(["660,590 656,620 664,650","690,586 692,614 684,640"],3.6,(.2,.4))
    p.shape("556,600! 600,650 640,656 690,604! 720,640 690,690 640,706! 612,676! 580,700 540,650!",n=(.2,1,.4),**dict(SH,outline=5.5,halo=3))
    ghead(p)
def ghead(p):
    T=lambda s:tf(s,666,452,1.08,-4); b=lambda s,r:p.blob([closed(T(s))],r)
    GH=dict(inks={'W':(.9,-.4),'N':(.10,.36),'B':(.06,.12)},gap=7,t0=.44,t1=1.2,duty=.6,cross=None)
    p.shape(T("40,-150 96,-184 140,-156 146,-104 110,-70 60,-80 36,-110"),n=(1,.6,.5),outline=5.5,halo=4,**GH); p.ink([T(q) for q in ("56,-140 96,-160 128,-130 122,-96","66,-120 96,-136 110,-110 96,-90")],3.6,(.2,.4))
    p.ink([T("60,-186 100,-130 138,-70"),T("150,-160 104,-124 66,-66")],6,(0,0)); p.shape(T(ell(58,-188,8,8)),inks=RD,lines=False,outline=3.4,halo=1); p.shape(T(ell(152,-162,8,8)),inks=RD,lines=False,outline=3.4,halo=1)
    F=closed(T("-10,-112 50,-104 92,-60 98,0 86,60 52,104 6,126 -34,136 -70,122 -84,92 -78,64 -96,36 -98,0 -92,-50 -60,-96"))
    p.shape(F,n=(.1,1,.3),outline=6,halo=4,tint={'R':b("-10,16 40,10 60,50 20,70 -10,50",16)*.42+b("-90,20 -70,16 -66,50 -90,50",10)*.25},**SG)
    p.shape(T("74,-24 96,-42 118,-30 118,4 104,34 84,36"),n=(.1,1,.4),outline=4.6,halo=3,**SG); p.ink([T("84,-14 104,-26 106,4 94,18")],3.6,(.2,.5)); p.shape(T(ell(100,46,9,10)),inks={'O':.9,'Y':.6},outline=3.8,halo=1,lines=False)
    # rughe allegre
    p.ink([T(q) for q in ("34,34 46,56 38,82","50,24 66,50 58,80","-44,-78 -10,-84 26,-76","-36,-92 -6,-98 20,-92","34,-10 54,-18 68,-34","36,-2 56,0 72,-8","-50,116 -34,122 -16,116")],3.6,(.25,.5))
    # bocca: ghigno soddisfatto
    p.shape(T("-72,80! -50,86 -10,78 24,52! 18,84 -10,106 -46,110 -66,98!"),inks={'N':1,'R':.7},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=5,halo=0); p.shape(T("-52,85! -34,83! -34,98! -50,98!"),inks={'W':1},lines=False,outline=2.6,halo=0); p.shape(T("-40,108 -14,92 10,88 8,94 -12,104"),inks={'R':.8,'P':.5},lines=False,outline=2.4,halo=0)
    p.ink([T("24,52 34,46 38,38")],4.5,(.1,.5))
    # occhi e occhiali
    for cx,rx,ry in ((-68,20,25),(-4,27,28)):
        p.shape(T(ell(cx,-20,rx,ry)),inks={'W':1},flat=0,lines=False,outline=4,halo=1); p.fillK(T(ell(cx-8,-24,9.5,11))); p.white(T(ell(cx-12,-28,3.6,4)))
        p.ink([T([(cx-rx,-10),(cx,6),(cx+rx,-10)])],3.6,(.2,.2))
    for cx,rx in ((-70,29),(-4,38)): c=T(ell(cx,-20,rx,38)); p.strand([np.vstack([c,c[:2]])],6,2.8,(0,0),inks={'O':.9,'Y':.5})
    p.strand([T("-44,-28 -42,-34 -40,-28"),T("33,-24 60,-24 88,-20")],6,2.6,(0,0),inks={'O':.9,'Y':.5})
    for q in ("-96,-62 -76,-78 -56,-72","-28,-72 -2,-84 26,-68"): p.strand([T(q)],9,2.6,(.2,.4),inks={'W':.8,'N':.2})
    # naso
    p.shape(T("-52,-10 -72,8 -108,16 -122,36 -112,54 -88,56 -62,56 -42,46 -40,20"),inks={'P':(.5,.3),'R':(.20,.34)},n=(.1,1,.6),gap=6,t0=.42,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("-50,-10 -72,8 -108,16 -123,36 -112,55 -88,57 -60,57 -42,46 -42,32")],5.2,(.2,.2)); p.fillK(T(ell(-86,51,9,5,4))); p.white(T(ell(-100,28,6,5)))
    # capelli
    H=closed(T("-50,-88! -76,-86 -98,-50! -106,-96 -70,-136 0,-150 70,-128 112,-70 112,-24! 92,-44 78,-36! 70,-76 30,-100 -20,-104"))
    p.shape(H,n=(1,.4,.4),outline=5.5,halo=4,**GH); p.ink(comb([T(q) for q in ("-44,-98 0,-108 50,-92 84,-46","-40,-116 10,-126 64,-104 98,-54","-34,-132 14,-142 70,-120 106,-66")],12,4),3,(.2,.4),clip=H); p.ink([T("-50,-90 -44,-116 -36,-140"),T("-54,-100 -78,-98 -98,-68")],3.6,(.1,.4))
def boot(p,x,y,rot,s=1.0,flip=False):
    """scarpone chiodato: caviglia nell'origine, punta verso destra"""
    T=lambda q:tf(q,x,y,s,rot,flip)
    p.shape(T("-50,-60! 0,-70 44,-60! 46,-20 70,4 110,14 142,34 146,62! -56,62! -60,20 -52,-20"),n=(.2,1,.5),outline=6,halo=5,**BT)
    p.shape(T("-62,60! 150,60! 150,82! 60,82! 56,74! 2,74! -2,86! -62,86!"),inks={'N':.9,'B':.4,'Y':.3},flat=.8,gap=5,n=(0,1,0),outline=4.5,halo=0,cross=None)
    p.ink([T("86,12 78,36 88,60")],4,(.1,.2)); p.strand([T("20,-46 42,-38 56,-28"),T("26,-24 50,-18 64,-6"),T("40,2 62,2 80,10")],6,2.4,(.05,.05),inks={'Y':.6})
def far_leg(p):
    # la gamba lontana scalcia di gioia
    p.shape(tube("924,476 948,420",[62,58]),inks={'R':(.85,.15),'Y':.35},n=(1,.6,.4),gap=6,outline=5,halo=4)
    boot(p,964,382,-74,.86)
    c="846,640 890,562 930,484"; P=tube(c,[146,128,132],(1,.12)); p.shape(P,n=(1,.5,.4),outline=6,halo=5,mix=(.7,.25),**BL)
    P=tube("650,840 760,730 846,630",[180,166,150]); p.shape(P,n=(1,.6,.4),outline=6,halo=5,mix=(.75,.3),**BL)
def check(p,c,w,clip,step=34):
    """quadrettoni della camicia: righe lungo il braccio e anelli attraverso"""
    q=resamp(c,90); W=np.interp(np.linspace(0,1,90),np.linspace(0,1,len(w)),w)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]; m=np.c_[-t[:,1],t[:,0]]
    ext=lambda a:np.vstack([a[0]+(a[0]-a[4])*np.array([[4.],[2.]])*4,a,a[-1]+(a[-1]-a[-5])*np.array([[2.],[4.]])*4])
    paint(p,[ext(q+m*(W*f)[:,None]) for f in (-.60,0,.60)],11,RD,clip,.85); L=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
    for s in np.arange(-W[0]*.6,L[-1]+W[-1]*.6,step): i=min(int(np.searchsorted(L,max(s,0))),89); o=t[i]*(s-L[i] if s<0 or s>L[-1] else 0); paint(p,[[tuple(q[i]+o+m[i]*W[i]*u+t[i]*9*(1-u*u)) for u in np.linspace(-1.05,1.05,9)]],11,RD,clip,.85)
def boy(p):
    B=p.blob
    # mano lontana sulla spalla della nonna
    k=dict(SK,gap=6.5,outline=4.6,halo=3)
    for q in ("776,628 752,640 736,668","796,646 772,660 758,692","812,670 790,686 780,714"): p.shape(tube(q,[34,34,28]),n=(.4,1,.4),**k)
    # camicia
    J=closed("250,480 196,560 180,660 216,780 300,880 420,900 540,800 520,690 460,580 410,500 340,470")
    p.shape(J,n=(.5,1,.3),outline=6,halo=5,**SH)
    paint(p,["236,520 226,640 270,780 360,880","290,490 280,620 330,760 430,880","350,480 350,600 400,720 500,840","404,500 420,600 470,700 540,800"],12,RD,J,.85); paint(p,["180,640 280,600 380,560 470,560","186,720 290,680 410,630 510,630","220,800 330,750 430,710 550,700"],12,RD,J,.85); p.outline(J,6)
    # salopette: pettorina, sedere, coscia vicina
    U=closed("352,604! 430,580 506,590! 540,680 600,752 680,760 760,700 830,632 906,620 946,664 930,738 850,816 760,896 660,944 540,948 430,916 330,850 256,770! 300,700")
    p.shape(U,n=(.5,1,.25),outline=6.5,halo=5,tone=[(B("480,900 700,920 760,860 640,1000 460,980",24),-.22),(B("560,740 700,770 760,730 700,820 600,820",20),.22)],**BL)
    p.ink(["560,756 600,800 660,816","600,752 640,780 700,776","330,840 420,900 520,930"],4.4,(.1,.6)); p.ink(["362,618 430,596 500,606"],3.2,(.05,.05),K=0)
    # stinco vicino che penzola, calzino, scarpone
    p.shape(tube("930,940 934,1000",[70,66]),inks={'R':(.85,.15),'Y':.35},n=(.1,1,.4),gap=6,outline=5,halo=4); p.ink(["900,968 930,976 962,966"],3.6,(.2,.2)); boot(p,926,1062,8,.98)
    c="880,700 908,810 926,944"; w=[138,128,134]; P=tube(c,w,(1,.12)); p.shape(P,n=(.1,1,.35),outline=6,halo=4,**BL)
    p.shape("800,690 840,640 900,624 946,660 940,730 900,790 850,810 806,780",n=(.5,1,.25),**dict(BL,outline=0,halo=0)); p.ink(["846,628 900,616 944,652 950,712 944,760"],6.2,(.1,.2)); p.ink(["850,810 836,790 836,770","880,700 902,720 906,748","868,726 886,744 888,770"],4.4,(.1,.6))
    p.shape("868,934! 926,950 992,928! 994,966! 926,982 870,966!",inks={'B':(.4,.2),'W':.6},n=(.1,1,.4),gap=7,t0=.4,outline=5.5,halo=2)
    # toppa sul ginocchio
    P=closed("868,664! 922,654! 932,706! 878,716!"); p.shape(P,inks={'Y':.85,'R':.25},flat=.3,n=(1,.3,0),gap=7,t0=.25,outline=4,halo=0,cross=None); p.ink([[(a,b),(c,d)] for a,b,c,d in ((862,680,878,678),(866,698,880,696),(918,668,934,665),(922,690,938,687),(886,652,890,668),(906,648,909,664),(892,706,896,722),(912,702,916,718))],4,(0,0))
    # collo
    p.shape("300,440 290,520 340,566 400,552 420,480 400,420",n=(.1,1,.4),outline=5,halo=3,tone=[(B("290,430 420,430 420,520 290,520",12),.4)],**SK)
    bhead(p)
    # bretella
    p.shape("266,530! 300,512! 414,600! 384,628!",n=(1,.7,.2),**dict(BL,outline=5.5,halo=3)); p.shape(ell(398,616,17,17),inks={'O':.9,'Y':.6},outline=4.5,halo=1,lines=False)
    # braccio vicino: la carezza alla nonna
    c="298,600 330,690 392,776"; w=[128,120,104]; P=tube(c,w); p.shape(P,n=(.4,1,.35),outline=6,halo=5,**SH); check(p,c,w,P); p.outline(P,6)
    hand_c(p)
    c="386,780 432,742 470,694"; w=[104,96,86]; P=tube(c,w,(1,.12)); p.shape(P,n=(1,.6,.35),outline=6,halo=4,**SH); check(p,c,w,P); p.outline(P,6)
    p.shape("422,670! 460,682 508,720! 494,744! 450,714 408,698!",n=(.6,1,.3),**dict(SH,outline=5.5,halo=2))
def hand_c(p):
    """la mano sulla guancia"""
    k=dict(SK,gap=6.5,outline=4.8,halo=3)
    T=lambda q:tf(q,476,690,.92,-46)
    p.shape(T(tube("30,-24 58,-56 94,-72 116,-66",[42,42,36,28])),n=(1,.5,.4),**k)
    for q,w in (("78,38 112,58 130,82",(34,34,28)),("90,20 134,30 160,52",(37,37,30)),("94,-2 142,-2 176,14",(38,37,30)),("88,-24 134,-34 170,-28",(36,35,29))): p.shape(T(tube(q,w)),n=(1,.4,.4),**k)
    p.shape(T("-10,-34 26,-46 62,-48 92,-42 106,-20 106,10 96,36 76,50 46,50 12,42 -12,32"),n=(1,.4,.4),**dict(k,outline=0,halo=0)); p.ink([T("-8,-35 26,-47 40,-48"),T("-10,34 14,43 46,52 78,54"),T("60,-50 80,-48 94,-40")],5,(.05,.3))
    p.ink([T(q) for q in ("98,-40 106,-30 102,-18","104,-14 112,-4 106,8","100,14 106,24 100,34")],3.8,(.3,.3))
    for x_,y_,a in ((160,-29,4),(166,9,20),(150,44,34),(124,74,48),(108,-68,6)): p.shape(T(ell(x_,y_,8.5,9,a)),inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)
def bhead(p):
    B=p.blob; T=lambda s:tf(s,322,342,.98,6); b=lambda s,r:B([closed(T(s))],r)
    # cuffia da neonato
    p.shape(T("90,-160 40,-206 -44,-216 -120,-176 -166,-96 -168,10 -136,104 -70,164 -20,150 -40,60 -60,-60 10,-130"),n=(.8,1,.4),outline=6.5,halo=5,**SH)
    p.ink([T(q) for q in ("-60,-150 -110,-150 -160,-100","-90,-100 -136,-90 -176,-40","-100,-40 -144,-20 -178,20","-100,20 -130,50 -148,84","-20,-170 -50,-196 -90,-204")],4,(.1,.6))
    F=closed(T("-20,-150 70,-142 118,-92 126,-34 124,20 136,66 134,112 104,156 44,182 -30,174 -84,130 -108,60 -112,-20 -96,-100"))
    p.shape(F,n=(.1,1,.25),outline=6.5,halo=4,tone=[(b("-20,140 100,140 80,190 0,190",16),-.25)],tint={'R':b("-60,30 0,24 10,80 -40,96 -70,70",20)*.50+b("104,34 126,34 130,76 108,76",10)*.35},**SK)
    r=rng(3); h=[]
    for i in range(150):
        x=r.uniform(-84,120); y=r.uniform(96,176)
        if ((x-24)/112)**2+((y-60)/120)**2<.92 and y>118-abs(x-40)*.3: h.append(T([(x,y),(x+r.uniform(-2,3),y+7)]))
    p.ink(h,2.5,(.2,.5),clip=F)
    # occhi adoranti
    for cx,cy,rx,ry in ((92,-26,29,38),(16,-20,42,45)):
        p.shape(T(ell(cx,cy+3,rx+8,ry+9)),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.12)],**SK)
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.4,halo=2)
        p.shape(T(ell(cx+rx*.32,cy+9,rx*.56,ry*.62)),inks={'N':.8,'R':.5,'Y':.4},flat=.6,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(cx+rx*.36,cy+11,rx*.36,ry*.42))); p.white(T(ell(cx+rx*.16,cy-2,rx*.17,ry*.16))); p.white(T(ell(cx+rx*.52,cy+22,rx*.09,ry*.08)))
        p.shape(T([(cx-rx-3,cy+ry*.45,1),(cx-rx*.4,cy+ry*.62),(cx+rx*.4,cy+ry*.62),(cx+rx+3,cy+ry*.45,1),(cx+rx*.6,cy+ry+4),(cx-rx*.6,cy+ry+4)]),n=(.1,1,.3),**dict(SK,outline=0,halo=0)); p.ink([T([(cx-rx-6,cy+ry*.4),(cx-rx*.4,cy+ry*.6),(cx+rx*.4,cy+ry*.6),(cx+rx+4,cy+ry*.4)])],5,(.15,.15))
    for q in ("62,-92! 30,-106 -8,-100 -40,-72! -44,-90 -14,-124 34,-130 66,-116!","84,-98! 106,-98 122,-76 128,-58! 138,-84 122,-116 88,-122!"): p.shape(T(q),inks={'N':1,'B':.5},flat=.85,gap=5,n=(.6,1,0),t0=.1,outline=4,halo=2,cross=None)
    # sorriso
    M=closed(T("-36,84! 20,112 80,112 128,86! 126,118 100,146 60,158 14,146 -20,120!")); p.shape(M,inks={'N':1,'R':.7},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=6,halo=0)
    p.shape(T("10,134 40,120 80,122 104,134 80,150 50,156 24,150"),inks={'R':.8,'P':.5},lines=False,outline=3,halo=0); p.shape(T("46,104! 74,104! 74,124! 48,124!"),inks={'W':1},lines=False,outline=3,halo=0)
    p.ink([T("-46,76 -40,86 -34,88")],5,(.2,.2))
    # naso a patata
    p.shape(T("60,-20 78,6 116,4 148,16 158,42 142,64 112,66 82,68 60,56 48,30"),inks={'P':(.56,.3),'R':(.26,.38)},n=(.1,1,.6),gap=6.5,t0=.42,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("62,-14 78,6 116,3 149,16 159,42 142,65 112,67 82,69 60,56 52,36")],6,(.2,.2)); p.fillK(T(ell(112,61,11,6,0))); p.white(T(ell(122,20,10,6,10)))
    # baffoni neri a manubrio
    BK=dict(inks={'N':.95,'B':.6,'R':.2},n=(.5,1,.4),gap=6,t0=.05,t1=.8,duty=.8,cross=.4,outline=5.5,halo=4)
    L=closed(T("92,66! 50,62 6,72 -36,92 -72,90 -90,66 -80,42 -62,46! -70,60 -58,70 -34,62 0,42 44,36 88,50!")); Rr=closed(T("90,66! 116,72 144,88 168,84 178,64 170,46 158,52! 162,62 152,68 134,56 112,48 90,52!"))
    for q in (Rr,L): p.shape(q,**BK)
    p.ink([T(q) for q in ("80,56 40,52 -4,66 -40,82 -66,78","76,62 40,62 0,76 -30,88","100,58 124,64 146,78 162,76")],2.8,(.2,.4),K=0)
    # gala della cuffia
    g=resamp(T("122,-128 60,-172 -30,-174 -98,-128 -126,-40 -122,60 -90,136 -30,184"),200); t=np.gradient(g,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]; m=np.c_[t[:,1],-t[:,0]]; u=np.arange(200)
    out=g+m*(-(30+9*np.abs(np.sin(u/200*np.pi*13))))[:,None]; inn=g+m*(18+9*np.abs(np.sin(u/200*np.pi*13+.4)))[:,None]
    G=np.vstack([out,inn[::-1]]); p.shape(G,n=(1,.4,.3),outline=5.5,halo=4,**SH); 
    for i in range(6,196,8): p.ink([np.array([g[i]*(1-k)+(out if j else inn)[min(i+(k>.5)*2,199)]*k for k in np.linspace(.1,.8,8)]) for j in (0,1)],3.2,(.1,.5))
    p.strand([g[2:198]],10,2.8,(0,0),inks=RD)
    # fiocco sotto il mento
    rb=dict(inks={'R':(.92,.15),'Y':.35},gap=6.5,t0=.32,t1=1.0,cross=.6,outline=5,halo=4)
    p.shape(T("-6,196 -40,244 -50,286! -26,272 -8,284! 14,240 14,206"),n=(1,.4,.4),**rb); p.shape(T("14,200 44,240 76,268! 74,240 92,226! 60,206 30,190"),n=(1,.4,.4),**rb)
    p.shape(T("6,192 -34,160 -72,166 -76,206 -40,220 0,206"),n=(.3,1,.4),**rb); p.shape(T("10,190 46,160 84,164 90,200 56,216 14,206"),n=(.3,1,.4),**rb); p.shape(T(ell(6,197,17,16)),n=(.3,1,.4),**rb); p.ink([T("-16,194 -40,186 -56,190"),T("28,192 50,184 66,188")],3.6,(.1,.5))
def arms(p):
    """gli avambracci della nonna: due prosciutti"""
    B=p.blob
    for f in (0,1):
        T=(lambda q:q if not isinstance(q,str) else closed(q)) if not f else (lambda q:tf(closed(q) if isinstance(q,str) else q,0,0,1,0,True,(596,0)))
        rot=0 if not f else -10
        # dita che spuntano da sotto e lo stringono
        k=dict(SG,gap=6.5,outline=4.8,halo=3.5)
        for q in ("196,790 206,744 236,712","222,812 236,764 268,734","252,832 266,786 298,758","282,848 298,806 328,780"): p.shape(T(tube(q,[40,38,30])),n=(.6,1,.4),**k)
        p.shape(T(tube("190,812 176,772 182,736",[42,40,30])),n=(.6,1,.4),**k)
        F=tube("466,944 400,936 320,886 232,826",[112,140,116,84]); p.shape(T(F),n=(.35 if not f else -.35,1,.35),outline=6,halo=5,**SG)
        p.shape(T("170,800 200,780 260,806 306,846 290,890 240,880 190,850"),n=(.5,1,.4),**dict(k,outline=0,halo=0))
        p.ink([T(resamp(q,30)) for q in ("172,796 176,826 200,860 240,884",)],5.6,(.1,.2)); p.ink([T(resamp(q,30)) for q in ("300,902 340,890 370,900","380,888 420,896 436,926","290,850 310,846 326,854")],4.2,(.2,.6))
        E=closed("430,850 474,838 506,852 526,900 528,960 520,1004! 496,1040 460,1046 440,1024 452,950 446,896"); p.shape(T(E),n=(.3 if not f else -.3,1,.3),**dict(PL,outline=6,halo=4)); dots(p,T(E),3,40)
        p.ink([T(resamp(q,30)) for q in ("486,872 506,890 518,920","486,990 502,990 518,1000","490,930 508,938 522,956")],4,(.1,.6))
        p.shape(T("410,850! 448,838 478,850! 490,900 488,980 464,1036! 430,1034 404,1012! 430,946 428,890 392,870!"),n=(1,.2,.2),**dict(SH,outline=5.5,halo=3)); p.ink([T(resamp(q,30)) for q in ("430,856 456,900 456,970 436,1018","448,850 474,900 474,976 452,1024")],3.4,(.1,.2))

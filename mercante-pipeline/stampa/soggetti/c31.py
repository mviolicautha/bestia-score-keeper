"""I Lenzoli: il ladro di mutande e il fantasma con le ciabatte."""
from stampa import *
from arnesi import *
_tf=tf
def tf(P,*a,**k):
    """come tf, ma conserva gli spigoli anche nelle liste (x,y,spigolo)"""
    if isinstance(P,(str,np.ndarray)): return _tf(P,*a,**k)
    if isinstance(P[0],np.ndarray): return [_tf(q,*a,**k) for q in P]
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
def along(c,ws,fr,n=70):
    """righe lungo un arto fatto con tube"""
    q=resamp(c,n); w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]
    return [q+m*(w*f)[:,None] for f in fr]
def rings(c,ws,us,bow=8,n=70):
    """anelli attraverso un arto fatto con tube, alle frazioni us"""
    q=resamp(c,n); w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]; o=[]
    for u in us: i=int(np.clip(u,0,1)*(n-1)); o.append(np.array([q[i]+m[i]*w[i]*v*1.1+t[i]*bow*(1-v*v) for v in np.linspace(-1,1,12)]))
    return o
def ell(cx,cy,a,b,rot=0,n=46):
    c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); t=np.linspace(0,2*np.pi,n+1)[:-1]
    x,y=a*np.cos(t),b*np.sin(t); return np.c_[cx+x*c-y*s,cy+x*s+y*c]
def paint(p,paths,w,cols,clip=None,k=1.0):
    """solo colore, sotto le righe incise: strisce che seguono la stoffa"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
def lens(q,w):
    """segno affusolato pieno (lustri)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def gloss(p,qs,w=9):
    for q in qs: p.white(lens(q,w))
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma (nuvole, chiome)"""
    r=rng(seed); P=closed(path,3) if not isinstance(path,np.ndarray) else path
    ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def furry(path,L=24,h=14,lean=.7,seed=0,where=None):
    """contorno di pelo: ciuffi inclinati nel verso del tracciato. where=[(u0,u1),..] tratti pelosi (0..1)"""
    r=rng(seed); C=closed(path,2) if not isinstance(path,np.ndarray) else path
    D=np.vstack([C,C[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(D,axis=0).T))]; T=l[-1]
    ar=np.sum(D[:-1,0]*D[1:,1]-D[1:,0]*D[:-1,1]); sg=1 if ar>0 else -1
    at=lambda s:np.array([np.interp(s%T,l,D[:,0]),np.interp(s%T,l,D[:,1])])
    out=[]; s=0
    while s<T-L*.4:
        u=s/T; on=where is None or any(a<=u<b for a,b in where); st=L*r.uniform(.7,1.35) if on else 9
        a=at(s); b=at(s+st); t=(b-a)/(np.hypot(*(b-a))+1e-6); nn=np.array((t[1],-t[0]))*sg
        if on:
            H=h*r.uniform(.6,1.3); tip=a+t*st*(.55+lean*.7)+nn*H
            out+= [(a[0],a[1],1),tuple(a+t*st*.35+nn*H*.62),(tip[0],tip[1],1),tuple(a+t*st*.92+nn*H*.22)]
        else: out.append(tuple(a))
        s+=st
    return closed(out,3)
SK=dict(inks={'P':(.54,.36),'R':(.03,.22)},gap=7,t0=.46,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.34),'B':(.0,.28)},gap=8.5,t0=.40,t1=1.18,duty=.62,cross=.92)
WO=dict(inks={'Y':(.72,.1),'N':(.16,.35),'R':(.12,.2)},gap=6.5,t0=.30,t1=1.05,duty=.66,cross=.7)
OC=dict(inks={'Y':(.86,.08),'R':(.14,.25),'N':(0,.25)},gap=7,t0=.34,t1=1.05,duty=.64,cross=.7)
def draw(S):
    p=Press(1080,1440,S,seed=31)
    sky(p); girasoli(p); ground(p); laterali(p); legs(p); basket(p); sheet(p); thief(p)
    return p
LINE="-30,118 260,168 540,190 820,172 1110,112"
def ly(x): q=opened(LINE); return float(np.interp(x,q[:,0],q[:,1]))
def sky(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(yy/1050,0,1)
    p.shape(full,inks={'B':np.clip(.96-.70*g,0,1),'R':np.clip(.10-.1*g,0,1),'G':.06,'Y':np.clip((g-.62)*.9,0,.4),'W':.4*g},flat=0,tone=[(np.clip(.66-.52*g,0,1),1)],gap=9.5,cross=None,outline=0,halo=0,t0=.14,duty=.6,n=(-.12,1,0),wob=1.6)
    cl=dict(inks={'W':(1,-.4),'B':(0,.28),'N':(0,.12)},n=(.25,1,.14),gap=8,t0=.42,cross=None,outline=5,halo=4)
    p.shape(lobed("-60,800 20,740 120,730 210,770 250,830 160,856 0,860 -60,850",12,4,.8,.3),**cl); p.shape(lobed("880,720 960,660 1060,650 1130,690 1130,790 980,800 890,780",10,6,.8,.3),**cl)
def sole(p,x,y,R,ro=0,sq=.92,sd=1):
    """girasole grosso, un po' di tre quarti"""
    r=rng(sd); T=lambda P:tf(P*[1,sq],x,y,1,ro)
    def pet(n,a0,r0,L,w):
        o=[]
        for a in np.linspace(0,2*np.pi,n+1)[:-1]+a0:
            l=L*r.uniform(.9,1.12); c,s=math.cos(a),math.sin(a); q=closed([(0,0,1),(l*.3,-w*.5),(l*.68,-w*.4),(l,0,1),(l*.68,w*.4),(l*.3,w*.5)],2); o.append(T(np.c_[r0*c+q[:,0]*c-q[:,1]*s,r0*s+q[:,0]*s+q[:,1]*c]))
        return o
    k=(15,17) if R>50 else (12,12)
    for n,a,c in ((k[0],.1,{'Y':.95,'R':.28}),(k[1],.3,{'Y':.95,'R':.06})):
        for q in pet(n,a,R*.46,R*.62,R*.34): p.shape(q,inks=c,gap=5,n=(1,.4,.3),t0=.4,cross=None,outline=2.2 if p.simple else 3.4,halo=1)
    p.shape(T(ell(0,0,R*.52,R*.52)),inks={'N':.85,'R':.5,'Y':.4},gap=5,n=(1,1,.4),n2=(1,-1,.4),t0=.05,cross=.1,outline=4,halo=2); p.shape(T(ell(0,0,R*.24,R*.24)),inks={'N':.6,'Y':.7,'R':.2},gap=5,n=(1,-1,.3),t0=.2,cross=None,outline=2.6,halo=0)
def foglia(p,x,y,a,L,w,sh=.3):
    c,s=math.cos(a),math.sin(a); F=lambda q:[(x+u*c-v*s,y+u*s+v*c,*r) for u,v,*r in q]
    p.shape(F([(0,0,1),(L*.22,-w*.5),(L*.6,-w*.42),(L,0,1),(L*.6,w*.42),(L*.22,w*.5)]),inks={'G':(.6+.25*sh,.25),'Y':.5,'B':(.05+.2*sh,.15)},n=(-s*.6+c*.5,c*.6+s*.5,.3),gap=6,t0=.40-.24*sh,cross=None,outline=(2.2 if p.simple else 3.6),halo=2); p.ink([F([(L*.05,0),(L*.5,L*.03),(L*.88,0)])],3,(.05,.5))
def girasoli(p):
    p.shape("-30,980! 300,950 700,960 1110,930! 1110,1240! -30,1240!",inks={'G':(.80,.2),'B':(.4,.3),'Y':.3},flat=.8,n=(1,.3,0),gap=8,t0=.15,cross=.6,outline=4,halo=3)
    r=rng(5); L=[(30,960,54),(140,930,60),(214,1010,56),(1052,930,62),(950,960,50),(80,1050,64),(20,1140,58),(180,1110,60),(1010,1040,60),(900,1050,54),(1070,1130,60),(760,1010,50),(330,1040,56),(420,1000,48)]
    for x,y,R in L:
        p.shape(tube([(x,y),(x+6,y+90),(x-2,y+200)],[14,16,18]),inks={'G':(.62,.2),'Y':.5},n=(1,.2,.4),gap=6,t0=.3,cross=None,outline=4,halo=2)
        for sg in (-1,1): foglia(p,x+4,y+76+sg*12,(.5 if sg>0 else math.pi-.5),74,50,.45)
    for i,(x,y,R) in enumerate(L): sole(p,x,y,R,-14,.9,i)
def ground(p):
    B=p.blob
    p.shape("-30,1210! 160,1190 420,1200 760,1186 1110,1196! 1110,1470! -30,1470!",inks={'Y':(.62,.08),'G':(.26,.25),'N':(.10,.2)},n=(.05,1,.05),gap=10,t0=.28,flat=.34,outline=4.5,cross=.95,wob=.8,tone=[(B('0,1360 1080,1360 1080,1500 0,1500',50),.28)])
    r=rng(3); h=[]
    for i in range(80):
        y=r.uniform(1225,1430); x=r.uniform(0,1080); l=12+16*(y-1200)/230
        for d in (-.5,0,.5): h.append([(x+d*8,y),(x+d*12,y-l*.6),(x+d*26,y-l)])
    if not p.simple: p.ink(h,3,(.05,.6))
    p.shape("250,1356 420,1330 600,1326 740,1340 760,1362 600,1382 380,1384 270,1374",inks={'N':.8,'G':.5,'B':.3},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
def peg(p,x,y,ro=0,s=1.0):
    T=lambda q:tf(q,x,y,s,ro)
    p.shape(T("-13,-34! -10,-46 10,-46 13,-34! 15,10 16,44! 5,46! 0,14 -5,46! -16,44! -15,10"),n=(1,.15,.4),outline=4.4,halo=3,**WO); p.ink([T("-14,-12 0,-9 14,-12")],4.5,(0,0))
def laterali(p):
    """gli altri panni sulla stessa corda, piu' indietro"""
    p.strand([LINE],7,3,(0,0),inks={'Y':.5,'N':.2}) 
    # palo
    # lenzuolo a righe a destra, uno rosa a sinistra
    A=closed("930,150! 1000,170 1110,118! 1110,560! 1070,520 1030,570 990,540 960,590! 940,480 960,330"); p.shape(A,n=(1,.3,.2),outline=5.5,halo=5,tone=[(1,.10)],**dict(SH,inks={'W':(.9,-.4),'N':(.04,.3),'B':(.04,.28)}))
    paint(p,["960,130 984,330 966,470 976,620","1010,130 1036,330 1014,450 1024,620","1062,120 1086,330 1066,430 1074,600"],17,{'R':.80,'Y':.35},A); p.outline(A,5.5); p.ink(["992,190 1012,330 990,500","1044,180 1060,300 1046,460"],4,(.1,.5))
    C=closed("-30,118! 60,152 150,150! 206,172 240,164! 214,300 190,430 200,560! 150,530 110,580 60,540 10,590 -30,570!"); p.shape(C,n=(1,.3,.2),outline=5.5,halo=5,**dict(SH,inks={'Y':(.42,.2),'W':(.7,-.4),'R':(.05,.12),'N':(0,.25)}))
    for x,y in ((30,220),(120,210),(70,300),(160,290),(20,380),(110,380),(170,380),(60,460),(140,470),(100,540),(180,500),(10,300)): p.shape(ell(x,y,9,9),inks={'B':.85,'G':.2},lines=False,outline=0 if p.simple else 2.4,halo=1)
    p.ink(["60,160 74,300 60,470","150,160 160,300 140,460"],4,(.1,.5))
    for x in (940,1066): peg(p,x,ly(x)+6,6)
    for x in (24,150,226): peg(p,x,ly(x)+6,-4)
def legs(p):
    # orlo della sottana, polpacci, zoccoli: uno pesta, l'altro e' per aria
    p.shape("320,1060! 720,1050! 750,1150 726,1200! 650,1184 590,1212 530,1190 470,1216 400,1190 330,1206! 300,1140",n=(1,.15,.3),inks={'B':(.74,.2),'G':.1},gap=7,t0=.30,flat=.42,cross=None,outline=5.5,halo=4)
    for x,y in ((340,1168),(384,1176),(430,1166),(476,1186),(530,1164),(578,1186),(630,1160),(676,1172),(716,1160)): p.shape(ell(x,y,7,7),inks={'W':1},lines=False,outline=0,halo=0)
    CL=dict(WO,n=(.2,1,.4),outline=5.5,halo=4)
    # gamba ferma
    p.shape(tube("440,1160 426,1230 436,1310",[92,96,58]),n=(.1,1,.3),outline=5.5,halo=4,**SK); p.ink(["466,1206 474,1230 466,1254"],3.4,(.3,.4))
    T=lambda s:tf(s,436,1330,1.0,0)
    p.shape(T("-40,-16 -20,-36 30,-34 50,-10 20,10 -30,8"),n=(.1,1,.4),outline=0,halo=0,**SK)
    p.shape(T("-60,-16! -20,0 30,-10 56,-30! 90,-24 116,4 112,26! 40,28! 34,18! -10,18! -14,30! -58,30! -64,6"),**CL); p.shape(T("6,-6! 20,-44 54,-52 86,-34! 96,-22 84,-12! 56,-18 34,-4"),inks={'R':(.9,.12),'Y':.35},n=(1,.6,.4),gap=6,t0=.3,outline=5,halo=2)
    # gamba alzata
    p.shape(tube("592,1154 640,1210 690,1262",[92,92,56]),n=(.3,1,.3),outline=5.5,halo=4,**SK); p.ink(["640,1176 660,1188 672,1206"],3.4,(.3,.4))
    T=lambda s:tf(s,700,1276,1.0,-24)
    p.shape(T("-36,-18 -10,-34 30,-30 40,-10 20,12 -30,8"),n=(.1,1,.4),outline=0,halo=0,**SK)
    p.shape(T("-60,-16! -20,0 30,-10 56,-30! 90,-24 116,4 112,26! 40,28! 34,18! -10,18! -14,30! -58,30! -64,6"),**CL); p.shape(T("6,-6! 20,-44 54,-52 86,-34! 96,-22 84,-12! 56,-18 34,-4"),inks={'R':(.9,.12),'Y':.35},n=(1,.6,.4),gap=6,t0=.3,outline=5,halo=2)
def basket(p):
    p.shape("20,1372 160,1350 290,1356 300,1376 160,1396 40,1392",inks={'N':.8,'G':.5,'B':.3},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    p.shape("48,1262 70,1206 120,1196 160,1220 200,1190 246,1216 262,1262 160,1280",n=(.5,1,.4),outline=5,halo=4,**SH); p.ink(["96,1210 110,1236 100,1258","200,1200 192,1230 206,1256","150,1222 154,1244 146,1262"],3.6,(.2,.4))
    p.shape("196,1236 236,1222 268,1244 286,1300 270,1336! 246,1310 236,1270 206,1262",inks={'R':(.85,.15),'Y':.35},n=(1,.4,.4),gap=6,t0=.3,outline=5,halo=4); p.ink(["250,1246 262,1280 266,1316"],3.6,(.2,.4))
    BK=closed("36,1256! 100,1272 200,1274 274,1256! 258,1330 236,1376! 160,1384 76,1376! 50,1330"); p.shape(BK,n=(.1,1,.2),outline=6,halo=4,**WO)
    h=[]
    for j in range(6):
        for i in range(9):
            y=1286+j*17; x=50+i*27+(j%2)*13; h.append([(x-12,y),(x,y-7+0),(x+12,y)])
    p.ink(h if not p.simple else h[::2],3.4,(.2,.2),clip=BK); p.strand(["30,1258 100,1276 200,1278 280,1256"],13,3.6,(0,0),inks={'Y':.75,'N':.15})
    peg(p,330,1392,70,.8); peg(p,392,1412,-50,.75) if 0 else None
def sheet(p):
    B=p.blob; W=lambda q,b,w:B(q if isinstance(q,list) else [q],b,w)
    O=closed("250,170! 330,204 420,184! 510,214 600,190! 690,212 780,176! 850,186 906,160! 900,290 872,400 852,480 862,520! 868,488 884,470 902,476 910,500! 918,474 940,468 954,486 952,512! 968,496 988,502 990,526 980,548! 998,546 1006,564 990,590 950,626 890,668 838,730 812,820 810,920 838,1020 890,1096! 820,1130 750,1098 680,1140 600,1106 510,1150 420,1108 330,1140 250,1100 176,1106! 226,1010 246,900 236,800 200,744 140,716 90,690! 72,672 78,652 94,648! 74,634 72,612 90,602 106,612! 94,590 104,572 122,572 138,590! 138,566 154,556 170,566 180,596! 206,560 222,480 236,340")
    dk=[(W(["250,190 300,400 330,520","420,200 420,300 440,370","600,206 600,290 596,350","780,190 740,330 690,440","880,200 840,360 740,520"],9,16),.30),
        (W(["200,650 300,690 400,700","850,600 760,660 680,700","520,1140 530,980 520,850","700,1130 690,960 650,850","800,1090 770,960 720,850"],10,22),.32),
        (B("760,560 900,640 860,1120 740,1130 760,860",40),.10),(B("230,1050 860,1050 860,1160 230,1160",20),.10),(B("300,800 640,800 600,1040 300,1040",50),-.14)]
    p.shape(O,n=(.25,1,.16),outline=7,halo=7,tone=dk,**SH)
    # braccia e mani sotto la stoffa
    FO=dict(SH,outline=0,halo=0,gap=8)
    p.ink(["196,640 260,668 330,676 392,660","240,790 320,790 390,756","830,560 770,630 700,664 650,664","816,800 760,790 690,752"],5,(.25,.5))
    p.ink(["96,650 120,656 140,668","108,614 130,626 146,642","140,592 152,612 160,632","184,600 184,620 178,640","862,524 870,548 866,570","910,504 912,532 900,556","952,516 946,544 926,566","980,550 966,570 944,584"],4.6,(.05,.6))
    head(p)
    # pieghe dalle mollette, dalle mani, dal mento
    p.ink(["256,186 286,330 344,430","262,186 330,300 384,366","420,200 410,280 424,340","426,200 446,270 470,322","600,206 580,270 560,320","604,206 622,280 616,340","780,190 720,300 662,390","784,190 760,340 704,470","898,180 850,340 740,500","894,170 868,300 836,420"],4.4,(.04,.7))
    p.ink(["452,716 420,860 340,1000 290,1090","486,736 480,880 440,1020 410,1096","560,730 570,880 580,1000 596,1096","604,700 660,840 690,980 676,1120","650,700 740,830 780,980 818,1100","380,740 330,860 280,960 240,1080","520,760 524,860 512,980 510,1130"],4.6,(.3,.4))
    p.ink(["300,840 280,900 262,960","744,900 770,980 776,1040","400,1010 380,1060 350,1110"],3.4,(.4,.5))
    p.ink(["184,1100 260,1092 336,1130 424,1098 512,1138 602,1096 682,1128 752,1088 822,1118 880,1092"],3.2,(.05,.05))
    for i,x in enumerate((262,420,600,780,892)): peg(p,x,ly(x)+4,(-6,3,-2,5,8)[i],1.15)
def head(p):
    """la faccia della massaia stampata nel lenzuolo, coi bigodini"""
    B=p.blob; T=lambda s:tf(s,528,512,1.08,5); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    # bigodini sotto la stoffa
    for x,y,ro in ((-100,-112,-52),(100,-114,50),(-54,-152,-22),(54,-154,22),(0,-170,0)):
        K=lambda s:T(tf(s,x,y,1,ro)); p.shape(K(ell(0,0,33,27)),n=(.3,1,.3),outline=0,halo=0,**SH); p.ink([K([(33*math.cos(t),27*math.sin(t)) for t in np.linspace(math.pi*.92,math.pi*2.08,22)])],6,(.12,.12)); p.ink([K("-15,4 -13,-12 0,-17 13,-12 15,2 6,9 -5,5 -3,-4")],3.8,(.1,.4))
    H=closed(T("0,-150 70,-142 118,-104 132,-46 132,30 124,100 86,164 30,192 -30,192 -86,164 -124,100 -132,30 -132,-46 -118,-104 -70,-142"))
    hol=b(ell(-56,-24,46,40),9)+b(ell(58,-24,46,40),9)
    p.shape(H,n=(.1,1,.12),outline=0,halo=0,tone=[(1,-.05),(hol,.30),(b("-66,70 66,70 80,120 40,166 -40,166 -80,120",9),.22),(b(ell(0,176,80,22),9),-.4)],**SH)
    p.ink([T("-132,-20 -132,-60 -122,-92"),T("132,-10 133,-56 124,-90"),T("-131,40 -122,102 -90,158 -56,182")],5.5,(.3,.5)); p.ink([T("130,34 124,100 88,164 34,194 -14,194")],6,(.4,.3))
    # guance gonfie
    for s in (-1,1): p.ink([T([(s*74,40),(s*104,56),(s*106,92),(s*84,112)])],4.4,(.4,.5))
    # occhi: due uova sotto la stoffa, e ciglia aggrottate
    for s,rx,ry in ((-1,31,29),(1,32,30)):
        cx=s*56; p.shape(T(ell(cx,-22,rx,ry)),n=(.1,1,.6),outline=0,halo=0,**SH); p.ink([T([(cx-rx-2,-18),(cx-rx*.7,-22-ry*.8),(cx,-24-ry),(cx+rx*.7,-22-ry*.8),(cx+rx+2,-18)])],5.4,(.2,.2)); p.ink([T([(cx-rx,-12),(cx-rx*.5,-22+ry*.9),(cx+rx*.5,-22+ry*.9),(cx+rx,-12)])],4,(.3,.3))
        p.fillK(closed(T([(cx+10-13,-13),(cx+10,-25),(cx+10+13,-13),(cx+10,-1)])))
        w=closed(T([(s*14,-46,1),(s*40,-66),(s*78,-84),(s*108,-96,1),(s*88,-68),(s*50,-52)])); p.fillK(w)
        p.ink([T([(s*100,-26),(s*118,-30),(s*130,-42)]),T([(s*98,-10),(s*114,-6),(s*126,4)])],3.8,(.1,.6))
    p.ink([T("-8,-56 -14,-80 -8,-100"),T("10,-56 16,-80 12,-100")],4.6,(.1,.6))
    # bocca: urlo, la stoffa ci si infila
    M=closed(T("0,82 44,86 66,110 54,146 20,164 -20,164 -54,146 -66,110 -44,86")); p.shape(M,inks={'N':(.6,.3),'B':(.6,.3)},flat=1.0,gap=5,n=(.1,1,-.5),t0=.0,cross=.3,outline=6.5,halo=0)
    p.shape(T("-34,86! 0,82 36,87! 32,106! 0,102 -30,105!"),n=(.1,1,.3),outline=4,halo=0,**SH); p.ink([T("-12,86 -10,102"),T("13,86 12,102")],3.4,(0,0))
    p.ink([T(q) for q in ("-68,104 -84,98 -96,84","68,104 84,98 96,84","-62,138 -80,144 -94,156","62,138 80,144 94,156","-22,170 -30,180 -32,194","22,170 30,180 32,194")],4,(.05,.6))
    # nasone
    p.shape(T("0,-44 18,-20 26,8 56,22 64,50 40,70 0,78 -40,70 -64,50 -56,22 -26,8 -18,-20"),n=(.1,1,.4),outline=0,halo=0,puff=1.2,**SH); p.ink([T("-14,-26 -24,6 -56,22 -66,48 -42,71 0,79 42,71 66,48 56,22 26,6 14,-26")],6.4,(.3,.3)); p.ink([T("-32,64 -22,54 -10,60"),T("32,64 22,54 10,60")],5,(.2,.2))
def thief(p):
    B=p.blob
    p.shape("800,1386 900,1372 1040,1376 1070,1392 940,1404 830,1402",inks={'N':.8,'G':.5,'B':.3},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    PT=dict(inks={'G':(.62,.3),'N':(.3,.3),'Y':.3},gap=7,t0=.25,t1=1.0,duty=.7,cross=.55); BT=dict(inks={'N':(.80,.3),'R':.45,'Y':.2},gap=6.5,t0=.18,t1=1.0,cross=.5)
    # gambe: gia' in fuga
    p.shape(tube("948,1180 1010,1210 1032,1270",[74,66,52]),n=(.3,1,.4),outline=5.5,halo=4,**PT); shoe(p,1040,1286,-36,BT)
    p.shape(tube("900,1190 860,1240 884,1300",[76,68,52]),n=(.3,1,.4),outline=5.5,halo=4,**PT); shoe(p,884,1320,14,BT)
    J=closed("866,1010 836,1060 834,1130 856,1200! 910,1222 984,1206! 1002,1130 996,1060 962,1006 910,1000"); p.shape(J,n=(.05,1,.15),outline=5.5,halo=4,**OC); bk={'N':1,'B':.7}
    paint(p,[f"820,{y} 870,{y+14} 930,{y+18} 1010,{y-2}" for y in (1036,1080,1124,1168)],17,bk,J); p.outline(J,5.5)
    c="980,1034 1036,1080 990,1140"; w=[60,56,50]; P=tube(c,w); p.shape(P,n=(.2,1,.4),outline=5.5,halo=4,**OC); paint(p,rings(c,w,(.22,.42,.62,.82)),15,bk,P); p.outline(P,5.5)
    mutande(p); p.shape(tube("1010,1090 990,1140",[52,48]),n=(.2,1,.4),outline=0,halo=0,**OC) if 0 else None
    k=dict(SK,gap=6,outline=4.6,halo=3)
    for q in ("986,1130 950,1122 926,1128","986,1146 944,1144 918,1152","990,1162 952,1166 930,1174"): p.shape(tube(q,[26,26,21]),n=(.1,1,.4),**k)
    p.shape("976,1120 1006,1124 1012,1150 996,1172 974,1166",n=(.1,1,.3),**dict(k,outline=0,halo=0)); p.ink(["980,1114 1008,1124 1013,1150 1000,1174"],4.6,(.2,.2))
    # braccio alzato verso il fantasma
    c="872,1034 806,1010 776,936"; w=[60,56,46]; P=tube(c,w); p.shape(P,n=(.4,1,.4),outline=5.5,halo=5,**OC); paint(p,rings(c,w,(.2,.4,.62,.84)),15,bk,P); p.outline(P,5.5)
    splay(p,(772,926),-14,False,.96)
    tface(p)
def shoe(p,x,y,ro,BT):
    T=lambda s:tf(s,x,y,1,ro)
    p.shape(T("-34,-26! 0,-32 26,-24! 32,0 60,8 74,28 70,40! -38,40! -38,8"),n=(.2,1,.4),outline=5,halo=4,**BT); p.shape(T("-42,38! 74,38! 72,50! 30,50! 26,46! -8,46! -10,54! -42,54!"),inks={'N':1,'B':.4},flat=.95,gap=5,outline=4,halo=0); p.ink([T("4,-20 20,-12"),T("10,-6 28,0")],4,(.1,.1))
def splay(p,o,rot,flip=False,k=1.0):
    """mano spalancata: polso in (0,0), dita in su"""
    T=lambda s:tf(s,o[0],o[1],k,rot,flip); f=dict(SK,gap=6,outline=5,halo=3)
    for q,w in (("20,-20 48,-34 68,-56",(28,26,20)),("-20,-54 -44,-84 -62,-108",(25,23,18)),("-6,-62 -14,-98 -18,-128",(26,24,18)),("10,-62 16,-98 22,-124",(26,24,18)),("24,-52 42,-78 58,-98",(24,22,17))): p.shape(T(tube(q,w)),n=(.1,1,.4),**f)
    p.shape(T("-15,10 -26,-20 -32,-50 -16,-70 8,-74 30,-62 36,-36 26,-10 15,10"),n=(.1,1,.4),tone=[(1,-.12)],**dict(f,outline=0,halo=0))
    p.ink([T("-15,8 -26,-18 -33,-46"),T("15,8 22,-6 32,-18")],5.4,(.05,.2)); p.ink([T("-14,-20 0,-30 8,-48"),T("-20,-40 -4,-46 18,-44")],3.4,(.3,.4))
def mutande(p):
    """la refurtiva: mutandoni coi cuori, che sventolano"""
    k=dict(SH,outline=5.5,halo=5)
    p.shape("944,1130! 1000,1140 1064,1126! 1076,1190 1094,1260 1112,1322! 1078,1340 1044,1338! 1034,1280 1012,1236 1002,1222! 992,1250 986,1300 976,1346! 942,1352 906,1338! 922,1270 936,1200",n=(1,.15,.3),tone=[(p.blob("1000,1140 1010,1140 1030,1330 1000,1230",10),.2)],**k)
    p.ink(["1002,1222 1004,1190 1002,1160","1016,1228 1030,1214 1036,1196","988,1230 972,1222 966,1208"],4,(.05,.6))
    for q in ("898,1346 940,1364 984,1356","1038,1348 1080,1352 1120,1332"): p.shape(tube(q,[24,26,24]),n=(1,.1,.4),**k); p.ink([[(x+d[0],y+d[1]-10),(x+d[0]+1,y+d[1]+10)] for x,y in [opened(q)[len(opened(q))//2]] for d in ((-26,-4),(-9,1),(9,1),(26,-3))],3.4,(.1,.3))
    p.shape(tube("940,1128 1002,1138 1070,1122",[24,24,22]),n=(1,.1,.4),**k); p.ink([[(x,1126+abs(4-abs(x-1002)/16)),(x+1,1144)] for x in (1014,1030,1046,1060)],3.4,(.1,.3))
    for x,y,ro,z in ((966,1186,10,1.1),(1036,1180,-12,1.1),(948,1262,12,1.15),(1054,1262,-14,1.1),(944,1320,8,1.0),(1078,1312,-14,1.0)):
        p.shape(tf("0,-6! 4,-16 16,-16 18,-4 10,8 0,18! -10,8 -18,-4 -16,-16 -4,-16",x,y,z,ro),inks={'R':.95,'Y':.3},lines=False,outline=3,halo=1)
def tface(p):
    B=p.blob; T=lambda s:tf(s,900,900,1.0,12); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    p.shape("868,970 880,1030 930,1044 966,1016 960,960",n=(.1,1,.4),outline=5,halo=3,tone=[(1,.25)],**SK)
    for f,x in ((0,84),(1,-86)): p.shape(T(ell(x,6,22,32,8 if x>0 else -8)),n=(.1,1,.4),outline=5,halo=3,**SK); p.ink([T([(x+4,-14),(x+(12 if x>0 else -12),0),(x+2,18)])],3.6,(.2,.4))
    F=closed(T("0,-110 54,-98 84,-56 86,0 84,50 64,104 24,134 -28,132 -64,100 -84,50 -86,0 -82,-58 -52,-98"))
    p.shape(F,n=(.1,1,.3),outline=6,halo=5,tint={'R':b(ell(-52,44,20,16),9)*.4+b(ell(56,44,18,16),9)*.35},**SK)
    r=rng(3); h=[]
    for i in range(120):
        x,y=r.uniform(-74,74),r.uniform(56,128)
        if (x/80)**2+((y-10)/122)**2<.95 and (abs(x)>44 or y>118): h.append(T([(x,y),(x+r.uniform(-2,2),y+6)]))
    p.ink(h,2.4,(.2,.5),clip=F)
    # tre capelli ritti
    p.ink([T(q) for q in ("-24,-106 -34,-136 -30,-166","0,-110 -2,-142 8,-176","24,-106 34,-132 34,-162")],6.5,(.05,.6))
    # mascherina
    MK=closed(T("-88,-46 -50,-64 0,-50 50,-64 88,-46 92,-8 62,14 24,6 0,-6 -24,6 -62,14 -92,-8")); p.shape(MK,inks={'N':1,'B':.7},n=(.1,1,.4),gap=6,t0=.1,t1=.9,cross=.5,outline=4.5,halo=0)
    for cx,rx,ry in ((-40,31,38),(36,29,35)):
        p.shape(T(ell(cx,-24,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5,halo=1); p.fillK(T(ell(cx-9,-36,6.5,7.5)))
    # urlo
    M=closed(T("-44,58! -20,46 16,46 42,58! 50,86 34,116 0,124 -34,116 -52,86")); p.shape(M,inks={'N':1,'R':.8},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=5.5,halo=1)
    p.shape(T("-28,110 -10,92 14,92 30,108 12,120 -12,120"),inks={'R':.8,'P':.5},lines=False,outline=3,halo=0); p.shape(T("-24,49! 0,46 22,49! 20,62! -20,62!"),inks={'W':1},lines=False,outline=3,halo=0); p.ink([T("0,47 0,61")],3,(0,0))
    # naso
    p.shape(T("-12,-6 6,-8 18,10 30,24 22,42 0,46 -26,42 -36,24 -24,10"),inks={'P':(.52,.3),'R':(.34,.4)},n=(.1,1,.5),gap=6,t0=.42,cross=.85,outline=5,halo=1,puff=1.2); p.white(T(ell(-14,18,6,7,20)))
    # coppola che vola
    K=lambda s:tf(s,960,690,1.0,24)
    p.shape(K("-74,8 -66,-30 -20,-52 40,-46 76,-16 78,14 0,24"),inks={'N':(.70,.35),'Y':.3,'R':.15},n=(.25,1,.5),gap=7,t0=.2,cross=.5,outline=5.5,halo=5); p.shape(K("-78,8! 0,18 40,14! 20,40 -50,48 -96,30!"),inks={'N':(.80,.3),'B':(.4,.3)},n=(.1,1,.4),gap=6,t0=.12,cross=.45,outline=5.5,halo=3); p.ink([K("-10,-48 -20,-20 -16,10"),K("30,-46 40,-20 40,10")],3.6,(.2,.4))
    for x,y,a,k in ((-112,-84,215,1),(112,-70,-40,1),(122,-24,-10,.9)): p.shape(T(tf('-16,0 -6,-11 8,-9 28,0! 8,9 -6,11',x,y,k,a)),inks={'W':1,'B':.14},flat=.15,lines=False,outline=4,halo=2)

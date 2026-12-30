"""Pillottà: aglio e ramerino, uno per uno, e il pollo non è d'accordo."""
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
SK=dict(inks={'P':(.60,.35),'R':(.04,.24)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=8.5,t0=.40,t1=1.15,duty=.62,cross=.88)
RED=dict(inks={'R':(.92,.15),'Y':.35},gap=8,t0=.32,t1=1.05,duty=.66,cross=.65)
CH=dict(inks={'P':(.25,.46),'Y':(.13,.14),'R':(0,.18),'W':(.45,-.3)},gap=8,t0=.46,t1=1.15,duty=.6,cross=.85)
YE=dict(inks={'Y':(.86,.1),'R':(.12,.32)},gap=6.5,t0=.36,t1=1.05,cross=.8,outline=5,halo=3)
MU=dict(inks={'Y':(.82,.12),'R':(.16,.26),'N':(0,.22)},gap=8,t0=.34,t1=1.06,duty=.66,cross=.66)
WD=dict(inks={'N':(.42,.3),'R':(.34,.15),'Y':.55},gap=8,t0=.28,t1=1.0,duty=.62,cross=.7)
IV=dict(inks={'W':(1,-.4),'Y':(.03,.32),'N':(0,.25)},gap=6.5,t0=.44,t1=1.15,cross=.9)
def draw(S):
    p=Press(1080,1440,S,seed=7)
    kitchen(p); torso(p); lady(p); dartarm(p); table(p); farleg(p); chicken(p); odori(p); push(p); drum(p); front(p)
    return p
def nleaf(x,y,a,L,w):
    c,s=math.cos(a),math.sin(a); q=[(0,-w*.2),(L*.3,-w*.5),(L*.7,-w*.42),(L,0,1),(L*.7,w*.42),(L*.3,w*.5),(0,w*.2)]
    return closed([(x+u*c-v*s,y+u*s+v*c,*r) for u,v,*r in q],2)
def sprig(p,x,y,ang,L,k=1.0,bend=.25,seed=0):
    """un rametto di ramerino piantato in (x,y), che cresce verso ang (gradi, 0 = in su)"""
    r=rng(seed+int(x)); u=np.linspace(0,1,30); a=math.radians(ang)+bend*(u-.2); st=np.c_[x+np.r_[0,np.cumsum(np.sin(a[1:]))]*L/29,y-np.r_[0,np.cumsum(np.cos(a[1:]))]*L/29]
    n=int(L/((20 if p.simple else 12.5)*k)); N=[]
    for i in range(n):
        v=.17+.80*(i+.5)/n; c=st[int(v*29)]; h=math.atan2(-math.cos(a[int(v*29)]),math.sin(a[int(v*29)])); l=(72-34*v)*k
        for s in (-1,1):
            g=h+s*(1.05-.35*v+r.uniform(-.16,.16)); e=l*r.uniform(.85,1.12); d=np.array((math.cos(g),math.sin(g))); u_=np.array((math.cos(h),math.sin(h)))
            N.append((c,c+d*e*.55,c+d*e*.95+u_*e*.20,(i+(s>0))%3))
    p.strand([st],8*k,3,(0,.4),inks={'N':.7,'Y':.4})
    for c,m,t_,j in N: p.strand([np.array(cr_open([c,m,t_],3))],(9.5 if p.simple else 8.2)*k,2.5 if not p.simple else 1.5,(.12,.55),inks={'G':(.98,.72,.55)[j],'B':(.3,.12,.05)[j],'Y':(.1,.3,.45)[j]})
    for d in (-.45,.45,0): p.strand([np.array([st[-1],st[-1]+30*k*np.array((math.sin(a[-1]+d),-math.cos(a[-1]+d)))])],8*k,2.4,(.1,.6),inks={'G':.7,'Y':.35,'B':.1})
def clove(p,x,y,ang,k=1.0,lip=True):
    T=lambda s:tf(s,x,y,k,ang)
    if lip: p.shape(T(ell(0,6,38,17)),inks={'P':.6,'R':.55},flat=.75,gap=5,n=(0,1,0),outline=0,halo=0,cross=None)
    P=closed(T("-16,-80! 8,-62 30,-34 36,-4 27,16 0,22 -25,16 -32,-6 -30,-34 -24,-58")); p.shape(P,n=(1,.3,.4),outline=4.6,halo=3,**IV)
    p.ink([T("-10,-66 10,-40 16,-8 10,14")],3.4,(.2,.4)); p.shape(T("-20,-84! -8,-74 -8,-62 -18,-60 -24,-68"),inks={'N':.6,'Y':.5},flat=.5,lines=False,outline=2.6,halo=0)
    if lip: p.shape(T("-44,4 -28,14 0,18 28,14 44,4 40,26 0,36 -40,26"),**dict(CH,outline=0,halo=0,t0=.6)); p.ink([T("-46,0 -30,13 0,18 30,13 46,0")],5,(.2,.2)); p.ink([T("-34,28 0,36 34,28")],3.2,(.3,.4))
def kitchen(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(np.hypot(xx-560,(yy-300))/900,0,1)
    a=((xx+yy)/118)%1; b=((xx-yy)/118)%1; gr=np.maximum(np.clip(1-np.abs(a-.5)*46,0,1),np.clip(1-np.abs(b-.5)*46,0,1)); ck=((np.floor((xx+yy)/118+.5)+np.floor((xx-yy)/118+.5))%2)
    p.shape(full,inks={'G':.16+.14*g+.24*ck,'B':.10+.18*g+.10*ck,'Y':.12+.05*ck,'W':.2},flat=0,tone=[(.10+.38*g+.10*ck,1)],gap=9,cross=None,outline=0,halo=0,t0=.2,duty=.6,n=(0,1,0),wob=.3)
    L=[]
    for k in range(-12,24):
        c=(k+.5)*118; L+= [[(c,0),(c-1440,1440)],[(c-0,0),(c+1440,1440)]]
    p.ink([np.array(cr_open(q)) for q in L],3.4,(0,0))
    # string of hot peppers
    p.strand(["984,-20 986,200 980,420"],8,2.6,(0,0),inks={'Y':.5,'N':.3}); r=rng(4)
    for i in range(9):
        y=20+i*44; s=1 if i%2 else -1; T=lambda q:tf(q,984+s*4,y,1.05,-s*r.uniform(28,44),s<0)
        p.shape(T("-14,-4 4,-14 20,0 24,34 16,74 -8,112! -10,74 -16,34"),inks={'R':(.95,.1),'Y':.30},n=(1,.3,.5),gap=6,t0=.4,outline=4.8,halo=3); p.shape(T("-16,2 -10,-12 -2,-26! 8,-24! 10,-12 20,2 4,8"),inks={'G':.85,'Y':.4},gap=5,n=(1,0,.3),outline=3.8,halo=0,cross=None); p.white(T("4,14 10,14 12,46 6,50"))
def torso(p):
    B=p.blob
    # far sleeve of the pushing arm comes later; bodice first
    p.shape("420,540 330,570 290,660 300,800 300,1300! 900,1300! 890,800 900,660 850,580 760,540 600,560",n=(.08,1,.3),outline=6,halo=5,**MU)
    A=closed("440,650! 600,690 756,650! 800,760 850,900 880,1300! 320,1300! 350,900 400,760")
    p.shape(A,n=(.05,1,.12),outline=5.5,halo=3,tone=[(B("780,640 900,900 900,1300 780,1300",40),.2)],**SH)
    bl={'B':.72,'G':.15}
    paint(p,[f"{600+k*46},{640} {600+k*56},{860} {600+k*62},1300" for k in range(-5,6)],19,bl,A,.62); paint(p,[f"300,{y-8} 600,{y+14} 900,{y-8}" for y in range(676,1300,50)],19,bl,A,.62)
    p.outline(A,5.5)
    for q in ("456,672 440,600 436,540","742,672 760,600 760,540"): p.shape(tube(q,[42,40,38]),n=(1,.2,.3),**dict(SH,outline=5,halo=2))
    for x in (456,742): p.shape(ell(x,684,11,11),inks={'R':.9,'Y':.3},lines=False,outline=3.6,halo=1)
def lady(p):
    B=p.blob; T=lambda s:tf(s,596,300,1.12,-7); b=lambda s,r:B([closed(T(s))],r)
    HR=dict(inks={'N':1,'B':.6,'R':.4},n=(.3,1,.5),gap=6.5,t0=.06,t1=.75,duty=.84,cross=.3,outline=6,halo=5)
    # hair mass and bun
    p.shape(T("10,-262 60,-256 92,-222 84,-184 40,-166 -20,-168 -56,-190 -54,-232 -30,-256"),**HR); p.ink([T("-40,-214 0,-240 60,-232 78,-206"),T("-34,-196 10,-214 50,-208")],3.4,(.2,.5),K=0)
    H=closed(T("0,-196 80,-186 142,-142 166,-70 170,10 158,70 130,100 -130,100 -160,66 -170,0 -164,-76 -140,-146 -80,-188")); p.shape(H,**HR)
    p.shape(T("-60,150 -66,206 -104,240 0,262 110,240 70,206 62,150"),outline=5,halo=2,tone=[(1,.32)],**SK)
    p.shape("440,520! 500,560 600,584 690,560 752,512! 790,560 760,610 690,640 600,650 500,636 430,600 410,560",n=(.1,1,.3),**dict(SH,outline=5.5,halo=3))
    for s in (-1,1):
        p.shape(T(ell(s*150,40,22,32,s*8)),outline=5,halo=3,**SK); p.shape(T(ell(s*152,92,15,18)),inks={'O':.9,'Y':.6},n=(.2,1,.5),gap=5,t0=.4,outline=4.2,halo=2)
    F=closed(T("0,-150 70,-140 116,-100 130,-40 134,20 154,76 146,130 104,170 50,186 0,190 -50,186 -104,170 -146,130 -154,76 -134,20 -130,-40 -116,-100 -70,-140"))
    ck=b("-140,60 -90,40 -60,90 -90,140 -140,120",18)+b("140,60 90,40 60,90 90,140 140,120",18)
    p.shape(F,n=(.1,1,.14),outline=6,halo=3,tone=[(b("-130,-150 130,-150 130,-100 -130,-100",14),.28),(ck,-.12),(b("-70,150 70,150 60,196 -60,196",12),-.3)],tint={'R':ck*.7},**SK)
    p.ink([T("-46,176 0,186 46,176")],4,(.3,.3))
    # open eye taking aim, the other screwed shut
    p.shape(T(ell(-56,-30,44,42)),outline=0,halo=0,tone=[(1,.12)],**dict(SK,gap=6)); p.shape(T(ell(-56,-30,35,38)),inks={'W':1},flat=.1,lines=False,outline=5,halo=2)
    p.shape(T(ell(-60,-12,17,18)),inks={'G':.8,'Y':.4},flat=.6,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(-60,-9,9.5,10))); p.white(T(ell(-66,-16,4,4.4)))
    p.ink([T("-92,-44 -110,-54 -118,-66"),T("-88,-56 -102,-70 -104,-84")],5,(0,.5)); p.ink([T("-84,14 -56,24 -28,12")],4,(.3,.3))
    p.ink([T("26,-34 56,-14 96,-30"),],9,(.12,.12)); p.ink([T("30,-48 24,-58 22,-68"),T("92,-20 108,-14 122,-18"),T("92,-34 110,-36 122,-46"),T("34,-10 56,0 88,-10")],4.4,(.05,.5))
    p.ink([T("-104,-74 -76,-92 -32,-84")],13,(.3,.5)); p.ink([T("24,-72 60,-76 104,-62")],14,(.2,.5))
    # grin with the tongue of concentration
    M=closed(T("-64,86! -30,104 10,108 52,96 78,70! 74,112 44,140 0,146 -40,128")); p.fillK(M)
    p.shape(T("-60,88! -30,104 10,108 52,96 74,74! 70,92 50,114 10,124 -32,118!"),inks={'W':1},flat=.05,lines=False,outline=3,halo=0); p.ink([T("-22,108 -22,118"),T("14,109 14,122"),T("46,100 48,113")],3,(0,0))
    p.outline(M,5.5)
    p.shape(T("36,112 62,92 90,92 108,112 104,136 82,142 58,136 40,138"),inks={'R':(.72,.3),'P':.6},n=(.3,1,.5),gap=6,t0=.38,cross=.8,outline=5,halo=2); p.ink([T("60,120 78,112 94,116")],3.6,(.2,.4))
    p.ink([T("-76,74 -66,86 -56,96"),T("70,62 84,68 90,80")],5,(.2,.3))
    # little turned-up nose, freckles
    N=closed(T("0,-10 14,20 30,34 28,54 8,62 -14,58 -28,48 -26,30 -12,18")); p.shape(N,inks={'P':(.55,.3),'R':(.16,.38)},n=(.1,1,.4),gap=6.5,t0=.42,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("-12,14 -27,30 -28,48 -13,58 8,62 28,54 30,34 18,22")],5.2,(.2,.2)); p.ink([T("-14,52 -8,46 0,50"),T("8,53 14,46 22,50")],4,(.2,.2)); p.white(T(ell(-8,30,6,7)))
    if not p.simple:
        for x,y in ((-104,52),(-88,64),(-108,76),(-80,46),(88,46),(104,58),(118,46),(108,74)): p.fillK(T(ell(x,y,3,3,0,12)))
    # fringe and red band
    Fr=closed(T("-4,-190! 70,-184 132,-140 150,-70 146,-10! 134,-50 116,-98 64,-130 10,-138 -44,-132 -102,-108 -132,-52 -142,-6! -154,-70 -138,-140 -80,-184"))
    p.shape(Fr,**dict(HR,halo=2)); p.ink(comb([T("0,-180 70,-160 138,-60"),T("0,-140 60,-134 130,-70")],7,3),3,(.2,.6),clip=Fr,K=0); p.ink(comb([T("-6,-180 -76,-160 -142,-60"),T("-10,-140 -60,-132 -128,-70")],7,4),3,(.2,.6),clip=Fr,K=0)
    p.shape(T("-150,-96! -120,-160 -60,-190 10,-198 80,-188 132,-150 154,-90! 144,-66! 116,-118 70,-150 10,-162 -56,-156 -108,-124 -138,-70!"),n=(.2,1,.4),**dict(RED,outline=5.5,halo=2))
    p.shape(T("40,-176 74,-224 116,-236 122,-196 96,-168 60,-164"),n=(1,1,.4),**dict(RED,outline=5.5,halo=3)); p.shape(T("36,-178 14,-226 34,-262 66,-240 62,-200 52,-172"),n=(1,.4,.4),**dict(RED,outline=5.5,halo=3)); p.shape(T(ell(48,-176,19,17)),n=(.3,1,.5),**dict(RED,outline=5,halo=2))
    p.ink([T("58,-184 80,-206 104,-216"),T("46,-190 40,-216 42,-238")],3.6,(.1,.5))
def dartarm(p):
    k=dict(SK,gap=6.5,outline=5,halo=3)
    p.shape(tube("180,664 206,590 236,512",[112,100,66]),n=(1,.4,.35),**dict(k,outline=6))
    p.shape("440,552 350,570 260,620 170,650! 104,640 90,690 112,744 190,772 280,762 360,740 420,700",n=(.3,1,.14),outline=6,halo=4,**MU)
    p.shape("104,612! 150,640 220,640 262,612! 280,652! 230,690 140,692 92,656!",n=(.1,1,.4),**dict(SH,outline=5.5,halo=3)); p.ink(["380,600 300,660 240,720","330,590 260,640","400,660 330,700 280,740"],4.2,(.2,.6))
    sprig(p,300,540,2,310,1.42,-.25,3)
    for q,w in (("204,478 178,436 160,392",(32,30,24)),("220,466 206,408 204,360",(34,32,26)),("240,460 244,402 262,358",(35,33,26)),("262,470 290,430 316,418",(35,33,26))): p.shape(tube(q,w),**k)
    p.shape("196,500 206,470 236,452 266,462 280,492 272,526 250,552 216,552 200,530",**dict(k,outline=0,halo=0)); p.ink(["202,546 192,506 196,478"],5,(.1,.3))
    p.shape(tube("246,524 288,496 306,446",[36,36,27]),**k); p.shape(ell(309,438,8,11,15),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False); p.shape(ell(318,414,11,8,-14),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
def table(p):
    B=p.blob
    p.shape("-30,1196! 1110,1196! 1110,1470! -30,1470!",inks={'R':(.46,.1),'Y':.62,'N':.18},flat=.32,n=(.02,1,0),gap=9,t0=.24,cross=None,outline=5.5,halo=4,wob=1.2)
    p.ink(["-20,1262 540,1258 1100,1262","-20,1372 540,1370 1100,1372"],5,(0,0))
    p.shape("20,1370 200,1346 800,1346 1070,1366 1090,1400 700,1412 200,1410",inks={'R':.5,'Y':.6,'N':.7},flat=.85,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    p.shape("90,1212! 990,1212! 1050,1334! 24,1334!",n=(.02,1,.05),outline=6,halo=4,tone=[(B("240,1230 960,1230 960,1320 240,1320",26),.6)],**WD)
    p.shape("24,1334! 1050,1334! 1050,1378! 24,1378!",n=(0,1,0),flat=.6,outline=5.5,halo=0,**WD)
def leg(p,T,k=1):
    for q in ("8,-60 -30,-96 -52,-120","8,-60 10,-112 4,-146","8,-60 44,-96 66,-112"):
        p.shape(T(tube(q,[25,23,18])),**YE); e=resamp(q,20); d=e[-1]-e[-3]; a=math.degrees(math.atan2(d[1],d[0])); p.shape(tf(tf("-4,-8! 24,0! -4,8!",0,0,1,a),*T([tuple(e[-1])])[0][:2]),inks={'W':.7,'Y':.3,'N':.2},lines=False,outline=3.6,halo=1)
    p.shape(T(tube("0,30 -2,-20 8,-62",[34,28,32])),**YE); p.ink([T("-12,6 0,12 12,6"),T("-12,-12 0,-6 12,-12"),T("-10,-30 2,-24 16,-30")],3.4,(.2,.2))
def farleg(p):
    p.shape("790,1010 830,960 864,890 876,846 918,846 934,900 916,1000 880,1060",n=(1,.6,.4),outline=5.5,halo=4,tone=[(1,.12)],**CH)
def chicken(p):
    B=p.blob
    # neck and body
    p.shape(tube("420,1080 300,1086 218,1010 206,880",[180,150,104,92]),n=(.5,1,.4),outline=6,halo=5,**CH)
    p.ink(["168,1000 196,1014 224,1010","190,1056 222,1062 250,1044","250,1098 280,1096 300,1074"],4,(.2,.4))
    bd=closed("330,1190 296,1096 326,1000 396,926 496,880 610,866 724,884 826,932 896,1006 926,1096 906,1194 844,1262 724,1294 560,1300 420,1274")
    p.shape(bd,n=(.08,1,.10),outline=6.5,halo=5,tone=[(B("420,1240 860,1240 860,1310 420,1310",16),-.25),(B("560,960 640,930 710,960 680,1020 590,1020",16),.38)],**CH)
    # goose pimples, quite literally
    r=rng(5); h=[]
    for i in range(60):
        x=r.uniform(330,890); y=r.uniform(910,1250)
        if ((x-612)/270)**2+((y-1085)/180)**2<1 and abs(x-625)+abs(y-975)>110: h.append([(x-6,y),(x,y-6),(x+6,y)])
    if not p.simple: p.ink(h,3.4,(.2,.2))
    wing(p)
def drum(p):
    # near drumstick
    leg(p,lambda s:tf(s,1010,900,.86,6))
    p.shape("664,1130 700,1054 780,1008 866,988 936,956 992,900 1024,902 1034,930 1006,994 964,1086 902,1178 810,1222 716,1206",n=(.5,1,.13),outline=6.5,halo=4,**CH); p.ink(["700,1180 760,1206 820,1196","986,904 1008,914 1030,908"],4.4,(.2,.4))
    clove(p,846,1096,22,1.0); sprig(p,696,1200,8,160,1.05,.2,9); p.ink(["666,1198 690,1208 714,1200"],5,(.2,.2))
def wing(p):
    # wing, hand on heart
    p.shape(tube("440,1050 480,1140 410,1204",[92,86,66]),n=(.6,1,.4),outline=6,halo=4,**CH)
    for q in ("410,1204 360,1206 316,1184","410,1216 362,1232 318,1226","416,1226 380,1254 344,1262"): p.shape(tube(q,[34,30,20]),**dict(CH,outline=5,halo=2,gap=6.5))
    p.shape("396,1186 430,1180 446,1206 430,1236 400,1236 388,1210",outline=0,halo=0,**CH); p.ink(["452,1110 462,1136 446,1160"],4.2,(.3,.4))
    # last feathers: a stole round the neck
    FT=dict(inks={'W':(1,-.4),'B':(0,.3),'N':(0,.2)},n=(1,.6,.4),gap=6,t0=.5,cross=None,outline=5,halo=3)
    for q in ("150,898! 130,930 100,944 82,980! 124,976 160,952 176,920!","262,898! 286,926 316,934 336,966! 296,968 258,950 240,920!","176,910! 164,946 150,968 150,1008! 184,984 204,950 204,916!","236,912! 250,946 268,964 272,1000! 238,982 214,952 208,918!"): p.shape(q,**FT)
    p.shape("140,884 170,866 210,860 250,866 278,886 262,916 210,928 156,916",**dict(FT,n=(.1,1,.4)))
    chead(p)
def chead(p):
    T=lambda s:tf(s,212,806,1.12,6)
    WH=dict(inks={'W':(1,-.4),'B':(0,.3),'N':(0,.22)},n=(.1,1,.4),gap=7,t0=.44,cross=.9,outline=5.5,halo=4)
    p.shape(T("-56,-46 -74,-86 -48,-106 -34,-84 -30,-124 0,-128 6,-92 30,-120 54,-100 40,-66 20,-44"),n=(.4,1,.4),**dict(RED,outline=5.5,halo=4,gap=7))
    p.shape(T("-6,-72 42,-60 66,-20 64,26 40,60 0,72 -44,60 -68,24 -68,-24 -46,-60"),**WH)
    # wattles, beak ajar
    p.shape(T("30,52 50,56 58,84 44,104 28,92 22,68"),n=(.4,1,.4),**dict(RED,outline=5,halo=3,gap=6)); p.shape(T("6,54 24,60 28,90 12,106 -4,92 -6,68"),n=(.4,1,.4),**dict(RED,outline=5,halo=3,gap=6))
    p.shape(T("6,28! 40,40 84,58 108,72! 84,84 40,78 4,60!"),**YE); p.fillK(closed(T("4,14! 60,14 112,6! 104,44 98,66! 60,54 4,46!"))); p.shape(T("20,40 50,28 82,34 94,50 80,58 50,50 24,50"),inks={'R':.8,'P':.4},flat=.3,lines=False,outline=3.4,halo=0)
    p.shape(T("-4,20! 6,-8 36,-18 74,-20 124,-2 134,8! 90,18 40,24!"),**YE); p.ink([T("44,-8 54,-4 62,-6")],4.4,(.2,.2)); p.white(T("30,-8 66,-12 90,-6 60,-4"))
    for cx,cy,a,c in ((-26,-22,29,33),(30,-32,31,37)):
        p.shape(T(ell(cx,cy,a,c)),inks={'W':1},flat=.1,lines=False,outline=5,halo=2); p.fillK(T(ell(cx+11,cy-15,9.5,10.5))); p.white(T(ell(cx+8,cy-19,3.4,3.4))); p.ink([T([(cx-22,cy+32),(cx,cy+41),(cx+20,cy+34)])],3.8,(.3,.3))
    p.ink([T("-58,-58 -40,-70 -20,-66"),T("18,-82 38,-86 56,-74")],7,(.2,.4))
def odori(p):
    B=p.blob
    for a in ((446,948,-26,150,1.05),(530,914,-6,176,1.1),(838,1010,30,120,.95) if False else (400,1010,-52,120,.95)): sprig(p,*a)
    for x,y,s in ((446,950,-12),(530,916,-4),(400,1012,-22)): p.ink([tf("-22,-2 0,8 22,-2",x,y,1,s)],5,(.2,.2))
    for a in ((500,1040,-12,1.0),(600,1140,-4,1.05)): clove(p,*a)
def push(p):
    k=dict(SK,gap=6.5,outline=5.5,halo=3)
    # crater under the clove
    p.ink(["566,970 594,1010 644,1022 694,1006 720,966","586,1034 640,1046 692,1032","540,944 520,968","722,934 742,954","590,930 566,934"],5,(.25,.35))
    clove(p,644,992,18,1.12)
    # upper arm, forearm
    p.shape(tube("996,650 930,700 850,752",[136,120,88]),n=(.5,1,.35),**dict(k,outline=6))
    # fingers curled, then the pushing one
    for q,w in (("884,800 868,848 888,868",(44,42,34)),("850,806 826,862 850,886",(48,46,38)),("812,800 780,860 806,886",(50,48,40))): p.shape(tube(q,w),**k)
    p.shape(tube("776,786 716,838 660,908",[62,54,42]),**k)
    p.shape(ell(664,902,14,17,38),inks={'P':.25,'W':.6},outline=3.4,halo=0,lines=False)
    p.shape("744,770 790,712 850,694 902,720 914,776 898,812 860,822 812,822 774,816",n=(.2,1,.2),outline=0,halo=0,**{a:v for a,v in k.items() if a not in('outline','halo')})
    p.ink(["742,776 780,722 830,696"],5.5,(.1,.2)); p.ink(["796,812 806,794 822,790","834,816 846,798 860,796","872,810 882,796 894,794","738,812 730,820 734,834","722,832 716,842 720,852"],4.2,(.2,.4))
    p.shape(tube("822,712 766,716 722,754",[50,46,34]),**k); p.shape(ell(728,749,12,10,-40),inks={'P':.25,'W':.6},outline=3.2,halo=0,lines=False)
    p.shape("760,548 850,566 950,580 1050,600 1094,650 1086,740 1010,766! 970,716 910,668 846,646! 806,650 772,646",n=(-.3,1,.16),outline=6,halo=4,**MU)
    p.shape("888,628! 930,650 984,712 1000,768! 970,790! 936,734 890,690 856,668!",n=(1,-.6,.4),**dict(SH,outline=5.5,halo=3)); p.ink(["800,580 860,620 890,650","880,590 960,620 1010,680","940,600 1010,630 1050,680"],4.2,(.2,.6))
def front(p):
    B=p.blob; sh=dict(inks={'R':.5,'Y':.6,'N':.7},flat=.85,gap=7,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    p.shape("80,1408 200,1394 330,1400 380,1416 300,1430 120,1430",**sh)
    # a head of garlic
    T=lambda s:tf(s,176,1352,1.0,-8)
    for q in ("0,-60 -40,-46 -78,-10 -80,30 -50,56 0,60","0,-60 40,-46 78,-10 80,30 50,56 0,60","0,-62 -30,-30 -44,14 -30,54 0,64 30,54 44,14 30,-30"): p.shape(T(q),n=(.3,1,.3),outline=5.5,halo=3,**IV)
    p.shape(T("-22,-46! -10,-70 -12,-104! 8,-110! 12,-72 24,-46! 0,-54"),n=(1,.2,.3),outline=5,halo=2,**IV); p.ink([T("-10,-40 -20,0 -12,44"),T("10,-40 20,0 12,44"),T("-50,-20 -60,14 -46,40"),T("50,-20 60,14 46,40")],3.4,(.2,.5))
    # the rest of the rosemary, waiting its turn
    p.shape("650,1420 800,1398 1040,1398 1060,1424 860,1440 680,1440",**sh)
    for x,y,a,L in ((1050,1404,-82,300),(1056,1384,-92,320),(1060,1420,-88,270)): sprig(p,x,y,a,L,1.25,.12,5)

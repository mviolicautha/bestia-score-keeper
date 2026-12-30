"""Al Balzello: chi aspetta la lepre, e la lepre."""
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
def ticks(p,P,n,seed,flow,avoid=None,L=20,w=3):
    '''peli corti sparsi dentro la sagoma, nel verso flow(x,y)'''
    r=rng(seed); P=P[0] if isinstance(P,list) else P; m=p.lowmask([P]); m=gblur(m,14/LR)
    if avoid is not None: m=m*(1-gblur(p.lowmask([avoid]),4)*1.5)
    x0,y0=P.min(0); x1,y1=P.max(0); h=[]
    while len(h)<n:
        x,y=r.uniform(x0,x1),r.uniform(y0,y1); i,j=int(np.clip(y/LR,0,p.lh-1)),int(np.clip(x/LR,0,p.lw-1))
        if m[i,j]<.92: n-=.05; continue
        dx,dy=flow(x,y); d=math.hypot(dx,dy)+1e-6; dx,dy=dx/d*L*r.uniform(.7,1.4),dy/d*L*r.uniform(.7,1.4)
        for k in range(r.integers(2,4)): u=k*8; h.append([(x-dy/L*u,y+dx/L*u),(x+dx*.5-dy/L*u*1.05,y+dy*.5+dx/L*u*1.05+2),(x+dx-dy/L*u*.8,y+dy+dx/L*u*.8)])
    if h: p.ink(h,w,(.15,.6))
SK=dict(inks={'P':(.62,.35),'R':(.05,.26)},gap=7,t0=.40,t1=1.15,duty=.6,cross=.85)
HR=dict(inks={'N':(.26,.34),'Y':(.50,.15),'R':(.16,.18)},gap=7.5,t0=.36,t1=1.12,duty=.62,cross=.8)
WH=dict(inks={'W':(1,-.35),'N':(0,.34),'Y':(.03,.12)},gap=7.5,t0=.46,t1=1.2,duty=.6,cross=.95)
FELT=dict(inks={'N':(.62,.35),'Y':.45,'R':.20,'G':.10},gap=7.5,t0=.22,t1=1.02,duty=.7,cross=.52)
SUN=(262,470,236)
def draw(S):
    p=Press(1080,1440,S,seed=40)
    sky(p); hare(p); bush(p,0); hunter(p); bush(p,1); gun(p); bush(p,2); berries(p); grass(p)
    return p
def sky(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; x0,y0,R=SUN
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(1-yy/740,0,1); h=np.clip((yy-220)/520,0,1)
    p.shape(full,inks={'B':.06+.86*g**1.15,'G':.04+.30*g,'Y':.78*h,'R':.34*h**1.4,'W':.2*h},flat=0,tone=[(.14+.50*g,1)],gap=9.5,cross=None,outline=0,halo=0,t0=.18,duty=.62,n=(0,1,0),wob=.6)
    p.shape(ell(x0,y0,R,R,0,110),inks={'R':(.86,.1),'Y':.55},n=(0,1,.05),flat=.30,tone=[(np.clip((yy-y0)/R,-1,1),.32)],gap=9,t0=.22,cross=None,outline=6,halo=6)
    # stracci di nuvola davanti al sole
    cl=dict(inks={'W':(.9,-.3),'Y':(.2,.2),'R':(.06,.2)},n=(0,1,.4),gap=7,t0=.4,cross=None,outline=4.6,halo=3)
    for q in ("-40,560! 60,540 130,548 190,530 270,536 330,552! 260,566 170,572 90,584 -40,588!","380,330! 440,316 500,322 560,306 620,312 650,326! 580,342 500,346 430,346!","940,240! 1000,222 1060,226 1110,214! 1110,262! 1040,262 980,256!"): p.shape(q,**cl)
    p.shape("-30,820! 90,770 220,790 360,840 520,800 700,760 860,790 980,770 1110,790! 1110,1100! -30,1100!",inks={'B':(.55,.35),'G':(.25,.2),'R':.10},n=(.2,1,.1),gap=8,t0=.25,outline=4,flat=.44,cross=.8)
    for x,y,w,h in ((1046,800,40,170),(1000,806,30,110),(560,810,28,96)): cypress(p,x,y,w,h)
    p.shape("-30,960! 200,930 460,960 700,930 900,950 1110,920! 1110,1470! -30,1470!",inks={'G':(.66,.3),'B':(.10,.25),'Y':.55},n=(-.12,1,.05),gap=9,t0=.24,outline=4,flat=.40,cross=.8,tone=[(B('0,1300 1080,1300 1080,1500 0,1500',80),.25)])
def hare(p):
    B=p.blob
    p.shape("560,1330 700,1300 960,1296 1080,1316 1090,1344 900,1364 680,1364",inks={'B':.6,'G':.8,'N':.6},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    # codino
    p.shape(furry("990,1060 1030,1040 1066,1062 1070,1104 1040,1132 1000,1120",20,12,.4,4),n=(.3,1,.5),outline=5,halo=4,**WH)
    # piede lontano
    p.shape("720,1220 700,1262 650,1290 624,1316 640,1334! 780,1330! 820,1280 810,1220",n=(.2,1,.4),mix=(.75,.4),outline=5.5,halo=4,**HR)
    # braccio lontano: indica
    p.shape(tube("760,724 690,806 640,772 604,704",[92,84,66,54]),n=(.5,1,.4),outline=5.5,halo=5,**HR)
    # collo e corpo
    p.shape(tube("884,540 872,620 850,730",[150,150,170]),n=(.4,1,.4),outline=6,halo=4,**HR)
    BD=furry("760,610 716,680 694,780 690,890 700,990 690,1090 716,1180 800,1230 920,1226 1000,1160 1016,1050 986,930 948,810 912,700 870,610",26,13,.7,2,[(.03,.30),(.55,.97)])
    p.shape(BD,n=(.4,1,.4),outline=6,halo=6,**HR)
    BL=furry("770,650 730,720 712,820 712,930 724,1040 716,1130 760,1190 830,1180 856,1080 852,940 846,800 830,690",24,12,.6,3,[(.45,1)])
    p.shape(BL,n=(.4,1,.35),outline=0,halo=0,**WH)
    ticks(p,BD,16,5,lambda x,y:(-.1,1),BL,24,3.4); p.ink(["748,760 762,780 758,800","800,840 812,862 806,884","756,1060 770,1084 766,1104","790,1110 802,1130 798,1150"],3.4,(.2,.5))
    # coscia e piedone vicino
    p.shape(furry("870,1010 800,1060 780,1140 806,1220 870,1260 950,1262 1010,1210 1030,1120 1000,1040 940,1000",24,11,.7,6,[(.02,.35),(.6,.98)]),n=(.4,1,.4),outline=6,halo=4,**HR)
    p.shape("980,1220 1016,1262 1010,1312 984,1336! 760,1340! 704,1334 690,1306 716,1282 780,1276 850,1266 900,1236",n=(.15,1,.5),outline=6,halo=4,**HR)
    p.ink(["736,1284 726,1304 734,1330","776,1278 766,1302 772,1330"],5,(.1,.2)); p.ink(["860,1250 910,1246 950,1226"],4,(.2,.6))
    p.ink(comb(["860,1040 820,1080 806,1140","910,1050 890,1100 880,1160","970,1060 970,1120 950,1180"],14,3,trim=.45),3.2,(.2,.6))
    hhead(p)
    # braccio vicino: si tiene la pancia
    A=furry(tube("878,716 944,810 936,904 860,934 800,926",[104,100,86,72,62]),24,10,.6,7,[(.02,.40)])
    p.shape(A,n=(.4,1,.4),outline=6,halo=5,**HR)
    for q in ("806,898 770,888 744,894","796,920 756,920 730,930","802,944 766,952 744,966"): p.shape(tube(q,[36,36,30]),n=(.1,1,.4),outline=4.8,halo=3,**HR)
    p.shape("850,894 806,884 784,912 790,948 830,964 860,950",n=(.1,1,.3),outline=0,halo=0,**HR); p.ink([q for q in ("858,895 826,886 804,884","800,962 830,968 862,962")],5,(.1,.3))
    p.ink(["884,760 910,800 916,840","920,780 936,820 934,850"],3.4,(.2,.6))
def pointing(p):
    k=dict(HR,outline=5,halo=4)
    p.shape(tube("600,716 574,680 556,640",[34,32,24]),n=(.6,1,.4),**k)
    for q in ("620,690 600,668 606,650","642,700 628,676 632,658"): p.shape(tube(q,[34,34,28]),n=(.4,1,.4),**k)
    p.shape("576,712 594,688 622,680 650,696 652,730 626,752 592,746",n=(.4,1,.4),outline=0,halo=0,**HR); p.ink(["578,700 584,734 604,752","656,696 656,728 648,748"],5,(.1,.2)); p.shape(tube("618,730 598,716 590,700",[28,28,22]),n=(.4,1,.4),**k)
def hhead(p):
    B=p.blob; T=lambda s:tf(s,806,500,1.10,-6); b=lambda s,r:B([closed(T(s))],r)
    pk=dict(inks={'P':(.60,.3),'R':(.14,.25)},gap=7,t0=.4,cross=.9)
    # orecchie: una ritta, una che ride anche lei; punte nere
    def ear(c,w,inner,wi,tip,sd):
        P=tube(T(c),w,(1,1.6)); p.shape(P,n=(1,.35,.5),outline=6,halo=5,**HR)
        q=resamp(T(c),70); m=len(q); a=int(m*tip); Q=tube(q[a:],[v*1.1 for v in np.interp(np.linspace(tip,1,6),np.linspace(0,1,len(w)),w)],(0,1.6)); clip=P
        I=tube(T(inner),wi,(1,1.6)); p.shape(I,n=(1,.35,.4),outline=4,halo=0,**pk)
        t=q[-1]-q[-6]; t=t/np.hypot(*t); o=np.array((-t[1],t[0])); W=np.interp(tip,np.linspace(0,1,len(w)),w)/2+3; e=q[a]
        z=[tuple(e+o*u*W+t*(16 if i%2 else -8)) + (1,) for i,u in enumerate(np.linspace(-1,1,9))]; far=q[-1]+t*70
        J=np.array([v[:2] for v in z]+[tuple(far+o*W*1.6),tuple(far-o*W*1.6)]); m_,bb=p._ribbon([(resamp(np.array([e,far]),30),np.full(30,W*2.4))],P,target=1)
        a0,b0,c0,d0=bb; mk=p.mask([J],bb)*p.mask([P],bb); p.K[b0:d0,a0:c0]*=1-mk
        for k in INKS: p.C[k][b0:d0,a0:c0]=p.C[k][b0:d0,a0:c0]*(1-mk)+{'N':.95,'B':.75}.get(k,0)*mk
        p.outline(P,6)
    ear("-6,-84 -20,-190 -70,-270 -150,-286",[70,92,86,52],"-10,-120 -24,-196 -66,-252",[34,44,34],.80,1)
    ear("66,-80 92,-190 104,-290 92,-372",[74,100,92,56],"74,-120 92,-200 100,-290",[40,54,36],.78,2)
    # mascella, bocca spalancata
    J=closed(T("110,30 96,90 60,140 10,176 -46,186 -88,166 -104,130! -70,110 -40,60 20,30")); p.shape(J,n=(.3,1,.4),outline=6,halo=5,**WH)
    M=closed(T("-118,48! -60,52 0,40 58,44! 56,92 20,136 -34,154 -78,142 -96,116!")); p.shape(M,inks={'N':1,'R':.75},flat=1.15,t0=0,t1=.6,gap=4,cross=None,outline=6,halo=0)
    p.shape(T("34,104 0,92 -36,98 -66,118 -76,140 -34,154 14,140"),inks={'R':(.70,.25),'P':.5},n=(.2,1,.5),gap=6,t0=.35,outline=4,halo=0,cross=None); p.ink([T("-50,128 -26,118 6,116")],3.4,(.2,.4))
    p.shape(T("-108,52! -66,58! -70,100! -86,106 -104,98!"),inks={'W':1,'Y':.05},flat=.05,lines=False,outline=4.4,halo=0); p.shape(T("-68,58! -36,54! -42,92! -56,98 -70,96!"),inks={'W':1,'Y':.05},flat=.05,lines=False,outline=4.4,halo=0)
    # cranio
    U=furry([tuple(v) for v in T("40,-112 100,-84 134,-20 128,50 92,96! 74,60 30,48 -20,54 -70,62 -112,58 -146,36 -156,6 -138,-22 -106,-44 -70,-76 -20,-106")],22,11,.6,9,[(.80,.985)])
    p.shape(U,n=(.3,1,.38),outline=6.5,halo=5,tint={'R':b("50,0 96,0 100,40 60,46",14)*.3},**HR)
    # muso bianco a cuscinetti
    p.shape(T("-20,52 -26,14 -60,-4 -110,-14 -146,2 -156,20 -142,40 -112,58 -70,63"),n=(.3,1,.4),outline=0,halo=0,**WH); p.ink([T("-140,-20 -157,6 -146,36 -112,59 -70,63 -20,54 6,50"),T("-124,22 -112,44 -98,58")],6,(.15,.25))
    p.shape(T("-166,-10 -150,-30 -126,-28 -118,-12 -130,8 -152,8"),inks={'R':(.62,.2),'P':.5},n=(.2,1,.5),gap=6,outline=5,halo=2); p.white(T(ell(-150,-16,6,4,-20))); p.ink([T("-138,8 -132,20 -122,26")],5,(.1,.3))
    p.fillK(T(ell(-80,24,4,4))); p.fillK(T(ell(-60,34,4,4))); p.fillK(T(ell(-58,14,4,4)))
    p.ink([T(q) for q in ("-60,14 -10,-2 60,10","-58,26 0,22 62,44","-64,36 -10,48 40,78","-110,8 -160,-34 -214,-46","-112,18 -170,4 -226,8")],3,(.02,.7))
    # occhi che lo guardano, pieni di lacrime
    for cx,cy,rx,ry in ((-70,-62,24,36),(12,-50,38,45)):
        p.shape(T(ell(cx,cy+2,rx+8,ry+9)),outline=0,halo=0,n=(.3,1,.3),tone=[(1,-.12)],**HR)
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.4,halo=1)
        p.fillK(T(ell(cx-rx*.42,cy+ry*.20,rx*.36,ry*.38))); p.white(T(ell(cx-rx*.54,cy+ry*.05,rx*.12,ry*.12)))
        p.shape(T([(cx-rx-4,cy+ry*.52,1),(cx-rx*.3,cy+ry*.60),(cx+rx*.4,cy+ry*.52),(cx+rx+4,cy+ry*.36,1),(cx+rx*.7,cy+ry+4),(cx-rx*.6,cy+ry+6)]),n=(.3,1,.3),**dict(HR,outline=0,halo=0)); p.ink([T([(cx-rx-6,cy+ry*.48),(cx-rx*.3,cy+ry*.6),(cx+rx*.4,cy+ry*.52),(cx+rx+6,cy+ry*.3)])],5,(.15,.15))
    p.ink([T("-20,-104 10,-112 40,-100")],7,(.2,.4))
    for x,y,a,k in ((74,-52,-34,1.25),(158,-88,-36,1.1),(88,8,14,1.05)): p.shape(T(tf('-16,0 -6,-11 8,-9 28,0! 8,9 -6,11',x,y,k,a+180)),inks={'W':1,'B':.14},flat=.15,lines=False,outline=4,halo=2)
def lf(p,x,y,a,L,w,sh,yel=.5):
    c,s=math.cos(a),math.sin(a); q=[(0,0,1),(L*.28,-w*.50),(L*.62,-w*.46),(L,0,1),(L*.62,w*.46),(L*.28,w*.50)]; F=lambda q:[(x+u*c-v*s,y+u*s+v*c,*r) for u,v,*r in q]
    p.shape(F(q),inks={'G':(.52+.30*sh,.25),'Y':yel,'B':(.04+.24*sh,.15)},n=(-s*.6+c*.5,c*.6+s*.5,.3),gap=6,t0=.42-.30*sh,t1=1.05-.1*sh,duty=.66,cross=None,outline=(2.4 if p.simple else 3.8),halo=2)
    p.ink([F([(L*.04,0),(L*.5,L*.02),(L*.86,0)])],3,(.05,.5))
BUSH=closed("-60,1460! -60,900 -20,800 70,740 180,700 320,690 450,720 560,760 640,850 670,980 650,1120 690,1240 660,1360 640,1460!")
def bush(p,k):
    """foglie a squame, dall'alto in basso, ognuna copre il gambo di quella sopra. k: 0 dietro, 1 sotto la faccia, 2 davanti al fucile"""
    r=rng(11+k); inside=lambda x,y:(lambda P:sum(((P[i,1]>y)!=(P[i-1,1]>y)) and x<(P[i-1,0]-P[i,0])*(y-P[i,1])/(P[i-1,1]-P[i,1]+1e-9)+P[i,0] for i in range(len(P)))%2)(BUSH[::6])
    ya,yb={0:(716,900),1:(880,960),2:(950,1500)}[k]; st=46
    if k==0: p.shape(BUSH,inks={'G':.95,'B':.7,'N':.4},flat=1.1,gap=6,t0=.1,n=(1,.4,0),cross=.4,outline=6,halo=5)
    y=ya; j=0
    while y<yb:
        xs=np.arange(-40+(j%2)*28,700,56); r.shuffle(xs)
        for x in xs:
            X=x+r.uniform(-12,12); Y=y+r.uniform(-12,12)
            if not inside(X,Y): continue
            if k==1 and 90<X<480 and Y<950: continue
            if k==2 and X<452 and Y<858+(X-34)*.349+112: continue
            a=math.atan2(Y-1500,X-300)+r.uniform(-.55,.55); a=a if abs(X-300)<250 else a+(.35 if X>300 else -.35)
            sh=np.clip(.10+(X-60)/900+(Y-780)/1300+r.uniform(-.14,.14),0,1)
            lf(p,X,Y,a,r.uniform(84,112),r.uniform(40,50),sh,r.uniform(.35,.75)*(1-.4*sh))
        y+=st; j+=1
def berries(p):
    for x,y,s in ((250,1110,1.0),(92,1230,1.1),(420,1220,1.0),(560,1100,.95),(330,1360,1.05),(150,1050,.8),(620,1290,.9)):
        for dx,dy in ((-17,-8),(16,-12),(0,14)): p.shape(ell(x+dx*s,y+dy*s,17*s,17*s),inks={'R':(.92,.1),'Y':.35},n=(.3,1,.5),gap=5.5,t0=.35,cross=None,outline=4,halo=3); p.white(ell(x+dx*s-5,y+dy*s-6,4*s,3.4*s,-30))
def hunter(p):
    B=p.blob; T=lambda s:tf(s,300,690,1.0,-4); b=lambda s,r:B([closed(T(s))],r)
    # faccia nell'ombra della tesa, rivolta a sinistra
    p.shape(T("120,-40 150,-60 176,-40 172,10 146,50 116,50"),n=(.1,1,.4),outline=5,halo=4,**SK); p.ink([T("132,-30 156,-40 158,-4 140,24")],4,(.2,.5))
    F=closed(T("-120,-110 0,-130 110,-110 138,-20 130,80 90,180 0,220 -80,200 -120,130 -134,60 -128,0 -132,-60"))
    p.shape(F,n=(.1,1,.3),outline=6.5,halo=4,tone=[(b("-150,-130 160,-130 160,-62 -150,-62",14),.42)],tint={'R':b("20,30 80,20 100,70 40,90",20)*.45},**SK)
    p.shape(T("96,-90! 134,-96! 136,-20 124,40! 112,20 104,34! 98,-20"),inks={'R':(.55,.2),'Y':.75,'N':.12},n=(1,.2,.3),gap=6,t0=.3,outline=4.5,halo=2,cross=None)
    # occhi furbi: palpebra a mezz'asta, pupille tutte da una parte
    for cx,cy,rx,ry in ((-92,-22,30,32),(4,-16,46,38)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.2,halo=1); p.fillK(T(ell(cx-rx*.52,cy+6,11,12))); p.white(T(ell(cx-rx*.52-4,cy+1,3.6,4)))
        L=T([(cx-rx-5,cy-ry*.02,1),(cx-rx*.7,cy-ry*.9),(cx,cy-ry*1.2),(cx+rx*.7,cy-ry*.9),(cx+rx+5,cy-ry*.12,1),(cx,cy-ry*.20)]); p.shape(L,n=(.1,1,.4),**dict(SK,outline=5,halo=0,t0=.2)); p.ink([T([(cx-rx-7,cy-1),(cx,cy-ry*.20),(cx+rx+8,cy-ry*.14)])],6.5,(.1,.1))
        p.ink([T([(cx-rx*.8,cy+ry*.9),(cx,cy+ry+9),(cx+rx*.8,cy+ry*.85)])],4,(.3,.4))
    p.ink([T(q) for q in ("58,-26 80,-34 90,-48","60,-14 84,-12 96,-18","58,-4 76,6 86,8")],4,(.05,.6))
    # naso all'insu', grosso
    p.shape(T("-52,-34 -72,0 -110,18 -146,34 -160,62 -142,84 -112,88 -78,92 -46,84 -30,58 -34,20"),inks={'P':(.55,.3),'R':(.34,.40)},n=(.1,1,.6),gap=7,t0=.40,t1=1.1,duty=.62,cross=.8,outline=0,halo=0,puff=1.2)
    p.ink([T("-50,-30 -72,0 -110,17 -147,33 -161,62 -143,85 -112,89 -78,93 -45,85 -28,58 -34,34")],6,(.2,.2)); p.fillK(T(ell(-108,82,11,6,4))); p.white(T(ell(-134,48,10,7,-30)))
    # baffoni rossi
    MO=dict(inks={'R':(.60,.2),'Y':(.80,.05),'N':(.06,.3)},n=(.6,1,.4),gap=7,t0=.34,t1=1.05,duty=.62,cross=None,outline=6,halo=4)
    A=closed(T("-104,84! -140,86 -170,110 -196,120 -222,112! -214,144 -176,160 -136,152 -104,120!")); C=closed(T("-108,82! -60,78 0,92 60,110 110,112 150,86! 158,130 120,170 60,184 0,176 -60,150 -108,122!"))
    p.shape(A,**MO); p.shape(C,**MO)
    p.ink(comb([T(q) for q in ("-106,90 -40,92 40,120 110,126 148,102","-104,104 -40,120 40,146 110,146 150,116","-104,116 -50,144 10,166 70,170 130,150")],16,3,trim=.35),3,(.2,.5),clip=C); p.ink(comb([T(q) for q in ("-108,92 -150,104 -190,130 -216,120","-106,112 -140,136 -180,146 -210,134")],7,4,trim=.3),3,(.2,.5),clip=A)
    # cappello di feltro, con le frasche infilate
    for x,y,a,L in ((420,520,-1.0,110),(450,540,-.5,104),(396,500,-1.5,104),(434,520,-1.25,84)): lf(p,x,y,a,L,46,.25,.6)
    CR=closed(T("-128,-140 -120,-220 -96,-284 -40,-300 -6,-284 40,-306 96,-290 124,-220 136,-140 0,-120")); p.shape(CR,n=(.3,1,.4),outline=6.5,halo=5,**FELT)
    p.ink([T("-8,-284 -14,-256 -4,-226"),T("-90,-270 -96,-230 -100,-196"),T("92,-276 104,-236 108,-200")],4.4,(.1,.6))
    BD=closed(T("-132,-186! 0,-160 134,-186! 140,-134! 0,-108 -134,-134!")); p.shape(BD,inks={'G':(.80,.2),'B':(.3,.2)},n=(1,.1,.2),gap=7,t0=.2,outline=5,halo=1)
    lf(p,96,742,-1.0,86,44,.15,.6)
    BR=closed(T("-244,-92 -214,-138 -130,-140 0,-116 130,-140 220,-136 252,-88 210,-62 120,-74 0,-62 -120,-74 -206,-60")); p.shape(BR,n=(.1,1,.5),outline=6.5,halo=4,tone=[(b("-250,-90 250,-90 250,-50 -250,-50",10),.25)],**FELT)
    p.ink([T("-226,-98 -150,-116 -90,-108"),T("100,-108 160,-118 224,-104")],3.6,(.2,.6))
    for x,y,a,L in ((404,560,-.75,96),(420,566,-.25,80)): lf(p,x,y,a,L,42,.3,.55)
    pointing(p)
def gun(p):
    """doppietta che spunta dalle frasche, e l'uccellino che ci ha messo casa"""
    a,b=np.array((470,1010.)),np.array((34,858.)); d=(b-a)/np.hypot(*(b-a)); n=np.array((-d[1],d[0])); n=n if n[1]>0 else -n
    st=dict(inks={'B':(.55,.3),'N':(.35,.4)},gap=6,t0=.16,t1=.95,duty=.74,cross=.5,outline=5.5,halo=5)
    for o,w in ((-18,18),(18,18)):
        P=np.array([a+n*(o-w),b+n*(o-w),b+n*(o+w),a+n*(o+w)]); p.shape([(x,y,1) for x,y in P],n=(n[0],n[1],.5),**st)
        q=[tuple(a*(1-u)+b*u+n*(o-w*.35)) for u in (.03,.5,.96)]; m,bb=p.ink([q],3.6,(.05,.1),K=0); i,j,k,l=bb
        for c in INKS: p.C[c][j:l,i:k]*=1-m*.75
        p.shape(ell(*(b+n*o),11,18,math.degrees(math.atan2(d[1],d[0]))),inks={'B':.6,'N':.5},flat=.4,gap=5,outline=4.5,halo=0,cross=None); p.fillK(ell(*(b+n*o),7,12,math.degrees(math.atan2(d[1],d[0]))))
    p.shape(ell(*(b-n*39-d*14),7,8),inks={'O':1,'Y':.6},lines=False,outline=4,halo=2)
    # la mano che regge le canne
    k=dict(SK,gap=6.5,outline=5,halo=3)
    for i in range(4): c=a+(b-a)*(.20+.092*i); p.shape(tube([tuple(c+n*96),tuple(c+n*30-d*2),tuple(c-n*26)],[42,42,33]),n=(1,.3,.4),**k); p.shape(ell(*(c-n*28),10,11),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
    bird(p,96,842)
def bird(p,x,y):
    T=lambda s:tf(s,x,y,1.0,10)
    for q in (-8,8): p.strand([T(f"{q},-26 {q+2},-8 {q},2")],5,2.6,(0,0),inks={'Y':.8,'R':.2})
    p.shape(T("30,-46! 66,-30 92,-34! 74,-16 30,-22!"),inks={'N':.7,'B':.3},n=(.5,1,.3),gap=5,outline=4.4,halo=3)
    p.shape(T("-6,-104 24,-94 40,-62 34,-32 6,-18 -24,-24 -40,-48 -40,-80 -28,-98"),inks={'N':(.45,.3),'Y':.4},n=(.3,1,.5),gap=6,t0=.3,outline=5,halo=4)
    p.shape(T("-30,-78 -8,-74 2,-50 -8,-28 -26,-28 -39,-50"),inks={'R':(.88,.1),'Y':.45},n=(.3,1,.5),gap=6,t0=.4,outline=0,halo=0)
    p.shape(T("10,-66 34,-54 42,-30 20,-34 6,-46"),inks={'N':.75,'Y':.3},n=(.5,1,.3),gap=5,outline=4,halo=0)
    p.shape(T("14,-92! 40,-98 12,-78!"),inks={'Y':.9,'R':.25},lines=False,outline=4,halo=2); p.shape(T(ell(2,-86,8,8)),inks={'W':1},lines=False,outline=3.4,halo=0); p.fillK(T(ell(5,-87,3.6,4)))
def grass(p):
    r=rng(5)
    for i in range(26):
        x=660+i*17+r.uniform(-8,8); y=1470; h=r.uniform(70,130)*(1 if i%3 else 1.2); l=r.uniform(-26,26)
        p.shape([(x-11,y,1),(x-6+l*.3,y-h*.6),(x+l,y-h,1),(x+8+l*.4,y-h*.5),(x+12,y,1)],inks={'G':(.6,.3),'Y':.55},n=(1,.2,.4),gap=6,t0=.3,cross=None,outline=(2 if p.simple else 3.6),halo=2)

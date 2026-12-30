"""I Pici."""
from stampa import *
from arnesi import *

# ---------- un picio: tubo tondo, righe ad anello attorno alla pasta ----------
def side(q,w):
    t=np.gradient(q,axis=0); l=np.hypot(t[:,0],t[:,1])+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]; r=np.broadcast_to(np.asarray(w,float)/2,(len(q),))[:,None]
    return q+n*r,q-n*r,n
def tube_poly(q,w,cap=(0,0)):
    A,Bb,n=side(q,w); r=(np.ones(len(q))*w)/2
    def arc(c,a,b,rr): 
        a0=math.atan2(*(a-c)[::-1]); return np.array([c+rr*np.array((math.cos(a0+s),math.sin(a0+s))) for s in np.linspace(0,-math.pi,9)[1:-1]])
    e=arc(q[-1],A[-1],Bb[-1],r[-1]) if cap[1] else np.zeros((0,2)); s=arc(q[0],Bb[0],A[0],r[0]) if cap[0] else np.zeros((0,2))
    return np.vstack([A,e,Bb[::-1],s]),A,Bb,e,s
def tube(p,q,w,inks,cap=(0,0),tone=[],line=4,gap=7,t0=.40,duty=.66,cross=.9,tint=None):
    q=opened(q,6) if not isinstance(q,np.ndarray) else q
    P,A,Bb,e,s=tube_poly(q,w,cap); mw=float(np.max(w)); L=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
    def phi(X,Y,Z):
        xs,ys=X[0],Y[:,0]; k=max(1,int(6*p.S)); gx=np.linspace(xs[0],xs[-1],max(2,len(xs)//k+1)); gy=np.linspace(ys[0],ys[-1],max(2,len(ys)//k+1))
        c=q[::2]; l=L[::2]; d=(gx[None,:,None]-c[:,0])**2+(gy[:,None,None]-c[:,1])**2; i=d.argmin(2)
        t=np.gradient(c,axis=0); t/=np.hypot(*t.T)[:,None]+1e-6
        dx=gx[None,:]-c[i,0]; dy=gy[:,None]-c[i,1]; u=l[i]+np.clip(dx*t[i,0]+dy*t[i,1],-12,12); v=(dx*-t[i,1]+dy*t[i,0])/(mw/2)
        f=(u+mw*.30*np.sqrt(np.clip(1-v*v,0,1)))/gap
        return np.asarray(Image.fromarray(f.astype(np.float32)).resize((len(xs),len(ys)),Image.BILINEAR))
    p.shape(P,inks=inks,outline=0,halo=2,phi=phi,phi2=None,cross=None,t0=t0,t1=1.1,duty=duty,tone=tone,tint=tint,wob=.25)
    k=1.75 if p.simple else 1; b=1.2 if p.simple else 0
    def edge(E,c):   # bordo: più grosso dal lato in ombra
        t=np.gradient(E,axis=0); d=E-c; d/=np.hypot(*d.T)[:,None]+1e-6; sh=np.clip((d[:,0]*.6+d[:,1]*.8)*.5+.5,0,1)
        p._ribbon([(E,(line*k+b)*(.5+.85*sh)*(1+.12*np.sin(np.arange(len(E))*.29+E[0,0])))])
    edge(A,q); edge(Bb,q)
    if len(e): edge(np.vstack([A[-1:],e,Bb[-1:]]),q[-1])
    if len(s): edge(np.vstack([Bb[:1],s,A[:1]]),q[0])
def heap(p,items,w=34,sh=.62,off=(10,15),extra=None,**kw):
    """disegna i pici uno sull'altro: ognuno riceve l'ombra di quelli che gli stanno sopra"""
    ms=[p.lowmask(tube_poly(opened(q,6) if not isinstance(q,np.ndarray) else q,ww)[0]) for q,ww,_,_ in items]
    U=np.zeros((p.lh,p.lw),np.float32) if extra is None else extra.copy(); T=[]
    dx,dy=off[0]//LR,off[1]//LR
    for m in ms[::-1]:
        T.append(gblur(np.roll(U,(dy,dx),(0,1)),9/LR)); U=np.maximum(U,m)
    for (q,ww,inks,cap),t in zip(items,T[::-1]): tube(p,q,ww,inks,cap,tone=[(t,sh)],**kw)
PI={'Y':(.30,.42),'N':(.0,.22),'R':(.02,.14),'W':(.9,-.4)}

def draw(S):
    p=Press(1080,1440,S,seed=11); B=p.blob
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    glow=np.exp(-(((xx-540)/420)**2+((yy-560)/480)**2))
    p.shape(full,inks={'G':.95-.35*glow,'B':.50-.30*glow,'Y':.10+.45*glow},flat=0,tone=[(.56-.34*glow,1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.62,n=(0,1,0),wob=.7)
    wall(p); table(p,xx,yy); fiasco(p); steam(p)
    plate_back(p); mound(p); forkful(p); climber(p); davanti(p)
    return p
IV=dict(inks={'Y':(.05,.35),'N':(0,.36),'W':(1,-.4)},gap=7,t0=.42,t1=1.15,cross=.85,outline=4.5,halo=3,n=(1,.2,.4))
def testa(p,x,y,k,a):
    T=lambda s:tf(s,x,y,k,a)
    p.shape(T("-10,-52! -8,-34 -34,-18 -48,10 -36,40 0,50 36,40 48,10 34,-18 8,-34 10,-52!"),**IV)
    p.ink([T("-4,-36 -20,0 -14,46"),T("2,-36 6,0 4,48"),T("6,-36 26,-4 24,40")],2.8,(.1,.4))
def wall(p):
    # treccia d'aglio appesa
    p.strand(["292,-30 286,60 296,160 290,230"],16,3,(0,.1),inks={'Y':.5,'N':.3})
    for x,y,a in ((254,-20,46),(330,16,-48),(252,84,46),(330,120,-48),(256,186,42),(328,214,-44),(292,282,0)): testa(p,x,y,.92,a)
def table(p,xx,yy):
    H=952; VX,VY=540,560
    u=(xx-VX)/np.maximum(yy-VY,1)*430/118; v=np.log(np.maximum(yy-VY,1))*7.6
    a=np.clip((np.sin(u*np.pi))*8*np.clip((yy-VY)/300,.5,3)+.5,0,1); b=np.clip(np.sin(v*np.pi)*9+.5,0,1)
    red=.5*(a+b); q=np.array([(-20,H),(1100,H),(1100,1460),(-20,1460)],float)
    p.shape(q,inks={'R':red*.98,'Y':.05+red*.32,'W':1-red},flat=0,tone=[(.16+.36*red,1),(p.blob("40,1190 540,1130 1060,1180 1000,1330 540,1392 120,1350",26),.62)],gap=8,n=(.12,1,0),cross=.74,n2=(1,.3,0),outline=4.5,halo=3,t0=.2,duty=.6,wob=.2)
def fiasco(p):
    B=p.blob
    p.shape("20,1056 120,1040 260,1052 330,1070 240,1088 60,1090",inks={'R':.7,'N':.6,'B':.2},flat=.9,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.1)
    g=dict(inks={'G':(.75,.35),'B':(.25,.4),'Y':.25},gap=7,t0=.22,t1=1.0,cross=.6,outline=5,halo=4)
    p.shape("108,402! 106,520 100,590 56,650 14,740 4,840 60,960 128,980 196,960 252,840 242,740 200,650 156,590 150,520 148,402!",n=(.05,1,.6),**g)
    p.shape("112,560 100,600 60,656 30,720 128,744 226,720 196,656 156,600 146,560 128,556",inks={'R':(.85,.3),'B':(.3,.4)},n=(.05,1,.6),gap=7,t0=.15,outline=0,halo=0,cross=.5)
    p.ink(["112,412 112,520 104,594"],6,(.1,.4),K=0); p.ink(["64,676 42,716 34,750"],8,(.3,.4),K=0)
    p.shape("104,372 128,364 152,372 154,404 128,412 102,404",inks={'N':.7,'Y':.5},gap=5,n=(0,1,.4),outline=4,halo=2)
    # paglia
    P=closed("2,724! 60,744 128,750 196,744 254,724! 262,800 262,900 240,1000 200,1056 128,1070 56,1056 16,1000 -6,900 -6,800")
    p.shape(P,inks={'Y':(.72,.2),'N':(.05,.45),'R':(.05,.2)},n=(1,.03,.22),gap=8,t0=.10,t1=1.0,duty=.62,cross=.75,outline=5,halo=4)
    for u in np.linspace(-.92,.92,12):
        t=np.linspace(0,1,24); hw=np.interp(t,[0,.12,.5,.8,1],[126,133,133,112,70]); X=128+hw*math.sin(u*1.5); Y=726+t*330+22*math.cos(u*1.5)*(.4+t*.4)
        p.strand([np.c_[X+3*np.sin(t*9+u*7),Y]],15*math.cos(u*1.35)+3,2.4,(0,0),clip=P,inks={'Y':.72+.1*(u>0),'N':.05+.35*max(0,u),'R':.05+.1*max(0,u)})
    for y,h in ((800,16),(900,18),(1000,16)):
        for f in (0,): p.strand([f"-6,{y} 60,{y+h} 128,{y+h+4} 200,{y+h} 262,{y}"],15,3,(0,0),inks={'Y':.8,'N':.12,'R':.1})
    p.strand(["2,726 60,746 128,752 196,746 254,726"],17,3,(0,0),inks={'Y':.8,'N':.12,'R':.1})
def steam(p):
    # vapore: nastri che si assottigliano, incisi a filo
    for q,w in (("404,790 330,700 376,610 306,530 288,460 330,400 300,350",30),("690,250 754,180 712,110 756,40 790,-30",26)):
        q=opened(q); n=len(q); u=np.linspace(0,1,n); wd=w*np.sin(np.pi*np.clip(u*.92+.06,0,1))**.8+3; P,A,Bb,_,_=tube_poly(q,wd)
        p.shape(P,inks={'W':.62,'B':.10,'Y':.08},flat=.34,gap=6,n=(0,1,0),t0=.3,outline=3.6,halo=3,cross=None)
def plate_back(p):
    W=dict(inks={'W':(1,-.35),'B':(.0,.38),'N':(0,.18)},gap=8,t0=.36,t1=1.1,duty=.66,cross=.82)
    # corpo del piatto fondo
    p.shape("64,1090! 120,1190 250,1290 380,1330 540,1338 700,1330 830,1290 960,1190 1016,1090! 540,1240",n=(.04,1,.35),outline=6,halo=4,**W)
    el=lambda rx,ry,cy:np.array([(540+rx*math.cos(t),cy+ry*math.sin(t)) for t in np.linspace(0,2*np.pi,121)[:-1]])
    p.shape(el(478,148,1088),flat=.14,outline=6,halo=4,n=(.04,1,0),**W)
    # filetto blu e pennellate da ceramica
    ring=lambda a,b,c,d:np.vstack([el(a,b,1088),el(a,b,1088)[:1],el(c,d,1088)[::-1],el(c,d,1088)[-1:]])
    p.shape(ring(466,142,452,135),inks={'B':.95,'G':.2},outline=0,halo=0,lines=False)
    for i in range(44):
        t=i/44*2*np.pi; c=lambda k,o:(540+478*k*math.cos(t+o),1088+148*k*math.sin(t+o))
        P=closed([(*c(.925,0),1),c(.885,.03),(*c(.835,.0),1),c(.885,-.03)],2)
        p.shape(P,inks={'B':.95,'G':.15} if i%2 else {'R':.95,'Y':.4},outline=0 if p.simple else 1.6,halo=0,lines=False)
    p.shape(el(388,112,1096),flat=.42,outline=4.5,halo=2,n=(.04,1,0),**W)
def skein(path,n,w,gap=.9,inks=None,cap=(1,1)):
    """matassa: n pici paralleli lungo la stessa curva"""
    q=opened(path,6); _,_,nn=side(q,1); L=np.linspace(0,1,len(q)); out=[]
    for i in range(n):
        o=(i-(n-1)/2)*w*gap; k=int(len(q)*(.0,.13,.05,.17)[i%4]*(n>1)); out.append((q[k:len(q)-k]+nn[k:len(q)-k]*(o+4*np.sin(L*9+i*2)[k:len(q)-k])[:,None],w,inks or PI,cap))
    return out
BX,BY,BR=530,418,9     # gomitolo sulla forchetta: centro e inclinazione
FK=lambda s:tf(s,BX,BY,1,BR)
def mound(p):
    w=33; it=[]; S=lambda q,n=1,**k: it.extend(skein(q,n,w,**k))
    p.shape("190,1130 210,1010 310,890 440,810 560,786 680,816 800,900 870,1010 890,1130 700,1200 540,1216 380,1200",inks={'Y':.7,'R':.7,'N':.5},flat=1.05,gap=6,outline=0,halo=0,t0=.05)
    S("240,1080 150,1110 118,1170 140,1226",cap=(1,1)); S("820,1090 930,1080 980,1130 950,1176",cap=(1,1))
    S("640,812 470,790 320,880 230,1010 236,1110 330,1160 460,1150",4)
    S("460,812 640,790 790,880 860,1010 846,1110 740,1160 620,1150",4)
    S("230,1100 330,1170 480,1196 640,1192 780,1160 860,1080",3)
    S("300,1160 262,1050 300,960 400,926 480,980 470,1080 390,1130",3)
    S("790,1150 820,1040 780,950 680,920 606,980 620,1080 700,1130",3)
    S("410,1130 392,1030 450,950 550,930 640,970 660,1060 600,1140",3)
    S("330,1010 350,1090 440,1150 520,1236 600,1262",cap=(1,1))
    S("760,1000 740,1100 660,1140 560,1130 500,1080")
    # quelli che salgono alla forchetta
    for a,b in (("480,540 470,640 500,740 440,850 420,930",0),("642,540 660,640 620,730 680,840 720,920",0),("516,560 530,660 498,760 520,880",0),("604,560 588,650 622,760 600,880",0),("560,570 572,670 548,770 566,900",0)): S(a)
    S("356,960 400,870 500,826 610,832 700,890 736,966",3)
    S("300,940 380,1000 480,1010 560,960 600,900 690,880")
    ball=p.lowmask(FK(closed("0,-150 120,-110 170,0 120,120 0,160 -120,120 -170,0 -120,-110")))
    heap(p,it,extra=ball*1.0)
    sauce(p)
RED=dict(inks={'R':(.95,.1),'Y':(.45,.1),'B':(.0,.24)},n=(.1,1,.8),gap=7,t0=.36,t1=1.1,duty=.62,cross=.74,halo=3,puff=1.3)
def gloss(p,qs,w=9):
    """lustro bianco sul sugo"""
    for q in qs:
        q=opened(q) if not isinstance(q,np.ndarray) else q; u=np.linspace(0,1,len(q)); P=tube_poly(q,w*np.sin(np.pi*(u*.9+.05))**.7)[0]; p.white(P)
def sauce(p):
    P=closed("330,936 352,884 400,852 446,846 484,820 540,828 590,816 640,838 700,850 752,892 786,950 800,1010 792,1050 770,1052 760,1008 738,984 720,1010 722,1070 716,1128 692,1140 678,1112 676,1050 658,1006 628,1004 604,1016 576,1012 548,1024 524,1044 514,1086 520,1130 508,1170 484,1172 470,1140 466,1070 452,1024 424,1008 404,1024 398,1052 378,1056 366,1030 350,1000 336,984 318,990 302,980 308,956")
    p.shape(P,outline=5.5,**RED)
    gloss(p,["372,906 404,878 446,868","500,846 540,850 576,842","690,874 734,908 758,950","484,1096 490,1130 496,1146","692,1060 694,1096","382,1016 384,1034"])
    for q in ("812,1096 836,1072 866,1080 872,1108 846,1122 820,1116","236,1066 252,1040 276,1044 284,1076 262,1096 240,1090"): p.shape(q,outline=4,**RED)
    gloss(p,["826,1094 838,1084 850,1084","246,1066 254,1052 264,1052"],7)
    for q in ("352,1060 440,1080 560,1058 660,1084 760,1130 850,1140",): 
        q=opened(q); tube(p,q,33,PI,(1,1))
    iv=dict(inks={'Y':(.15,.3),'N':(0,.25),'W':(1,-.4)},gap=6,t0=.42,cross=None,outline=4.5,halo=2,n=(1,.3,.4))
    for x,y,a,k in ((430,936,-24,1.15),(624,900,20,1.2),(700,960,-60,1.05),(520,960,64,1.0)):
        p.shape(tf("-34,0! -20,-16 6,-20 28,-10 34,4 20,16 -8,16",x,y,k,a),**iv); p.ink([tf("-24,2 0,-4 26,2",x,y,k,a)],2.4)
    lf=dict(inks={'G':(.85,.2),'Y':.35},gap=5,n=(1,.2,.2),t0=.3,cross=None,outline=4,halo=2)
    for x,y,a,k in ((528,900,-34,1.25),(548,908,36,1.05),(530,902,-160,1.05)):
        q=closed(tf("0,0! 14,-20 40,-24 72,-4! 44,14 16,14",x,y,k,a),2); p.shape(q,**lf); p.ink([tf("4,-1 36,-6 66,-4",x,y,k,a)],2.8,(0,.4))
def forkful(p):
    st=dict(inks={'W':(.9,-.3),'B':(.08,.45),'N':(0,.25)},gap=7,t0=.34,t1=1.05,duty=.66,cross=.7,halo=4)
    # forchetta d'un pezzo solo, con i quattro rebbi
    q="-68,196! -76,120 -76,-150 -74,-236 -60,-288 -28,-318 -17,-360 -15,-540! 15,-540! 17,-360 28,-318 60,-288 74,-236 76,-150 76,120 68,196! 60,120 "
    for a,b,c in ((58,20,19),(20,-20,0),(-20,-58,-19)):
        m=(a+b)/2; q+=f"{m+9},-150 {m+8},-196 {m},-208 {m-8},-196 {m-9},-150 "+(f"{m-10},120 {m-19},196! {m-28},120 " if c>-19 else f"{m-10},120 ")
    p.shape(FK(q),n=(.1,1,.6),outline=5.5,**st)
    gloss(p,[FK("-50,-226 -44,-262 -22,-290"),FK("-6,-370 -6,-440 -6,-500")],7)
    r=rng(5); it=[]; w=34; TL=[-6,9,-12,5,12,-9,-14,7,-6,10]
    for i,y in enumerate(np.linspace(122,-112,9)):
        R=168*math.sqrt(max(.05,1-(y/182)**2))+2; a=math.radians(TL[i]); e=23; sg=18
        L_=[(-R+e+e*math.cos(math.radians(g)),-e+e*math.sin(math.radians(g))) for g in (238,205,170,130)]
        M_=[(x,sg*(1-(x/R)**2)) for x in np.linspace(-R*.72,R*.72,7)]; Q=np.array(L_+M_+[(-x,yy) for x,yy in L_[::-1]]); Q=opened([tuple(v) for v in Q],5)
        it.append((FK(np.c_[Q[:,0]*math.cos(a)-Q[:,1]*math.sin(a),y+Q[:,0]*math.sin(a)+Q[:,1]*math.cos(a)]),w,PI,(1,1)))
        if i==3: it.append((FK(opened("-186,64 -120,96 -20,76 80,20 158,-30 150,-60",6)),w,PI,(1,1)))
        if i==6: it.append((FK(opened("-140,-96 -168,-60 -100,-20 10,10 110,8 176,-24 160,-60",6)),w,PI,(1,1)))
    p.shape(FK("0,-120 120,-90 160,0 120,110 0,150 -120,110 -160,0 -120,-90"),inks={'Y':.7,'R':.6,'N':.5},flat=1.05,gap=6,outline=0,halo=0,t0=.05)
    it.append((FK(opened("-96,-104 -70,-150 -10,-160 50,-146 92,-100 80,-70",6)),w,PI,(1,1)))
    heap(p,it)
    P=closed(FK("-134,-44 -112,-74 -60,-92 -16,-80 40,-94 100,-76 140,-40 146,0 134,40 116,38 112,8 96,-10 78,0 62,4 44,-8 22,-6 6,10 6,60 2,86 -18,88 -28,60 -30,14 -46,-12 -70,-12 -82,8 -96,14 -108,-6"))
    p.shape(P,outline=5,**RED); gloss(p,[FK("-104,-52 -80,-70 -48,-74"),FK("50,-76 88,-64 112,-40"),FK("-14,30 -14,62")],8)
MX,MY,MK,MR=893,806,.95,-15
def climber(p,part=0):
    T=lambda s:tf(s,MX,MY,MK,MR)
    sk=dict(inks={'P':(.62,.32),'R':(.10,.28)},gap=6,t0=.42,t1=1.1,cross=.9,n=(.1,1,.4))
    wh=dict(inks={'W':(1,-.4),'N':(0,.42),'B':(0,.2)},gap=6.5,t0=.42,t1=1.1,cross=.85)
    bl=dict(inks={'B':(.68,.35)},gap=6.5,t0=.26,t1=1.0,cross=.6)
    sh=dict(inks={'N':.85,'R':.5,'B':.2},gap=5,t0=.2,n=(.2,1,.4),cross=None)
    # braccio che saluta, col cappello
    p.shape(T("120,-352 160,-384 226,-396 282,-380 262,-352 206,-334 152,-334"),inks={'Y':(.75,.2),'N':(.05,.4)},gap=5.5,n=(.2,1,.3),t0=.3,outline=4.5,halo=4)
    p.shape(T("152,-366! 154,-410 186,-432 226,-426 248,-394 250,-364! 204,-350"),inks={'Y':(.75,.2),'N':(.05,.4)},gap=5.5,n=(.1,1,.6),t0=.3,outline=4.5,halo=2)
    p.shape(T("152,-384! 200,-374 249,-386! 250,-364! 204,-350 152,-364!"),inks={'R':.95,'Y':.3},outline=3,halo=0,lines=False)
    p.shape(T("172,-300! 166,-322 172,-344 188,-352 204,-346 212,-326 206,-296!"),outline=4.2,halo=3,**sk)
    p.ink([T("182,-350 180,-336"),T("194,-352 194,-337"),T("204,-346 206,-333")],3,(.1,.3))
    p.shape(T("84,-206! 120,-222 152,-258 166,-304! 212,-296! 206,-244 172,-196 112,-158!"),outline=5,halo=4,n=(1,.6,.5),**wh)
    p.ink([T("166,-290 188,-284 208,-286"),T("150,-222 164,-212 172,-198")],3,(.2,.5))
    # gamba di là dalla pasta
    p.shape(T("84,-84! 30,-92 -14,-104 -40,-92 -44,-66 -24,-24 4,34! 36,20! 24,-20 12,-46 60,-36 110,-44!"),outline=5,halo=4,n=(.3,1,.4),tone=[(1,.3)],**bl)
    p.shape(T("0,34! 38,18! 50,36 40,58 6,72 -30,84 -44,74 -30,58 -8,50"),outline=4.5,halo=3,**sh)
    # il picio-fune
    tube(p,"384,344 420,312 500,296 590,298 670,316 732,356 778,420 806,520 832,620 864,720 894,820 916,910 944,980 990,1000 1026,960",34,PI,(1,1),tone=[(p.blob(closed(T("-30,-170 60,-170 60,40 -30,40")),14),.35)])
    # busto e gamba di qua
    p.shape(T("44,-206! 84,-214 118,-194 138,-150 140,-104 124,-72 78,-72 34,-92 14,-124 18,-170"),inks={'R':(.92,.15),'Y':.35,'B':(0,.2)},outline=5.5,halo=4,gap=6.5,t0=.3,t1=1.05,cross=.62,n=(.1,1,.6))
    p.shape(T("142,-122! 104,-134 40,-128 -14,-108 -58,-84 -74,-58 -60,-28 -34,4 -14,34! 26,14! 8,-20 -4,-42 44,-32 100,-26 138,-48 152,-84"),outline=5.5,halo=4,n=(.3,1,.4),**bl)
    p.ink([T("-40,-60 -20,-50 -4,-42"),T("-44,-74 -14,-66 14,-62"),T("108,-118 128,-96 130,-70")],3.4,(.2,.5))
    p.shape(T("96,-112 122,-116 128,-94 104,-86"),inks={'R':.95,'Y':.3,'W':.2},outline=3.2,halo=0,lines=False)
    p.shape(T("-18,34! 26,12! 34,24! -10,48!"),inks={'R':.9,'Y':.3},outline=3.2,halo=0,lines=False)
    p.shape(T("-14,48! 34,24! 48,42 36,62 4,74 -36,90 -56,82 -44,64 -24,56"),outline=5,halo=4,**sh)
    # testa
    H=closed(T("66,-316 100,-306 116,-274 108,-234 78,-210 42,-210 16,-230 10,-264 26,-300"))
    p.shape(T("104,-276 120,-288 132,-272 126,-250 108,-246"),outline=4.2,halo=3,**sk); p.ink([T("112,-274 122,-272 118,-258")],2.8)
    p.shape(H,outline=5.5,halo=4,tint={'R':p.blob(closed(T("66,-262 96,-262 96,-232 66,-232")),8)*.5},**sk)
    p.shape(T("112,-282! 104,-306 84,-318! 92,-300 82,-290! 96,-284 92,-268! 102,-268 104,-250! 116,-262"),inks={'N':.8,'B':.5},outline=3.6,halo=1,gap=4,flat=.6,cross=None)
    p.strand([T("62,-314 56,-334 66,-346"),T("70,-314 72,-332 84,-340")],4,2,(0,.7),inks={'N':.6})
    # bocca spalancata, lingua, baffi, nasone
    M=closed(T("18,-240! 44,-246 78,-244! 80,-224 60,-206 36,-206 20,-220"),2); p.fillK(M); p.shape(T("32,-216 48,-224 66,-216 56,-208 40,-208"),inks={'R':.8,'P':.4},outline=0,halo=0,lines=False)
    p.shape(T("26,-240! 50,-244 74,-242! 72,-234 50,-235 28,-232!"),inks={'W':1},outline=2.2,halo=0,lines=False)
    for q in ("40,-254! 22,-256 0,-244 -14,-228 -22,-232! -16,-212 6,-216 26,-232 42,-242!","36,-254! 60,-260 84,-252 98,-236 108,-242! 102,-220 82,-224 60,-240 38,-242!"):
        p.shape(T(q),inks={'N':.9,'B':.6},flat=.72,gap=4.5,n=(1,.4,0),outline=4,halo=2,cross=None)
    p.shape(T("34,-286 14,-280 -8,-276 -20,-260 -10,-246 14,-244 34,-248 42,-262"),inks={'P':(.55,.3),'R':(.42,.35)},gap=6,t0=.42,outline=4.6,halo=2,n=(.1,1,.6),cross=None); gloss(p,[T("-8,-266 0,-270 8,-268")],6)
    for x,y,rx,ry in ((28,-290,11,13),(60,-288,14,16)):
        e=lambda a,b,ox=0,oy=0:T(np.array([(x+ox+a*math.cos(t),y+oy+b*math.sin(t)) for t in np.linspace(0,6.28,30)[:-1]]))
        p.shape(e(rx,ry),inks={'W':1},lines=False,outline=3.8,halo=2); p.fillK(e(6,6.5,-4,-4)); p.white(e(2,2,-6,-6))
    p.ink([T("14,-308 26,-318 40,-312"),T("50,-314 66,-322 82,-312")],6.5,(.3,.4))
    # tovagliolo al collo che svolazza
    p.shape(T("28,-212! 60,-204 98,-214! 92,-190 60,-150 40,-122! 26,-150 18,-186"),outline=4.5,halo=3,n=(.6,1,.3),**wh)
    p.shape(T("98,-216! 124,-226 146,-218 168,-228! 158,-202 132,-196! 112,-196"),outline=4.2,halo=2,n=(1,.4,.3),**wh)
    p.ink([T("44,-200 42,-170 42,-140"),T("74,-200 62,-176 52,-150"),T("104,-210 126,-212 144,-210")],2.8,(.1,.5))
    # braccio che regge la fune
    p.shape(T("62,-190! 30,-206 -10,-216 -42,-238 -46,-262! -84,-256! -88,-222 -62,-188 -20,-164 36,-152!"),outline=5.2,halo=4,n=(.5,1,.5),**wh)
    p.ink([T("-60,-236 -52,-218 -36,-206"),T("-72,-226 -60,-204 -44,-194"),T("0,-186 24,-176 40,-172")],3,(.2,.5))
    p.shape(T("-84,-254! -76,-288 -48,-316 -26,-330 -10,-312 -30,-292 -46,-272 -46,-258!"),outline=0,halo=3,**sk)
    p.shape(T("-94,-250! -72,-258 -42,-262! -40,-246! -66,-242 -90,-234!"),outline=4,halo=2,n=(1,.2,.3),**wh)
    p.ink([T("-86,-256 -76,-288 -48,-316 -28,-330"),T("-10,-306 -30,-290 -46,-270 -46,-258")],5,(.02,.02))
    p.shape(T("-30,-330 -24,-346 -4,-354 18,-348 26,-330 24,-308 6,-298 -14,-302 -26,-312"),outline=4.8,halo=3,**sk)
    p.ink([T("0,-338 14,-338 25,-334"),T("0,-324 14,-324 26,-322"),T("0,-312 12,-311 22,-312"),T("0,-346 -6,-326 -2,-306")],3.2,(.3,.1))
def davanti(p):
    p.shape("846,1398 920,1380 1040,1384 1110,1398 1060,1422 900,1424",inks={'R':.8,'N':.6},flat=.9,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.1)
    testa(p,950,1352,1.3,-68)
    T=lambda s:tf(s,128,1372,1.35,14)
    p.shape("80,1392 150,1376 210,1384 190,1406 110,1410",inks={'R':.8,'N':.6},flat=.9,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.1)
    p.shape(T("-40,0! -24,-20 6,-26 32,-14 40,4 24,18 -10,18"),**IV); p.ink([T("-28,0 0,-10 32,0")],2.8)

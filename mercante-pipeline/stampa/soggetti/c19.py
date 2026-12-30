"""La Lolla: la pula vola via e fa la chioma al marito pelato."""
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
SK=dict(inks={'P':(.60,.35),'R':(.04,.25)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.38),'B':(0,.15)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.85)
RD=dict(inks={'R':(.90,.12),'Y':.35},gap=8,t0=.30,t1=1.05,duty=.66,cross=.62)
GO=dict(inks={'Y':(.82,.1),'R':(.04,.30),'O':(.0,.25)},gap=7,t0=.40,t1=1.12,duty=.6,cross=None)
WK=dict(inks={'Y':(.62,.15),'N':(.32,.35),'R':(.18,.2)},gap=7,t0=.24,t1=1.0,duty=.68,cross=.6)
GN=dict(inks={'G':(.62,.25),'Y':.30,'B':(.06,.2)},gap=8,t0=.28,t1=1.02,duty=.68,cross=.6)
BK=dict(inks={'N':.95,'B':.6,'R':.2},gap=6,t0=.05,t1=.8,duty=.8,cross=.4)
NAIL=dict(inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)
def draw(S):
    p=Press(1080,1440,S,seed=19)
    back(p); body(p); head(p); arms(p); tray(p); hands(p); stream(p); man(p); quiff(p); flakes(p)
    return p
def sheaf(p,x,y,k,sd=0):
    """covone: spighe in su, legato in vita"""
    T=lambda s:tf(s,x,y,k); r=rng(sd)
    p.shape(T("-90,14 0,-4 120,6 150,18 40,30 -60,26"),inks={'R':.5,'Y':.7,'N':.7},flat=.85,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    P=closed(T("-28,-120! -60,-180 -96,-250! -50,-262 0,-272 50,-262 98,-246! 62,-180 28,-120! 50,-60 84,10! 40,18 -10,20 -80,10! -50,-60"))
    p.shape(P,n=(1,.1,.3),outline=5,halo=4,**GO)
    p.ink(comb([T(q) for q in ("-84,-240 -34,-140 -24,-110 -70,0","0,-260 0,-140 0,-100 4,10","86,-236 34,-140 24,-110 74,4")],15,sd),3,(.1,.2),clip=P)
    for i in range(13):
        u=(i-6)/6; x0,y0=u*88,-252+abs(u)*14; a=u*32+r.uniform(-8,8); Q=lambda q:T(tf(q,x0,y0,1,a))
        p.shape(Q("0,10! -11,-4 -11,-34 0,-60! 11,-34 11,-4"),n=(1,.6,.3),**dict(GO,gap=5,outline=3.8,halo=2)); p.ink([Q(q) for q in ("-10,-14 0,-4 10,-14","-10,-30 0,-20 10,-30","-7,-44 0,-36 7,-44")],3,(.1,.1))
    p.shape(T("-32,-134! 0,-126 32,-134! 32,-110! 0,-102 -32,-110!"),n=(.1,1,.3),**dict(WK,outline=4.5,halo=1,cross=None))
def back(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; g=np.clip(1-yy/1150,0,1)
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    p.shape(full,inks={'B':.34+.52*g**1.2,'G':.12+.14*g,'Y':.10,'W':.4*(1-g)},flat=0,tone=[(.16+.50*g,1)],gap=9.5,cross=None,outline=0,halo=0,t0=.16,duty=.58,n=(0,1,0),wob=.9)
    p.shape("-30,1080! 160,1060 420,1072 700,1052 1110,1066! 1110,1200! -30,1200!",inks={'G':(.55,.3),'B':.2,'Y':.35},n=(.1,1,.1),flat=.45,gap=8,t0=.25,outline=4.5,cross=.8)
    for x,h,w in ((40,120,30),(76,90,26),(640,110,30)): cypress(p,x,1084,w,h)
    fur=.5+.5*np.sin(np.arctan2(xx-600,np.maximum(yy-900,1))*40)
    p.shape("-30,1120! 200,1108 600,1116 1110,1104! 1110,1470! -30,1470!",inks={'Y':(.74,.1),'R':np.clip(.08+.26*fur,0,1)},flat=.24,tone=[(fur,.4)],gap=11,adapt=True,cross=None,outline=4.5,t0=.25,duty=.6,wob=.12,phi=lambda X,Y,Z:np.arctan2(X-600,np.maximum(Y-900,1))*40/(2*np.pi)*4)
    sheaf(p,604,1210,.62,3); sheaf(p,1010,1230,.8,5); sheaf(p,90,1330,1.05,1)
def body(p):
    B=p.blob
    p.shape("230,960 180,1100 130,1300 110,1500! 760,1500! 730,1300 680,1100 640,960",n=(1,.1,.12),outline=6.5,halo=5,**dict(BK,inks={'B':(.62,.2),'N':(.35,.3),'R':.15},t0=.2,t1=1.0,cross=.5))
    p.shape("300,590 230,640 200,760 220,900 250,1010! 620,1010! 640,900 650,760 610,640 540,590",n=(.1,1,.35),outline=6.5,halo=5,**RD)
    # grembiule di canapa a righe
    A=closed("290,760! 340,780 430,788 520,780 566,760! 600,900 612,980! 640,1140 660,1300 668,1500! 190,1500! 200,1300 220,1140 244,980! 270,900")
    p.shape(A,n=(1,.12,.12),outline=6,halo=4,tone=[(B("240,960 620,960 640,1080 220,1080",26),.28)],**SH)
    paint(p,["330,770 300,1000 262,1500","388,780 372,1000 356,1500","450,784 452,1000 456,1500","512,780 530,1000 556,1500"],15,{'B':.72,'G':.1},A,.92); p.outline(A,6)
    p.ink(["300,1010 280,1160 270,1330","580,1020 598,1160 604,1340"],4.4,(.1,.6))
    for q in ("306,770 300,680 330,600","552,770 556,680 526,600"): p.shape(tube(q,[40,36,34]),n=(1,.2,.3),**dict(SH,outline=5,halo=2))
def head(p):
    B=p.blob; T=lambda s:tf(s,424,372,1.0,6); b=lambda s,r:B([closed(T(s))],r)
    # collo
    p.shape("366,500 362,580 340,620 420,668 510,620 486,580 484,490",n=(.1,1,.4),outline=5.5,halo=4,tone=[(b("-70,130 80,130 80,180 -70,180",12),.45)],**SK)
    p.shape("330,596! 380,650 420,672 470,650 524,596! 556,612 520,670 430,712 330,676 296,616",n=(.1,1,.4),**dict(SH,outline=5.5,halo=3))
    T0=T; T=lambda s:tf(s,428,322,1.0,3)   # il cappello sta più alto della faccia
    # tesa dietro
    HAT=dict(inks={'Y':(.74,.1),'N':(.02,.32),'R':(.02,.16)},gap=7,t0=.32,t1=1.08,duty=.62,cross=.75)
    p.shape(T("-226,-50 -210,-104 -120,-140 0,-150 130,-138 216,-96 232,-36 190,-10 100,-40 0,-50 -110,-40 -190,-16"),n=(.1,1,.3),outline=6.5,halo=5,**dict(HAT,inks={'Y':.7,'N':.5,'R':.3},flat=.75))
    # capelli al vento
    T=T0
    for q,w in (("90,-30 150,10 190,70 250,80",[60,56,36,6]),("90,10 140,60 160,120 214,150",[56,50,30,5]),("80,-50 170,-20 230,10 290,-6",[50,44,24,5])):
        P=T(tube(q,w)); p.shape(P,n=(.6,1,.4),**dict(BK,inks={'N':.85,'R':.45,'Y':.3},outline=5.5,halo=4,t0=.15)); p.ink([T(z) for z in along(q,w,(-.4,.1,.55))],2.8,(.1,.4),K=0)
    p.shape(T("-150,-60 -160,20 -140,90 -112,110 -90,60 -100,-60"),n=(1,.4,.3),**dict(BK,inks={'N':.85,'R':.45,'Y':.3},outline=5.5,halo=4,t0=.15))
    F=closed(T("0,-140 90,-128 134,-70 140,0 136,64 112,122 70,160 30,176 -14,166 -70,132 -112,76 -130,10 -128,-70 -84,-128"))
    c1,c2=b("-100,40 -40,30 -20,80 -60,110 -96,90",18),b("134,34 100,28 82,70 104,104 130,80",16)
    p.shape(F,n=(.1,1,.25),outline=6.5,halo=4,tone=[(c1,-.12),(c2,-.08),(b("-130,-170 140,-170 140,-104 0,-120 -130,-104",12),.40),(b("-60,90 110,90 90,180 -40,180",16),-.26)],tint={'R':(c1+c2)*.6},**SK)
    # occhi a mandorla, che scendono di sbieco sul marito
    for cx,cy,rx,ry in ((-44,-18,48,34),(78,-14,40,33)):
        E=closed(T([(cx-rx,cy+4,1),(cx-rx*.45,cy-ry),(cx+rx*.35,cy-ry),(cx+rx+6,cy-6,1),(cx+rx*.4,cy+ry*.8),(cx-rx*.4,cy+ry*.86)]))
        p.shape(T(ell(cx,cy+2,rx+10,ry+12)),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.10)],**SK)
        p.shape(E,inks={'W':1},flat=0,lines=False,outline=4.6,halo=1); q=ell(cx+rx*.42,cy+8,19,20); m=[T(q)]
        p.shape(m[0],inks={'G':.75,'Y':.5},flat=.5,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(cx+rx*.46,cy+10,11,12))); p.white(T(ell(cx+rx*.26,cy+2,4.4,4.6)))
        p.ink([T([(cx-rx-4,cy+6),(cx-rx*.45,cy-ry-2),(cx+rx*.35,cy-ry-2),(cx+rx+14,cy-14)])],9,(.15,.15)); p.ink([T([(cx-rx*.8,cy-ry*.9),(cx-rx*.1,cy-ry*1.5),(cx+rx*.8,cy-ry*1.05)])],4,(.2,.4))
        L=T([(cx-rx-4,cy+12,1),(cx-rx*.3,cy+ry*.50),(cx+rx*.4,cy+ry*.46),(cx+rx+4,cy+4,1),(cx+rx*.6,cy+ry+4),(cx-rx*.5,cy+ry+5)]); p.shape(L,n=(.1,1,.3),**dict(SK,outline=0,halo=0,t0=.55)); p.ink([T([(cx-rx,cy+13),(cx-rx*.3,cy+ry*.50),(cx+rx*.4,cy+ry*.46),(cx+rx+4,cy+4)])],5,(.15,.15))
        p.ink([T([(cx+rx+8,cy-10),(cx+rx+20,cy-20)]),T([(cx+rx*.8,cy-22),(cx+rx+10,cy-32)])],5,(.05,.5)); p.ink([T([(cx-rx*.5,cy+ry+8),(cx+rx*.1,cy+ry+13),(cx+rx*.7,cy+ry+6)])],3.8,(.3,.4))
    for q in ("-108,-58! -76,-88 -30,-88 6,-66! -30,-70 -72,-68","40,-76! 72,-104 110,-100 134,-72! 108,-82 72,-84"): p.shape(T(q),n=(.4,1,.3),**dict(BK,outline=4,halo=1))
    # naso dritto da statua etrusca
    p.shape(T("12,-60 26,-20 42,20 66,48 62,70 36,78 8,74 -8,62 -2,40 0,0"),inks={'P':(.54,.3),'R':(.14,.32)},n=(.1,1,.5),gap=6.5,t0=.52,cross=None,outline=0,halo=0,puff=1.2)
    p.ink([T("26,-34 38,10 60,40 67,56 60,71 36,79 8,75 -10,62 -4,48")],5.8,(.3,.2)); p.ink([T("38,72 50,62 58,66"),T("0,66 10,60 18,68")],4.6,(.2,.2)); p.white(T(lens("22,-10 32,16 44,38",8)))
    # sorriso storto
    p.ink([T("92,56 108,64 112,78"),T("-74,96 -66,84 -54,84"),T("-86,84 -84,104 -72,120")],4.6,(.2,.3))
    p.shape(T("-22,117 10,122 44,117 62,107 50,128 24,138 -4,134"),inks={'P':.4,'R':(.55,.3)},n=(.1,1,.5),gap=5,t0=.45,outline=0,halo=0,cross=None); p.shape(T("-26,113 4,100 22,107 40,98 62,103 40,115 6,119"),inks={'P':.4,'R':.68},lines=False,outline=0,halo=0); p.ink([T("-62,92 -40,110 0,122 46,118 86,92 102,66")],9.5,(.12,.1)); p.ink([T("4,144 24,148 44,141")],4,(.3,.4))
    for x,y in ((-84,46),(-66,58),(-90,66),(-62,36),(-72,76),(112,50),(100,62),(118,66)): p.fillK(T(ell(x,y,3.6,3.2)))
    # orecchino
    e=T(ell(-122,84,17,19)); p.strand([np.vstack([e,e[:3]])],7,3,(0,0),inks={'O':.9,'Y':.6})
    # cappello di paglia
    T=lambda s:tf(s,428,322,1.0,3)
    C=closed(T("-128,-104 -124,-180 -90,-232 0,-250 92,-236 130,-184 140,-100 0,-76")); p.shape(C,n=(.2,1,.35),outline=6.5,halo=4,**HAT)
    p.ink([T(q) for q in ("-118,-160 -50,-140 40,-138 134,-154","-108,-196 -50,-180 40,-178 122,-190","-84,-222 -30,-212 40,-210 98,-220")],3,(.1,.1))
    p.shape(T("-131,-136! 0,-106 137,-134! 142,-92! 0,-66 -132,-94!"),n=(1,.1,.2),**dict(RD,outline=5,halo=1))
    BR=closed(T("-226,-62 -214,-94 -130,-96 0,-70 132,-94 218,-88 236,-44 200,-20 120,-34 0,-18 -120,-34 -200,-24"))
    p.shape(BR,n=(.1,1,.3),outline=6.5,halo=4,**HAT); p.ink([T(q) for q in ("-212,-60 -120,-62 0,-42 124,-60 222,-54","-200,-80 -124,-80 0,-56 130,-78 208,-74","-196,-40 -120,-48 0,-30 120,-46 204,-36")],3,(.1,.1))
    # papavero e spighe sul nastro
    for a in (-62,-30): Q=lambda q:T(tf(q,-84,-120,1,a)); p.shape(Q("0,-20! -10,-44 -10,-74 0,-104! 10,-74 10,-44"),n=(1,.6,.3),**dict(GO,gap=5,outline=4,halo=3)); p.ink([Q(q) for q in ("-10,-46 0,-36 10,-46","-10,-64 0,-54 10,-64","-8,-82 0,-74 8,-82")],3,(.1,.1)); p.ink([Q("0,-20 2,-4 8,10")],4,(0,0))
    for x,y,a in ((-84,-138,0),(-58,-112,90),(-110,-110,-90),(-84,-88,180)): p.shape(T(tf("0,24! -30,8 -28,-20 -8,-26 0,-20 10,-27 30,-18 28,10",x,y,1.0,a)),n=(.2,1,.4),**dict(RD,outline=4.8,halo=3))
    p.fillK(T(ell(-84,-112,12,11)))
    for t in range(9): p.fillK(T(ell(-84+19*math.cos(t*.7),-112+18*math.sin(t*.7),2.6,2.6)))
def arms(p):
    # maniche rimboccate, gomiti larghi
    for f,(c1,c2,cf) in enumerate((("290,640 180,690 118,780","112,800 104,870 142,920","64,772! 120,750 172,786! 176,826! 116,800 60,816!"),("560,640 660,650 724,710","730,722 764,770 752,820","668,722! 712,676 772,676! 784,716! 726,722 686,758!"))):
        p.shape(tube(c2,[92,86,62],(1,.3)),n=(.5,1,.35),outline=6,halo=4,**SK)
        p.shape(tube(c1,[126,122,108],(1,.4)),n=(.3 if not f else -.3,1,.4),outline=6.5,halo=5,**RD); p.shape(cf,n=(.3,1,.4),**dict(RD,outline=5.5,halo=3,inks={'R':(.75,.2),'Y':.35,'W':.2}))
    p.ink(["250,650 200,690 170,740","270,690 220,730 190,770","600,640 650,660 690,696","590,690 640,700 676,730"],4.4,(.2,.6))
TX,TY,TA=446,880,-10
def tray(p):
    B=p.blob; T=lambda s:tf(s,TX,TY,1,TA)
    # il vassoio di vimini: fondo, sponda, intreccio
    p.shape(T(ell(0,0,310,104)),outline=0,halo=6,n=(.1,1,.3),**WK)
    p.shape(T("-312,0! -290,70 -200,124 0,146 200,124 290,70 312,0! 200,60 0,84 -200,60"),n=(1,.1,.3),outline=6.5,halo=5,**WK)
    L=[]
    for i in range(23):
        a=math.pi*(i+.5)/23; L.append(T([(312*math.cos(a),4+100*math.sin(a)),(300*math.cos(a),142*math.sin(a))]))
    p.ink(L,5,(0,0))
    p.shape(T(ell(0,-2,286,86)),n=(.1,1,.3),light=(.5,.6,.59),outline=5,halo=0,**dict(WK,inks={'Y':.6,'N':.4,'R':.25}))
    e=T(ell(0,0,302,97)); w=22; th=np.linspace(0,2*np.pi,49)[:-1]
    ring=[tf(ell(302*math.cos(t),97*math.sin(t),24,14,math.degrees(math.atan2(97*math.cos(t),-302*math.sin(t)))+24,16),TX,TY,1,TA) for t in th]
    back_=[r for r,t in zip(ring,th) if math.sin(t)<0]; fr=[r for r,t in zip(ring,th) if math.sin(t)>=0]
    k=dict(WK,inks={'Y':(.74,.1),'N':(.14,.3),'R':.12},gap=5,outline=4,halo=0,cross=None,n=(.4,1,.4))
    for r in back_: p.shape(r,**k)
    # il grano: un mucchio basso, e quello che salta
    G=closed("170,934 220,872 300,830 380,790 470,772 560,770 640,780 700,812 706,850 640,900 520,940 380,970 250,966")
    p.shape(G,n=(.1,1,.3),outline=0,halo=0,**dict(GO,inks={'Y':.9,'R':(.18,.3)},tone=[(1,.3)]))
    r=rng(4); q=[]
    for i in range(330):
        u,v=r.uniform(-1,1),r.uniform(-1,1)
        if u*u+v*v>1: continue
        q.append((872+v*78-u*46-44*(1-u*u-v*v),440+u*258,1))
    for i in range(64):
        u=r.random(); q.append((790-u*150+r.normal()*26-abs(r.normal())*20,330+u*250+r.normal()*70,0))
    for y,x,z in sorted(q,key=lambda k:(-k[2],k[0])):
        p.shape(tf(lens("-17,0 0,0 17,0",20),x,y,r.uniform(.9,1.2),r.uniform(-60,60) if z else r.uniform(-90,90)),inks={'Y':.88,'R':r.choice([.05,.16,.28]),'W':.1},lines=False,outline=(2.2 if p.simple else 3.4),halo=(0 if z else 2))
    for r_ in fr: p.shape(r_,**k)
def hands(p):
    k=dict(SK,gap=6.5,outline=5,halo=3)
    for o,rot,f in (((150,934),10,False),((742,832),-26,True)):
        T=lambda s:tf(s,o[0],o[1],1.06,rot,f)
        for i,(x,y) in enumerate(((66,60),(38,66),(10,62),(-16,50))):
            if f and i<2: continue   # coperte dalla chioma
            p.shape(T(tube([(x-10,y-46),(x-2,y-14),(x+4,y+14)],[32,33,27])),n=(1,.3,.4),**k); p.shape(T(ell(x+4,y+18,8.5,9)),**NAIL)
        p.shape(T("-42,-34 -10,-46 40,-30 70,-6 62,22 20,30 -20,24 -40,6"),n=(.3,1,.4),**dict(k,outline=0,halo=1)); p.ink([T("-44,10 -46,-20 -34,-38"),T("-24,24 -40,8 -46,-10"),T("30,-36 62,-16 74,6")],5,(.1,.2))
        p.shape(T(tube("0,-24 44,-38 88,-34",[38,36,27])),n=(.2,1,.4),**k); p.shape(T(ell(90,-37,11,8,4)),**NAIL); p.ink([T("52,-46 56,-38 54,-30")],3.4,(.2,.3))
SC="556,780 640,690 716,570 752,420 800,270 900,170 1010,196 1046,310 990,408 896,400 868,320 920,276"; SW=[70,96,112,122,130,132,126,112,94,74,56,30]
SC2="1030,330 1046,450 1026,590 960,710 868,826"; SW2=[60,96,112,124,140]
def husk(p,x,y,k,a,r):
    p.shape(tf(closed("-22,2! -8,-11 10,-10 24,3! 8,1 -8,3"),x,y,k,a),inks={'Y':r.choice([.45,.75,.9]),'R':r.choice([0,.08,.2]),'W':.25},lines=False,outline=(1.6 if p.simple else 3.4),halo=(0 if p.simple else 1.5))
def stream(p):
    """la lolla: polvere d'oro che fa il ricciolo nel vento. Prima l'alone di colore, poi i fili, poi le bucce"""
    for a in ((SC2,SW2,60,1,1.7),(SC,SW,130,2,2.3)): dust(p,*a)
def dust(p,c,ws,N,cut,dens):
    q=resamp(c,N); w=np.interp(np.linspace(0,1,N),np.linspace(0,1,len(ws)),ws); i0,i1=0,N; t=np.gradient(q,axis=0); t/=np.hypot(*t.T)[:,None]; m=np.c_[-t[:,1],t[:,0]]
    im=Image.new('L',(p.lw,p.lh),0); d=ImageDraw.Draw(im)
    for i in range(i0,i1): x,y=q[i]/LR; ra=w[i]/LR*.56; d.ellipse((x-ra,y-ra,x+ra,y+ra),fill=255)
    f=gblur(np.asarray(im,np.float32)/255,16/LR); full=(0,0,p.w,p.h); F=np.clip(p.up(f,full),0,1); G=np.clip((F-.30)/.45,0,1)
    for k in INKS: p.C[k]=p.C[k]*(1-F)+{'Y':.80,'W':.35,'R':.06}.get(k,0)*F
    p.K*=1-G
    r=rng(cut); L=[]
    for j in range(12 if p.simple else 46):
        a=r.integers(i0,max(i0+1,i1-14)); n=r.integers(12,34); e=min(i1,a+n); v=r.uniform(-.8,.8); z=q[a:e]+m[a:e]*(w[a:e]*.5*v)[:,None]
        if len(z)>5: L.append(z)
    p.ink(L,3.4,(.3,.5))
    for j in range(int((i1-i0)*dens*(.55 if p.simple else 1))):
        i=r.integers(i0,i1); v=np.clip(r.normal()*.52,-1.25,1.25); x,y=q[i]+m[i]*w[i]*.5*v; husk(p,x,y,r.uniform(.6,1.15)*(1.35 if p.simple else 1),math.degrees(math.atan2(t[i,1],t[i,0]))+r.normal()*28,r)
MX,MY=846,1000
def man(p):
    B=p.blob; T=lambda s:tf(s,MX,MY,.98,-6); b=lambda s,r:B([closed(T(s))],r)
    p.shape("660,1500! 664,1330 700,1240 770,1190 850,1176 940,1190 1010,1236 1050,1330 1060,1500!",n=(.1,1,.3),outline=6.5,halo=5,**GN)
    for q in ("760,1200 744,1320 740,1500","940,1200 958,1320 964,1500"): p.shape(tube(q,[34,34,34]),n=(1,.1,.3),**dict(WK,outline=5,halo=2,cross=None))
    p.shape("790,1100 786,1180 850,1226 912,1180 908,1100",n=(.1,1,.4),outline=5.5,halo=3,tone=[(1,.35)],**SK)
    p.shape("770,1170! 800,1216 848,1240! 820,1280! 750,1236!",n=(1,.6,.3),**dict(GN,outline=5,halo=2)); p.shape("930,1170! 900,1216 848,1240! 880,1280! 952,1232!",n=(1,.6,.3),**dict(GN,outline=5,halo=2))
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f))); p.shape(U("-112,-20 -146,-56 -178,-40 -176,10 -150,44 -112,40"),n=(.1,1,.4),outline=5.4,halo=4,**SK); p.ink([U("-120,-16 -150,-40 -162,-8 -140,24")],4.2,(.2,.5))
    F=closed(T("0,-140 72,-126 112,-74 118,-10 120,50 100,104 62,148 0,160 -62,148 -104,104 -122,50 -118,-10 -112,-74 -72,-126"))
    c=b("-110,40 -70,34 -50,76 -90,100",14)+b("110,40 74,34 56,76 92,100",14)
    p.shape(F,n=(.1,1,.28),outline=6.5,halo=5,tone=[(c,-.12),(b("-40,120 40,120 40,160 -40,160",10),-.25)],tint={'R':c*.55},**SK)
    # occhi socchiusi da divo, sullo specchio
    for cx,rx in ((-50,38),(40,36)):
        cy=-16; ry=34; p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5,halo=1); p.fillK(T(ell(cx-17,cy+10,11,12))); p.white(T(ell(cx-21,cy+5,4,4)))
        L=T([(cx-rx-4,cy+2,1),(cx-rx*.7,cy-ry*.9),(cx,cy-ry*1.2),(cx+rx*.7,cy-ry*.9),(cx+rx+4,cy+2,1),(cx,cy-3)]); p.shape(L,n=(.1,1,.4),**dict(SK,outline=4.6,halo=0,t0=.3)); p.ink([T([(cx-rx-5,cy+3),(cx,cy-3),(cx+rx+5,cy+3)])],6,(.1,.1)); p.ink([T([(cx-rx*.7,cy+ry+4),(cx,cy+ry+10),(cx+rx*.7,cy+ry+3)])],3.6,(.3,.4))
    for q in ("-100,-66! -76,-98 -36,-92 -10,-64! -36,-76 -72,-80","6,-86! 34,-118 74,-108 96,-78! 70,-92 40,-96"): p.shape(T(q),n=(.4,1,.3),**dict(BK,outline=4.4,halo=2))
    p.shape(T("-8,-20 8,14 26,36 22,58 0,68 -28,64 -42,46 -30,24 -18,0"),inks={'P':(.55,.3),'R':(.24,.4)},n=(.1,1,.6),gap=6.5,t0=.42,cross=.85,outline=0,halo=0,puff=1.2); p.ink([T("-16,-14 -30,24 -43,46 -28,65 0,69 23,59 27,36 14,20")],5.6,(.2,.2)); p.white(T(ell(-22,40,6,8,15)))
    # baffetto da attore e boccuccia
    p.shape(T("-8,78! -40,74 -70,92! -40,92 -8,88!"),n=(.3,1,.3),**dict(BK,outline=4,halo=1)); p.shape(T("0,78! 32,72 62,86! 34,90 0,88!"),n=(.3,1,.3),**dict(BK,outline=4,halo=1))
    M=closed(T("-60,98! -20,108 20,106 62,88! 58,118 30,138 -4,142 -40,130!")); p.shape(M,inks={'W':1},flat=0,lines=False,outline=5.8,halo=0); p.ink([T(z) for z in ("-52,114 0,125 58,104","-30,106 -26,135","-6,109 -4,141","18,107 20,140","40,99 42,130")],3.2,(0,0))
    p.ink([T("-72,92 -62,98 -60,108"),T("58,78 66,88 64,98"),T("-14,150 2,153 18,149")],4.4,(.2,.3))
    if not p.simple: x,y=T([(-54,104)])[0][:2]; p.shape([(x+(26 if i%2==0 else 6)*math.cos(i*math.pi/4),y+(26 if i%2==0 else 6)*math.sin(i*math.pi/4),1) for i in range(8)],inks={'W':1},lines=False,outline=3.4,halo=2)
def quiff(p):
    T=lambda s:tf(s,MX,MY,.98,-6)
    p.white(T(lens("74,-112 96,-88 106,-56",11)))
    p.ink([T(z) for z in ("112,-22 122,-34 126,-22","116,-8 128,-18 130,-4","114,6 126,-2 128,12")],5,(.1,.4))
    for q,ws in (("52,-104 92,-160 70,-230 0,-262 -40,-250",[40,62,56,36,6]),("20,-96 64,-160 20,-226 -70,-240 -130,-214 -130,-184",[44,70,74,62,36,6]),("-14,-92 30,-140 -10,-190 -90,-196 -152,-160 -150,-122 -124,-120",[44,62,70,66,46,28,6]),("-50,-88 -10,-116 -34,-148 -90,-150 -120,-122 -104,-102",[40,48,50,44,28,6]),("-84,-78 -104,-90 -112,-112 -140,-116",[26,30,20,5])):
        P=T(tube(q,ws)); p.shape(P,n=(.6,1,.35),outline=5.8,halo=4,**GO); p.ink([T(z) for z in along(q,ws,(0,) if p.simple else (-.45,0,.45))],3.4,(.1,.3))
    r=rng(8)
    for x,y,a in ((-20,-226,10),(30,-206,40),(-90,-222,-20),(-150,-170,-60),(-60,-150,10),(-20,-180,20),(-120,-120,-80),(10,-140,30),(-40,-112,0),(56,-160,70),(-10,-246,-10),(40,-232,30))[::(3 if p.simple else 1)]: husk(p,*T([(x,y)])[0][:2],r.uniform(.8,1.1),a,r)
    # mano che regge lo specchio, e l'altra che s'aggiusta la chioma
    k=dict(SK,gap=6.5,outline=5,halo=3)
    M=lambda s:tf(s,618,1106,1.0,-14)
    p.shape(tube("800,1270 790,1390 724,1420 676,1340",[118,116,100,72],(1,.3)),n=(.4,1,.35),outline=6,halo=4,**GN); p.ink(["790,1330 772,1372 740,1384","756,1440 716,1424 690,1390"],4.4,(.1,.5))
    p.shape("626,1346! 660,1322 706,1322 728,1346! 734,1376! 700,1358 662,1358 640,1378!",n=(.1,1,.4),**dict(GN,outline=5.2,halo=2))
    p.shape(M(tube("0,90 0,150 0,230",[26,20,30])),n=(1,.1,.4),**dict(RD,outline=5,halo=4))
    p.shape(M(ell(0,0,82,102)),n=(.4,1,.2),**dict(RD,outline=6,halo=5))
    p.shape(M(ell(0,0,64,84)),inks={'B':.22,'W':.7},flat=.12,n=(1,-1,0),gap=10,cross=None,outline=5,halo=0)
    g=closed(M(ell(0,0,62,82)))if 0 else M(ell(0,0,62,82))
    p.shape(M("6,-26 40,-14 46,20 34,56 4,70 -26,56 -38,20 -32,-14"),n=(.1,1,.3),**dict(SK,gap=6,outline=4.4,halo=1)); 
    p.shape(M("40,-14! 52,-40 30,-66 -8,-70 -44,-56 -50,-26 -36,-10 -24,-22! 0,-18"),n=(.6,1,.3),**dict(GO,gap=6,outline=4.4,halo=1)); p.ink([M("34,-26 14,-48 -16,-50 -36,-34")],3.4,(.1,.3))
    for x in (-12,20): p.ink([M([(x-10,12),(x,8),(x+10,12)])],5.4,(.1,.1))
    p.shape(M("-18,40! 4,46 28,38! 20,56 4,60 -12,55"),inks={"W":1},lines=False,outline=3.6,halo=0); p.shape(M("4,14 12,30 4,36 -6,30"),inks={'R':.5,'P':.4},lines=False,outline=3.2,halo=0)
    p.white(M(lens("-46,34 -40,54 -26,70",9)))
    o=M([(0,190)])[0]; H=lambda s:tf(s,o[0],o[1],1.0,-14)
    for y in (-30,-4,22,46): p.shape(H(tube([(34,y+4),(0,y-3),(-24,y+4)],[29,30,25])),n=(.1,1,.4),**k)
    p.shape(H(tube("36,-10 14,-34 -14,-44",[34,30,25])),n=(.1,1,.4),**k); p.shape(H(ell(-17,-46,9,7,-10)),**NAIL)
    p.shape(H("52,-24 60,30 44,66 24,60 28,20 30,-16"),n=(1,.2,.3),**dict(k,outline=0,halo=0)); p.ink([H("46,-26 60,10 54,56 38,68")],5,(.1,.2))
def flakes(p):
    """bucce sparse portate dal vento"""
    r=rng(12); q=np.vstack([resamp(SC,60),resamp(SC2,30)]); n=0
    while n<40:
        x,y=r.uniform(585,1066),r.uniform(30,860)
        if np.min(np.hypot(*(q-(x,y)).T))<92 or (x<720 and y>300) or (x>700 and y>800): continue
        n+=1; husk(p,x,y,r.uniform(.7,1.2),r.uniform(-70,50),r)

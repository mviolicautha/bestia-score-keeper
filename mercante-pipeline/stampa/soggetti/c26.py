"""Il Tramelino: dal barbiere."""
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
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma (nuvole, polvere)"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def lens(q,w):
    """segno affusolato pieno (lustri, semi)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def gloss(p,qs,w=9):
    for q in qs: p.white(lens(q,w))
def cstroke(p,q,w,taper,ink,k=1,clip=None):
    """riga di colore graffiata nel nero"""
    m,bb=p.ink([q],w,taper,clip,K=0); a,b,c,d=bb
    for i in INKS: p.C[i][b:d,a:c]=p.C[i][b:d,a:c]*(1-m*k)+ink.get(i,0)*m*k
SK=dict(inks={'P':(.60,.35),'R':(.05,.26)},gap=7,t0=.40,t1=1.15,duty=.6,cross=.85)
WH=dict(inks={'W':(1,-.35),'N':(0,.34),'B':(0,.14)},gap=7.5,t0=.44,t1=1.18,duty=.6,cross=.9)
TC=dict(inks={'R':(.52,.24),'Y':(.68,.05),'P':.12,'N':(0,.25)},gap=8,t0=.36,t1=1.10,duty=.64,cross=.78)
HB=dict(inks={'Y':(.80,.1),'N':(.16,.35),'R':(.10,.12)},gap=6.5,t0=.36,t1=1.05,duty=.62,cross=None)
STL=dict(inks={'W':(.9,-.4),'B':(.10,.42),'N':(0,.15)},gap=6,t0=.34,t1=1.0,duty=.66,cross=.7)
PSE=dict(inks={'W':(.35,-.2),'Y':(.16,.1),'N':(.42,.32),'B':(.10,.2)},gap=8,t0=.34,t1=1.1,duty=.62,cross=.85)
STO=dict(inks={'W':(.6,-.2),'Y':(.22,.12),'N':(.10,.32)},gap=8,t0=.36,t1=1.1,duty=.6,cross=.85)
PX=420
def draw(S):
    p=Press(1080,1440,S,seed=26)
    wall(p); window(p); barber(p); ledge(p); handles(p); bush(p,0); pot(p); face(p); bush(p,1); comb_(p); hands(p); bees(p); bits(p)
    return p
def wall(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); B=p.blob
    n=np.asarray(Image.fromarray(noise(p.lh//4+1,p.lw//4+1,8,30,261)).resize((p.lw,p.lh),Image.BICUBIC)); g=np.clip((xx*.4+yy*.6)/1300,0,1)
    p.shape(full,inks={'B':np.clip(.38+.16*g+.14*(n-.5),0,1),'W':.5-.2*g,'Y':.05+.05*n,'G':.04},flat=0,tone=[(.16+.34*g+.22*(n-.5),1)],gap=10,cross=None,outline=0,halo=0,t0=.20,duty=.55,n=(.25,1,0),wob=.7)
    r=rng(9)
    for q in ("-40,300! 60,310 96,360 70,410 110,470 60,540 90,600 30,650 -40,640!","820,900 880,870 960,890 1010,860 1110,880! 1110,1160! 1030,1170 980,1130 900,1150 850,1100 870,1040 810,1000"):
        P=closed(q); p.shape(P,inks={'N':.7,'R':.3,'Y':.2},flat=.8,gap=6,outline=5.5,halo=3,n=(1,.2,0),cross=None); x0,y0=P.min(0); x1,y1=P.max(0); j=0; y=y0-10
        L=[]
        while y<y1:
            x=x0-60+(j%2)*46
            while x<x1:
                w=88; b=closed(f"{x+4},{y+3}! {x+w-3},{y+4}! {x+w-4},{y+37}! {x+3},{y+36}!",3); L.append(b); x+=w+5
            y+=43; j+=1
        for b in L:
            bb=p.bbox(b); mk=p.mask(b,bb)*p.mask(P-(P-P.mean(0))*.045,bb)
            if mk.max()<.2: continue
            c=b.mean(0); s=r.uniform(-.1,.12); a,b_,c_,d=bb; p.K[b_:d,a:c_]*=1-mk
            for k,v in {'R':.62+s,'Y':.55,'N':.12+s,'B':0,'W':0,'G':0}.items(): p.C[k][b_:d,a:c_]=p.C[k][b_:d,a:c_]*(1-mk)+v*mk
            p.ink([[(b[:,0].min()+8+i*11,b[:,1].max()-5),(b[:,0].min()+15+i*11,b[:,1].max()-17-r.uniform(0,8))] for i in range(8)],2.8,(.1,.6),clip=P)
def window(p):
    q="748,650! 748,240 790,120 910,64 1030,120 1072,240 1072,650!"; p.shape(q,n=(.3,1,.2),outline=6.5,halo=5,**PSE)
    p.shape("790,630! 790,250 824,156 910,112 996,156 1030,250 1030,630!",inks={'N':.85,'R':.55,'B':.35},flat=.85,gap=7,n=(0,1,0),outline=6,halo=0,cross=.5)
    p.ink(["748,330 790,334","748,450 790,450","748,560 790,558","768,176 806,200","838,92 858,130","1030,120 1000,152","984,90 966,128","1072,330 1030,334","1072,450 1030,450"],5,(.05,.05))
def barber(p):
    B=p.blob
    # camice e papillon
    p.shape("780,660! 790,560 806,470 860,400 940,390 1010,420 1050,500 1064,660!",n=(.3,1,.25),outline=6.5,halo=5,**WH)
    p.shape("836,410! 880,440 900,500 890,560! 850,500 820,440!",n=(1,.4,.2),**dict(WH,outline=5,halo=2)); p.shape("970,400! 940,440 906,500 894,560! 960,520 1000,440!",n=(1,-.4,.2),**dict(WH,outline=5,halo=2))
    p.ink(["892,560 890,650"],5,(0,0)); [p.shape(ell(910,y,8,8),inks={'R':.9,'Y':.3},lines=False,outline=3.4,halo=0) for y in (590,626)]
    # davanzale
    p.shape("724,640! 1110,640! 1110,700! 724,700!",n=(0,1,.3),outline=6.5,halo=4,**PSE)
    p.shape("748,702! 1072,702! 1060,722! 760,722!",inks={'B':.6,'N':.5},flat=.8,gap=6,outline=0,halo=0,cross=None)
    bhead(p)
def bhead(p):
    B=p.blob; T=lambda s:tf(s,884,262,1.06,-13); b=lambda s,r:B([closed(T(s))],r)
    p.shape(tube(T("10,90 14,140 10,176"),[92,84,96]),n=(.1,1,.4),outline=5.5,halo=4,tone=[(B([closed(T("-60,80 80,80 80,140 -60,140"))],10),.4)],**SK)
    p.shape(T("84,-10 108,-30 124,-12 118,22 98,44 82,40"),outline=5.5,halo=4,**SK); p.ink([T("92,-4 110,-14 110,14 98,28")],4,(.2,.5))
    F=closed(T("-10,-116 60,-104 92,-60 94,0 84,50 60,104 20,136 -20,134 -48,108 -66,60 -84,20 -86,-30 -74,-84"))
    p.shape(F,n=(.1,1,.25),outline=6.5,halo=5,tint={'R':b("20,20 66,10 70,60 30,70",14)*.6},**SK)
    # riga in mezzo, brillantina
    for q,g,sd in (("-26,-118! -60,-124 -92,-96 -98,-50! -84,-64 -76,-40! -66,-74 -44,-92 -22,-96!",["-26,-112 -66,-108 -92,-62","-24,-102 -54,-96 -78,-54"],1),("-26,-118! 20,-136 80,-118 108,-70 104,-20 96,20! 84,14 88,-20 78,-50! 50,-84 10,-96 -22,-96!",["-22,-114 50,-120 98,-60 98,0","-22,-104 40,-104 88,-60 92,0"],2)):
        P=closed(T(q)); p.shape(P,n=(.4,1,.4),outline=6,halo=3,**HB); p.ink(comb([T(x) for x in g],7,sd,trim=.3),3,(.2,.5),clip=P)
    p.white(lens(T("30,-116 60,-108 82,-88"),8))
    # occhi spiritati verso la chioma
    for cx,cy,rx,ry in ((-54,-24,27,36),(14,-22,38,42)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.4,halo=2); p.fillK(T(ell(cx-rx*.48,cy+ry*.36,10.5,11.5))); p.white(T(ell(cx-rx*.48-4,cy+ry*.36-4,3.8,3.8)))
        p.ink([T([(cx-rx*.8,cy+ry*.98),(cx,cy+ry+10),(cx+rx*.8,cy+ry*.96)])],4,(.3,.4))
    p.shape(T("-86,-84! -62,-88 -38,-70! -34,-58! -60,-72 -84,-68!"),n=(.4,1,.3),**dict(HB,outline=4.6,halo=1)); p.shape(T("-6,-74! 24,-94 60,-84! 58,-68! 26,-78 -2,-58!"),n=(.4,1,.3),**dict(HB,outline=4.6,halo=1))
    # sorriso con il dente d'oro
    p.shape(T("-62,56! -30,66 10,64 52,44! 46,84 14,106 -22,104 -50,86"),inks={'W':1},flat=.05,lines=False,outline=6,halo=2)
    p.ink([T("-58,72 -20,86 20,84 50,66")],4,(.1,.1)); p.ink([T("-40,62 -40,92"),T("-18,66 -18,104"),T("6,65 8,105"),T("30,56 32,96")],3.6,(0,0)); p.shape(T("-17,67! 5,66! 7,84! -17,85!"),inks={'Y':1,'O':.5},flat=.1,lines=False,outline=3,halo=0)
    p.ink([T("56,34 64,46 58,58"),T("-8,118 6,122 20,116")],5,(.2,.4))
    # naso all'insu' e baffi impomatati
    N=closed(T("-34,-24 -20,-20 -14,8 -8,28 -22,42 -48,44 -74,36 -92,18 -88,2 -68,0 -48,-6")); p.shape(N,inks={'P':(.55,.3),'R':(.24,.36)},n=(.1,1,.4),gap=6.5,t0=.4,cross=.85,outline=0,halo=0); p.ink([T("-36,-22 -48,-6 -68,0 -88,1 -93,18 -74,36 -48,44 -22,42 -7,28 -12,10")],5.6,(.15,.25)); p.fillK(T(ell(-60,36,8,4,8))); p.white(T(ell(-76,12,7,5,-30)))
    for q in ("-40,50! -66,44 -96,56 -124,40 -122,12 -106,10! -112,28 -98,38 -72,32 -40,40!","-34,50! -4,42 34,54 74,40 86,10 72,0! 72,22 50,34 10,28 -32,40!"): p.shape(T(q),n=(.4,1,.4),**dict(HB,outline=5,halo=3))
    # pettine dietro l'orecchio? no: matita
def ledge(p):
    B=p.blob
    p.shape("-30,1296! 1110,1296! 1110,1470! -30,1470!",n=(0,1,.02),outline=6,halo=3,flat=.34,tone=[(B("180,1300 760,1300 900,1360 800,1390 180,1390",18),.55),(B("-30,1400 1110,1400 1110,1470 -30,1470",20),.25)],**STO)
    p.shape("-30,1376! 1110,1376! 1110,1480! -30,1480!",n=(0,1,.02),outline=5,halo=1,flat=.66,**STO); p.ink(["250,1378 246,1440","850,1378 854,1440"],4.4,(0,.2))
def handles(p):
    for c in ("176,1010 90,990 66,1070 110,1140 190,1130","664,1010 750,990 774,1070 730,1140 650,1130"):
        p.shape(tube(c,[46,48,46,48,46]),n=(.6,1,.5),outline=6.5,halo=5,**TC); 
    p.shape(ell(122,1068,26,40),inks={'N':.5,'B':.35},flat=.7,gap=6,outline=0,halo=0) if 0 else None
def pot(p):
    B=p.blob
    body=closed("146,950! 160,1060 186,1190 226,1330! 300,1350 420,1356 540,1350 614,1330! 654,1190 680,1060 694,950!"); p.shape(body,n=(.05,1,.09),outline=7,halo=5,tone=[(B("180,960 660,960 660,1000 180,1000",12),.38),(B('230,1290 600,1290 600,1370 230,1370',18),-.45),(B('560,1000 640,1000 640,1280 580,1280',22),-.32)],tint={'R':(B("230,1140 290,1130 300,1190 240,1200",16)+B("540,1140 610,1130 600,1200 540,1190",16))*.35},**TC)
    rim=closed("112,874! 118,966! 250,992 420,1000 590,992 722,966! 728,874! 590,904 420,912 250,904"); p.shape(rim,n=(.05,1,.35),outline=7,halo=3,**TC); p.ink(["126,948 260,972 420,979 580,972 714,948"],3.6,(.05,.1))
    # la crepa che scende dal bordo
    C="628,884! 606,930 636,966 600,1010 634,1056 590,1096 622,1146 582,1192 606,1240 584,1300"
    q=opened(" ".join(t.rstrip('!')+'!' for t in C.split())); w=np.interp(np.linspace(0,1,len(q)),[0,.3,.6,1],[30,26,20,4]); t=np.gradient(q,axis=0); t/=np.hypot(*t.T)[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]*w[:,None]/2
    p.fillK(np.vstack([q+m,(q-m)[::-1]])); p.outline(np.vstack([q+m,(q-m)[::-1]]),4) if 0 else p.ink(["600,1010! 572,1022! 562,1046!","590,1096! 560,1104! 550,1132! 536,1138!","582,1192! 556,1204! 552,1226!","636,966! 662,974!"],6,(.02,.6)); cstroke(p,(q+m*1.55)[6:-30] if m[20,0]<0 else (q-m*1.55)[6:-30],6,(.1,.4),{"W":.75,"Y":.4,"R":.1})
    rt=dict(inks={'N':(.62,.3),'Y':.45,'R':.16},n=(.2,1,.3),gap=6,t0=.34,cross=None,outline=5,halo=4)
    for c,ws in (("632,1000 676,972 716,1000 748,968 790,980",(20,20,14,9,3)),("620,1170 664,1200 650,1270 690,1330 748,1352 800,1344",(20,24,21,16,11,3)),("690,1330 706,1360 744,1380",(13,9,3)),("608,1230 636,1290 616,1340 636,1376 676,1392",(18,17,14,9,3)),("616,1340 584,1364 560,1390",(11,8,3)),("640,1066 690,1090 700,1150 736,1180 738,1226",(19,20,15,9,3)),("700,1150 684,1190 696,1230",(10,7,3))): p.shape(tube(c,ws),**rt)
def face(p):
    B=p.blob; T=lambda s:tf(s,410,1110,1.0,2)
    for cx,cy,rx,ry in ((-82,-58,56,62),(66,-62,66,74)):
        p.shape(T(ell(cx,cy+3,rx+11,ry+12)),n=(.05,1,.3),outline=5,halo=0,**TC); p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=.03,lines=False,outline=6,halo=0)
        p.fillK(T(ell(cx+rx*.38,cy-ry*.52,rx*.27,rx*.28))); p.white(T(ell(cx+rx*.30,cy-ry*.60,rx*.09,rx*.09))); p.ink([T([(cx-rx*.7,cy+ry+22),(cx,cy+ry+32),(cx+rx*.7,cy+ry+20)])],4.4,(.3,.4))
    # sopracciglia modellate nella creta
    p.shape(T("-150,-108 -120,-150 -64,-160 -40,-148 -62,-136 -112,-128 -138,-94"),n=(.4,1,.4),**dict(TC,outline=5.5,halo=3)); p.shape(T("30,-160 80,-172 130,-148 152,-104 138,-96 112,-130 74,-148 38,-146"),n=(.4,1,.4),**dict(TC,outline=5.5,halo=3))
    p.shape(T("-6,-46 14,-40 26,-8 48,16 44,42 12,52 -26,50 -50,36 -46,12 -24,-10 -16,-36"),n=(.1,1,.4),**dict(TC,outline=5.5,halo=2)); p.white(T(ell(-14,12,11,8,-30)))
    # denti che battono
    M=closed(T("-116,112! -90,92 -60,104 -30,90 0,102 32,90 62,102 92,88 116,104! 122,140 96,162 62,150 32,164 0,152 -30,166 -62,152 -94,164 -118,146")); p.shape(M,inks={'W':1},flat=.03,lines=False,outline=7,halo=3)
    p.ink([T("-116,130 -90,124 -62,132 -30,124 0,132 32,122 62,130 92,122 120,126")],5.5,(.02,.02)); p.ink([T(f"{x},{94} {x+2},{160}") for x in (-88,-58,-28,2,32,62,92)],4.2,(0,0)); p.ink([T("-132,96 -140,126 -132,160"),T("134,86 144,116 136,152")],5,(.3,.4))
    for x,y,a,k in ((-176,-60,150,1.5),(-160,0,130,1.2),(166,-6,60,1.2)): p.shape(T(tf('-16,0 -6,-11 8,-9 28,0! 8,9 -6,11',x,y,k,a-180)),inks={'W':.9,'B':.24},flat=.1,lines=False,outline=4.4,halo=3)
def sprig(p,x,y,a,L,sh,seed,k=1.0,bend=0.,fl=0):
    """rametto di ramerino: aghi grassi a coppie, ognuno la sua lucina; a in gradi, 0 = in su"""
    r=rng(seed); u=np.linspace(0,1,24); h=math.radians(a)+bend*(u-.3); st=np.c_[x+np.r_[0,np.cumsum(np.sin(h[1:]))]*L/23,y-np.r_[0,np.cumsum(np.cos(h[1:]))]*L/23]
    p.strand([st],8*k,3,(0,.3),inks={'G':.5,'Y':.6} if p.simple else {'N':.7,'Y':.4}); gs=.16 if p.simple else .04; n=int(L/((24 if p.simple else 13.5)*k)); D=[];E=[]
    for i in range(n+1):
        v=.08+.92*i/n; j=min(23,int(v*23)); c=st[j]; hh=math.atan2(-math.cos(h[j]),math.sin(h[j])); l=(72-30*v)*k*r.uniform(.88,1.1); w=(13 if p.simple else 9.8)*k
        for s in ((-1,1) if i<n else (-.7,0,.7)):
            g=hh+s*(.92-.3*v+r.uniform(-.12,.12)); q=[(0,0,1),(l*.35,-w*.5),(l*.8,-w*.42),(l,0),(l*.8,w*.42),(l*.35,w*.5)]; cc,ss=math.cos(g),math.sin(g)
            N=closed([(c[0]+(U)*cc-V*ss,c[1]+U*ss+V*cc,*z) for U,V,*z in q],5); (D if (math.sin(g)*.75+math.cos(g)*.5+r.uniform(-.3,.3))>.1 else E).append(N)
    for Q,z in ((D,.55),(E,0)):
        if Q: 
            s=min(1,max(0,sh*.85-.10+z*.42)); p.shape(Q,inks={'G':(gs+.34+.46*s,.30),'Y':(.56-.36*s,-.1),'B':(.04+.34*s,.2),'W':.42*(1-s)},n=(-.6,1,.3),gap=5,t0=.46-.26*s,t1=1.1,cross=None,outline=(1.4 if p.simple else 3.2),halo=1.5)
    for i in range(fl):
        v=r.uniform(.25,.8); c=st[int(v*23)]+r.uniform(-15,15,2)*k; flower(p,c[0],c[1],r.uniform(.85,1.1)*k,r.uniform(0,360))
def flower(p,x,y,k,a):
    F=lambda s,r:closed(tf(s,x,y,k,a+r),2)
    for r in (0,72,144,216,288): p.shape(F("0,-3 11,-13 24,-13 31,0 24,13 11,13 0,3",r),inks={'B':.56,'W':.45,'R':.04},flat=.2,lines=False,outline=(1.9 if p.simple else 3.8),halo=2)
    if not p.simple: p.ink([F("6,0 14,0 22,1",r)[:6] for r in ()],2.2) if 0 else p.ink([opened(tf("7,0 13,0 20,1",x,y,k,a+r)) for r in (0,72,144,216,288)],2.6,(0,.6))
    p.shape(tf(ell(0,0,7,7),x,y,k,a),inks={'W':1,'Y':.5},lines=False,outline=2.8,halo=0)
def bush(p,k):
    r=rng(5+k); cx,cy=372,560
    if k==0:
        p.shape("400,900 250,904 150,860 70,740 60,580 100,400 190,270 320,200 440,196 560,250 640,370 670,520 666,690 640,830 560,896",inks={'G':1,'B':.75,'N':.5},flat=1.15,gap=6,t0=.05,n=(1,.4,0),cross=.4,outline=0,halo=6)
        S=[]
        for R,n,L in ((322,24,150),(262,19,150),(196,15,150),(128,11,150),(66,7,145),(10,3,140)):
            for i in range(n):
                t=-math.pi*1.24+math.pi*1.48*(i+.5+r.uniform(-.25,.25))/n; X=cx+R*math.cos(t)*.92; Y=cy+50+R*math.sin(t)*1.10
                if Y>880: continue
                d=math.degrees(math.atan2(X-cx,-(Y-cy-250))); S.append((X,Y,d+r.uniform(-16,16),L*r.uniform(.9,1.12)*(.86 if X>520 else 1),np.clip(.34+(X-cx)/700+(Y-cy)/900+r.uniform(-.14,.14),0,1),r.uniform(-.5,.5),0))
        for i,(X,Y,d,L,s,b,f) in enumerate(S): sprig(p,X,Y,d,L,s,100+i,1.12,b,f)
        for i in range(26):
            X=(130+i%9*62+(i//9%2)*30); Y=752+(i//9)*56+r.uniform(-14,14); sprig(p,X,Y,(X-cx)*.17+r.uniform(-22,22),r.uniform(130,155),np.clip(.42+(X-cx)/760+r.uniform(-.14,.14),0,1),200+i,1.12,r.uniform(-.4,.4),0)
        for i,(X,Y,z) in enumerate(((112,212,1.1),(196,318,1.25),(306,176,1.2),(398,92,1.05),(352,300,1.05),(62,420,1.2),(178,476,1.05),(288,430,1.3),(420,400,1.15),(540,440,1.25),(634,392,1.05),(700,520,1.2),(610,560,1.1),(470,540,1.3),(356,590,1.1),(226,610,1.25),(100,590,1.1),(60,720,1.15),(180,750,1.2),(310,730,1.25),(430,680,1.05),(520,150,1.05))): flower(p,X,Y,z*1.12,i*37)
    else:   # la frangia che scavalca il bordo
        for i,(X,Y,d,L,s,b,f) in enumerate(((190,850,-128,120,.3,-.5,1),(650,850,130,116,.8,.5,0),(280,866,-150,104,.2,.3,0),(560,866,140,100,.6,-.3,1),(372,868,-166,92,.25,.3,0),(462,868,164,88,.45,-.3,0),(240,826,-66,140,.25,-.4,1),(590,826,62,130,.7,.4,1),(330,826,-34,150,.2,0,0),(510,826,32,150,.5,0,1),(420,836,4,150,.3,.2,1))): sprig(p,X,Y,d,L,s,300+i,1.12,b,f)
def comb_(p):
    """il pettine d'osso piantato nel ciuffo, e la mano che lo guida"""
    T=lambda s:tf(s,660,690,1.0,14); k=dict(inks={'Y':(.50,.2),'W':(.6,-.2),'R':(.06,.2),'N':(.0,.2)},gap=6,t0=.40,cross=.8)
    for i in range(12): x=-150+i*21; p.shape(T(f"{x},-6! {x+13},-6! {x+11},84 {x+6},96! {x+2},84"),n=(1,.2,.2),outline=(2 if p.simple else 4),halo=2,**dict(k,cross=None))
    p.shape(T("-164,-40! -60,-50 60,-50 180,-38! 180,2! -164,2!"),n=(.05,1,.35),outline=6,halo=4,**k); p.white(T("-150,-34! -40,-41! 60,-41! 60,-36! -40,-36! -150,-28!"))
    # le punte affondano fra gli aghi
    for i,(x,y,d) in enumerate(((470,770,-20),(540,800,10),(620,826,-8),(690,836,24))): sprig(p,x,y,d,84,.35,400+i,1.05,.2,0)
    q=dict(SK,gap=6.5,outline=5.5,halo=3)
    p.shape(tube("1010,560 960,650 880,730",[128,116,92]),n=(.6,1,.35),outline=6.5,halo=5,**WH); p.shape("830,694! 868,674 918,722 930,768! 898,790! 884,752 852,722!",n=(1,.6,.3),outline=5.5,halo=3,**WH)
    p.ink(["1000,600 960,680 910,720","960,560 920,640","980,680 940,730"],4,(.2,.6))
    for c in ("846,748 800,762 764,748","842,724 794,730 752,714","840,702 796,698 758,680"): p.shape(tube(c,[36,38,32]),n=(.2,1,.4),**q)
    p.shape("892,734 872,706 840,686 822,704 818,740 834,768 868,778 890,764",n=(.2,1,.2),**dict(q,outline=0,halo=0)); p.ink(["874,702 846,686 830,690","888,774 862,780 840,770"],5.5,(.1,.3)); p.ink(["822,700 832,708 830,718","820,728 830,734 830,744"],4,(.3,.3))
    for x,y in ((762,747),(750,713),(757,679)): p.shape(ell(x+4,y,10,11),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
def hands(p):
    """le forbici spalancate sul ciuffo piu' bello"""
    p.shape(tube("880,500 826,440 776,372",[124,112,88]),n=(1,-.6,.35),outline=6.5,halo=5,**WH); p.shape("850,440 900,440 960,480 970,540 900,590 850,560 836,500",n=(.3,1,.2),**dict(WH,outline=0,halo=0)); p.ink(["846,436 876,456 896,484","842,552 880,560 912,548","800,404 836,440 858,480"],5,(.05,.6))
    p.shape("728,376! 756,344 796,322 822,326! 836,356! 798,364 764,394 750,418!",n=(1,.5,.3),outline=5.5,halo=3,**WH)
    k=dict(SK,gap=6.5,outline=5.5,halo=3)
    p.shape("786,350 760,320 724,304 700,322 700,360 724,384 758,384",n=(.2,1,.3),**dict(k,outline=5.5))
    PV=(588,254); cx=lambda x,y,R:np.array([(x+R[0]*math.cos(t),y+R[1]*math.sin(t)) for t in np.linspace(0,2*np.pi,61)[:-1]])
    def blade(tip,ring,fl):
        a=np.array(PV,float); b=np.array(tip,float); d=(b-a)/np.hypot(*(b-a)); n=np.array((-d[1],d[0]))*fl; L=np.hypot(*(b-a))
        r_=np.array(ring,float); e=(r_-a)/np.hypot(*(r_-a)); m=np.array((-e[1],e[0])); D=np.hypot(*(r_-a))-30
        p.shape(tube([tuple(a-e*10),tuple(a+e*D*.5+m*4),tuple(a+e*D)],[30,22,20]),n=(m[0],m[1],.4),outline=5.5,halo=4,**STL)
        o=cx(ring[0],ring[1],(37,33)); i=cx(ring[0],ring[1],(23,20)); p.shape([np.vstack([o,o[:1],i[::-1],i[-1:]])],n=(.5,1,.4),outline=0,halo=4,**STL); p.outline(o,5.5); p.outline(i,4.4)
        P=closed([(*(a-d*24+n*4),1),(*(a-d*6+n*21),0),(*(a+d*L*.4+n*25),0),(*(a+d*L*.8+n*13),0),(*b,1),(*(a+d*L*.5-n*5),0),(*(a-d*10-n*14),0)],3); p.shape(P,n=(d[0]*.3+n[0],d[1]*.3+n[1],.1),outline=6,halo=5,**STL)
        p.white(lens(np.array([a+d*L*.16+n*13,a+d*L*.5+n*15,a+d*L*.82+n*7]),7)); 
    blade((398,302),(694,236),1); blade((452,118),(668,352),-1)
    p.shape(ell(*PV,14,14),inks={'Y':.8,'O':.4},outline=5,halo=1,gap=4); p.ink([[(PV[0]-7,PV[1]+5),(PV[0]+7,PV[1]-5)]],4,(0,0))
    p.shape(tube("770,322 738,270 694,238",[42,42,34]),n=(.4,1,.4),**k); p.shape(tube("772,336 736,302 700,290",[40,38,32]),n=(.4,1,.4),**k); p.shape(tube("770,372 724,384 672,354",[46,44,34]),n=(.2,1,.4),**k)
    p.shape("800,346 780,312 756,310 742,334 744,362 768,384 794,374",n=(.2,1,.2),**dict(k,outline=0,halo=0)); p.ink(["750,288 764,296 768,308","748,316 758,322 756,332"],4,(.3,.3))
    p.shape(ell(696,240,10,10),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False); p.shape(ell(676,357,11,10),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
    p.shape("728,376! 756,344 796,322 822,326! 836,356! 798,364 764,394 750,418!",n=(1,.5,.3),outline=5.5,halo=1,**WH) if 0 else None
def bee(p,x,y,k,rot,flip,mood):
    T=lambda s:tf(s,x,y,k,rot,flip); B=p.blob
    for q in ("6,-30 -14,-74 10,-104 40,-92 40,-54 22,-28","20,-28 36,-70 74,-86 92,-62 72,-34 34,-20"): p.shape(T(q),inks={'W':.85,'B':(.08,.2)},n=(1,.4,.3),gap=6,t0=.44,cross=None,outline=5,halo=4); 
    p.ink([T("14,-34 8,-64 18,-88"),T("34,-32 56,-56 74,-64")],3.4,(.1,.5))
    p.shape(T("74,4! 104,14! 76,20!"),inks={'N':1,'B':.6},flat=1,outline=4,halo=2,lines=False)
    b=closed(T("-20,-32 16,-36 56,-26 82,4 66,32 26,42 -14,36 -34,4")); p.shape(b,inks={'Y':.95,'W':.3,'R':(.02,.25)},n=(.3,1,.4),gap=6,t0=.38,outline=5.5,halo=4)
    for q in ("6,-46! 24,-46! 30,0 22,52! 4,52! 12,0","42,-46! 56,-40! 66,2 54,48! 38,48! 50,0"):
        c=closed(T(q)); bb=p.bbox(c); m=p.mask(c,bb)*p.mask(b,bb); a_,b_,c_,d_=bb; p.K[b_:d_,a_:c_]*=1-m
        for i in INKS: p.C[i][b_:d_,a_:c_]=p.C[i][b_:d_,a_:c_]*(1-m)+{'N':1,'B':.85,'R':.3}.get(i,0)*m
    p.outline(b,5.5)
    p.ink([T("-50,-26 -62,-52 -78,-60"),T("-36,-34 -40,-60 -54,-74")],4.4,(0,.1)); [p.fillK(T(ell(a,c,6,6))) for a,c in ((-79,-61),(-55,-76))]
    p.shape(T("-20,-32 -48,-38 -74,-20 -80,8 -64,32 -34,36 -12,20 -8,-8"),inks={'Y':.9,'R':(.18,.3)},n=(.3,1,.4),gap=6,t0=.4,outline=5.5,halo=3)
    for a,r_ in ((-62,13),(-36,16)): p.shape(T(ell(a,-8,r_,r_*1.2)),inks={'W':1},lines=False,flat=0,outline=4.4,halo=1); p.fillK(T(ell(a+mood[0]*r_*.45,-8+mood[1]*r_*.55,5.4,6)))
    if mood[2]: p.ink([T("-82,-32 -68,-26 -54,-18"),T("-14,-34 -30,-28 -46,-18")],8,(.1,.1)); p.ink([T("-66,22 -52,14 -38,20")],5,(.1,.1))
    else: p.shape(T(ell(-50,20,8,9)),inks={'N':1,'R':.7},flat=1,lines=False,outline=3.6,halo=0)
def bees(p):
    bee(p,952,894,1.2,18,False,(-.2,-.9,True)); bee(p,86,886,.95,-12,True,(-.4,-.8,False)); bee(p,668,96,.95,10,False,(-.6,.8,False))
def bits(p):
    for i,(x,y,d,L) in enumerate(((800,900,150,80),(900,1160,70,84))): sprig(p,x,y,d,L,.35,500+i,1.05,.3,i%2)
    p.shape("820,1352 900,1330 1010,1334 1050,1356 960,1376 850,1374",inks={'N':.5,'Y':.2},flat=.9,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    for i,(x,y,d,L) in enumerate(((1000,1318,-104,96),(872,1352,82,130))): sprig(p,x,y,d,L,.3+.1*i,520+i,1.05,.2,i%2)

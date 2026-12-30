"""La Borraccina: la pecora che si mangia il presepe."""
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
SK=dict(inks={'P':(.52,.36),'R':(.03,.22)},gap=7,t0=.46,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.36),'Y':(.02,.16)},gap=7.5,t0=.42,t1=1.16,duty=.62,cross=.9)
WO=dict(inks={'Y':(.52,.1),'N':(.42,.35),'R':(.22,.2)},gap=6.5,t0=.26,t1=1.0,duty=.68,cross=.62)
DK=dict(inks={'N':(.86,.12),'B':(.50,.3),'R':.18},gap=6,t0=.18,t1=.92,duty=.72,cross=.5)
RED=dict(inks={'R':(.90,.14),'Y':.35,'B':(0,.15)},gap=7.5,t0=.34,t1=1.05,duty=.66,cross=.66)
STR=dict(inks={'Y':(.80,.1),'N':(.10,.35),'R':(.06,.2)},gap=6,t0=.32,t1=1.05,duty=.66,cross=.75)
def draw(S):
    p=Press(1080,1440,S,seed=37)
    carta_cielo(p); cometa(p); sughero(p)
    for a in ((60,800,250,230,1),(600,800,260,190,2),(960,830,260,210,3)): moss(p,*a)
    p.shape("-30,1000! 1110,1000! 1110,1470! -30,1470!",inks={'G':.95,'B':.7,'N':.6},flat=1.0,gap=6,n=(0,1,0),t0=.05,cross=.3,outline=0,halo=0)
    capanna(p)
    for a in ((-10,1010,220,210,4),(400,990,230,180,5),(1010,1040,240,220,7),(700,1010,240,150,6)): moss(p,*a)
    pastore(p)
    for a in ((160,1280,280,160,8),): moss(p,*a)
    pelata(p); sheep(p); hand(p)
    for a in ((1040,1370,230,170,10),(60,1420,250,150,11),(820,1450,200,110,12),(330,1470,220,120,13)): moss(p,*a)
    for a in ((400,1366,120,66,31),(830,1360,130,68,32),(612,1398,150,84,33)): cushion(p,*a,17)
    steli(p)
    return p
def stella(x,y,r,k=.42,n=5,ro=-90):
    return closed([(x+(r if i%2==0 else r*k)*math.cos(math.radians(ro+i*180/n)),y+(r if i%2==0 else r*k)*math.sin(math.radians(ro+i*180/n)),1) for i in range(2*n)],3)
def carta_cielo(p):
    """la carta del cielo stellato, con le pieghe"""
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; v=np.clip(np.hypot(xx-320,yy-560)/950,0,1)
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); cr=0
    for x0 in (190,560,930): d=(xx-x0-6*np.sin(yy/90)); cr=cr+np.exp(-(d/26)**2)*np.where(d>0,.22,-.14)
    for y0 in (330,): d=(yy-y0-5*np.sin(xx/110)); cr=cr+np.exp(-(d/26)**2)*np.where(d>0,.22,-.14)
    p.shape(full,inks={'B':np.clip(.72+.28*v+cr*.8,0,1),'R':.12*v,'G':.10,'Y':.30*np.clip(1-v*2.6,0,1)},flat=0,tone=[(np.clip(.24+.55*v+cr,0,1),1)],gap=9,cross=None,outline=0,halo=0,t0=.16,duty=.62,n=(0,1,0),wob=.4)
    r=rng(6)
    for j in range(9):
        for i in range(-1,9):
            x=70+i*140+(j%2)*70+r.uniform(-8,8); y=50+j*92+r.uniform(-8,8)
            if y>800 or math.hypot(x-560,y-170)<120: continue
            p.shape(stella(x,y,15+3*((i+j)%2),.42,5,-90+r.uniform(-18,18)),inks={'Y':.92,'O':.12},lines=False,outline=0 if p.simple else 2.2,halo=2)
def cometa(p):
    cx,cy=470,150; T=[((1110,-40),74),((1110,40),60),((1110,110),44)]
    P=closed(f"{cx+10},{cy-48}! 640,60 860,0 1110,-60! 1110,-10! 940,34 1110,30! 1110,76! 900,96 1110,120! 1110,160! 820,150 640,176 {cx+20},{cy+46}!"); p.shape(P,n=(.2,1,.2),outline=5.5,halo=6,inks={'Y':(.86,.05),'O':(.05,.2),'R':(.05,.3),'W':.2},gap=7,t0=.62,t1=1.4,cross=None)
    p.ink([f"{cx+60},{cy-34} 700,68 960,2",f"{cx+66},{cy-6} 740,96 940,56",f"{cx+60},{cy+22} 740,130 900,112"],4.4,(.3,.4)); paint(p,[f"{cx+70},{cy-20} 720,82 960,30"],15,{'W':.9,'Y':.3},P,.8)
    p.shape(stella(cx,cy,98,.50,8,-90+8),inks={'Y':(.92,.05),'R':(.10,.25)},n=(1,1,.3),gap=7,t0=.4,cross=None,outline=6.5,halo=7); p.shape(stella(cx,cy,62,.5,8,-90+30),inks={'W':.95,'Y':.35},lines=False,outline=4,halo=0); p.shape(ell(cx,cy,24,24),inks={'W':1},lines=False,outline=0,halo=0)
def sughero(p):
    """le montagne di sughero col gesso in cima"""
    k=dict(inks={'N':(.55,.3),'Y':.42,'R':.20},gap=7,t0=.26,t1=1.0,duty=.7,cross=.55,outline=5.5,halo=5)
    P=closed("560,900! 590,700 640,640! 660,560 720,520! 760,440 830,400! 880,420 900,480! 950,470 1010,420! 1070,440 1110,500! 1110,960!"); p.shape(P,n=(.6,1,.25),**k)
    p.shape("716,524! 760,440 830,400! 880,420 902,482! 880,476 868,500! 850,476 830,508! 806,484 790,520! 764,500 744,540!",n=(.3,1,.3),**dict(SH,outline=4.5,halo=0))
    r=rng(9); h=[]
    for i in range(44):
        x,y=r.uniform(600,1080),r.uniform(540,860); l=r.uniform(16,46); h.append([(x,y),(x+r.uniform(4,12),y+l*.5),(x-r.uniform(0,8),y+l)])
    p.ink(h,4,(.2,.5),clip=P)
    Q=closed("-30,900! -30,560! 20,540 60,470! 110,480 130,540! 170,560 190,640! 230,700 240,900!"); p.shape(Q,n=(.6,1,.25),**k); p.shape("-30,562! 20,540 60,470! 110,480 132,544! 110,534 96,566! 70,540 50,580! 20,560 -30,600!",n=(.3,1,.3),**dict(SH,outline=4.5,halo=0))
def scratch(p,paths,w,inks,clip,taper=(.1,.6)):
    if p.simple: paths=paths[::3]; w*=1.9
    it=[]
    for q in paths:
        q=opened(q,6); u=np.linspace(0,1,len(q)); it.append((q,np.maximum(w*np.clip(u/max(taper[0],.01),0,1)**.7*np.clip((1-u)/taper[1],0,1)**.7,.6)))
    m,bb=p._ribbon(it,clip,0); a,b,c,d=bb
    for i in INKS: p.C[i][b:d,a:c]=p.C[i][b:d,a:c]*(1-m)+inks.get(i,0)*m
def tuft(x,y,dx,dy,L,r):
    """ciuffetto di muschio: tre fogline a ventaglio"""
    a=math.atan2(dy,dx); o=[]
    for d in (-.62,0,.62):
        b=a+d+r.uniform(-.15,.15); l=L*(1 if d==0 else .8)*r.uniform(.85,1.15); o.append([(x,y),(x+math.cos(b)*l*.55+math.cos(a)*l*.1,y+math.sin(b)*l*.55+math.sin(a)*l*.1),(x+math.cos(b)*l,y+math.sin(b)*l)])
    return o
def velvet(p,P,cx,cy,rx,ry,sd,L=21,den=1.0,seg=None):
    """il pelo del muschio: ciuffi chiari in luce, scuri in ombra, tutti in fuori dal cuore del cuscino"""
    if P.min(0)[1]>1430: return
    r=rng(sd+50); lt,md,dk=[],[],[]; n=int(rx*ry*3.14/330*den); x0,y0=P.min(0); x1,y1=P.max(0)
    M=gblur(p.lowmask([P]),3)
    for i in range(n):
        x,y=r.uniform(x0,x1),r.uniform(y0,min(y1,1450)); 
        if not (0<=x<1080 and 0<=y<1440) or M[int(y/LR),int(x/LR)]<.9: continue
        dx,dy=(x-cx)/rx,(y-cy)/ry-.75; t=.5+.36*(x-cx)/rx+.55*(y-cy)/ry+r.uniform(-.24,.24)
        (lt if t<.36 else md if t<.62 else dk).extend(tuft(x,y,dx,dy,L*r.uniform(.8,1.2),r))
    if dk: p.ink(dk,3.4,(.1,.5),clip=P)
    if md: scratch(p,md,3.6,{'G':.86,'Y':.55},P)
    if lt: scratch(p,lt,4,{'G':.36,'Y':.82},P); r.shuffle(lt); p.ink(lt[::5],2.6,(.1,.6),clip=P)
MO=dict(inks={'G':(.60,.32),'Y':(.68,.0),'B':(.0,.30)},gap=7,t0=.52,t1=1.3,duty=.62,cross=.85)
def cushion(p,cx,cy,rx,ry,sd,L,ol=4.6,seg=1):
    r=rng(sd); a=np.linspace(0,2*np.pi,15)[:-1]; k=r.uniform(.93,1.07,14)
    Q=closed([(cx+rx*k[i]*math.copysign(abs(math.cos(t))**.85,math.cos(t)),cy+ry*k[i]*math.copysign(abs(math.sin(t))**.85,math.sin(t))) for i,t in enumerate(a)],3)
    P=furry(Q,11 if not p.simple else 17,9 if not p.simple else 11,-.2,sd); low=p.blob([ell(cx+rx*.2,cy+ry*.75,rx*.9,ry*.42)],min(26,ry*.3))
    p.shape(P,n=(.2,1,.2),outline=ol,halo=4,tone=[(low,.15),(p.blob([ell(cx-rx*.3,cy-ry*.45,rx*.55,ry*.4)],min(24,ry*.3)),-.16)],**MO); velvet(p,P,cx,cy,rx,ry,sd,L)
def moss(p,cx,cy,rx,ry,sd,L=19):
    """un cuscino grande con addosso i cuscinetti: la borraccina e' fatta cosi'"""
    cushion(p,cx,cy,rx,ry,sd,L); r=rng(sd+900); B=[]
    for t in r.permutation(6):
        x=cx+rx*(-.62+.25*t)+r.uniform(-12,12); y=cy-ry*(.42-.5*abs(t/5-.5))+r.uniform(0,ry*.62); B.append((y,x,r.uniform(.24,.36)*rx,r.uniform(.24,.33)*ry+14))
    for i,(y,x,a,b) in enumerate(sorted(B)): cushion(p,x,y,a,b,sd*10+i,L*.85,3.6)
def capanna(p):
    """capanna di legno e paglia, col bue e l'asino che non credono ai loro occhi"""
    B=p.blob; T=lambda s:tf(s,366,790,1.16)
    # interno col lume
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; g=np.clip(1-np.hypot(xx-366,yy-715)/190,0,1)
    p.shape(T("-134,20! -134,-150! 0,-226! 134,-150! 134,20!"),inks={'Y':.55+.4*g,'R':.55-.45*g,'N':.75*(1-g)},flat=.2,tone=[(1-g,.75)],gap=6.5,n=(1,0,0),t0=.25,cross=None,outline=5.5,halo=5)
    # bue
    ox=dict(inks={'W':(.9,-.4),'N':(.06,.4),'Y':.1},gap=6,t0=.4,cross=.85,outline=4.8,halo=3)
    p.shape(T("-134,20! -130,-60 -100,-86 -60,-80 -30,-40 -20,20!"),n=(.1,1,.3),**ox)
    for f in (-1,1): p.strand([T([(-72+f*26,-104),(-72+f*46,-116),(-72+f*46,-142)])],9,3,(0,.6),inks={'Y':.4,'W':.4}); p.shape(T([(-72+f*28,-94,1),(-72+f*56,-98),(-72+f*62,-84),(-72+f*30,-80,1)]),n=(.2,1,.4),**ox)
    p.shape(T("-72,-118 -44,-112 -38,-84 -46,-46 -50,-26 -72,-18 -94,-26 -98,-46 -106,-84 -100,-112"),n=(.1,1,.3),**ox); p.shape(T(ell(-72,-32,30,19)),inks={'P':.6,'R':.12},n=(.1,1,.4),gap=5,t0=.4,cross=None,outline=4.4,halo=0)
    for x in (-82,-62): p.fillK(T(ell(x,-35,3.6,5)))
    p.fillK(T(ell(-71,-20,7,4)))
    # asino
    dn=dict(inks={'N':(.46,.35),'B':(.18,.3)},gap=6,t0=.3,cross=.65,outline=4.8,halo=3)
    p.shape(T("134,20! 132,-50 104,-84 64,-78 34,-40 24,20!"),n=(.1,1,.3),**dn)
    for f,q in ((-1,"56,-100 44,-130 48,-168! 66,-150 74,-112"),(1,"82,-108 88,-140 110,-164! 116,-136 100,-100")): p.shape(T(q),n=(1,.3,.3),**dn)
    p.shape(T("76,-122 104,-112 110,-84 102,-50 100,-30 78,-20 56,-28 50,-50 44,-84 52,-112"),n=(.1,1,.3),**dn); p.shape(T(ell(78,-36,29,20)),inks={'W':.8,'N':.15},n=(.1,1,.4),gap=5,t0=.4,cross=None,outline=4.4,halo=0)
    for x in (68,88): p.fillK(T(ell(x,-40,3.6,5)))
    p.fillK(T(ell(80,-24,8,5)))
    for cx in (-72,78):
        for f in (-1,1): p.shape(T(ell(cx+f*15,-82,13,16)),inks={'W':1},flat=0,lines=False,outline=4,halo=0); p.fillK(T(ell(cx+f*15+4,-75,5,6)))
    # mangiatoia col fagottino
    p.shape(T(ell(4,-4,30,18)),inks={'W':1,'N':(0,.3)},n=(.3,1,.4),gap=5,t0=.4,cross=None,outline=4.6,halo=3); p.shape(T(ell(-14,-14,14,14)),n=(.1,1,.4),**dict(SK,gap=5,outline=4,halo=1)); p.ink([T("-20,-14 -17,-11 -14,-14"),T("-11,-13 -8,-10 -5,-13")],3,(.2,.2))
    for q in ("-52,-2 -40,-14 -28,-2","20,0 34,-14 48,-2","-40,4 -20,-4 0,6","0,4 20,-4 40,6"): p.strand([T(q)],6,2.4,(.1,.3),inks={'Y':.85})
    p.shape(T("-52,2! 52,2! 40,34! -40,34!"),n=(0,1,.2),outline=5,halo=2,**WO)
    # pali e tetto di paglia
    for x in (-134,134): p.shape(T(tube([(x,40),(x+2,-60),(x,-160)],[26,24,26])),n=(1,.1,.4),outline=5.5,halo=4,**WO); p.ink([T([(x-4,20),(x-3,-40),(x-5,-110)])],3,(.2,.3))
    p.shape(T(tube([(-150,-146),(0,-150),(150,-146)],[24,22,24])),n=(0,1,.4),outline=5.5,halo=3,**WO)
    R=closed(T("0,-262! 60,-236 130,-190 196,-136! 180,-118! 172,-128 158,-104! 146,-128 130,-116! 80,-160 0,-206! -80,-160 -130,-116! -146,-128 -158,-104! -172,-128 -180,-118! -196,-136! -130,-190 -60,-236"),3); p.shape(R,n=(1,.5,.3),outline=6,halo=5,**STR)
    p.ink(comb([T("0,-258 -100,-200 -190,-134"),T("0,-236 -90,-180 -164,-116")],10,2)+comb([T("0,-258 100,-200 190,-134"),T("0,-236 90,-180 164,-116")],10,3),3.2,(.1,.4),clip=R)
def pastore(p):
    """il pastore della meraviglia: braccia al cielo"""
    B=p.blob; T=lambda s:tf(s,176,1106,1.06,4); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r); k=dict(SK,gap=6,outline=4.8,halo=3)
    BR=dict(inks={'N':(.58,.3),'R':.36,'Y':.4},gap=6.5,t0=.26,cross=.6); BL=dict(inks={'B':(.70,.22),'G':.1},gap=6.5,t0=.3,cross=.62)
    # braccia
    for q,h,ro in (("-44,-60 -100,-70 -124,-128",(-126,-134),-16),("48,-58 104,-66 134,-120",(136,-126),18)):
        p.shape(T(tube(q,[46,44,40])),n=(.3,1,.4),outline=5.5,halo=5,**BL)
        H=lambda s:T(tf(s,h[0],h[1],.82,ro))
        for q2,w in (("-14,-34 -34,-60 -46,-78",(22,21,16)),("-5,-42 -10,-72 -12,-94",(22,21,16)),("8,-42 14,-72 20,-92",(22,21,16)),("18,-34 34,-58 46,-72",(21,20,15)),("16,-10 38,-20 54,-34" if h[0]<0 else "-16,-10 -38,-20 -54,-34",(24,22,17))): p.shape(H(tube(q2,w)),n=(.1,1,.4),**k)
        p.shape(H("-14,10 -22,-20 -20,-46 0,-52 22,-46 24,-20 14,10"),n=(.1,1,.4),**dict(k,outline=0,halo=0)); p.ink([H("-14,8 -23,-18 -22,-34"),H("14,8 24,-18 24,-32")],4.6,(.05,.2))
        d=1 if h[0]<0 else -1; p.shape(T(tube([(h[0]-20,h[1]+16),(h[0],h[1]+22),(h[0]+20,h[1]+16)],[18,18,18])),n=(1,.2,.4),outline=4.4,halo=2,**dict(SH,gap=6))
    # corpo: camicia blu, gilet di pecora
    p.shape(T("-60,-70 -72,0 -78,150! 80,150! 74,0 62,-70 0,-86"),n=(.1,1,.2),outline=5.5,halo=4,**BL)
    for q in ("-62,-74! -24,-84 -16,-20 -22,60 -24,150! -86,150! -80,40 -72,-20","66,-74! 28,-84 20,-20 26,60 28,150! 88,150! 82,40 76,-20"): p.shape(furry(T([(x,y) for x,y,_ in parse(q)]) if 0 else closed(T(q),2),16,9,.3,3),n=(.3,1,.3),outline=5,halo=3,inks={'W':.75,'Y':(.35,.1),'N':(.05,.35)},gap=6.5,t0=.36,cross=.8)
    p.shape(T(tube("-74,82 0,92 78,80",[26,28,26])),n=(1,.1,.4),outline=5,halo=2,**RED)
    # testa
    H=lambda s:T(tf(s,2,-140,1.0,6))
    for s in (-1,1): p.shape(H(ell(s*64,6,15,22)),n=(.1,1,.4),**k)
    F=closed(H("0,-74 40,-66 62,-34 64,6 58,44 34,72 0,80 -34,72 -58,44 -64,6 -62,-34 -40,-66")); p.shape(F,n=(.1,1,.3),outline=5.5,halo=5,tint={'R':p.blob([H(ell(-40,22,16,12)),H(ell(42,22,16,12))],7)*.5},**SK)
    BE=closed(H("-64,4! -48,24 -30,20 0,14 30,20 48,24 64,4! 74,40 60,80! 46,78 34,102! 18,92 2,116! -16,92 -34,102! -46,78 -62,80! -74,40")); p.shape(BE,n=(1,.4,.4),outline=5,halo=3,inks={'N':(.62,.3),'R':.34,'Y':.3},gap=6,t0=.24,cross=.55)
    p.shape(H(ell(2,50,21,25)),inks={'N':1,'R':.8},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=5,halo=0); p.shape(H("-12,64 2,54 16,64 8,73 -4,73"),inks={'R':.8,'P':.5},lines=False,outline=2.6,halo=0)
    for s in (-1,1): p.shape(H(ell(s*24,-20,20,25)),inks={'W':1},flat=0,lines=False,outline=4.8,halo=1); p.fillK(H(ell(s*24+10,-20,7,8))); p.ink([H([(s*10,-52),(s*26,-60),(s*44,-50)])],6,(.2,.4))
    p.shape(H("0,-12 10,4 22,14 14,30 0,34 -14,30 -22,14 -10,4"),inks={'P':(.5,.3),'R':(.34,.4)},n=(.1,1,.5),gap=5.5,t0=.42,cross=.85,outline=4.6,halo=1); p.white(H(ell(-7,14,4,5)))
    # cappellaccio di feltro che salta
    C=lambda s:T(tf(s,-6,-240,1.0,-14)); FE=dict(inks={'G':(.52,.2),'Y':.45,'N':(.25,.3)},gap=6.5,t0=.26,cross=.6)
    p.shape(C("-46,6 -50,-34 -34,-66 -8,-60! 16,-72 42,-60 48,-30 46,6"),n=(.3,1,.4),outline=5.5,halo=5,**FE); p.shape(C("-48,-14! 0,-4 47,-16! 48,2! 0,12 -48,4!"),n=(1,.1,.3),outline=4.4,halo=0,**RED)
    p.shape(C(tube("-92,-4 -50,12 0,16 50,10 92,-12",[14,22,24,22,14])),n=(.1,1,.4),outline=5.5,halo=4,**FE); p.shape(C(lens([(36,-8),(66,-60),(62,-108)],20)),n=(1,.3,.4),outline=4.4,halo=3,**dict(SH,gap=5)); p.ink([C("38,-10 64,-58 62,-100")],3,(.1,.2))
def pelata(p):
    """il buco nel muschio: morsi all'ingiro, sotto si vede la carta da pacchi"""
    r=rng(12); out=[]; C=(620,1232); n=19; a=np.sort(np.linspace(0,2*np.pi,n+1)[:-1]+r.uniform(-.07,.07,n)); V=[np.array((C[0]+250*r.uniform(.94,1.05)*math.cos(t),C[1]+92*r.uniform(.92,1.08)*math.sin(t))) for t in a]
    for i in range(n):
        A,D=V[i],V[(i+1)%n]; M=(A+D)/2; o=(M-C)/np.hypot(*(M-C)); L=np.hypot(*(D-A)); out+=[(*A,1),tuple(A*.75+D*.25+o*L*.24),tuple(M+o*L*.32),tuple(A*.25+D*.75+o*L*.24)]
    O=closed(out,3); p.shape(O,inks={'G':.95,'B':.7,'N':.6},flat=1.0,gap=5,n=(1,.1,0),t0=.05,cross=.3,outline=5.5,halo=3)
    I=(O-C)*[.93,.84]+C+[0,14]; p.shape(I,inks={'Y':(.58,.1),'N':(.26,.2),'R':(.20,.1)},n=(.1,1,0),flat=.24,gap=8,t0=.3,cross=None,outline=4,halo=0,tone=[(p.blob("400,1150 860,1150 860,1210 400,1210",18),.35)])
    p.ink(["440,1236 520,1222 560,1244 640,1232","660,1282 720,1262 790,1276","480,1286 540,1272 590,1290","700,1216 750,1230 810,1220"],3.6,(.2,.5)); fr=[]
    for i in range(0,len(O),5):
        q=O[i]; o=(q-C)/np.hypot(*(q-C)); 
        if q[1]<C[1]+30: fr.append([(q[0]+o[0]*6,q[1]+o[1]*6),(q[0]-o[0]*4+r.uniform(-3,3),q[1]+12),(q[0]-o[0]*8+r.uniform(-5,5),q[1]+r.uniform(18,34))])
    p.strand(fr[::2] if p.simple else fr,5,1.6,(.05,.6),inks={'G':.55,'Y':.85})
    for x,y,s in ((520,1262,1),(570,1222,.7),(660,1258,.9),(730,1248,.7),(610,1296,.6)): p.shape(furry(ell(x,y,15*s,10*s),9,7,0,int(x)),outline=3.4,halo=2,n=(.2,1,.3),**dict(MO,gap=5,cross=None))
FC=dict(inks={'Y':(.42,.14),'P':(.34,.2),'N':(.05,.34)},gap=6.5,t0=.40,t1=1.12,duty=.62,cross=.85)
def sheep(p):
    """la pecora, colta sul fatto"""
    B=p.blob; WL=dict(inks={'W':(1,-.4),'N':(0,.36),'Y':(.05,.18)},gap=7.5,t0=.42,t1=1.15,duty=.62,cross=.88)
    p.shape("470,1250 560,1232 760,1230 850,1246 760,1268 560,1272",inks={'N':.8,'R':.3,'B':.3},flat=.9,gap=6,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    # zampette lontane, coda
    for c in ("640,1080 624,1130 640,1176","860,1070 880,1120 868,1166"):
        p.shape(tube(c,[40,34,32]),n=(1,.2,.4),outline=5,halo=4,**FC); e=resamp(c,20)[-1]; p.shape(tf("-20,-10! 20,-10! 24,16! 3,16! 0,6 -3,16! -24,16!",e[0],e[1]+6,.92),inks={'Y':.45,'N':.6},n=(.1,1,.3),gap=5,t0=.25,cross=None,outline=4.4,halo=2)
    p.shape(lobed("930,960 976,940 1000,980 990,1030 950,1040 924,1010",8,3,.8,.25),n=(.3,1,.4),outline=5.5,halo=5,**WL)
    BD=closed(lobed("560,960 590,890 660,850 760,836 860,856 930,920 944,1000 910,1070 820,1104 710,1110 620,1086 566,1030",17,5,.75,.25),3); p.shape(BD,n=(.2,1,.2),outline=6.5,halo=7,**WL)
    q=[]; r=rng(3)
    for x,y in ((650,910),(724,890),(800,904),(876,930),(690,970),(770,966),(850,996),(910,1000),(730,1040),(810,1056),(650,1030)):
        f=r.choice([-1,1]); s=r.uniform(17,23); a0=r.uniform(0,6); q.append(np.array([(x+f*s*(1-t/8.5)*math.cos(t+a0),y+s*(1-t/8.5)*math.sin(t+a0)) for t in np.linspace(0,6.4,40)]))
    p.ink(q,4,(.2,.5))
    for c in ("600,1090 578,1136 590,1190","800,1096 812,1150 798,1200"):
        p.shape(tube(c,[46,38,34]),n=(1,.2,.4),outline=5.5,halo=5,**FC); e=resamp(c,20)[-1]; p.shape(tf("-20,-10! 20,-10! 24,16! 3,16! 0,6 -3,16! -24,16!",e[0],e[1]+6),inks={'Y':.45,'N':.6},n=(.1,1,.3),gap=5,t0=.25,cross=None,outline=4.6,halo=2)
    # nastro rosso e campanaccio, dietro la guancia
    p.shape(tube("590,860 660,930 680,1004 668,1064",[30,32,32,26]),n=(1,.2,.4),outline=5.5,halo=3,**RED); p.shape("650,1060! 688,1060! 708,1124! 634,1126!",inks={'Y':(.85,.1),'O':(.2,.4)},n=(1,.2,.4),gap=5,t0=.32,cross=None,outline=5,halo=3); p.fillK(ell(672,1131,9,9)); p.white(lens("658,1070 652,1090 648,1110",6))
    # testa: muso lungo, montanaro
    T=lambda s:tf(s,520,925,1.14,-6); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    for f,c in ((1,"66,-44 112,-34 146,10"),(-1,"-66,-44 -112,-34 -142,14")): p.shape(T(tube(c,[34,50,20])),n=(.4,1,.4),outline=5.5,halo=5,**FC); p.shape(T(tube([tuple(v) for v in resamp(c,12)[3:10]],[12,22,9])),inks={'R':(.30,.2),'P':(.55,.2)},n=(.4,1,.3),gap=5,t0=.4,cross=None,outline=0,halo=0)
    F=closed(T("0,-104 44,-96 68,-60 70,-14 62,24 78,54 80,86 58,112 20,122 -20,122 -58,112 -80,86 -78,54 -62,24 -70,-14 -68,-60 -44,-96")); p.shape(F,n=(.1,1,.3),outline=6,halo=6,tint={'R':b(ell(-52,34,20,14),8)*.42+b(ell(52,34,20,14),8)*.42},**FC)
    p.ink([T("-22,-20 -26,10 -34,34"),T("22,-20 27,10 35,34")],4,(.2,.5))
    # il boccone: un ciuffo di borraccina che non ci sta
    q="-46,70 -20,60 20,60 48,70 70,100 76,140 62,176 40,186 34,220 8,206 -10,240 -30,206 -56,196 -66,160 -78,120 -66,88"; G=closed(T(q)); P=furry(G,12,13,-.2,4); p.shape(P,n=(.2,1,.2),outline=6,halo=9,**dict(MO,inks={'G':(.44,.40),'Y':(.86,.0),'B':(0,.2)},t0=.62)); X,Y=T([(0,130)])[0][:2]; velvet(p,P,X,Y,90,100,5,19,1.9)
    p.strand([T(z) for z in ("-30,206 -40,236 -30,262","8,206 14,240 4,270","34,214 46,238 42,256")],4.4,1.8,(0,.6),inks={'N':.6,'Y':.4})
    M=closed(T("-52,72 -30,56 0,50 30,56 52,72 66,60 56,36 30,22 0,18 -30,22 -56,36 -66,60")); None
    p.ink([T("-70,64 -52,74 -30,57 0,50 30,57 52,74 70,64")],6.5,(.12,.12)); p.shape(T("-34,14! 0,8 34,14! 24,34 8,42 0,46 -8,42 -24,34"),n=(.1,1,.4),inks={'P':(.5,.2),'R':(.30,.3)},gap=5,t0=.42,cross=None,outline=4.4,halo=0)
    for f in (-1,1): p.ink([T([(f*8,31),(f*17,20),(f*25,21)])],7,(.1,.4))
    # occhi sporgenti ai lati, palpebra a mezz'asta, pupilla per traverso
    for cx,cy,rx,ry in ((-44,-36,31,33),(42,-36,33,36)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'Y':(.62,0),'W':.6},flat=0,lines=False,outline=5.4,halo=1); z=T(tube([(cx-24,cy+4),(cx-4,cy+2)],[15,15])); p.fillK(z); p.white(T(ell(cx-20,cy-2,4,3.4)))
    for f,q in ((-1,"-78,-36! -72,-62 -44,-74 -18,-62 -11,-40! -30,-52 -56,-50"),(1,"7,-44! 14,-66 42,-77 70,-64 78,-34! 60,-52 30,-56")): p.shape(T(q),n=(.1,1,.4),outline=5,halo=0,**FC)
    p.ink([T("-62,-92 -40,-100 -22,-88"),T("22,-92 42,-104 66,-92")],6,(.2,.4))
    # frangetta di lana, spartita
    p.shape(lobed("490,800 504,786 530,782 556,792 562,816 540,838 512,842 492,828" if 0 else " ".join(f"{x:.1f},{y:.1f}" for x,y in closed(T("-44,-100 -34,-124 0,-134 36,-124 44,-100 26,-78 0,-66 -26,-78"),30)),6,2,.7,.3),n=(.3,1,.4),outline=5.5,halo=4,**WL)
def hand(p):
    """la manona: pollice e indice, col mignolo per aria"""
    k=dict(SK,gap=8,outline=6,halo=5,n=(.4,1,.35)); B=p.blob
    # ciuffo di lana pizzicato
    p.shape(lobed("720,860 736,810 770,786 806,806 822,856",7,8,.6,.2),n=(.2,1,.3),outline=5.5,halo=3,**SH)
    # maglione di Natale
    c="1130,330 1040,436 980,520"; w=[250,236,222]; P=tube(c,w,(1,.15)); p.shape(P,n=(1,-.8,.2),outline=6.5,halo=6,**RED)
    q=resamp(c,70); t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]; m=np.c_[-t[:,1],t[:,0]]
    for i,h in ((14,1),(34,-1)): z=[tuple(q[i]+m[i]*u+t[i]*(13 if j%2 else -13)) for j,u in enumerate(np.linspace(-130,130,13))]; paint(p,[[(x,y,1) for x,y in z]],11,{'W':1},P)
    i=24; [paint(p,[[tuple(q[i]+m[i]*u-t[i]*12),tuple(q[i]+m[i]*u+t[i]*12)],[tuple(q[i]+m[i]*(u-12)),tuple(q[i]+m[i]*(u+12))]],8,{'W':1},P) for u in (-88,-44,0,44,88)]; p.outline(P,6.5)
    # mignolo, anulare, medio aperti a ventaglio
    for q_,w_ in (("1010,640 1040,730 1050,800",(66,62,50)),("960,660 962,770 948,846",(72,70,56)),("900,660 884,760 852,826",(74,72,58))):
        p.shape(tube(q_,w_),**k); e=resamp(q_,30); d=e[-1]-e[-4]; a=math.degrees(math.atan2(d[1],d[0])); p.shape(ell(*(e[-1]+d*.5),19,15,a),inks={'P':.25,'W':.6},outline=3.4,halo=0,lines=False); o=e[15]; nrm=np.array((-d[1],d[0]))/np.hypot(*d); p.ink([[tuple(o-nrm*16),tuple(o+d*.6),tuple(o+nrm*16)]],4,(.3,.3))
    # indice e pollice
    p.shape(tube("860,640 800,700 786,800",[78,72,54]),**k); p.shape(ell(787,806,17,18),inks={'P':.25,'W':.6},outline=3.4,halo=0,lines=False); p.ink(["770,712 786,726 806,722","778,728 790,736"],4,(.3,.3))
    p.shape("836,560 900,500 980,500 1060,560 1066,640 1030,690 980,712 920,716 860,700 822,640",**dict(k,n=(.4,1,.2),outline=0,halo=0))
    p.ink(["850,536 822,590 806,650","1070,560 1076,620 1056,664"],6,(.2,.3)); p.ink(["1012,690 1022,672 1016,654","952,714 962,690 954,672","892,712 902,690 896,670"],4.6,(.1,.5))
    p.shape(tube("880,560 780,610 712,700 736,790",[92,80,70,52]),**k); p.shape("850,520 900,510 940,560 920,620 870,630 830,590",**dict(k,n=(.4,1,.2),outline=0,halo=0)); p.ink(["904,526 850,540 800,574"],6,(.3,.2)); p.ink(["906,600 868,624 836,632"],5,(.2,.5))
    p.shape(ell(741,796,18,17,60),inks={'P':.25,'W':.6},outline=3.4,halo=0,lines=False); p.ink(["716,680 734,676 748,686","712,694 730,692"],4,(.3,.3))
    # polsino
    c="880,454 960,524 1064,560"; P=tube(c,[62,64,62]); p.shape(P,n=(1,.6,.35),outline=6,halo=4,**SH); p.ink([[tuple(v+d*u) for u in (-1,1)] for v in resamp(c,17)[1:-1] for d in [np.array((9.,-22.))]],4,(.1,.3))
def steli(p):
    """gli steli col cappuccio: il muschio visto da vicino"""
    r=rng(21)
    for x,y,h,l in ((60,1470,290,20),(110,1470,360,34),(30,1470,170,-14),(170,1450,210,30),(1000,1440,300,-40),(1046,1440,220,-10),(950,1450,180,-36),(1070,1440,360,-50),(240,1450,150,24)):
        c=[(x,y),(x+l*.2,y-h*.55),(x+l*1.1,y-h*.95),(x+l*1.7,y-h)]; p.strand([c],7,3,(0,.02),inks={'R':.55,'Y':.75,'N':.1}); e=np.array(c[-1]); f=1 if l>0 else -1
        p.shape(tf("0,-10 16,-15 36,-10 46,0! 36,10 16,13 0,8 -8,0",e[0],e[1],1.05,(52 if f>0 else 128)),inks={'Y':(.72,.1),'R':(.42,.3),'N':(.05,.25)},n=(.3,1,.4),gap=5,t0=.3,cross=None,outline=4.8,halo=4)

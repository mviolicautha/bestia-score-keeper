"""I Pisciacani: il dente di leone e chi gli ha dato il nome."""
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
YE=lambda s:{'Y':(.76+.16*s,.16),'W':(.80*(1-s),-.2),'R':(.13*s,.22),'N':(0,.10*s)}
WH=dict(inks={'W':(1,-.35),'N':(0,.36),'Y':(.02,.10)},gap=7.5,t0=.46,t1=1.2,duty=.6,cross=.95)
BR=dict(inks={'N':(.55,.35),'Y':.45,'R':(.36,.15)},gap=7,t0=.28,t1=1.05,duty=.66,cross=.65)
LE=dict(inks={'G':(.66,.30),'Y':(.55,-.15),'B':(.10,.35)},gap=7,t0=.34,t1=1.05,duty=.66,cross=.75)
STE=dict(inks={'G':(.34,.36),'Y':(.66,.05),'R':(.05,.18),'W':.1},gap=7,t0=.40,t1=1.05,duty=.62,cross=.75)
CX,CY=470,374
STEM="430,1420 418,1300 440,1150 500,980 540,820 520,660 500,560"
def draw(S):
    p=Press(1080,1440,S,seed=38)
    sky(p); meadow(p); puffball(p); seeds(p); rosette(p,0); stem(p); head(p); face(p); rosette(p,1); dog(p); rosette(p,2); 
    return p
def sky(p):
    """vento: le righe del cielo sono correnti che si arricciano"""
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    V=((230,470,95,-260),(640,60,120,150),(1000,560,90,-240),(130,790,80,200),(880,800,90,150),(330,-60,90,-160))
    def f(x,y):
        s=y+46*np.sin(x/210+.6)+22*np.sin(x/90+y/160)
        for a,b,r,k in V: s=s+k*np.exp(-((x-a)**2+(y-b)**2)/(2*r*r))
        return s
    F=f(xx,yy); band=.5+.5*np.sin(F/21); band=np.clip((band-.5)*2.6+.5,0,1); h=np.clip((yy-480)/520,0,1)
    p.shape(full,inks={'B':(.92-.42*band)*(1-.62*h),'G':(.36-.12*band)*(1-.2*h),'Y':.02+.30*h,'W':.10+.3*h},flat=0,tone=[((.72-.40*band)*(1-.55*h),1)],gap=8,cross=None,outline=0,halo=0,t0=.16,duty=.64,phi=lambda X,Y,Z:f(X,Y)/8.25,wob=.15)
def meadow(p):
    B=p.blob
    p.shape("-30,1010! 90,990 250,1000 420,980 640,992 820,972 960,984 1110,966! 1110,1240! -30,1240!",inks={'G':(.50,.3),'B':(.30,.25),'Y':.35},n=(.1,1,.05),gap=8,t0=.26,outline=4,flat=.45,cross=.8)
    p.shape("-30,1110! 160,1080 380,1096 600,1076 820,1090 1110,1066! 1110,1470! -30,1470!",inks={'G':(.46,.35),'Y':.72,'B':(.05,.2)},n=(-.08,1,.05),gap=9,t0=.28,outline=4,flat=.34,cross=.8,tone=[(B("540,1330 1080,1310 1080,1380 560,1390",24),.5),(B("240,1360 640,1340 640,1420 240,1420",30),.4)])
    r=rng(6)
    for x,y,k in ((62,1040,.95),(258,1016,.75),(330,1062,1.05),(668,1010,.7),(28,1150,1.2)):
        p.strand([[(x,y+4),(x+5*k,y+30*k),(x+2*k,y+56*k)]],6*k,2.2,(0,0),inks={'G':.6,'Y':.6})
        q=[]
        for i in range(26): a=i/26*2*np.pi; m=1 if i%2 else .74; q.append((x+34*k*m*math.cos(a),y+25*k*m*math.sin(a),1))
        p.shape(q,inks={'Y':.95,'W':.4},n=(0,1,.3),gap=6,t0=.42,cross=None,outline=3.6,halo=3); p.shape([(x+(20 if i%2 else 13)*k*math.cos(i*math.pi/8+.2),y+1+(13 if i%2 else 8)*k*math.sin(i*math.pi/8+.2),1) for i in range(16)],inks={'Y':.9,'W':.6},lines=False,outline=2.8,halo=0)
def petal(p,cx,cy,a,r0,R,w,s,r,o=3.4,bend=0.):
    s=s*(.6 if p.simple else 1)
    t=r.uniform(-3,3,4)*R/250; q=[(r0,-.30*w),(R*.62,-.50*w),(R-6,-.47*w,1),(R+4+t[0],-.33*w,1),(R-7,-.17*w,1),(R+7+t[1],0,1),(R-7,.17*w,1),(R+4+t[2],.33*w,1),(R-6,.47*w,1),(R*.62,.50*w),(r0,.30*w)]
    c,n=math.cos(a),math.sin(a); G=[]
    for u,v,*z in q: v=v+bend*(u/R)**2*R; G.append((cx+u*c-v*n,cy+u*n+v*c,*z))
    p.shape(G,inks=YE(s),n=(-n,c,.35),gap=5.5,t0=.56-.26*s,t1=1.15,duty=.6,cross=None,outline=o*(.38 if p.simple else 1),halo=2)
def head(p):
    r=rng(8)
    # brattee rovesciate sotto la testa
    for a,L in ((60,120),(84,140),(108,130),(134,110)): 
        t=math.radians(a); x,y=CX+30,CY+215; c,s=math.cos(t),math.sin(t); q=[(0,-20),(L*.5,-22),(L,0,1),(L*.5,18),(0,20)]
        p.shape([(x+u*c-v*s,y+u*s+v*c,*z) for u,v,*z in q],n=(-s,c,.3),outline=4.5,halo=3,**LE)
    p.shape(ell(CX,CY,215,215),inks={'Y':1,'R':.55,'N':.4},flat=.8,gap=6,outline=0,halo=0)
    for j,(R,N,w) in enumerate(((268,38,47),(226,33,44),(184,28,42),(142,22,40),(102,17,36),(62,11,30))):
        o=r.permutation(N) if j<2 else np.arange(N)
        dx,dy=j*4,j*5
        for i in o:
            a=(i+.5*(j%2)+r.uniform(-.18,.18))/N*2*np.pi; s=np.clip(.40+.42*(math.cos(a)*.52+math.sin(a)*.72)+.05*(j%2)+(.18 if j<5 else 0)*(1-j/5),0,1)
            petal(p,CX+dx,CY+dy,a,12,R*r.uniform(.94,1.05),w,s,r,3.6,r.uniform(-.09,.09))
def stem(p):
    P=tube(STEM,[74,70,64,60,58,56,58],(0,0)); p.shape(P,n=(.25,1,.5),outline=6.5,halo=5,**STE)
    c=resamp(STEM,80); m=np.gradient(c,axis=0); m/=np.hypot(*m.T)[:,None]; n=np.c_[m[:,1],-m[:,0]]
    p.ink([c[4:60]+n[4:60]*-8,c[10:70]+n[10:70]*12],3,(.2,.4))
def leaf(p,c,W,n=6,sty=LE,head=1.35,seed=0,dark=None):
    """foglia roncinata: lobi a dente di leone voltati all'indietro"""
    r=rng(seed); q=resamp(c,140); t=np.gradient(q,axis=0); t/=np.hypot(*t.T)[:,None]; m=np.c_[-t[:,1],t[:,0]]
    L=np.hypot(*np.diff(q,axis=0).T).sum(); at=lambda u,v,b=0:(q[int(np.clip(u,0,1)*139)]+m[int(np.clip(u,0,1)*139)]*v+t[int(np.clip(u,0,1)*139)]*b)
    def side(s):
        o=[(*at(0,s*W*.16),1)]; E=np.linspace(.12,.80,n+1)
        for i in range(n):
            a,b=E[i],E[i+1]; d=b-a; w=W*(.45+.55*math.sin(math.pi*min(1,(i+1.2)/(n+.3))))*r.uniform(.88,1.1)
            o+=[(*at(a+.10*d,s*W*.15),1),(*at(a+.10*d,s*w*.6,-L*d*.10),),(*at(a+.06*d,s*w,-L*d*.34),1),(*at(a+.55*d,s*w*.72),),(*at(a+.92*d,s*W*.26),)]
        o+=[(*at(.80,s*W*.17),1),(*at(.80,s*W*.45,-6),),(*at(.79,s*W*.72*head,-22),1),(*at(.88,s*W*.52*head),),(*at(.95,s*W*.24*head),)]
        return o
    A,C=side(1),side(-1); P=A+[(*q[-1],1)]+C[::-1]; O=closed(P,3); p.shape(O,n=(.5,1,.25),outline=6,halo=5,**sty)
    sd=C if (m.mean(0)@np.array((.5,.85)))<0 else A
    H=closed(sd+[(*q[-1],1)]+[(*v,0) for v in q[::-14]],3); p.shape(H,n=(.5,1,.1),flat=.70 if dark is None else dark,outline=0,halo=0,**sty); p.outline(O,6)
    p.strand([q[:-8]],W*.13,2.6,(0,.7),inks={'Y':.55,'G':.12,'W':.5})
    o=[]
    for i in range(n):
        u=.12+.68*(i+.5)/n
        for s in (1,-1): o.append(np.array(cr_open([at(u+.05,0),at(u+.03,s*W*.22),at(u-.02,s*W*.52)],4)))
    p.ink(o,3.4,(.05,.6))
def rosette(p,k):
    if k==0:
        leaf(p,"400,1400 280,1230 170,1060 120,880 170,760",92,6,seed=1); leaf(p,"470,1400 640,1260 800,1200 1000,1190 1100,1240",80,6,seed=2,dark=.85)
    if k==1:
        leaf(p,"420,1430 300,1330 160,1290 30,1310 -40,1370",88,6,seed=4)
    if k==2:
        leaf(p,"430,1450 560,1390 700,1372 850,1390 960,1450",62,6,seed=5); leaf(p,"440,1460 360,1410 260,1390 150,1410 90,1460",58,5,seed=6)
        r=rng(5)
        for i in range(30):
            x=-10+i*38+r.uniform(-10,10); h=r.uniform(50,96); l=r.uniform(-24,24); y=1475
            p.shape([(x-11,y,1),(x-6+l*.3,y-h*.6),(x+l,y-h,1),(x+8+l*.4,y-h*.5),(x+12,y,1)],inks={'G':(.6,.3),'Y':.65},n=(1,.2,.4),gap=6,t0=.3,cross=None,outline=(2 if p.simple else 3.6),halo=2)
def face(p):
    T=lambda s:tf(s,CX+22,CY+26,1.0,-4)
    for s,(cx,cy,rx,ry) in ((-1,(-62,-46,44,54)),(1,(50,-52,50,62))):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=.05,lines=False,outline=6,halo=4)
        p.fillK(T(ell(cx+rx*.40,cy+ry*.42,rx*.38,ry*.36))); p.white(T(ell(cx+rx*.26,cy+ry*.26,rx*.13,ry*.12)))
        p.ink([T([(cx-rx*.7,cy+ry+4),(cx,cy+ry+14),(cx+rx*.8,cy+ry+2)])],4,(.3,.4))
    # sopracciglia: due petali aggrottati
    k=dict(inks={'Y':.9,'R':(.52,.2),'N':.1},gap=6,t0=.3,cross=None,outline=5.5,halo=4)
    p.shape(T("-16,-76! -44,-104 -86,-124 -140,-130! -122,-114 -134,-100! -96,-94 -60,-72 -26,-52!"),n=(-.4,1,.4),**k)
    p.shape(T("0,-82! 30,-118 76,-140 132,-146! 116,-128 130,-112! 90,-108 50,-88 12,-56!"),n=(.4,1,.4),**k)
    # bocca sdegnata
    M=closed(T("-66,62! -40,40 0,34 44,36 78,50! 88,84 70,122 24,140 -26,134 -60,104")); p.shape(M,inks={'N':1,'R':.8},flat=1.2,t0=0,t1=.5,gap=4,cross=None,outline=7,halo=3)
    p.shape(T("-40,116 -18,96 18,92 50,100 64,120 24,138 -22,134"),inks={'R':(.72,.2),'P':.5},n=(.1,1,.5),gap=6,t0=.35,outline=4,halo=0,cross=None)
    p.shape(T("-56,58! -30,43 4,38 44,40 70,51! 66,68 34,64 4,62 -28,66 -52,74!"),inks={'W':1},flat=.05,lines=False,outline=4,halo=0); p.ink([T("-22,42 -20,64"),T("12,38 13,62"),T("44,41 42,65")],3.4,(0,0))
    # naso: un bottone di petali
    p.shape(T("-26,-8 -18,-26 4,-32 26,-22 32,0 20,18 -4,22 -22,12"),inks={'Y':.8,'R':(.52,.3)},n=(.1,1,.6),gap=6,t0=.35,outline=5,halo=3); p.white(T(ell(-6,-14,8,6,-30)))
def puffball(p):
    x,y,R=906,330,140; r=rng(3)
    p.shape(tube("1050,1240 1056,960 1004,690 912,430",[30,28,26],(0,0)),n=(.25,1,.5),outline=5.5,halo=4,**STE)
    p.shape(np.array([(x+R*k_*math.cos(t),y+R*k_*math.sin(t)) for t in np.linspace(-np.pi,np.pi,121)[:-1] for k_ in [.97-.33*(1/(1+math.exp((abs(math.remainder(t+1.25,2*np.pi))-.62)*14)))]]),inks={'W':.6,'B':.14},flat=.0,lines=False,outline=0,halo=6)
    pap(p,x,y,R,[a for a in np.linspace(0,2*np.pi,29)[:-1] if not -1.75<math.remainder(a+.2,2*np.pi)<-.35],r); pap(p,x,y,R*.78,list(np.linspace(0,2*np.pi,19)[:-1]+.1),r)
    # il vecchietto se la ride, e ci rimette i capelli
    T=lambda s:tf(s,x-2,y+4,1.0,-10)
    p.shape(T("0,-80 48,-70 78,-30 80,16 58,58 20,78 -24,78 -62,56 -82,12 -76,-34 -46,-70"),inks={'Y':(.42,.2),'N':(.10,.35),'R':(.05,.15),'W':.3},n=(.1,1,.3),gap=6.5,t0=.42,outline=6,halo=4)
    k=dict(inks={'R':(.30,.3),'Y':.3,'P':.4},gap=6,t0=.4,cross=None)
    p.ink([T("-62,-14 -44,-34 -18,-16"),T("16,-18 40,-38 62,-18")],8,(.12,.12)); p.ink([T("-70,-2 -78,4"),T("66,-4 78,0"),T("-60,-46 -40,-56 -20,-48"),T("14,-52 38,-60 58,-50")],4.4,(.2,.4))
    p.fillK(closed(T("-54,12! -20,18 20,18 60,8! 52,44 22,64 -14,64 -42,46"))); p.shape(T("-26,48 0,38 30,42 36,52 14,62 -12,62"),inks={'R':.75,'P':.5},flat=.3,outline=0,halo=0,lines=False); p.shape(T("-8,17! 12,17! 11,33! -6,34!"),inks={'W':1},lines=False,outline=2,halo=0)
    p.shape(T("-16,-2 0,-16 18,-4 16,12 0,16 -14,12"),outline=5,halo=2,n=(.1,1,.5),**k)
    for a,b,d in ((-92,-24,150),(88,-34,20)): p.shape(T(tf('-14,0 -6,-9 6,-8 22,0! 6,8 -6,9',a,b,1.0,d+180)),inks={'W':1,'B':.2},flat=.1,lines=False,outline=3.6,halo=2)
def pap(p,x,y,R,A,r):
    for a in A:
        c,s=math.cos(a),math.sin(a); X,Y=x+c*R*.80,y+s*R*.80; p.ink([np.array([(x+c*40,y+s*40),(X,Y)])],2.8,(0,0))
        for d in np.linspace(-1.15,1.15,7): cstroke(p,[(X,Y),(X+math.cos(a+d)*R*.24,Y+math.sin(a+d)*R*.24)],5,(0,.3),{'W':1})
        p.ink([[(X,Y),(X+math.cos(a+d)*R*.24,Y+math.sin(a+d)*R*.24)] for d in np.linspace(-1.05,1.05,4)[slice(1,3) if p.simple else slice(None)]],2.7 if p.simple else 2.2,(0,.5))
def seeds(p):
    for x,y,a,k in ((992,150,-52,1.0),(868,118,-92,.92),(716,92,-128,.8)): seed(p,x,y,a,k)
def seed(p,x,y,a,k):
    t=math.radians(a); c,s=math.cos(t),math.sin(t); T=lambda u,v:(x+(u*c-v*s)*k,y+(u*s+v*c)*k); W={'W':1}
    cstroke(p,[T(-90,0),T(0,0)],7*k+1,(0,0),W); p.shape([(*T(-124,0),1),T(-108,-8),(*T(-86,0),1),T(-108,8)],inks={'N':.8,'R':.4},lines=False,outline=3.4,halo=2)
    for d in np.linspace(-1.1,1.1,9): cstroke(p,[T(0,0),T(38*math.cos(d*.7),38*math.sin(d)*.9),T(66*math.cos(d),66*math.sin(d))],6*k+1.5,(0,.3),W)
def dog(p):
    B=p.blob
    p.shape("560,1330 700,1304 900,1296 1040,1310 1090,1330 960,1356 720,1362",inks={'G':.8,'B':.5,'Y':.5},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    # zampe lontane
    far=dict(WH,mix=(.72,.5)); 
    p.shape(tube("900,1140 912,1220 906,1300",[74,52,46]),n=(.2,1,.4),outline=6,halo=4,**far); p.shape("880,1296 910,1282 944,1296 950,1322 880,1324",n=(.2,1,.4),outline=5.5,halo=3,**far)
    # zampa di dietro che regge tutto
    p.shape(tube("726,1120 700,1200 736,1262 722,1312",[130,84,52,46]),n=(.2,1,.4),outline=6,halo=4,**WH); p.shape("700,1300 736,1284 778,1298 784,1328 700,1330",n=(.2,1,.4),outline=5.5,halo=3,**WH); p.ink(["750,1304 746,1326","766,1306 764,1326"],4,(.1,.1))
    # coda ritta
    p.shape(furry(tube("672,1034 640,990 618,940 628,884",[48,42,34,18]),20,9,.6,3),n=(.6,1,.4),outline=6,halo=5,**WH)
    # corpo
    BD=furry("650,1080 664,1010 730,976 810,984 890,980 950,1010 972,1080 960,1160 910,1206 830,1198 760,1186 690,1170",24,9,.6,5,[(.02,.40),(.62,.9)])
    p.shape(BD,n=(.15,1,.22),outline=6.5,halo=5,tone=[(B('760,1150 940,1150 920,1220 740,1200',14),-.38)],**WH)
    stream(p)
    # zampa davanti
    p.shape(tube("936,1130 960,1210 956,1306",[96,58,48]),n=(.2,1,.4),outline=6,halo=4,**WH); p.shape("930,1300 964,1284 1004,1298 1010,1330 928,1332",n=(.2,1,.4),outline=5.5,halo=3,**WH); p.ink(["976,1304 972,1328","992,1306 990,1328"],4,(.1,.1))
    p.shape("900,1090 960,1080 988,1140 980,1200 940,1200 900,1160",outline=0,halo=0,n=(.2,1,.4),**WH)
    # macchia
    M=furry("740,980 800,984 850,1000 858,1050 810,1080 750,1066 722,1020",18,8,.5,8); p.shape(M,n=(.15,1,.35),outline=0,halo=0,**BR)
    # coscia alzata
    p.shape(tube("640,1050 596,1076 560,1046 548,1010",[70,52,46,50]),n=(.2,1,.4),outline=6,halo=5,**WH); p.ink(["530,1000 538,1016","544,992 550,1010"],4,(.1,.2))
    p.shape(furry(tube("750,1096 690,1062 632,1046",[136,112,76]),24,8,.6,9,[(.05,.4)]),n=(.15,1,.35),outline=6,halo=5,**WH)
    p.shape("716,1016 780,1030 830,1080 828,1140 780,1176 730,1164 700,1110",outline=0,halo=0,n=(.15,1,.25),**WH)
    p.ink(["716,1160 752,1172 790,1160 812,1130"],5,(.1,.7))
    dhead(p)
def stream(p):
    y=dict(inks={'Y':(.72,.2),'W':.55},gap=6,t0=.6,cross=None)
    p.shape(tube("668,1108 596,1106 520,1136 470,1196",[13,17,20,24]),n=(1,.4,.3),outline=5,halo=4,**y); gloss(p,["640,1103 590,1104 540,1122"],6)
    # schizzi sul gambo e la colatura
    p.shape("446,1190! 430,1170 442,1196! 416,1192 436,1210! 424,1230 440,1300 450,1330 460,1300 458,1240 476,1226! 496,1236 482,1212! 506,1202 480,1198! 484,1176 466,1190!",outline=4.4,halo=2,n=(1,.2,.3),**y)
    for a,b,d,k in ((500,1246,60,.9),(400,1172,200,.9),(410,1216,160,.7),(520,1190,-10,.7),(442,1140,-100,.8)): p.shape(tf('-14,0 -6,-9 6,-8 20,0! 6,8 -6,9',a,b,k,d+180),outline=4,halo=2,n=(1,.2,.3),**y)
def dhead(p):
    B=p.blob; T=lambda s:tf(s,892,872,1.16,-2); b=lambda s,r:B([closed(T(s))],r)
    # collo e collare
    p.shape(furry(tube("930,1070 926,1000 900,930",[170,150,140]),24,8,.6,4,[(.06,.4)]),n=(.2,1,.4),outline=6,halo=5,**WH); p.shape("846,1040 930,1040 1000,1060 996,1140 940,1172 880,1160 836,1110",outline=0,halo=0,n=(.15,1,.12),tone=[(1,-.08)],**WH)
    p.shape("836,984! 890,1020 950,1024 1000,1000! 1006,1032! 952,1058 886,1054 830,1016!",inks={'R':(.92,.12),'Y':.35},n=(1,.1,.3),gap=7,t0=.3,outline=5.5,halo=3)
    p.shape(ell(880,1068,19,21),inks={'Y':.95,'O':.4},n=(.3,1,.5),gap=5,t0=.4,outline=5,halo=3)
    # orecchio lontano, ritto a meta'
    p.shape(T("-46,-84! -78,-126 -112,-150 -140,-132 -150,-96! -118,-100 -90,-70 -60,-50"),n=(.4,1,.4),outline=6,halo=5,**BR)
    H=furry([tuple(v) for v in T("-6,-110 54,-100 100,-58 114,0 102,58 60,98 0,106 -50,94 -100,88 -144,76 -162,46 -148,12 -112,-4 -90,-26 -82,-70 -50,-102")],22,8,.6,9,[(.26,.40)])
    p.shape(H,n=(.2,1,.22),outline=6.5,halo=5,tone=[(b('-120,70 60,80 60,120 -120,110',14),-.22)],**WH)
    p.shape(furry([tuple(v) for v in T("6,-104 60,-92 98,-50 100,10 60,36 12,22 -24,-20 -26,-76")],18,7,.6,2),n=(.2,1,.35),outline=0,halo=0,**BR)
    p.outline(H,6.5)
    # orecchio vicino, floscio
    p.shape(T("52,-92! 104,-88 140,-40 152,24 140,72 108,84 84,54 80,0 60,-46"),n=(.5,1,.4),outline=6,halo=5,**BR); p.ink([T("104,-60 122,-10 122,40"),T("88,-60 100,-20 100,20")],4,(.2,.6))
    # occhi tondi tondi, verso il fiore
    for cx,cy,rx,ry in ((-62,-40,27,37),(8,-34,36,46)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=6,halo=2)
        p.fillK(T(ell(cx-rx*.34,cy-ry*.40,rx*.46,ry*.42))); p.white(T(ell(cx-rx*.48,cy-ry*.58,rx*.16,ry*.14)))
        p.ink([T([(cx-rx*.8,cy+ry+5),(cx,cy+ry+12),(cx+rx*.8,cy+ry+3)])],4,(.3,.4))
    p.ink([T("-92,-96 -72,-108 -52,-100")],8,(.2,.4)); p.ink([T("-16,-92 12,-104 40,-88")],9,(.2,.4))
    # muso, naso, sorrisetto
    p.shape(T("-178,6 -168,-16 -142,-20 -122,-8 -126,14 -146,28 -168,24"),inks={'N':1,'B':.7},n=(.2,1,.5),gap=5,t0=.25,outline=5.5,halo=2); p.white(T(ell(-156,-6,9,5,-20)))
    p.ink([T("-148,28 -146,46 -120,58 -84,56 -52,40 -40,20")],7,(.1,.12)); p.ink([T("-54,24 -36,16 -26,24")],5.5,(.2,.3)); p.ink([T("-118,72 -104,78 -88,74")],4.4,(.3,.4))
    for a,c in ((-108,24),(-92,34),(-88,16)): p.fillK(T(ell(a,c,4,4)))
    # guancia rossa e aureola
    p.ink([T("-6,46 4,58"),T("10,44 20,56"),T("26,42 36,52")],4,(.1,.3))
    h=T(ell(6,-176,72,22,-8,60)); i=T(ell(6,-174,50,11,-8,60)); g=dict(inks={'Y':.95,'O':.35,'R':.05})
    p.shape([np.vstack([h,h[:1],i[::-1],i[-1:]])],flat=.1,lines=False,outline=0,halo=5,**g); p.outline(h,6); p.outline(i,4.4); gloss(p,[T("-52,-180 -30,-192 0,-196")],6)

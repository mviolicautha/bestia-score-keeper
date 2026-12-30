"""A Trainoni: il calzino che manca."""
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
SH=dict(inks={'W':(1,-.4),'N':(0,.36),'B':(0,.24)},gap=7.5,t0=.42,t1=1.16,duty=.62,cross=.9)
WO=dict(inks={'Y':(.62,.1),'N':(.36,.35),'R':(.24,.2)},gap=7,t0=.26,t1=1.0,duty=.68,cross=.62)
MG=dict(inks={'B':(.74,.22),'G':(.16,.12),'N':(0,.2)},gap=7.5,t0=.32,t1=1.05,duty=.66,cross=.62)
GR=dict(inks={'G':(.76,.2),'B':(.18,.3),'Y':.3},gap=7,t0=.28,t1=1.02,duty=.68,cross=.6)
CK=dict(inks={'W':(.95,-.35),'Y':(.16,.18),'N':(.02,.34)},gap=7,t0=.44,t1=1.15,duty=.6,cross=.9)
DK=dict(inks={'N':(.88,.1),'B':(.42,.3),'R':.25},gap=6,t0=.16,t1=.9,duty=.72,cross=.5)
RIG=((.9,.35),)
RS={'R':.92,'Y':.35}
def draw(S):
    p=Press(1080,1440,S,seed=8)
    wall(p); floor(p); umbrella(p); chest(p); diver(p); drawers(p); flying(p); litter(p); cat(p)
    return p
def fiorino(p,x,y,k=1.0):
    p.shape([ell(x+11*k*math.cos(a),y+11*k*math.sin(a),7*k,7*k,0,16) for a in np.linspace(0,2*np.pi,6)[:-1]-.3],inks={'W':.95,'Y':.1},lines=False,outline=0 if p.simple else 2,halo=0); p.shape(ell(x,y,5*k,5*k,0,14),inks={'Y':.9,'R':.2},lines=False,outline=0,halo=0)
    for s in (-1,1): p.shape(lens([(x+s*4,y+14*k),(x+s*12,y+26*k),(x+s*24,y+28*k)],9*k),inks={'G':.75,'Y':.3},lines=False,outline=0,halo=0)
def wall(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; v=np.clip(np.hypot(xx-480,yy-520)/900,0,1)
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); st=(np.sin(xx/108*2*np.pi)>.0).astype(np.float32)
    p.shape(full,inks={'R':.34+.10*st+.16*v,'P':.24+.1*st,'N':.10*v,'W':.35},flat=0,tone=[((.18+.44*v+.06*st)*(.45 if p.simple else 1),1)],gap=9.5,cross=None,outline=0,halo=0,t0=.18,duty=.55,n=(0,1,0),wob=.4)
    for x in range(-27,1100,54): p.ink([f"{x},-10 {x},1180"],2.8,(0,0))
    for i,x in enumerate(range(0,1100,108)):
        for j in range(8): fiorino(p,x,40+j*150+(i%2)*75)
    # battiscopa
    p.shape("-30,1086! 1110,1086! 1110,1146! -30,1146!",n=(0,1,0),flat=.42,outline=5,halo=2,**WO); p.ink(["-20,1102 1100,1102"],3.6,(0,0))
def floor(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; vy=700; d=np.maximum(yy-vy,60); u=(xx-540)/d*3.6; v=2300/d
    ck=((np.floor(u)+np.floor(v*1.25))%2).astype(np.float32)
    p.shape("-30,1142! 1110,1142! 1110,1470! -30,1470!",inks={'B':.12+.55*ck,'G':.10+.28*ck,'Y':.22*(1-ck),'W':.7*(1-ck)},n=(0,1,0),flat=.16,gap=8,t0=.25,t1=1.1,cross=None,outline=5,halo=2,tone=[(ck,.22),(B('150,1280 800,1280 900,1330 880,1420 100,1420 90,1330',30),.32)])
    L=[]
    for k in range(-13,14): L.append([(540+k/3.6*(1145-vy),1145),(540+k/3.6*(1450-vy),1450)])
    for k in range(1,12):
        y=vy+2300*1.25/k
        if 1145<y<1450: L.append([(-10,y),(1090,y)])
    p.ink(L,3.4,(0,0))
def box(x0,y0,x1,y1): return f"{x0},{y0}! {x1},{y0}! {x1},{y1}! {x0},{y1}!"
def knob(p,x,y,r=17):
    p.shape(ell(x,y,r,r),inks={'Y':(.85,.1),'O':(.2,.4)},n=(.2,1,.5),gap=5,t0=.35,cross=None,outline=4.8,halo=3); p.white(ell(x-r*.35,y-r*.4,r*.24,r*.2))
def chest(p):
    B=p.blob
    p.shape("150,1330 300,1306 700,1300 880,1290 900,1320 760,1350 300,1366",inks={'B':.8,'N':.7},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    # fianco in ombra, piedi, facciata col buio dei cassetti
    p.shape("690,690! 768,640! 768,1230! 690,1290!",n=(1,.1,0),flat=.72,outline=6,halo=5,**WO)
    for q in ("204,1268! 262,1268! 250,1326! 224,1326!","632,1268! 690,1268! 672,1326! 646,1326!","726,1260! 768,1226! 760,1276! 744,1290!"): p.shape(q,n=(1,.2,.3),flat=.5,outline=5.5,halo=3,**WO)
    p.shape(box(200,690,692,1284),n=(0,1,0),flat=.44,outline=6.5,halo=5,**WO)
    p.shape(box(236,716,656,1244),inks={'N':1,'B':.8,'R':.3},flat=1.0,gap=6,n=(0,1,0),t0=.0,t1=.8,cross=.3,outline=5,halo=0)
    for y in (896,1206): p.shape(box(236,y,656,y+20),n=(0,1,0),flat=.6,outline=4.5,halo=0,cross=None,**{k:v for k,v in WO.items() if k!='cross'})
    # piano
    p.shape("164,680! 236,630! 790,630! 724,680!",n=(.1,1,0),flat=.30,outline=6,halo=5,**WO); p.shape(box(164,680,724,708),n=(0,1,.6),flat=.5,outline=5.5,halo=2,**WO); p.shape("724,680! 790,630! 790,656! 724,708!",n=(0,1,.3),flat=.8,outline=5,halo=0,**WO)
    p.ink(["300,656 420,646 560,652","230,664 270,656 330,662"],3,(.3,.4))
def diver(p):
    """il poveretto: entrato di testa nel primo cassetto, gambe per aria"""
    B=p.blob
    # gamba destra (l'ultimo calzino), dietro
    c="530,470 624,430 712,356"; w=[160,134,108]; p.shape(tube(c,w),n=(.7,1,.3),outline=6,halo=5,mix=(.62,.25),**MG)
    c="712,372 742,286 738,196"; w=[108,92,74]; p.shape(tube(c,w),n=(.1,1,.3),outline=6,halo=4,**MG)
    p.shape("656,392 670,320 720,300 764,336 754,400 710,430",n=(.5,1,.2),outline=0,halo=0,**MG); p.ink(["662,322 640,356 616,374","768,316 766,372 736,412 690,440"],5.5,(.3,.3)); p.ink(["690,366 714,364 734,350","676,392 700,396 724,386"],4,(.2,.5))
    sockfoot(p)
    p.shape(tube("690,196 736,208 784,194",[28,30,28]),n=(1,.1,.4),outline=5,halo=2,**MG); p.ink([[(x,190+(6 if 720<x<760 else 0)),(x+1,214)] for x in (706,722,738,754,770)],3.4,(.1,.2))
    # torso che sparisce nel cassetto
    p.shape("336,560! 326,640 342,776! 600,776! 616,640 600,560!",n=(.05,1,.12),outline=6,halo=5,tone=[(B("320,712 620,712 620,800 320,800",14),.45)],**MG)
    # gamba sinistra (piede nudo), davanti
    c="410,480 340,416 306,340"; w=[164,138,108]; p.shape(tube(c,w),n=(.3,1,.3),outline=6,halo=5,**MG)
    c="306,356 346,284 402,222"; w=[108,92,74]; p.shape(tube(c,w),n=(.6,1,.3),outline=6,halo=4,**MG)
    p.shape("258,372 258,316 300,290 352,312 366,366 330,408 282,410",n=(.3,1,.2),outline=0,halo=0,**MG); p.ink(["306,280 266,312 252,364 262,420","364,322 370,360 392,388"],5.5,(.3,.3)); p.ink(["340,336 324,356 326,376"],4,(.2,.5))
    foot(p)
    p.shape(tube("368,200 406,232 444,240",[28,30,28]),n=(1,.4,.4),outline=5,halo=2,**MG); p.ink(["382,202 374,222","398,214 391,236","414,224 409,246","430,228 428,250"],3.4,(.1,.2))
    # il sederone, a due guance, con lo sportellino
    P=closed("470,452! 520,404 600,410 652,470 656,548 616,614 540,634 470,622 400,634 324,614 284,548 288,470 340,410 420,404"); p.shape(P,n=(.05,1,.14),outline=6,halo=4,**MG)
    cR=B("500,470 620,470 620,600 500,600",26); cL=B("320,470 440,470 440,600 320,600",26)
    p.shape("470,470! 540,440 610,476 626,548 590,600 520,612 470,596! 420,612 350,600 314,548 330,476 400,440",n=(.05,1,.35),outline=0,halo=0,**MG)
    p.ink(["470,450 476,520 470,600"],7,(.05,.4)); p.ink([] or ["340,486 330,540 346,590 408,612 470,600 532,612 594,590 610,540 600,486"],4.6,(.1,.1))
    F=resamp("352,486 342,540 356,584 408,602 470,590 532,602 584,584 598,540 588,486",120); [p.strand([F[i:i+6]],3.4,1.4,(.05,.05),inks={'W':.85,'Y':.2}) for i in range(2,114,9)]
    for x,y in ((364,574),(576,574)): p.shape(ell(x,y,14,14),inks={'W':1,'Y':.2},lines=False,outline=4.6,halo=1); p.fillK(ell(x-4,y,2.6,2.6,0,10)); p.fillK(ell(x+4,y,2.6,2.6,0,10))
    P=closed("520,488! 580,482! 584,536! 526,542!"); p.shape(P,inks={'R':.85,'Y':.35},flat=.35,n=(1,.3,0),gap=6,t0=.25,outline=4.4,halo=0,cross=None); p.ink([[(a,b),(c,d)] for a,b,c,d in ((534,480,536,496),(560,478,562,493),(574,500,592,498),(576,520,594,518),(513,506,529,504),(515,524,531,522),(542,532,544,548),(566,530,568,545))],4,(0,0))
def foot(p):
    """piede nudo di profilo, le dita che si stirano"""
    k=dict(SK,gap=6.5); T=lambda s:tf(s,416,178,.95,24)
    p.shape(T(tube("6,52 4,4",[62,64])),n=(1,.2,.35),outline=5,halo=4,**k)
    for q,w in (("-104,-34 -128,-34 -140,-26",(24,24,20)),("-104,-46 -132,-50 -146,-44",(25,25,21)),("-104,-60 -134,-68 -148,-64",(26,26,22)),("-100,-74 -132,-88 -146,-88",(27,27,22)),("-92,-88 -122,-112 -134,-128",(36,40,36))): p.shape(T(tube(q,w)),n=(.3,1,.4),outline=4.8,halo=3,**k)
    F=closed(T("38,34 42,0 36,-34 8,-52 -30,-66 -70,-92 -100,-100 -116,-72 -112,-40 -96,-22 -60,-14 -34,4 -26,34")); p.shape(F,n=(.3,1,.25),outline=0,halo=0,tint={'R':p.blob([closed(T(ell(18,-20,26,22))),closed(T(ell(-96,-60,18,30)))],8)*.22},**k)
    p.ink([T("37,40 42,0 36,-34 8,-52 -30,-66 -70,-92 -96,-102"),T("-100,-22 -60,-14 -34,4 -26,36")],5.5,(.08,.1)); p.ink([T("-4,-8 10,-18 22,-10"),T("-70,-66 -50,-52 -30,-46"),T("-80,-44 -60,-36")],3.8,(.3,.4)); p.shape(T(ell(-133,-128,9,10,-30)),inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)
def sockfoot(p):
    T=lambda s:tf(s,738,150,1.0,-14)
    p.shape(T(tube("104,-50 134,-56 148,-52",[34,34,30])),n=(.3,1,.4),outline=5,halo=4,**SK); p.shape(T(ell(147,-60,9,8,10)),inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)
    P=closed(T("-34,56 -36,14 -44,-20 -30,-54 4,-66 50,-72 96,-86 124,-78! 132,-56 122,-30! 84,-22 46,-6 36,20 34,56")); p.shape(P,n=(.3,1,.25),outline=6,halo=5,**SH)
    paint(p,[T(q) for q in ("-44,40 0,48 44,38","-46,14 0,22 46,8","-54,-14 -8,-10 44,-16","-30,-62 -4,-34 14,-6 30,4","16,-80 28,-46 34,-14 44,8","54,-84 64,-52 66,-20 70,0","88,-96 98,-62 98,-24 100,-6")],13,RS,P); p.outline(P,6)
    p.shape(T("122,-80 134,-68 134,-42 122,-30 112,-44 112,-66"),n=(.3,1,.3),outline=4.6,halo=0,**SK)
def sock(p,x,y,s,ro,flip=False,cols=RS,a=.5):
    T=lambda q:tf(q,x,y,s,ro,flip); c=T("0,-70 2,-20 0,30 -30,56 -74,60"); w=[x_*s for x_ in (50,48,56,46,36)]
    P=tube(c,w); p.shape(P,n=(.3,1,.35),outline=5.5,halo=4,**SH); paint(p,rings(c,w,(.12,.27,.42,.57,.72,.87),6*s),12*s,cols,P); p.outline(P,5.5)
def shirt(p,x,y,s,ro):
    T=lambda q:tf(q,x,y,s,ro); k=dict(SH,outline=5.5,halo=4)
    p.shape(T(tube("60,-70 130,-90 176,-30 220,-50",[60,56,52,54],(1,.3))),n=(.3,1,.35),**k); p.shape(T(tube("214,-24 220,-78",[24,24],(.4,.4))),n=(1,.2,.3),**k)
    p.shape(T(tube("-60,-70 -120,-40 -130,40 -176,70",[60,56,52,54],(1,.3))),n=(.3,1,.35),**k); p.shape(T(tube("-150,92 -196,48",[24,24],(.4,.4))),n=(1,.4,.3),**k)
    p.shape(T("-80,-96 -30,-112 30,-112 80,-96 86,0 70,90 96,140! 40,120 0,146 -50,122 -92,136! -70,60 -86,0"),n=(.3,1,.2),**k)
    p.shape(T("-36,-116! 0,-84 34,-116! 60,-96! 26,-56! 0,-82 -28,-56! -62,-96!"),n=(1,.4,.3),**k); p.ink([T("0,-80 6,10 0,136"),T("-50,-40 -40,20 -56,80"),T("50,-50 44,10 58,70")],4,(.05,.4))
    for v in (-44,2,48,94): p.shape(T(ell(10,v,6,6,0,16)),inks={'R':.9,'Y':.3},lines=False,outline=3,halo=0)
def tie(p):
    k=dict(inks={'R':(.88,.12),'Y':.35},gap=6.5,t0=.32,cross=.65)
    p.shape("596,742! 640,734! 652,770 656,860 672,950! 640,996! 604,956! 604,860 600,790",n=(1,.2,.3),outline=5.5,halo=4,**k); P=closed("596,742! 640,734! 652,770 656,860 672,950! 640,996! 604,956! 604,860 600,790"); paint(p,[f"590,{y+30} 680,{y-14}" for y in range(780,1000,44)],12,{'W':.6,'Y':.8},P); p.outline(P,5.5)
def drawers(p):
    B=p.blob; W2=dict(WO,inks={'Y':(.70,.1),'N':(.26,.35),'R':(.24,.2)})
    # --- il secondo, spalancato: ne spunta la testa ---
    p.shape("236,916! 254,916! 200,1090! 182,1090!",n=(1,.5,0),flat=.35,outline=5,halo=0,**WO); p.shape("638,916! 656,916! 712,1090! 694,1090!",n=(1,-.5,0),flat=.75,outline=5,halo=0,**WO)
    face(p)
    # --- primo cassetto ---
    p.shape("236,716! 252,716! 196,776! 176,776!",n=(1,.5,0),flat=.3,outline=5,halo=0,**WO); p.shape("640,716! 656,716! 716,776! 696,776!",n=(1,-.5,0),flat=.7,outline=5,halo=0,**WO)
    p.shape("196,776 206,734 246,722 290,740 312,776 306,800 210,800",n=(.4,1,.3),outline=5.5,halo=4,inks={'Y':(.85,.05),'R':(.18,.2)},gap=6.5,t0=.35,cross=.8); p.ink(["232,732 238,756 232,776","268,730 272,756 264,776"],4,(.1,.5))
    front(p,172,772,722,892,0,W2); tie(p)
    # --- il terzo e' cascato, coi panni a cascata ---
    T=lambda s:tf(s,430,1290,1.0,-6)
    p.shape(T("-240,-86! 240,-86! 280,-20! -280,-20!"),inks={'N':1,'B':.7,'R':.3},flat=.95,gap=6,n=(0,1,0),t0=0,cross=.3,outline=5.5,halo=5)
    p.shape(T("-240,0 -236,-50 -190,-70 -130,-52 -70,-74 -10,-56 60,-74 120,-50 180,-66 240,-40 246,6"),n=(.3,1,.2),outline=5.5,halo=3,**SH); p.ink([T(q) for q in ("-170,-64 -160,-36 -172,-10","-70,-72 -60,-40 -70,-10","64,-72 54,-40 66,-10","176,-64 170,-36 184,-10")],4,(.1,.5))
    front(p,180,1086,712,1200,1.6,W2)
    front(p,150,1272,710,1384,-6,W2)
    # reggipetto a pois appeso al bordo
    pk=dict(inks={'R':(.55,.25),'P':(.3,.2),'W':.3},gap=6,t0=.38,cross=.85)
    p.strand(["206,1088 200,1110 214,1130","376,1094 390,1112 380,1134"],10,3,(0,0),inks={'R':.6,'P':.4})
    for x in (250,338): p.shape(tf("-50,-20! 0,-30 46,-14! 44,30 8,56 -34,44 -54,10",x,1148,1.0,4),n=(.1,1,.4),outline=5.5,halo=3,**pk); [p.shape(ell(x+a,1148+b,6,6,0,14),inks={'W':1},lines=False,outline=0,halo=0) for a,b in ((-26,0),(0,-10),(22,6),(-6,20),(-28,26),(20,30))]
    fingers(p)
    sock(p,628,1236,.86,-6,False,{'G':.85,'Y':.3})
def face(p):
    """la testa sbuca due cassetti piu' sotto e trova il colpevole"""
    B=p.blob; T=lambda s:tf(s,434,1022,1.0,-4); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    HR=dict(inks={'N':(.60,.3),'R':.30,'Y':.35},gap=6.5,t0=.24,t1=1.0,cross=.55)
    for s in (-1,1): p.shape(T(ell(s*114,6,24,34,s*-8)),n=(.1,1,.4),outline=5,halo=3,**SK); p.ink([T([(s*110,-14),(s*124,0),(s*112,22)])],4,(.2,.4))
    F=closed(T("0,-110 64,-104 102,-66 108,0 100,60 70,110 -70,110 -100,60 -108,0 -102,-66 -64,-104"))
    p.shape(F,n=(.1,1,.2),outline=6,halo=5,tone=[(b("-110,-120 110,-120 110,-78 -110,-78",12),.4)],tint={'R':b(ell(-70,44,24,18),10)*.5+b(ell(72,44,24,18),10)*.45},**SK)
    p.shape(T("-112,-10! -128,-30 -112,-40! -132,-58 -112,-66! -124,-92 -98,-92! -96,-118 -70,-108! -50,-126 -30,-106! 0,-124 24,-104! 50,-124 68,-106! 98,-116 98,-90! 126,-88 112,-64! 132,-54 112,-38! 126,-26 110,-8! 100,-50 76,-78 40,-84 20,-74! 0,-88 -40,-82 -76,-76 -98,-48"),n=(1,.5,.3),outline=5,halo=2,**HR); p.ink([T(q) for q in ("-70,-80 -82,-94 -80,-106","-30,-84 -38,-96 -34,-108","20,-80 28,-94 24,-106","66,-80 80,-92 80,-104","-100,-50 -112,-54","100,-50 112,-54")],3.4,(.1,.4))
    for s,rx in ((-1,42),(1,46)):
        cx=s*48+2; p.shape(T(ell(cx,-14,rx,46)),inks={'W':1},flat=0,lines=False,outline=4,halo=1); p.shape(T(ell(cx+19,-8,17,19)),inks={'N':.7,'Y':.6,'R':.2},flat=.5,gap=4,outline=3.6,halo=0,cross=None); p.fillK(T(ell(cx+21,-7,9.5,11))); p.white(T(ell(cx+16,-14,4.4,4.4)))
        q=T(ell(cx,-14,rx+5,51)); p.strand([np.vstack([q,q[:2]])],8,3.2,(0,0),inks={'O':.9,'Y':.6})
        p.ink([T([(cx-34,-78 if s<0 else -70),(cx,-88),(cx+34,-70 if s<0 else -78)])],9,(.2,.3))
    p.strand([T("-4,-18 2,-26 6,-18")],8,3,(0,0),inks={'O':.9,'Y':.6})
def fingers(p):
    """naso e dita oltre il bordo del cassetto"""
    p.shape("436,1010 456,1030 462,1060 492,1084 494,1118 464,1140 434,1144 402,1138 376,1116 380,1084 410,1060 416,1030",inks={'P':(.50,.3),'R':(.32,.40)},n=(.1,1,.35),gap=7,t0=.42,cross=.85,outline=5.5,halo=3,puff=1.2); p.white(ell(410,1088,8,10,25)); p.ink(["402,1134 412,1126 422,1132","450,1134 460,1124 470,1128"],5,(.2,.2))
    k=dict(SK,gap=6,outline=4.8,halo=3)
    for x,y in ((524,1078),(554,1080),(584,1082),(613,1084)): p.shape(tube([(x-2,y-8),(x,y+18),(x+1,y+40)],[31,31,26]),n=(1,.2,.4),**k); p.shape(ell(x+1,y+43,8,9),inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)
def front(p,x0,y0,x1,y1,ro,W2):
    cx,cy=(x0+x1)/2,(y0+y1)/2; T=lambda s:tf(s,0,0,1,ro,False,(cx,cy)); n=(math.sin(math.radians(-ro)),1,.12)
    p.shape(T(box(x0,y0,x1,y1)),n=n,flat=.30,outline=6.5,halo=5,tone=[(p.blob([closed(T(box(x1-110,y0,x1,y1)))],30),.22)],**W2)
    p.shape(T(box(x0+24,y0+22,x1-24,y1-20)),n=n,flat=.36,outline=4,halo=0,**W2); r=rng(int(y0))
    p.ink([T([(x0+40+u*(x1-x0-180),y0+34+v*(y1-y0-70)),(x0+90+u*(x1-x0-180),y0+30+v*(y1-y0-70)),(x0+140+u*(x1-x0-180),y0+35+v*(y1-y0-70))]) for u,v in zip(r.random(9),r.random(9))],2.8,(.3,.4))
    for u in (.24,.76): X,Y=T([(x0+(x1-x0)*u,cy)])[0][:2]; knob(p,X,Y)
def umbrella(p):
    """ombrello spalancato, a capitombolo"""
    T=lambda s:tf(s,118,560,1.0,-34)
    p.strand([T("0,-20 4,120 8,232 -4,262 -30,264 -42,244")],15,4,(0,0),inks={'Y':.75,'R':.3,'N':.2})
    P=closed(T("0,-130 70,-112 124,-60 150,24! 128,8 104,12 92,32! 68,10 26,8 2,34! -24,8 -66,10 -90,32! -104,12 -128,8 -150,24! -124,-60 -70,-112")); p.shape(P,n=(.3,1,.35),outline=6,halo=5,**GR)
    for q in ("0,-128! 50,-80 80,-20 92,32! 68,10 26,8 2,34! 6,-40","-0,-128! -110,-80 -140,-20 -150,24! -128,8 -104,12 -90,32! -80,-40"): p.shape(T(q),n=(.3,1,.3),outline=5,halo=0,**dict(GR,inks={'Y':(.86,.05),'R':(.12,.25)}))
    p.ink([T("0,-128 6,-40 2,34"),T("0,-128 -76,-56 -90,32"),T("0,-128 74,-56 92,32")],5,(.02,.02)); p.shape(T(tube("0,-126 0,-156",[14,8])),inks={'Y':.75,'R':.3},n=(1,0,.4),gap=5,outline=4.5,halo=3)
def flying(p):
    clock(p,956,250)
    shirt(p,906,570,.86,14)
    # scarpa
    T=lambda s:tf(s,64,880,1.0,-28,True); BT=dict(inks={'N':(.72,.3),'R':.48,'Y':.25},gap=6.5,t0=.2,t1=1.0,cross=.5)
    p.shape(T("38,-44! 6,-34 -34,-42! -44,-12 -76,-2 -112,10 -126,36 -116,58! 44,60! 48,10"),n=(.2,1,.4),outline=5.5,halo=5,**BT); p.shape(T("38,-46 4,-56 -34,-44 2,-32"),inks={'N':1,'R':.4},flat=1,gap=5,outline=4.5,halo=0)
    p.shape(T("-122,54! 46,56! 46,72! 12,72! 8,66! -20,68! -118,70!"),inks={'N':1,'B':.4},flat=.95,gap=5,outline=4,halo=0); p.strand([T("-46,-18 -30,-26 -16,-22"),T("-60,-6 -42,-10 -28,-4")],5.5,2.4,(.05,.05),inks={'Y':.5,'W':.4}); p.strand([T("-20,-26 -40,-60 -80,-60 -100,-84")],6,2.6,(0,.2),inks={'Y':.5,'W':.4})
    # calzino verde che vola
    sock(p,250,300,.92,28,False,{'G':.85,'Y':.3}) if 0 else None
def clock(p,x,y):
    T=lambda s:tf(s,x,y,1.0,14); br=dict(inks={'Y':(.84,.1),'O':(.22,.4),'R':(.04,.2)},gap=6,t0=.34,t1=1.05,cross=.7)
    for s in (-1,1): p.shape(T(tube([(s*52,70),(s*74,108)],[18,12])),n=(1,.2,.4),outline=5,halo=4,**br)
    p.strand([T("-34,-104 -26,-140 26,-140 34,-104")],10,3.6,(0,0),inks={'Y':.8,'O':.3})
    for s in (-1,1): p.shape(T(tf("-40,12! -36,-18 0,-34 36,-18 40,12! 0,4",s*52,-92,1,s*32)),n=(.3,1,.4),outline=5.5,halo=3,**br); 
    p.shape(T(ell(0,-104,9,16)),inks={'N':.6,'B':.4},gap=5,outline=4.4,halo=2)
    p.shape(T(ell(0,0,98,98,0,70)),n=(.2,1,.4),outline=6.5,halo=5,**br); p.shape(T(ell(0,0,76,76,0,60)),inks={'W':1,'Y':.08},n=(.2,1,.1),flat=.12,gap=7,t0=.4,cross=None,outline=4.5,halo=0)
    p.ink([T([(62*math.cos(a),62*math.sin(a)),(70*math.cos(a),70*math.sin(a))]) for a in np.linspace(0,2*np.pi,13)[:-1]],7 if p.simple else 5,(0,0)); p.ink([T("0,8 -22,-34"),T("-4,6 44,-30")],8,(.05,.3)); p.fillK(T(ell(0,0,8,8)))
    for a in (-150,-128,-52,-30,20,160): c,s=math.cos(math.radians(a)),math.sin(math.radians(a)); r0=150 if a in(-128,-52) else 126; q=[(r0*c,r0*s),((r0+30)*c,(r0+30)*s)]; p.shape(T(lens(opened(q),10)),inks={'Y':.95,'R':.1},lines=False,outline=3.4,halo=2)
def litter(p):
    """bombetta rotolata"""
    p.shape("14,1396 100,1384 170,1386 176,1402 100,1412 30,1412",inks={'B':.8,'N':.7},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    T=lambda s:tf(s,78,1350,1.0,-16); k=dict(inks={'N':(.80,.1),'B':(.5,.3)},gap=6.5,t0=.14,t1=.95,duty=.74,cross=.46,outline=5.5,halo=4)
    p.shape(T("-62,20 -66,-30 -40,-70 0,-82 40,-70 66,-30 62,20"),n=(.1,1,.4),**k); p.shape(T("-66,0! 0,12 66,0! 66,24! 0,34 -66,24!"),inks={'R':(.85,.15),'Y':.3},n=(1,.1,.2),gap=6,t0=.3,outline=5,halo=0); p.shape(T(tube("-92,10 -60,34 0,40 60,34 92,10",[18,24,24,24,18])),n=(.1,1,.4),**k); p.white(T(lens("-48,-24 -36,-52 -14,-66",8)))
def cat(p):
    """il siamese, col calzino mancante in testa"""
    B=p.blob
    p.shape("700,1372 820,1350 1000,1352 1080,1370 1060,1396 900,1408 740,1400",inks={'B':.8,'N':.7},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    # un maglione rosso per cuscino
    # coda
    p.shape(tube("990,1340 1056,1310 1060,1220 1020,1160 1046,1096",[44,42,38,36,30]),n=(1,.5,.4),outline=5.5,halo=5,**DK); p.ink(["1072,1290 1074,1220 1040,1164"],3,(.3,.4),K=0)
    BD=closed("800,1110 770,1180 754,1270 760,1350 800,1378 900,1384 990,1376 1022,1330 1010,1240 976,1160 950,1100"); p.shape(BD,n=(.1,1,.2),outline=6,halo=5,**CK)
    p.shape("930,1230 984,1240 1024,1300 1016,1360 960,1384 900,1378 900,1310",n=(.3,1,.3),outline=0,halo=0,**CK); p.ink(["916,1300 930,1240 984,1236 1022,1290 1024,1340"],5,(.3,.3)); 
    p.shape(tube("990,1372 930,1378 884,1376",[34,38,34]),n=(.1,1,.4),outline=5,halo=3,**DK); p.ink(["902,1366 898,1382","916,1366 912,1384"],3,(.2,.3),K=0)
    # zampe davanti, guanti scuri
    for x,d in ((862,0),(808,-6)):
        p.shape(tube([(x+8,1190),(x+4,1270),(x+d,1340)],[62,56,48]),n=(.1,1,.35),outline=5.5,halo=0,**CK)
        p.shape(tube([(x+3+d*.5,1296),(x+d,1346)],[50,50]),n=(.1,1,.35),outline=5,halo=0,**DK); p.shape([(x+d-34,1386,1),(x+d-36,1356),(x+d-16,1338),(x+d+14,1338),(x+d+30,1358),(x+d+28,1386,1)],n=(.1,1,.4),outline=5.5,halo=3,**DK); p.ink([[(x+d-14,1360),(x+d-16,1382)],[(x+d+6,1360),(x+d+6,1382)]],3.4,(.2,.2),K=0)
    p.shape("800,1130 880,1120 910,1170 890,1230 830,1240 790,1200",n=(.1,1,.2),outline=0,halo=0,**CK); p.ink(["836,1180 846,1206 840,1226","866,1170 872,1200 864,1222","810,1200 818,1220 814,1240"],3.8,(.2,.5))
    # collarino col campanello
    p.shape(tube("790,1108 860,1150 950,1118",[26,28,26]),n=(1,.1,.4),outline=5,halo=2,inks={'B':(.8,.2),'G':.2},gap=5,t0=.3); p.shape(ell(858,1172,20,20),inks={'Y':(.88,.1),'O':(.2,.4)},n=(.2,1,.5),gap=5,t0=.35,cross=None,outline=5,halo=3); p.ink(["846,1176 870,1176"],4,(0,0)); p.white(ell(851,1163,5,4))
    cface(p)
def cface(p):
    B=p.blob; T=lambda s:tf(s,868,1010,1.12,-7); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    for s in (-1,1):
        p.shape(T([(s*48,-70,1),(s*78,-112),(s*112,-146,1),(s*118,-90),(s*106,-26,1)]),n=(1,.4,.4),outline=5.5,halo=5,**DK); p.shape(T([(s*70,-72,1),(s*86,-100),(s*102,-120,1),(s*106,-84),(s*98,-48,1)]),inks={'R':(.42,.2),'P':(.5,.2)},n=(1,.3,-.3),gap=5,t0=.35,cross=None,outline=3.6,halo=0)
    F=closed(T("0,-92 60,-84 100,-44 114,4 104,46 66,82 20,98 -20,98 -66,82 -104,46 -114,4 -100,-44 -60,-84"))
    mk=b("0,-60 44,-40 66,0 56,50 24,96 -24,96 -56,50 -66,0 -44,-40",16)
    p.shape(F,n=(.1,1,.10),outline=6,halo=5,tone=[(b(ell(0,94,80,16),8),-.3)],**CK); 
    p.shape(T("0,-34 26,-24 40,-2 58,14 74,40 58,70 22,92 -22,92 -58,70 -74,40 -58,14 -40,-2 -26,-24"),n=(.1,1,.3),outline=0,halo=0,**DK)
    # occhi: palpebre pesanti, sguardo in su verso il piede nudo
    for s in (-1,1):
        cx=s*52; p.shape(T(ell(cx,-14,35,31,s*-8)),inks={'B':(.46,.1),'W':.6},flat=.12,lines=False,outline=5.5,halo=1); p.fillK(T(ell(cx-16,-11,8.5,16,0))); p.white(T(ell(cx-20,-18,4,5)))
        L=T([(cx-38,-14,1),(cx-26,-42),(cx,-50),(cx+26,-42),(cx+38,-14,1),(cx+14,-24),(cx-14,-24)]); p.shape(L,n=(.1,1,.3),outline=0,halo=0,**CK); p.ink([T([(cx-41,-12),(cx-14,-25),(cx+14,-25),(cx+41,-12)])],8,(.15,.15)); p.ink([T([(cx-37,-20),(cx-24,-43),(cx,-51),(cx+24,-43),(cx+37,-20)])],4,(.2,.2))
    # musetto e ghigno
    for s in (-1,1): p.shape(T(ell(s*25,46,32,25,s*10)),n=(.1,1,.3),outline=0,halo=0,**dict(DK,inks={'N':(.62,.2),'B':(.26,.3),'R':.2},t0=.3)); 
    p.shape(T("-16,18! 0,14 16,18! 12,32 0,38 -12,32"),inks={'R':(.62,.2),'P':.5},n=(.1,1,.5),gap=5,t0=.45,cross=None,outline=4.4,halo=1); 
    cr=dict(taper=(.15,.3)); q=[T("0,38 0,54 -22,72 -56,68 -84,44"),T("0,54 22,72 56,68 86,40")]
    p.strand(q,5,2.6,(.05,.35),inks={'W':.9,'P':.12})
    for s in (-1,1):
        for y0,y1,y2 in ((40,28,34),(48,50,62),(56,72,92)): p.strand([T([(s*40,y0),(s*100,y1),(s*158,y2)])],3.6,1.8,(.05,.6),inks={'W':1})
    # il calzino!
    c=T("-6,-104 6,-160 30,-206 78,-214 126,-190 150,-150"); w=[128,112,98,86,70,54]; P=tube(c,w,(.25,1)); p.shape(P,n=(.3,1,.3),outline=6.5,halo=5,**SH); paint(p,rings(c,w,(.20,.34,.48,.62,.76,.90),9),17,RS,P); p.outline(P,6.5)
    p.ink([T("34,-250 50,-236 58,-214")],4,(.2,.4))
    p.shape(T(tube("-70,-74 0,-96 72,-76",[36,38,36])),n=(1,.05,.35),outline=5.5,halo=3,**SH); p.ink([T([(x,-84-(1-(x/70)**2)*18),(x+1,-66-(1-(x/70)**2)*18)]) for x in (-52,-34,-17,0,17,34,52)],4,(.1,.3))

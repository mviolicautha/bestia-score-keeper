"""La Stagna: la bella della latta si serve da sola."""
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
SK=dict(inks={'P':(.48,.36),'R':(.02,.20)},gap=7,t0=.48,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.38),'B':(0,.2)},gap=7.5,t0=.40,t1=1.15,duty=.62,cross=.88)
RED=dict(inks={'R':(.92,.12),'Y':.35,'N':(0,.2)},gap=8,t0=.34,t1=1.05,duty=.66,cross=.66)
GRN=dict(inks={'G':(.86,.2),'B':(.32,.3),'Y':.15},gap=7,t0=.26,t1=1.0,duty=.7,cross=.6)
GOLD=dict(inks={'Y':(.82,.1),'O':(.25,.4),'R':(.02,.25)},gap=6.5,t0=.36,t1=1.05,duty=.62,cross=.75)
OIL=dict(inks={'Y':(.92,.06),'O':(.10,.42),'R':(.0,.12)},gap=6.5,t0=.46,t1=1.15,duty=.5,cross=None)
COP=dict(inks={'R':(.42,.40),'Y':(.70,.1),'N':(.02,.35)},gap=6.5,t0=.34,t1=1.02,duty=.68,cross=.66)
OLV=dict(inks={'G':(.30,.45),'Y':(.88,.05),'B':(0,.2)},gap=7,t0=.36,t1=1.08,duty=.64,cross=.7)
PX,PY,A=612,1290,16
HH=900; OC=-572; BY=862
def L(s): return tf(s,PX,PY,1,A)
LN=(-math.sin(math.radians(A)),math.cos(math.radians(A)),0)
def draw(S):
    p=Press(1080,1440,S,seed=25)
    back(p); frasca(p); table(p); olive(p,0); can(p); olive(p,1); lady(p); oil(p); arm(p)
    return p
def lf(p,x,y,a,L_,w,sh=.3,sil=False):
    c,s=math.cos(a),math.sin(a); F=lambda q:[(x+u*c-v*s,y+u*s+v*c,*r) for u,v,*r in q]; q=[(0,0,1),(L_*.28,-w*.5),(L_*.66,-w*.44),(L_,0,1),(L_*.66,w*.44),(L_*.28,w*.5)]
    k={'G':(.34+.3*sh,.25),'W':.5,'B':(.08+.18*sh,.15),'Y':.12} if sil else {'G':(.62+.25*sh,.25),'Y':.5,'B':(.06+.18*sh,.15)}
    p.shape(F(q),inks=k,n=(-s*.6+c*.5,c*.6+s*.5,.3),gap=5.5,t0=.44-.26*sh,cross=None,outline=(2.2 if p.simple else 3.4),halo=2); p.ink([F([(L_*.04,0),(L_*.5,L_*.02),(L_*.88,0)])],2.8,(.05,.5))
def olivo(p,x,y,k,sd,flip=False):
    """un olivo della Chiana: tronco attorto e chioma d'argento"""
    T=lambda s:tf(s,x,y,k,0,flip); r=rng(sd); BK=dict(inks={'N':(.62,.3),'B':(.18,.3),'Y':.2},gap=6.5,t0=.22,t1=1.0,cross=.55)
    p.shape(T("-70,6! -46,-30 -40,-80 -54,-130 -96,-190 -130,-230! -100,-238 -60,-196 -26,-160 -10,-200 -14,-260! 20,-262 24,-200 30,-160 66,-190 96,-240! 124,-226 96,-170 56,-120 44,-70 54,-24 84,6!"),n=(1,.25,.4),outline=5,halo=4,**BK)
    p.ink([T(q) for q in ("-30,-10 -20,-60 -30,-120 -60,-170","0,-6 6,-60 -4,-120 0,-190","30,-10 22,-60 34,-110 70,-160")],3.6,(.1,.4))
    p.shape(T(ell(6,-70,9,17,10)),inks={'N':1,'B':.6},flat=1,gap=4,outline=3.5,halo=0)
    SV=dict(inks={'G':(.30,.4),'W':(.5,-.4),'B':(.12,.35),'Y':.14},gap=7.5,t0=.34,t1=1.05,duty=.62,cross=.75)
    for q,n,s in (("-190,-250 -150,-330 -60,-350 10,-300 -10,-230 -90,-200 -170,-210",12,1),("30,-250 60,-340 150,-330 200,-260 170,-200 90,-190",11,2),("-110,-330 -80,-420 20,-450 120,-410 140,-330 60,-270 -40,-270",13,3)):
        P=closed(T(lobed(q,n,sd+s,.7,.3)),3); p.shape(P,n=(.3,1,.4),outline=4.6,halo=4,**SV)
        c=P.mean(0); w=np.abs(P-c).max(0); h=[]
        for i in range(34):
            a=r.uniform(0,6.28); u=math.sqrt(r.uniform(0,.75)); X,Y=c[0]+w[0]*u*math.cos(a),c[1]+w[1]*u*math.sin(a); g=r.uniform(-.9,.5); l=17*k; h.append(np.array([(X-l*math.cos(g),Y-l*math.sin(g)),(X,Y-3),(X+l*math.cos(g),Y+l*math.sin(g))]))
        if p.simple: h=h[::2]
        for q_ in h: p.shape(lens(q_,9*k),inks={'G':.55,'Y':.25,'B':.15} if r.random()<.82 else {'W':.7,'G':.2},lines=False,outline=0 if p.simple else 1.6,halo=0)
def back(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; B=p.blob
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(yy/1000,0,1)
    p.shape(full,inks={'B':np.clip(.88-.72*g,0,1),'G':np.clip(.42-.28*g,0,1),'Y':np.clip((g-.35)*.75,0,.5),'W':.35*g},flat=0,tone=[(np.clip(.62-.52*g,0,1),1)],gap=9.5,cross=None,outline=0,halo=0,t0=.12,duty=.6,n=(0,1,0),wob=1.1)
    p.shape("-30,960! 200,930 500,950 800,920 1110,940! 1110,1200! -30,1200!",inks={'B':(.50,.3),'G':.30,'Y':.12},n=(.2,1,.1),gap=8,t0=.25,flat=.42,outline=4,cross=.8)
    p.shape("-30,1050! 300,1010 700,1030 1110,1000! 1110,1240! -30,1240!",inks={'G':(.55,.3),'Y':.55},n=(-.1,1,.1),gap=8,t0=.26,flat=.4,outline=4,cross=.8)
    olivo(p,960,1080,1.15,3); olivo(p,110,1090,1.25,7,True)
def frasca(p):
    """i parenti sul ramo: hanno capito che cosa c'e' nella latta"""
    r=rng(4); G="1110,56 960,46 820,64 690,54 560,76 420,66 320,84"
    q=resamp(G,60)
    p.shape(tube(G,[34,28,22,16,10,6]),inks={'N':(.62,.3),'Y':.3,'B':.15},n=(.2,1,.4),gap=6,t0=.25,outline=5,halo=4)
    for i in range(4,60,3):
        x,y=q[i]; s=1 if i%2 else -1; a=math.pi+s*r.uniform(.6,1.15); 
        lf(p,x,y,a-(.25 if s>0 else 0),r.uniform(92,118)*(1-.25*i/60),r.uniform(26,32),r.uniform(0,.35),(i//3)%3==0)
    lf(p,q[-1][0]+6,q[-1][1],math.pi+.1,84,26,.1)
    for x,y,k,ro in ((962,150,1.25,-6),(806,136,1.08,5),(424,146,1.22,-5)):
        T=lambda s:tf(s,x,y,k,ro); p.strand([T("0,-70 4,-54 0,-38")],6,2.6,(0,0),inks={'N':.5,'Y':.5})
        p.shape(T("0,-44 30,-34 42,-2 36,34 0,54 -36,34 -42,-2 -30,-34"),n=(.2,1,.3),outline=5.5,halo=5,mix=(.30,.5),**OLV); p.white(T(lens("-32,-6 -28,-22 -16,-32",6)))
        for cx in (-16,18): p.shape(T(ell(cx,-4,15,18)),inks={'W':1},flat=0,lines=False,outline=4.2,halo=0); p.fillK(T(ell(cx+(2 if x<800 else 3),5,6,7)))
        p.ink([T("-36,-20 -26,-32 -10,-36"),T("38,-20 28,-32 12,-36")],4,(.2,.3)); p.fillK(T(ell(2,33,10,12)))
def table(p):
    B=p.blob
    p.shape("-30,1150! 1110,1150! 1110,1470! -30,1470!",inks={'Y':(.60,.05),'N':(.20,.25),'R':(.22,.1)},n=(0,1,0),flat=.34,gap=9,t0=.28,t1=1.05,cross=.95,outline=5,halo=4,wob=1.3,tone=[(B('0,1380 1080,1380 1080,1500 0,1500',50),.25)])
    p.ink([f"-20,{y} 300,{y+3} 700,{y-2} 1100,{y+2}" for y in (1206,1286,1392)],5,(0,0)); r=rng(2)
    p.ink([[(x,y),(x+l*.5,y+r.uniform(-3,3)),(x+l,y)] for x,y,l in zip(r.uniform(-20,1000,26),r.uniform(1165,1430,26),r.uniform(50,170,26))],2.8,(.3,.4))
    for x,y in ((120,1172),(930,1172),(52,1340),(1004,1340)): p.fillK(ell(x,y,6,5))
    p.shape("250,1330 420,1296 640,1290 800,1262 950,1244 1040,1262 1000,1300 860,1336 640,1362 400,1364",inks={'R':.45,'Y':.55,'N':.8},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
def scroll(p,pts,w=6,ink={'Y':.85,'O':.3}):
    """fregio d'oro stampato sulla latta"""
    for q in pts: p.strand([q],w,2.4,(.15,.45),inks=ink)
def can(p):
    B=p.blob; b=lambda s,r:B([closed(L(s))],r)
    D=(-96,-62)
    # fianco in luce
    sd=f"-400,0! -400,-900! {-400+D[0]},{-900+D[1]}! {D[0]-400},{D[1]}!"
    p.shape(L(sd),n=LN,flat=.16,tone=[(b("-430,0 -400,0 -400,-900 -430,-900",9),.22)],outline=7,halo=6,**GRN)
    si=f"-416,-34! -416,-888! {-400+D[0]+14},{-900+D[1]+30}! {D[0]-400+14},{D[1]-28}!"
    p.shape(L(si),n=LN,flat=.10,outline=4,halo=0,**dict(GOLD,inks={'Y':.86,'W':.3}))
    p.shape(L(f"-424,-46! -424,-884! {-400+D[0]+22},{-900+D[1]+38}! {D[0]-400+22},{D[1]-42}!"),n=LN,flat=.24,outline=3.4,halo=0,**GRN)
    for y in (-150,-345,-540,-735): p.shape(L([(x*.45-456+0,y_-24+(x*.45)*.64) for x,y_ in ((0,y-60),(46,y),(0,y+60),(-46,y))] and [( -456,y-24-54,1),(-436,y-24+13,1),(-456,y-24+54,1),(-476,y-24-13,1)]),inks={'Y':.86,'O':.2},flat=.15,lines=False,outline=3.2,halo=0)
    # fronte
    fr="-400,0! -400,-900! 0,-900! 0,0!"
    p.shape(L(fr),n=LN,flat=.40,tone=[(b("-90,0 0,0 0,-900 -90,-900",40),.30),(b("-400,-60 0,-60 0,0 -400,0",26),.2),(b("-400,-900 -350,-900 -350,0 -400,0",14),-.25)],outline=7.5,halo=0,**GRN)
    pan="-372,-62! -338,-40 -334,-28! -66,-28! -62,-40 -28,-62! -28,-838! -62,-860 -66,-872! -334,-872! -338,-860 -372,-838!"
    p.shape(L(tf(pan,0,0)),n=LN,flat=.1,lines=False,outline=3.8,halo=0,inks={'Y':.88,'O':.15})
    P2=[(x*.955-9,y*.972-11,c) for x,y,c in parse(pan)]; pq=closed(L(P2))
    p.shape(pq,n=LN,flat=.36,tone=[(b("-110,0 0,0 0,-900 -110,-900",44),.36),(b("-400,-900 -330,-900 -330,0 -400,0",26),-.25),(b("-400,-100 0,-100 0,0 -400,0",30),.18)],outline=3.8,halo=0,**RED)
    # coperchio, orlo ribattuto
    p.shape(L(f"-400,-900! 0,-900! {D[0]},{-900+D[1]}! {-400+D[0]},{-900+D[1]}!"),inks={'W':.4,'N':.25,'B':.25},n=LN,flat=.30,gap=6.5,t0=.25,cross=None,outline=6,halo=0,tone=[(b("-160,-970 -20,-970 0,-900 -140,-900",12),.45)])
    rim=dict(inks={'W':.55,'N':(.15,.3),'B':(.15,.25)},gap=6,t0=.3,cross=None)
    for q in ("-404,-888 -200,-888 4,-888","-404,-8 -200,-8 4,-8"): p.shape(tube(L(q),[22,22]),n=LN[:2]+(.6,),outline=4.6,halo=0,**rim)
    for q in (f"-402,-890 {-402+D[0]},{-890+D[1]}",f"-402,-8 {-402+D[0]},{-8+D[1]}"): p.shape(tube(L(q),[20,20]),n=LN[:2]+(.6,),outline=4.6,halo=0,**rim)
    p.shape(tube(L("-400,-24 -400,-874"),[13,13]),n=(1,.2,.4),outline=3.6,halo=0,**rim)
    # manico
    p.strand([L("-382,-926 -384,-992 -340,-1020 -276,-1020 -232,-992 -230,-932")],20,5,(0,0),inks={'N':.35,'B':.4,'W':.2}); q=opened(L("-375,-950 -374,-988 -342,-1012 -290,-1013")); p.white(lens(q,6))
    for x,y in ((-384,-924),(-230,-926)): p.shape(L(ell(x,y,17,10)),inks={'N':.4,'B':.4},outline=4,halo=1,gap=5)
    # fregi
    gd={'Y':.86,'O':.25}
    for f in (0,1):
        F=lambda s:L(tf(s,0,0,1,0,bool(f),(-200,0)))
        scroll(p,[F("-344,-836 -300,-844 -262,-826 -272,-800 -298,-806 -292,-820"),F("-352,-826 -360,-784 -344,-744 -318,-752 -324,-778 -338,-774"),F("-344,-60 -300,-52 -262,-70 -272,-96 -298,-90 -292,-76"),F("-352,-70 -360,-112 -344,-152 -318,-144 -324,-118 -338,-122")],7)
    # ovale del ritratto
    O=ell(-200,OC,166,226,0,90); p.shape(L(O),n=(.3,1,.5),outline=5.5,halo=0,**GOLD)
    p.shape(L(ell(-200,OC,146,206,0,80)),inks={'Y':(.36,.25),'W':.6,'O':(0,.15)},n=(0,1,0),flat=.24,gap=8,t0=.26,cross=None,outline=5,halo=0,tone=[(b("-360,-790 -40,-790 -40,-716 -360,-700",24),.35)])
    for t in np.linspace(0,2*np.pi,37)[:-1]: p.shape(L(ell(-200+156*math.cos(t),OC+216*math.sin(t),4.6,4.6,0,16)),inks={'W':.8,'Y':.4},lines=False,outline=0 if p.simple else 2,halo=0)
    # ramo d'olivo
    p.strand([L("-330,-170 -270,-150 -200,-146 -130,-152 -72,-184")],7,2.6,(.1,.3),inks={'N':.5,'Y':.6})
    for x,y,a,l in ((-318,-168,-2.5,62),(-290,-158,2.6,66),(-262,-150,-2.0,70),(-238,-148,2.2,62),(-160,-150,.95,62),(-138,-152,-1.05,72),(-108,-164,.55,66),(-82,-178,-.55,60),(-200,-146,-1.5,56)): X,Y=L([(x,y)])[0][:2]; lf(p,X,Y,a+math.radians(A),l,24,.15,True)
    for x,y,a in ((-226,-112,14),(-176,-108,-12)):
        p.shape(L(ell(x,y,25,33,a)),n=(.3,1,.5),outline=4.6,halo=3,**OLV); X,Y=L([(x,y)])[0][:2]; p.white(ell(X-9,Y-10,5,9,30))
    # lustri di latta, bolli
    for q,w in (("-364,-820 -365,-730 -364,-650",10),("-352,-396 -353,-370 -352,-344",9)): p.white(lens(L(q),w))
    p.white(lens(L("-478,-130 -478,-480 -478,-800"),8))
    for q in ("-52,-240 -40,-220 -54,-196","-60,-60 -48,-74 -54,-92"): p.ink([L(q)],3.2,(.3,.3))
    # beccuccio di rame
    p.shape(L(ell(-120,-930,58,22)),n=LN[:2]+(.6,),outline=5.5,halo=2,**COP); p.shape(tube(L("-120,-928 -120,-964"),[92,88],(.35,.35)),n=(.2,1,.6),outline=5.5,halo=2,**COP); p.ink([L([(x,-956),(x,-926)]) for x in range(-156,-76,12)],3.6,(.1,.1))
    p.shape(tube(L("-120,-972 -112,-1020 -66,-1052 -14,-1046"),[78,64,50,50],(.3,.2)),n=(-.5,1,.45),outline=6,halo=5,**COP); p.white(lens(L("-140,-986 -130,-1030 -88,-1062"),10))
    p.shape(L(ell(-8,-1045,12,29,6)),inks={'N':.8,'R':.5,'Y':.5},flat=.9,gap=4,outline=5,halo=0)
    # tappo che penzola dalla catenella
    for i,(x,y) in enumerate(resamp(L("-72,-942 -40,-924 -22,-880 -24,-800"),12)): p.shape(ell(x,y,8,5,70 if i%2 else 10,18),inks={'Y':.8,'O':.3},lines=False,outline=3.2,halo=2)
    p.shape(L("-46,-800! -4,-800! -4,-764! -46,-764!"),n=(1,.1,.3),outline=5,halo=3,**COP); p.ink([L([(x,-794),(x,-770)]) for x in (-36,-25,-14)],3.2,(.1,.1))
def lady(p):
    """la bella della latta: capelli neri, orecchini, e una fame…"""
    B=p.blob; C=L([(-200,OC)])[0]
    HR=dict(inks={'N':(.85,.1),'B':(.55,.2),'R':.12},gap=6,t0=.10,t1=.85,duty=.76,cross=.42)
    T=lambda s:tf(s,C[0]+2,C[1]-16,1.13,7); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    # spalle e camicetta
    p.shape(T("-40,60 -44,110 -96,132 -128,150! -70,196 10,210 80,196 130,150! 84,130 38,110 36,60"),n=(.1,1,.3),outline=5,halo=2,tone=[(b("-46,70 44,70 44,104 -46,104",9),.4)],**SK)
    p.shape(T("-132,136! -84,126 -50,160 0,172 50,160 92,126 124,140! 120,196 60,210 0,212 -60,206 -112,186!"),n=(.2,1,.3),outline=5,halo=2,**SH); p.ink([T(q) for q in ("-90,140 -84,162 -90,184","-50,168 -48,184 -54,200","4,178 2,192 4,206","56,166 58,184 52,200")],3.4,(.1,.5))
    for i in range(9): u=-52+i*13; p.shape(T(ell(u,128-(u/52)**2*20+4,7.4,7.4,0,20)),inks={'W':1,'Y':.1},lines=False,outline=3,halo=1)
    # crocchia e massa dei capelli
    p.shape(T("-44,-112 -58,-150 -30,-176 14,-180 48,-160 48,-124 20,-104"),n=(1,.5,.4),outline=5.5,halo=4,**HR); p.ink([T("-40,-130 -10,-164 34,-160"),T("-28,-118 6,-144 40,-138")],3,(.2,.4),K=0)
    p.shape(T("-6,-134 60,-124 100,-76 106,-10 92,48 70,78 -70,78 -94,46 -106,-10 -98,-76 -62,-122"),n=(1,.4,.3),outline=5.5,halo=4,**HR)
    F=closed(T("0,-104 50,-94 78,-52 82,0 74,44 48,82 14,104 -8,104 -46,84 -72,44 -80,0 -76,-52 -48,-94"))
    c=b("-74,20 -44,10 -24,34 -40,60 -66,52",12)+b("36,34 56,12 78,20 72,50 50,60",12)
    p.shape(F,n=(.1,1,.25),outline=5.5,halo=0,tone=[(1,-.12),(c,-.1)],tint={'R':c*.75},**SK)
    # bande di capelli con la riga in mezzo
    for q in ("2,-112! -44,-104 -84,-64 -88,4 -80,40! -66,8 -62,-36 -34,-68 4,-84!","0,-112! 50,-104 88,-64 92,4 82,42! 70,8 64,-36 38,-68 4,-84!"): p.shape(T(q),n=(1,.5,.3),outline=5,halo=0,**HR)
    p.ink([T(q) for q in ("-6,-102 -44,-88 -70,-50 -76,0","-4,-92 -36,-78 -62,-44","8,-102 48,-88 74,-50 80,0","6,-92 40,-78 66,-44")],2.6,(.2,.4),K=0)
    for x in (-84,86): p.strand([T([(x+9*math.cos(t),62+15*math.sin(t)) for t in np.linspace(0,6.6,24)])],5,2.4,(0,0),inks={'O':1,'Y':.8})
    # rametto fra i capelli
    for x,y,a,l in ((40,-118,-.9,46),(52,-108,-.25,48),(34,-124,-1.7,40)): X,Y=T([(x,y)])[0][:2]; lf(p,X,Y,a,l,20,.2)
    p.shape(T(ell(44,-108,11,13)),n=(.3,1,.5),outline=3.6,halo=2,**OLV)
    # occhi: tutti per quel filo d'oro
    for cx,rx,ry in ((-32,23,24),(38,21,23)):
        cy=-14; p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=4.4,halo=1); p.shape(T(ell(cx+9,cy-9,11.5,12.5)),inks={'G':.8,'Y':.3},flat=.4,gap=4,outline=3,halo=0,cross=None,lines=False); p.fillK(T(ell(cx+10,cy-10,7,8))); p.white(T(ell(cx+7,cy-14,3.2,3.2)))
        p.ink([T([(cx-rx-3,cy-2),(cx-rx*.6,cy-ry*.86),(cx,cy-ry-1),(cx+rx*.7,cy-ry*.82),(cx+rx+5,cy-4)])],7,(.25,.15)); s=-1 if cx<0 else 1
        p.ink([T([(cx+s*rx*.95,cy-6),(cx+s*(rx+12),cy-15)]),T([(cx+s*rx*.8,cy-14),(cx+s*(rx+7),cy-26)]),T([(cx+s*rx*.5,cy-20),(cx+s*(rx-2),cy-34)])],4,(0,.6))
    p.ink([T("-64,-46 -40,-60 -14,-50"),T("22,-52 44,-64 66,-48")],6,(.25,.4))
    # nasino all'insù
    p.ink([T("2,-10 -2,10 -10,24 -6,34")],3.6,(.6,.2)); p.shape(T("-6,18 10,16 18,26 14,37 0,40 -13,36 -14,25"),n=(.1,1,.6),outline=0,halo=0,tint={'R':b(ell(2,28,13,9),6)*.4},**SK); p.ink([T("-14,26 -13,36 -4,39 2,41 10,38 17,34 16,24")],4.2,(.2,.2)); p.white(T(ell(0,24,4,3.4)))
    # bocca: acquolina
    p.shape(T("-30,58! -14,54 -4,51 4,54 12,51 26,54 40,56! 30,78 6,86 -18,78"),inks={'R':(.95,.1),'Y':.25},n=(.1,1,.5),gap=5,t0=.5,outline=4.2,halo=1,cross=None); p.shape(T("-22,60! 4,62 32,59! 24,68 4,70 -14,68"),inks={'W':1},lines=False,outline=2.6,halo=0)
    p.ink([T("-36,54 -31,58 -30,64"),T("46,51 41,56 40,62")],3.8,(.2,.4)); p.fillK(T(ell(-38,44,3.8,3.8)))
def oil(p):
    x0,y0=L([(-8,-1046)])[0][:2]
    q=[(x0-4,y0-4),(x0+30,y0+4),(x0+58,y0+44),(x0+70,y0+130),(x0+66,y0+240),(x0+72,y0+340),(x0+66,y0+440),(x0+72,y0+560),(x0+70,BY-14)]
    P=tube(q,[40,44,44,36,27,31,24,27,22,30],(.3,.3)); p.shape(P,n=(.3,1,.6),outline=5,halo=6,**OIL)
    for a,b,o,w in ((.03,.36,-5,9),(.46,.62,-3,6),(.70,.93,-2,6)): u=resamp(q,100)[int(a*100):int(b*100)]; p.white(lens(u+[o,0],w))
def arm(p):
    k=dict(SK,gap=6.5,outline=5,halo=3); U=lambda q:tf(q,-2,-44); P_=lambda q,**k:p.shape(U(q),**k); W__=lambda q:p.white(U(q)); I_=lambda q,*a:p.ink([U(x) for x in q],*a); S_=lambda q,*a,**k:p.strand([U(x) for x in q],*a,**k)
    # pozza sul tavolo
    p.shape("800,1300 846,1284 900,1290 940,1274 1010,1272 1064,1286 1076,1304 1040,1318 984,1316 940,1330 880,1328 852,1316 816,1316",n=(0,1,.2),outline=5,halo=3,flat=.42,**OIL); p.white(lens("846,1300 890,1300 930,1292",7)); p.ink([ell(988,1294,30,8)[4:40],ell(988,1294,50,13)[24:44]],3.4,(.2,.3)); p.white(lens("1010,1282 1034,1284 1052,1292",5))
    # dita sotto la fetta
    for q in ("836,1006 880,1024 936,1016","830,984 886,1006 960,996"): P_(tube(q,[40,38,32]),n=(.1,1,.4),**k)
    # fetta di pane
    cr=dict(inks={'Y':(.66,.1),'R':(.26,.4),'N':(.25,.4)},gap=6.5,t0=.26,cross=.6)
    P_("806,928! 800,972 850,1002 940,1006 1020,984 1062,946! 1056,900 1000,900 860,900",n=(.1,1,.4),outline=6,halo=5,**cr)
    M=closed("802,918 830,880 900,862 980,858 1046,872 1070,908 1050,946 980,972 890,980 826,960"); P_(M,inks={'Y':.60,'R':.45,'N':.55},flat=.5,gap=5,lines=False,outline=5,halo=0)
    c=M.mean(0); P_((M-c)*[.93,.88]+c,inks={'W':.95,'Y':(.20,.2),'N':(.02,.1)},n=(.1,1,0),flat=.26,gap=8,t0=.3,cross=None,outline=2.6,halo=0)
    for x,y,a,b_ in ((850,914,14,7),(872,942,18,8),(836,934,8,5),(920,956,16,7),(1022,900,14,7),(1030,926,10,6),(980,950,13,6),(884,888,12,6),(996,880,11,5)): P_(ell(x,y,a,b_,-8),inks={'Y':.55,'N':.35,'R':.12},flat=.6,gap=5,lines=False,outline=3,halo=0)
    P_("876,914 906,890 950,886 1000,896 1012,916 990,936 1002,976 1004,1030 990,1046 976,1030 976,980 960,944 916,940",n=(.1,1,.4),outline=4.8,halo=0,**OIL); W__(lens("896,912 926,898 958,898",8)); W__(lens("986,962 990,990 990,1016",7))
    for y,s in ((1108,1),(1190,.8)): P_(tf("0,-30! 14,-4 13,12 0,20 -13,12 -14,-4",991,y,s),n=(.1,1,.4),outline=4.4,halo=3,**OIL); W__(ell(987,y+2,3,6))
    # avambraccio che esce dalla cornice
    FA=U(tube("612,1010 700,1056 756,1032 826,964",[78,84,72,54],(1,.4))); p.shape(FA,n=(.35,1,.16),outline=5.5,halo=5,**SK)
    P_("790,1010 812,962 842,936 874,944 886,970 876,1004 850,1024 816,1034",n=(.3,1,.35),**dict(k,outline=0,halo=0)); I_(["790,982 806,956 830,938","812,1036 846,1028 872,1012"],5,(.1,.3))
    P_(tube("826,956 858,924 892,912 920,916",[42,38,34,26]),n=(.2,1,.4),**k); P_(ell(918,914,10,8,8),inks={'R':.8,'Y':.2},outline=2.8,halo=0,lines=False)
    p.strand([U("760,1080 782,1056 780,1016 762,990")],10,3,(0,0),inks={'O':1,'Y':.8},clip=FA); I_(["716,1086 740,1080 760,1066","690,1032 716,1036"],3.6,(.3,.5))
    # manica a sbuffo sopra la cornice
    P_("560,912 610,890 664,912 696,964 694,1020 664,1064 616,1068 574,1040 546,980",n=(.4,1,.4),outline=6,halo=4,**SH); I_(["596,914 630,946 650,990","572,944 606,980 626,1030","640,912 668,950 676,996"],4,(.1,.6))
    P_(tube("702,996 688,1042 648,1078",[22,26,24]),n=(1,.4,.4),outline=4.6,halo=2,**dict(RED,gap=6))
    # l'altra mano si tiene alla cornice
    for x,y in ((-336,-440),(-314,-408),(-286,-382),(-256,-366)): p.shape(tube(L([(x+10,y-38),(x,y),(x-3,y+25)]),[30,30,25]),n=(.1,1,.4),**dict(k,outline=4.6)); X,Y=L([(x-2,y+23)])[0][:2]; p.shape(ell(X,Y,8.5,9.5),inks={'R':.8,'Y':.2},outline=2.8,halo=0,lines=False)
def olive(p,k):
    """l'oliva facchina: regge la latta e non ne puo' piu'"""
    B=p.blob; T=lambda s:tf(s,208,1258,1.04,6); b=lambda s,r:B([closed(T(s)) if isinstance(s,str) else T(s)],r)
    if k: return hands(p,T)
    p.shape("60,1378 200,1360 330,1366 340,1384 220,1398 90,1394",inks={'R':.45,'Y':.55,'N':.8},flat=.95,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.05)
    lm=dict(OLV,gap=6)
    for f in (0,1):
        F=lambda s:T(tf(s,0,0,1,0,bool(f)))
        p.shape(F(tube("-40,50 -52,76 -46,102",[24,22,20])),n=(.1,1,.4),outline=4.4,halo=3,**lm); p.shape(F("-30,96! -36,88 -60,90 -84,100 -86,114! -26,114!"),inks={'N':.8,'R':.5},n=(.1,1,.4),gap=5,t0=.2,outline=4.4,halo=3)
    BD=closed(T("0,-72 56,-68 100,-40 116,2 96,44 50,66 0,70 -50,66 -96,44 -116,2 -100,-40 -56,-68"))
    c=b(ell(-70,14,24,18),10)+b(ell(72,14,24,18),10)
    p.shape(BD,n=(.1,1,.3),outline=6,halo=5,tone=[(c,-.1)],tint={'R':c*.75,'G':-c*.3},**OLV)
    p.white(T(lens("-92,-26 -76,-46 -50,-56",9)))
    for cx,rx,ry in ((-30,25,27),(30,27,30)):
        p.shape(T(ell(cx,-20,rx,ry)),inks={'W':1},flat=0,lines=False,outline=4.8,halo=1); p.fillK(T(ell(cx+9,-29,8.5,9.5))); p.white(T(ell(cx+6,-33,3,3))); p.ink([T([(cx-rx,-4),(cx,12),(cx+rx,-4)])],3.4,(.3,.3))
    p.ink([T("-64,-44 -42,-60 -10,-48"),T("64,-46 42,-62 10,-50")],7,(.3,.2))
    M=closed(T("-40,28! 0,20 42,28! 46,48 0,54 -44,48!")); p.shape(M,inks={'W':1},flat=.05,lines=False,outline=5.5,halo=0); p.ink([T([(x,24),(x,52)]) for x in (-26,-8,10,28)]+[T("-40,39 0,38 44,39")],3.4,(0,0)); p.ink([T("-50,22 -44,32 -48,46"),T("52,22 47,32 51,46")],4,(.3,.3))
def hands(p,T):
    """le manine arrivano davanti alla latta"""
    lm=dict(OLV,gap=6)
    for q,hx,hy,ro in (("-108,-6 -140,-44 -104,-112",-92,-138,14),("108,4 158,10 160,-36",160,-54,14)):
        p.shape(T(tube(q,[26,25,23])),n=(1,.4,.4),outline=4.6,halo=4,**lm)
        for d in (-18,0,17): p.shape(T(tf(tube([(d*.5,8),(d,-24)],[17,16],n=24),hx,hy,1,ro)),n=(.1,1,.4),outline=3.8,halo=2,**lm)
        p.shape(T(ell(hx,hy+4,20,16)),n=(.1,1,.3),outline=0,halo=0,**lm); p.ink([T([(hx-20,hy+2),(hx-10,hy+18),(hx+8,hy+20),(hx+20,hy+4)])],4,(.2,.2))
    p.shape(T(ell(-98,-6,17,17)),n=(.1,1,.3),mix=(.26,.9),outline=0,halo=0,**lm); p.shape(T(ell(98,8,17,16)),n=(.1,1,.3),mix=(.50,.9),outline=0,halo=0,**lm)
    for x,y,a,k in ((-172,20,200,1),(-146,56,160,.85),(166,46,20,.9)): p.shape(T(tf('-16,0 -6,-11 8,-9 28,0! 8,9 -6,11',x,y,k,a)),inks={'W':1,'B':.14},flat=.15,lines=False,outline=4,halo=2)

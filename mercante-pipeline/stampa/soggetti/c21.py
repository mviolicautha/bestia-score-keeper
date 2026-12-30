"""I Ciambellini."""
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
def el(cx,cy,rx,ry,rot=0,n=50):
    t=np.linspace(0,2*np.pi,n+1)[:-1]; x,y=rx*np.cos(t),ry*np.sin(t); c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); return np.c_[cx+x*c-y*s,cy+x*s+y*c]
def lens(q,w):
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def blob(p): return lambda q,b=20: p.blob([q if isinstance(q,np.ndarray) else closed(q)],b)
def gloss(p,qs,w=9):
    for q in qs: p.white(lens(q,w))
def paint(p,paths,w,cols,clip=None,k=1.0):
    """solo colore, sotto le righe incise"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
def blobby(x,y,a,b,rot,r,n=8,v=.16):
    """buco di pane: ovale storto"""
    t=np.linspace(0,2*np.pi,n+1)[:-1]+r.uniform(0,1); k=r.uniform(1-v,1+v,n)
    return closed([tuple(q) for q in tf(np.c_[a*k*np.cos(t),b*k*np.sin(t)],x,y,1,rot)],3)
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

def draw(S):
    p=Press(1080,1440,S,seed=21)
    wall(p); table(p); eggs(p); stack(p); giant(p,540,610,452,170); chick(p); hatch(p); bits(p)
    return p
def wall(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    v=np.clip(np.hypot(xx-520,yy-520)/900,0,1); st=np.clip((np.abs(((xx-540)/180%1)-.5)-.25)*40+.5,0,1)
    p.shape(full,inks={'W':1,'R':.23+.17*st+.12*v,'B':.27+.18*st+.20*v},flat=0,tone=[(.0+.13*st+.26*v,1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.62,n=(1,0,0),wob=.25)
    for i in range(7):
        for j in range(7):
            x=i*180; y=90+j*170+(i%2)*85
            if y>1130 or (abs(x-740)<40 and 200<y<330): continue
            T=lambda s:tf(s,x,y,1.05,12 if (i+j)%2 else -10)
            p.ink([T("0,6 3,30 -2,56")],4,(.05,.3)); p.shape([closed(T("0,40! 14,24 30,22! 22,38 6,48!"),2),closed(T("-1,50! -16,36 -32,36! -24,50 -8,56!"),2)],inks={'G':.8,'Y':.35},lines=False,outline=0 if p.simple else 2.4,halo=1)
            p.shape([el(*T([(13*math.cos(a),13*math.sin(a)-4)])[0][:2],9.5,9.5,0,18) for a in np.linspace(0,2*np.pi,6)[:-1]],inks={'W':1,'P':.06},lines=False,outline=2.4,halo=2); p.shape(el(*T([(0,-4)])[0][:2],7,7,0,16),inks={'Y':.95,'R':.2},lines=False,outline=2.2,halo=0)
def table(p):
    B=blob(p)
    p.shape("-30,1100! 1110,1100! 1110,1470! -30,1470!",inks={'G':(.40,.3),'Y':.42},flat=.26,n=(.02,1,0),gap=9,t0=.24,outline=5.5,halo=4,tone=[(B(el(500,1300,440,60),40),.42),(B(el(540,1450,700,60),40),.2)],cross=.7)
    # pizzo sul bordo di dietro
    P=[(-40,1086,1)]
    for i in range(24): x=-40+i*50; P+=[(x+4,1122),(x+25,1140),(x+46,1122),(x+50,1112,1)]
    P+=[(1160,1086,1)]; p.shape(closed(P,3),inks={'W':1,'N':.04},flat=.12,lines=False,outline=4,halo=3)
    p.shape([el(-15+i*50,1120,7,7,0,16) for i in range(24)],inks={'G':.6,'Y':.3},lines=False,outline=2.4,halo=0)
DO=dict(inks={'Y':(.76,.14),'R':(.05,.38),'N':(.0,.26),'W':(.2,0)},light=(-.42,-.30,.80),gap=8,t0=.34,t1=1.15,duty=.64,cross=.82)
GL=dict(inks={'W':(1,-.3),'N':(0,.20),'B':(0,.24)},gap=8.5,t0=.52,t1=1.2,duty=.55,cross=.95)
COL=[{'R':.95,'Y':.3},{'B':.72},{'Y':.95,'R':.1},{'G':.75,'Y':.4},{'R':.55,'P':.5},{'R':.7,'Y':.95}]
def ball(p,x,y,k,c):
    p.shape(el(x,y,k,k*.92,0,20),inks=c,lines=False,outline=3.2 if not p.simple else 1.6,halo=0)
    if not p.simple: p.white(el(x-k*.3,y-k*.32,k*.24,k*.22,0,10))
def sprinkle(p,G,cand,n,r,d,k=9.5,avoid=()):
    """confettini sparsi dentro la glassa, senza accavallarsi. cand: funzione che propone un punto"""
    m=p.lowmask([G]); m=gblur(m,9/LR); out=[]; t=0
    while len(out)<n and t<4000:
        t+=1; x,y=cand(r)
        if not(0<=x<1078 and 0<=y<1438) or m[int(y/LR),int(x/LR)]<.93 or any(math.hypot(x-a,(y-b)*1.5)<d for a,b in out) or any(math.hypot(x-a,y-b)<c for a,b,c in avoid): continue
        out.append((x,y))
    for x,y in sorted(out,key=lambda q:q[1]): ball(p,x,y,k*r.uniform(.85,1.15),COL[r.integers(0,len(COL))])
def lob(t,N,ph,k=.085):
    """orlo intaccato con le forbici, come si fa in campagna: spicchi tondi e tacche"""
    return 1-k+k*1.25*np.abs(np.sin((t*N+ph)/2))**.55
def ring(p,cx,cy,rx,ry,th,seed,rot=0,hole=True,drip=(10,40),n=46,crack=(),avoid=()):
    """ciambellina sdraiata: pasta dorata e storta, glassa di chiara che cola"""
    r=rng(seed); R=lambda q:tf(np.asarray(q,float),0,0,1,rot,o=(cx,cy)); a=r.uniform(0,6,4)
    w=lambda t:1+.022*math.sin(3*t+a[0])+.016*math.sin(5*t+a[1])
    N=11; ph=a[2]; Lb=lambda t:float(lob(t,N,ph)); up=[(cx+rx*w(t)*Lb(-t)*math.cos(t),cy-ry*w(t)*Lb(-t)*math.sin(t)) for t in np.linspace(0,np.pi,90)]; lo=[(cx+rx*.94*w(t)*Lb(-t)*math.cos(t),cy+th+ry*.92*w(t)*(2*Lb(-t)-1)*math.sin(-t)) for t in np.linspace(-np.pi,0,90)]
    D=R(closed(up+[(cx-rx*1.035,cy+th*.45)]+[(x,y) for x,y in lo]+[(cx+rx*1.035,cy+th*.45)],4)); B=blob(p)
    p.shape(D,n=(.06,1,.12),outline=6.5,halo=6,tone=[(B(R(el(cx,cy+th+ry*.85,rx*.8,18)),12),-.2)],**DO)
    # le tacche sul fianco, una per spicchio
    for m in range(-2,2*N):
        t=(2*np.pi*m-ph)/N
        if not .10<t<np.pi-.10: continue
        x0,y0=cx+rx*.93*math.cos(t),cy+ry*.88*math.sin(t); x1,y1=cx+rx*.875*math.cos(t),cy+th+ry*.78*math.sin(t); q=R([(x0,y0),(x0*.4+x1*.6+(x0-cx)*.012,y0*.4+y1*.6),(x1,y1)])
        p.fillK(lens(q,13)); p.ink([q+[7,0]],2.6,(.2,.3))
    # glassa di chiara: velo opaco, orlo sfrangiato
    T=np.linspace(0,2*np.pi,42)[:-1]; pts=[]; hh=r.uniform(*drip,41)
    for i,t in enumerate(T):
        l=float(lob(t,N,ph)); x=cx+rx*.955*w(-t)*l*math.cos(t); y=cy+ry*.93*w(-t)*l*math.sin(t); s_=max(0,math.sin(t))**.5
        pts.append((x,y+hh[i]*s_))
    G=R(closed(pts,3)); p.shape(G,n=(.06,1,.05),outline=5.5,halo=2,mix=(.18,.55),tone=[(B(R(el(cx+rx*.62,cy+ry*.3,rx*.4,ry*.6)),24),.30),(B(R(el(cx,cy,rx*.5,ry*.5)),14),.16)],**GL)
    for m in range(-2,2*N):
        t=(2*np.pi*m-ph)/N
        if .10<t<np.pi-.10: p.ink([R([(cx+rx*u*math.cos(t),cy+ry*u*math.sin(t)+v) for u,v in ((.74,0),(.84,3),(.91,14))])],5,(.7,.1))
    if hole:
        I=R(el(cx,cy-ry*.02,rx*.40,ry*.38)); p.shape(I,inks={'Y':.7,'R':.55,'N':.7},flat=.85,gap=6,n=(.05,1,0),t0=.1,cross=.4,outline=5,halo=0)
    def cand(r): 
        t=r.uniform(0,2*np.pi); m=r.uniform(.50,1.02); return tuple(R([(cx+rx*m*math.cos(t),cy+ry*m*math.sin(t)+(r.uniform(0,34) if math.sin(t)>.2 and m>.85 else 0))])[0])
    sprinkle(p,G if not hole else G,cand,n,r,31,avoid=avoid)
    return G,R
def eggs(p):
    p.shape(el(992,1196,110,22),inks={'G':.95,'B':.5},flat=.8,gap=8,n=(.03,1,0),cross=.4,outline=0,halo=0,t0=.08)
    E=closed(tf("0,-124 48,-100 80,-30 78,34 46,76 0,86 -46,76 -78,34 -80,-30 -48,-100",1000,1110,1.0,10)); B=blob(p)
    p.shape(E,inks={'R':(.90,.1),'Y':.35},n=(.15,1,.12),gap=8,t0=.3,cross=.65,outline=6,halo=5,tone=[(B(el(1000,1180,70,18),12),-.2)])
    for d in (-40,30): 
        q=[tuple(v) for v in tf(np.array([(-84+i*14,d+(15 if i%2 else -15)-(8*(1-((i-6)/6)**2) if d<0 else -10*(1-((i-6)/6)**2))) for i in range(13)]),1000,1104,1.0,10)]
        m=closed([(x,y,1) for x,y in q]+[(x,y+17,1) for x,y in q[::-1]],3); bb=p.bbox(m); a,b,c,e=bb; M=p.mask([m],bb)*p.mask([E],bb)
        for k_ in INKS: p.C[k_][b:e,a:c]=p.C[k_][b:e,a:c]*(1-M)+{'W':1,'Y':.05}.get(k_,0)*M
    gloss(p,[tf(np.array([(-46,-40),(-34,-74),(-14,-94)]),1000,1110,1,10)],11)
SX=500
def stack(p):
    p.shape(el(SX+30,1330,440,56),inks={'G':.95,'B':.55},flat=.8,gap=8,n=(.03,1,0),cross=.4,outline=0,halo=0,t0=.08)
    ring(p,SX+30,1196,400,96,88,3,1,False,n=46)
    ring(p,SX+44,1078,350,84,84,8,-1,False,n=30)
YE=dict(inks={'W':.65,'Y':(.74,.24),'R':(.0,.30),'N':(0,.12)},gap=8,t0=.46,t1=1.2,duty=.6,cross=.88)
OR=dict(inks={'Y':.9,'R':(.52,.25)},gap=6,t0=.36,t1=1.05,cross=.8)
def foot(p,x,y,s=1.0,f=False):
    for q in ("0,0 -30,18 -58,24","0,0 -4,28 -8,46","0,0 26,20 50,28"): p.shape(tf(tube(q,[20,17,13]),x,y,s,0,f),n=(.2,1,.2),outline=4.6,halo=3,**OR)
def chick(p):
    """incastrato nel buco: ne escono solo testa e ali"""
    B=blob(p); K=1.0; DX,DY=40,272; base=(498,330)
    O=lambda q:tf(q,DX,DY,K,4,o=base); C=lambda q:O(closed(q) if isinstance(q,str) else q)
    P=O(furry(el(500,338,196,190,0,60)[::-1],27,15,.8,2,[(0,1)]))
    p.shape(P,n=(.12,1,.14),outline=6.5,halo=7,tone=[(B(O(el(500,510,130,24)),16),-.2),(B(O(el(410,250,70,60)),30),-.12)],**YE)
    h=[]
    for x,y in ((500,190),(600,214),(350,330),(652,340),(430,470),(560,478)):
        for k in range(3): h.append(O([(x+k*12,y+abs(k-1)*-4),(x+k*12+3,y+11),(x+k*12+1,y+22)]))
    p.ink(h,3.2,(.15,.6))
    for q,w in (("476,160 446,112 458,70",26),("500,152 504,96 540,62",30),("526,158 562,124 602,122",24)): p.shape(O(tube(q,[w,w*.95,w*.6,4])),n=(1,.4,.2),outline=5,halo=4,**YE)
    p.shape(C("452,168 480,142 520,142 552,168 530,190 470,190"),outline=0,halo=0,lines=False,flat=.1,inks=YE['inks'])
    # occhi
    for x,y,rx,ry in ((416,296,60,66),(588,300,60,66)):
        e=lambda a,b,ox=0,oy=0:O(el(x+ox,y+oy,a,b)); p.shape(e(rx,ry),inks={'W':1},flat=.08,lines=False,outline=5.5,halo=3); p.fillK(e(27,30,22,25)); p.white(e(9,9,13,14)); p.white(e(4.5,4.5,31,38))
    p.ink([O("356,326 370,360 406,374 450,364"),O("532,366 578,378 626,366 646,332")],3.6,(.3,.3))
    p.ink([O("346,216 382,190 434,204"),O("572,204 626,192 658,222")],10,(.3,.4))
    for x in (346,656):
        f=B(O(el(x,396,38,26)),12); bb=(0,0,p.w,p.h); F=p.up(f,bb)*p.mask([P],bb); p.C['R']=np.clip(p.C['R']+F*.62,0,1)
    # becco a zig-zag: sorriso di chi e' stato beccato
    p.shape(C("446,414! 458,452 502,468 548,452 566,414! 506,400"),inks={'Y':.8,'R':(.70,.2)},n=(.1,1,.12),gap=6,t0=.32,cross=.8,outline=5.5,halo=3)
    p.shape(C("420,402! 456,366 504,354 552,366 588,402! 560,426! 532,416 504,434! 476,416 448,426!"),n=(.1,1,.12),outline=6,halo=4,**OR)
    p.ink([O("488,374 482,384"),O("522,374 528,384")],4.4,(0,.3)); gloss(p,[O("448,394 466,378 486,370")],8)
    # confettini rimasti sul becco
    for x,y,c in ((582,424,0),(566,442,1),(598,404,3)): ball(p,*O([(x,y)])[0][:2],9,COL[c])
    # sudore dall'imbarazzo
    for x,y,k,a in (): p.shape(tf("0,-22! 11,0 9,14 0,19 -9,14 -11,0",x,y,k,a),inks={'W':1,'B':.16},lines=False,outline=4.4,halo=3)
    # ali che spingono sulla ciambella
    for f in (0,1):
        W=lambda s:O(tf(tf(s,4,-94,.92,-16,False,(300,480)),0,0,1,0,bool(f),(498,0)))
        q=closed(W("314,474! 268,478 220,516 190,576 178,640 170,690! 196,682 208,706! 230,690 246,716! 266,696 288,712! 296,684 318,686! 330,630 340,560 338,506"),3)
        p.shape(q,n=(1,.5,.12),outline=6,halo=5,**YE); p.ink([W("262,540 226,600 210,664"),W("292,556 262,620 250,676"),W("318,580 300,630 292,672")],4.2,(.3,.4))
def giant(p,cx,cy,R0,I0):
    """la ciambella gigante, in piedi: pasta intaccata con le forbici, glassa di chiara, confettini"""
    B=blob(p); r=rng(31); f=R0/178
    t=np.linspace(0,2*np.pi,420); w=lambda t,a,b,c:1+a*np.sin(3*t+b)+a*.7*np.sin(5*t+c); NL=13; LB=lambda t,k=.10:lob(t,NL,1.0,k)
    def ann(R,I,a,s,dx=0,dy=0,k=.085):
        O=np.c_[cx+dx+R*LB(t,k)*w(t,a,s,1)*np.cos(t),cy+dy+R*LB(t,k)*w(t,a,s,1)*np.sin(t)]; J=np.c_[cx+dx+I*w(t,a*1.4,2,s)*np.cos(t),cy+dy+I*w(t,a*1.4,2,s)*np.sin(t)]; return O,J,np.vstack([O,J[::-1]])
    O,J,A=ann(R0,I0,.010,.4); p.shape(O+[26,10],n=(.3,1,.1),flat=.66,outline=7.5,halo=7,**DO)
    p.shape(J,inks={'G':.8,'B':.5,'N':.5},flat=.9,gap=8,t0=.1,outline=0,halo=0,cross=.4)
    p.shape(A,n=(.16,1,.16),outline=0,halo=0,tone=[(B(el(cx,cy+R0*.93,R0*.6,30),26),-.2)],**dict(DO,light=(-.5,-.5,.7))); p.outline(O[:-1],7.5); p.outline(J[:-1],6)
    for m in range(NL):
        a=(2*np.pi*m-1.0)/NL; ray=lambda us,da=0:np.array([(cx+R0*u*math.cos(a+da),cy+R0*u*math.sin(a+da)) for u in us])
        p.fillK(lens(ray((.84,.88,.915)),15)); p.ink([ray((.86,.90,.945),.035)],3,(.2,.4))
    O2,J2,A2=ann(R0*.835,I0*1.2,.022,1.7,-5,-8,.12)
    hh=np.interp(t,np.linspace(0,2*np.pi,40),r.uniform(0,34,40))*np.clip(np.sin(t),0,1)**.5; O2=O2+np.c_[0*hh,hh]; A2=np.vstack([O2,J2[::-1]])
    p.shape(A2,n=(.14,1,.14),outline=0,halo=0,mix=(.14,.6),tone=[(B(el(cx+R0*.5,cy+R0*.45,R0*.36,R0*.3),50),.24),(B(el(cx,cy,I0*1.25,I0*1.25),16),.18)],**GL); p.outline(O2[:-1],6); p.outline(J2[:-1],5)
    gloss(p,[np.array([(cx-5+R0*.74*math.cos(a),cy-8+R0*.74*math.sin(a)) for a in np.linspace(3.55,4.15,20)])],15)
    M=p.lowmask([O2])-p.lowmask([J2]); M=gblur(np.clip(M,0,1),13/LR); out=[]; k=0
    while len(out)<92 and k<9000:
        k+=1; a=r.uniform(0,6.28); m=r.uniform(I0*1.2,R0*.84); x,y=cx-5+m*math.cos(a),cy-8+m*math.sin(a)
        if M[int(y/LR),int(x/LR)]<.95 or any(math.hypot(x-u,y-v)<47 for u,v in out): continue
        out.append((x,y)); ball(p,x,y,15*r.uniform(.85,1.15),COL[r.integers(0,len(COL))])
def hatch(p):
    """quello appena nato se la ride"""
    B=blob(p); cx,cy=846,1240
    p.shape(el(cx+20,1376,150,24),inks={'G':.95,'B':.55},flat=.8,gap=8,n=(.03,1,0),cross=.4,outline=0,halo=0,t0=.08)
    H=furry(el(cx,cy-104,100,96),18,10,.8,5,[(0,1)]); p.shape(H,n=(.12,1,.16),outline=6,halo=6,**YE)
    # guscio
    E=closed([(cx-116,cy-34,1),(cx-86,cy-62,1),(cx-62,cy-26,1),(cx-34,cy-58,1),(cx-6,cy-22,1),(cx+24,cy-56,1),(cx+52,cy-24,1),(cx+82,cy-60,1),(cx+114,cy-32,1),(cx+118,cy+30),(cx+92,cy+94),(cx+44,cy+130),(cx,cy+138),(cx-44,cy+130),(cx-92,cy+94),(cx-118,cy+30)],3)
    p.shape(E,inks={'B':(.55,.3),'W':.4,'G':.06},n=(.12,1,.12),gap=8,t0=.34,cross=.72,outline=6.2,halo=5,tone=[(B(el(cx,cy+124,70,16),12),-.2)])
    def band(q,ik):
        bb=p.bbox(q); a,b,c,e=bb; M=p.mask([q],bb)*p.mask([E],bb)
        for k_ in INKS: p.C[k_][b:e,a:c]=p.C[k_][b:e,a:c]*(1-M)+ik.get(k_,0)*M
    arc=lambda y,h:closed([(cx-130,cy+y,1),(cx-60,cy+y+16),(cx,cy+y+20),(cx+60,cy+y+16),(cx+130,cy+y,1),(cx+130,cy+y+h,1),(cx+60,cy+y+h+16),(cx,cy+y+h+20),(cx-60,cy+y+h+16),(cx-130,cy+y+h,1)],3)
    band(arc(6,12),{'Y':.95,'R':.15}); band(arc(66,12),{'Y':.95,'R':.15})
    for i in range(7):
        x=cx-96+i*32; y=cy+44+14*(1-((i-3)/3)**2)
        for a in range(5): p.shape(el(x+8*math.cos(a*1.257),y+8*math.sin(a*1.257),5.4,5.4,0,12),inks={'W':1},lines=False,outline=0,halo=0)
        p.shape(el(x,y,4.4,4.4,0,12),inks={'R':.9,'Y':.4},lines=False,outline=0,halo=0)
    # faccia che ride
    for x,y in ((cx-44,cy-132),(cx+26,cy-138)):
        e=lambda a,b,ox=0,oy=0:el(x+ox,y+oy,a,b); p.shape(e(27,31),inks={'W':1},flat=.08,lines=False,outline=4.8,halo=3); p.fillK(e(13,14.5,-9,-10)); p.white(e(4.5,4.5,-13,-15))
    p.shape(closed([(cx-52,cy-84,1),(cx-30,cy-98),(cx-6,cy-102),(cx+18,cy-96),(cx+36,cy-82,1),(cx+20,cy-50),(cx-10,cy-38),(cx-38,cy-52)],3),inks={'R':.85,'N':.4},flat=.5,gap=5,cross=None,outline=5.4,halo=2); p.shape(el(cx-8,cy-52,20,9),inks={'R':.6,'P':.8},lines=False,outline=3,halo=0)
    p.shape(closed([(cx-60,cy-84,1),(cx-40,cy-104),(cx-8,cy-114),(cx+26,cy-102),(cx+44,cy-80,1),(cx+16,cy-86),(cx-10,cy-88),(cx-36,cy-86)],3),n=(.1,1,.2),outline=5,halo=1,**OR)
    # cappello di guscio
    K=closed(tf("-84,18! -92,-24 -66,-74 -20,-98 28,-92 70,-62 88,-14 84,20! 60,-4! 38,24! 12,-4! -12,24! -36,-4! -60,24!",cx+6,cy-176,.95,10),3); p.shape(K,inks={'B':(.55,.3),'W':.4,'G':.06},n=(.12,1,.14),gap=8,t0=.34,cross=.72,outline=6,halo=5)
    for u,v in ((-44,-34),(-4,-56),(40,-36),(-12,-24)): p.shape(el(*tf(np.array([(u,v)]),cx+6,cy-176,.95,10)[0],9,9,0,18),inks={'Y':.95,'R':.15},lines=False,outline=0,halo=0)
    # aletta che indica
    q=closed(tf("28,10 20,-26 -14,-44 -52,-50! -96,-74 -112,-62! -84,-44 -70,-30! -90,-24 -86,-10! -62,-6 -58,8! -30,26 6,30",cx-88,cy-50,1.0,22),3); p.shape(q,n=(.4,1,.12),outline=5.4,halo=5,**YE); p.ink([tf("-40,-26 -16,-18 4,-4",cx-88,cy-50,1.0,22)],3.6,(.3,.4))
def bits(p):
    r=rng(12)
    for x,y in ((420,1386),(660,1398),(700,1372),(46,1400),(388,1404),(1010,1330),(1040,1392),(640,1350)):
        p.shape(el(x+3,y+8,13,4),inks={'G':.95,'B':.5},lines=False,outline=0,halo=0); ball(p,x,y,10,COL[r.integers(0,len(COL))])

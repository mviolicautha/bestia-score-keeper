"""La Merolla."""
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
FX,FY=520,720
FACE="96,986 74,860 88,700 142,540 244,404 384,322 540,296 700,316 836,392 926,516 972,676 982,850 964,990 900,1058 740,1078 540,1086 320,1080 164,1062"
def inset(P,k,dy=0): return (P-[FX,FY])*[k,k*.995]+[FX,FY+dy]
HX,HY=446,676
def draw(S):
    p=Press(1080,1440,S,seed=9)
    wall(p); table(p); loaf(p); hole(p); fat(p); thin(p); crumbs(p)
    return p
def wall(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; B=blob(p)
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    v=np.clip(np.hypot(xx-540,yy-560)/900,0,1)
    p.shape(full,inks={'R':.86,'Y':.30,'N':.10+.35*v,'B':.25*v},flat=0,tone=[(.22+.55*v,1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.66,n=(0,1,0),wob=.35)
    # parato: spighe in losanga
    for j in range(8):
        for i in range(-1,8):
            x=i*158+(j%2)*79+6; y=30+j*118
            if y>1000: continue
            T=lambda s:tf(s,x,y,.95)
            L=[]
            for k in range(3):
                for sg in (-1,1): L.append(closed(T(f"{sg*2},{-6-k*15}! {sg*13},{-15-k*15} {sg*14},{-28-k*15}! {sg*4},{-20-k*15}"),2))
            L.append(closed(T("0,-46! 6,-56 0,-72! -6,-56"),2))
            p.shape(L,inks={'Y':.85,'R':.35},lines=False,outline=0 if p.simple else 1.8,halo=0); p.ink([T("0,-44 0,-10 2,24")],3.2,(.1,.1)); 
def table(p):
    B=blob(p)
    # canovaccio bianco a righe blu
    q="-30,1010! 1110,1010! 1110,1470! -30,1470!"
    p.shape(q,inks={'W':.9,'N':.10,'B':.03},flat=.24,n=(0,1,0),gap=9,t0=.3,t1=1.1,cross=.9,outline=5,halo=3,tone=[(B("40,1000 1010,1000 1080,1130 860,1180 200,1176 0,1130",26),.62)])
    cl=closed(q); f=lambda u,y:540+(u-540)*(1+(y-1010)/1100)
    for u,w in ((-40,30),(0,9),(150,9),(190,30),(230,9),(390,9),(430,30),(470,9),(630,9),(670,30),(710,9),(870,9),(910,30),(950,9),(1080,9),(1115,30)):
        a=[(f(u,y),y) for y in (1010,1150,1300,1460)]; m=closed([(f(u-w/2,1010),1010,1),(f(u+w/2,1010),1010,1),(f(u+w/2,1460),1460,1),(f(u-w/2,1460),1460,1)])
        bb=p.bbox(m); A,B_,C_,D_=bb; M=p.mask([m],bb)
        for k_,v_ in (('B',.86),('W',.1),('N',.12)): p.C[k_][B_:D_,A:C_]=p.C[k_][B_:D_,A:C_]*(1-M)+v_*M
    p.shape("40,1072 300,1040 800,1040 1040,1066 1070,1110 900,1150 540,1160 200,1150 40,1120",inks={'B':.75,'N':.6,'R':.1},flat=.72,gap=8,n=(.03,1,0),cross=.5,n2=(1,.25,0),outline=0,halo=0,t0=.08)
    p.ink(["60,1240 240,1226 420,1250","40,1380 160,1360 300,1376"],3.4,(.4,.4))
CR=dict(inks={'Y':(.66,.10),'R':(.26,.40),'N':(.28,.45)},gap=8,t0=.26,t1=1.05,duty=.7,cross=.6)
def loaf(p):
    B=blob(p); r=rng(12)
    # il dietro della pagnotta: crosta con i tagli e la farina
    BODY=closed("90,900 78,690 130,500 230,340 370,228 550,180 740,196 900,284 1004,430 1050,620 1056,800 1038,950 1000,1030 900,1060 500,1070 150,1040")
    p.shape(BODY,n=(.35,1,.35),outline=7,halo=6,**CR)
    # spolverata di farina: opaca, a chiazze che seguono la cupola
    fl=0
    for k in range(26):
        u=(k+r.uniform(0,1))/26; a=math.radians(200+u*165); m=r.uniform(.86,1.02); x,y=566+470*m*math.cos(a),720+520*m*math.sin(a); fl=fl+B(el(x,y,r.uniform(40,90),r.uniform(8,20),math.degrees(a)+90+r.uniform(-10,10)),7)*r.uniform(.3,.75)
    bb=(0,0,p.w,p.h); f=p.up(np.clip(fl,0,.62),bb)*p.mask([BODY],bb); nz=noise(p.h,p.w,2*p.S,12*p.S,77); d=np.clip((f*1.05-nz)/.16+.5,0,1)*(f>.03)
    if p.simple: d=np.clip((f-.42)/.1,0,1)*.8
    p.K*=1-d*.55
    for k in INKS: p.C[k]=p.C[k]*(1-d)+{'W':.9,'Y':.14}.get(k,0)*d
    # i tagli del fornaio, aperti dal calore
    for q,w in (("430,232 500,262 548,300",34),("640,186 706,232 730,300",38),("836,262 868,330 862,404",36)):
        P=lens(q,w); p.shape(P,inks={'Y':(.55,.2),'W':.4,'R':(.10,.2)},flat=.42,n=(1,.5,.2),gap=6,t0=.25,cross=None,outline=4.5,halo=2); Q=opened(q); p.ink([Q+[-w*.32,w*.18]],6,(.3,.3)); p.ink([Q+[w*.10,-w*.05]],2.6,(.3,.4))
    p.ink(['962,452 978,476 976,506 992,530','1000,486 1010,520 1004,548','1028,640 1016,668 1026,700 1012,728','990,760 1006,790 1000,822','330,258 350,250 372,256','590,206 606,222 604,240'],4,(.3,.4))
    # la faccia tagliata: bordo di crosta, poi la mollica
    F=closed(FACE); p.shape(F,inks={'Y':.62,'R':.50,'N':.62},flat=.62,gap=5.5,n=(1,.6,0),t0=.2,cross=None,outline=7,halo=4)
    C=inset(F,.952,-6); C=C+np.c_[4*np.sin(np.arange(len(C))*.13),4*np.cos(np.arange(len(C))*.11)]
    edge=p.lowmask([C]); edge=np.clip(edge-gblur(edge,46/LR),0,1)*edge*1.8
    low=B("80,960 1000,960 960,1100 100,1100",50)
    p.shape(C,inks={'W':.95,'Y':np.clip(.16+.55*edge+.10*low,0,1),'R':.01+.16*edge,'N':.05+.12*low},n=(.12,1,.02),gap=9,t0=.42,t1=1.2,duty=.55,cross=None,mix=(.16,.8),tone=[(edge,.36),(low,.22)],outline=3,halo=0)
    # alveoli
    H=[]; 
    def free(x,y,a):
        if ((x-HX)/318)**2+((y-HY)/322)**2<1: return False
        q=np.array((x,y)); t=(q-[FX,FY])/.952+[FX,FY]; ang=math.atan2(t[1]-FY,t[0]-FX)
        D=np.hypot(*(C-q).T).min(); 
        return D>a*1.05+16 and all(math.hypot(x-u,(y-v)*1.2)>a+c+10 for u,v,c in H)
    m=p.lowmask([C]); 
    for size,cnt in ((62,3),(46,8),(34,14),(24,26),(15,44),(9,70)):
        k=0; tr=0
        while k<cnt and tr<900:
            tr+=1; x,y=r.uniform(100,970),r.uniform(310,1060); a=size*r.uniform(.85,1.2)
            if m[int(y/LR),int(x/LR)]>.9 and free(x,y,a): H.append((x,y,a)); k+=1
    for x,y,a in H:
        if p.simple and a<14: continue
        ang=math.degrees(math.atan2(y-980,(x-520)*.9))+90; b=a*r.uniform(.52,.8)
        P=blobby(x,y,a,b,ang+r.uniform(-20,20),r,7 if a<20 else 9)
        if a<14: p.shape(P,inks={'Y':.65,'R':.22,'N':.45},flat=.7,lines=False,outline=2.6,halo=0); continue
        p.shape(P,inks={'Y':(.42,.25),'R':(.03,.28),'N':(.02,.42),'W':(.7,-.5)},n=(.2,1,-.12),gap=6,t0=.34,t1=1.05,duty=.66,cross=.95,light=(.50,.60,.55),puff=.9,outline=0,halo=0)
        Q=np.vstack([P,P[:1]]); c=P.mean(0); s=((Q-c)@np.array((-.55,-.83)))>-.15*b; 
        i0=int(np.argmax(~s)); R_=np.roll(np.arange(len(P)),-i0); up=[i for i in R_ if ((P[i]-c)@np.array((-.55,-.83)))>-.1*b]
        if len(up)>6: p.ink([P[up]],4.6 if a>28 else 3.4,(.25,.25))
        dn=[i for i in np.roll(np.arange(len(P)),-up[0] if up else 0) if ((P[i]-c)@np.array((-.55,-.83)))<-.35*b]
        if len(dn)>6 and a>20: p.ink([P[dn]],2.4,(.4,.4))
    # briciolosita': puntini e unghiate
    d=[]
    for i in range(220):
        x,y=r.uniform(110,960),r.uniform(320,1050)
        if m[int(y/LR),int(x/LR)]>.95 and all(math.hypot(x-u,y-v)>c+9 for u,v,c in H) and ((x-HX)/290)**2+((y-HY)/292)**2>1:
            q=r.uniform(4,9); t=r.uniform(0,6.28); d.append([(x-q*math.cos(t),y-q*math.sin(t)),(x,y+2),(x+q*math.cos(t),y+q*math.sin(t))])
    if not p.simple: p.ink(d,2.4,(.3,.4))
def bites(rx,ry,n,r,k):
    """bordo rosicchiato: archetti di morsi"""
    a=np.sort(np.linspace(0,2*np.pi,n+1)[:-1]+r.uniform(-.07,.07,n)); V=[np.array((HX+rx*r.uniform(.95,1.05)*math.cos(t),HY+ry*r.uniform(.95,1.05)*math.sin(t))) for t in a]; out=[]
    for i in range(n):
        A,C=V[i],V[(i+1)%n]; M=(A+C)/2; o=(M-[HX,HY])/np.hypot(*(M-[HX,HY])); L=np.hypot(*(C-A))
        out+=[(*A,1),tuple(A*.75+C*.25+o*L*k*.8),tuple(M+o*L*k),tuple(A*.25+C*.75+o*L*k*.8)]
    return closed(out,3)
def hole(p):
    r=rng(3); O=bites(274,276,19,r,.30)
    p.shape(O,inks={'W':.8,'Y':(.34,.3),'N':(.0,.4),'R':(.02,.1)},n=(.3,1,-.03),gap=7,t0=.3,cross=.8,light=(.5,.62,.4),flat=.36,outline=6,halo=3)
    r=rng(3); I=bites(244,246,19,r,.24)+[8,12]
    p.shape(I,inks={'N':(.75,.3),'R':.55,'Y':.4,'B':(.1,.3)},n=(.1,1,-.6),gap=8,t0=.0,t1=.9,duty=.82,cross=.3,light=(.5,.62,.35),outline=4,halo=0,tone=[(1,.22)])
GR=dict(inks={'N':(.34,.42),'B':(.16,.30),'W':(.5,-.4)},gap=7,t0=.34,t1=1.05,duty=.66,cross=.72)
BL=dict(inks={'W':(1,-.3),'Y':(.06,.2),'N':(0,.3)},gap=8,t0=.42,t1=1.15,duty=.6,cross=.9)
PK=dict(inks={'P':(.72,.2),'R':(.14,.34)},gap=5.5,t0=.42,t1=1.1,duty=.6,cross=None)
def paw(p,T,k=1.0,fingers=((-22,-34),(0,-42),(22,-34)),sty=PK):
    for x,y in fingers: p.shape(T(tube([(x*.4,0),(x,y)],[17*k,19*k],n=24)),outline=4,halo=2,**sty)
    p.shape(T(el(0,4,24*k,20*k)),outline=0,halo=0,**sty)
def fat(p):
    B=blob(p); T=lambda s:tf(s,HX+2,HY+36,1.0)
    # coda che pende fuori dal buco
    q="150,120 206,176 214,236 172,262 142,236 164,212"
    p.shape(T(tube(q,[24,20,17,13,9,5])),n=(1,.3,.4),outline=5,halo=4,**PK)
    p.ink([T([(a[0]-5,a[1]-4),(a[0]+5,a[1]+3)]) for a in opened(q,4)[14:-8:7]],2.6,(.2,.2))
    # orecchie
    for cx,cy,rx,ry,ro in ((-128,-232,78,84,-14),(120,-244,80,86,16)):
        p.shape(T(el(cx,cy,rx,ry,ro)),n=(1,.4,.5),outline=6,halo=5,**GR); p.shape(T(el(cx+(4 if cx<0 else -4),cy+8,rx*.70,ry*.72,ro)),n=(1,.3,-.4),light=(.5,.6,.5),outline=3.4,halo=0,**PK)
    # corpo a pera e pancia
    p.shape(T("-90,-90 -150,-20 -180,70 -160,150 -90,190 10,198 110,186 170,140 182,60 150,-24 90,-90 0,-110"),n=(.1,1,.2),outline=6.5,halo=5,**GR)
    BEL=closed(T("0,-78 74,-58 126,4 146,76 124,142 60,178 -6,184 -72,176 -130,138 -146,70 -124,0 -72,-58"))
    p.shape(BEL,n=(.08,1,.16),outline=5,halo=2,tone=[(B(T(el(-30,20,80,70)),24),-.2),(B(T(el(0,170,110,40)),18),-.34)],**BL)
    p.ink([T("2,88 10,96 6,108 -4,108")],5,(.2,.4)); p.ink([T("-14,84 2,76 20,84"),T("-96,-10 -112,40 -104,96"),T("104,20 116,60 104,110")],3,(.3,.4))
    # zampe di dietro, suole verso di noi
    for f,cx in ((0,-118),(1,122)):
        F=lambda s:T(tf(s,cx,172,1.0,-16 if not f else 14,bool(f)))
        p.shape(F("-40,-60 6,-66 40,-40 46,4 30,34 -30,36 -52,4"),n=(.1,1,.5),outline=5.5,halo=4,**GR)
        for i,(x,y) in enumerate(((-34,-34),(-12,-50),(12,-50),(34,-36))): p.shape(F(tube([(x*.7,0),(x,y)],[20,24],n=24)),outline=4.4,halo=3,**PK)
        p.shape(F("-36,-6 -20,-24 20,-24 36,-6 34,26 20,56 0,64 -20,56 -34,26"),n=(.1,1,.1),outline=0,halo=0,tone=[(B(F(el(0,50,40,22)),10),-.35)],**PK)
        p.ink([F("-37,-10 -36,20 -20,56 0,65 20,56 36,20 37,-10")],5.5,(.12,.12)); p.ink([F("-14,14 0,6 14,14"),F("-12,40 0,46 12,40")],3,(.3,.3))
    # testa
    hd=closed(T("0,-292 62,-280 104,-236 124,-180 150,-134 142,-88 96,-62 40,-50 0,-48 -40,-50 -96,-62 -142,-88 -150,-134 -124,-180 -104,-236 -62,-280"))
    p.shape(hd,n=(.1,1,.42),outline=6.5,halo=5,tone=[(B(T("-60,-80 60,-80 50,-40 -50,-40"),12),-.2)],**GR)
    p.ink([T("-14,-288 -10,-268 -4,-254"),T("4,-292 6,-272 6,-256"),T("20,-286 18,-268 16,-254")],4,(.2,.5))
    # guance piene
    for s_ in (-1,1):
        p.shape(T(el(s_*62,-112,70,56,s_*8)),n=(.1,1,.14),outline=0,halo=0,tone=[(B(T(el(s_*62,-66,66,22)),10),-.3)],tint={'P':B(T(el(s_*84,-108,34,26)),12)*.8,'R':B(T(el(s_*84,-108,30,22)),12)*.32},**BL)
    p.ink([T("-14,-140 -58,-168 -112,-156 -132,-116 -112,-76 -66,-58 -18,-70"),T("14,-140 58,-168 112,-156 132,-116 112,-76 66,-58 18,-70")],4.6,(.3,.3))
    # bocca beata coi dentoni
    p.shape(T("-15,-92! 0,-88 15,-92! 14,-56! 0,-54 -14,-56!"),inks={'W':1,'Y':.1},lines=False,outline=4,halo=2); p.ink([T("0,-88 0,-56")],3,(0,0))
    p.ink([T("-62,-104 -46,-88 -20,-86 0,-100 20,-86 46,-88 62,-104")],6,(.2,.2)); p.ink([T("0,-126 0,-100")],4,(0,0))
    N=closed(T("0,-160 26,-154 32,-138 16,-122 0,-118 -16,-122 -32,-138 -26,-154")); p.shape(N,inks={'R':(.66,.25),'P':.6},n=(.1,1,.5),gap=5,t0=.4,cross=None,outline=5,halo=2); gloss(p,[T("-16,-144 -8,-151 4,-152")],8)
    # occhi satolli, guardano in basso a destra
    for s_ in (-1,1):
        cx=s_*46; e=lambda a,b,ox=0,oy=0:T(el(cx+ox,-196+oy,a,b))
        E=e(36,40); p.shape(E,inks={'W':1},flat=.08,lines=False,outline=5,halo=3)
        p.fillK(e(15,17,16,16)); p.white(e(5,5,11,9))
        lid=closed(T(f"{cx-39},-190! {cx-34},-222 {cx},-242 {cx+34},-222 {cx+39},-190! {cx+20},-199 {cx-20},-203!")); p.shape(lid,n=(.1,1,.4),outline=0,halo=0,**GR); p.ink([T(f"{cx-42},-188 {cx-20},-202 {cx+20},-199 {cx+42},-186")],8,(.15,.15)); p.ink([T(f"{cx-38},-194 {cx-32},-226 {cx},-243 {cx+32},-226 {cx+38},-194")],4,(.15,.15))
    p.ink([T("-86,-262 -56,-272 -30,-262"),T("30,-264 58,-276 88,-264")],8,(.3,.4))
    wh=[T(q) for q in ("-70,-122 -140,-150 -216,-146","-70,-112 -150,-116 -222,-96","-66,-102 -140,-84 -200,-50","70,-122 140,-152 214,-152","70,-112 150,-118 222,-100","66,-102 140,-84 202,-56")]
    for q in wh: 
        p.strand([q],3.4,1.6,(.05,.6),inks={'W':1})
    # braccio sulla pancia
    p.shape(T(tube("-132,-50 -166,10 -140,58 -84,62",[58,60,50,40])),n=(1,.6,.4),outline=5.5,halo=4,**GR)
    P=lambda s:T(tf(s,-74,60,1.0,100)); paw(p,P)
    p.ink([P("-24,0 -20,22 0,26 22,20 25,0")],4,(.2,.2))
    # braccio col pezzo di mollica
    p.shape(T(tube("130,-54 176,-10 216,-30 226,-70",[58,56,48,40])),n=(1,.8,.4),outline=5.5,halo=4,**GR)
    r=rng(5); P=blobby(HX+248,HY-96,72,54,-20,r,11,.14)
    p.shape(P,inks={'W':(1,-.2),'Y':(.22,.3),'N':(.02,.3)},n=(.1,1,.4),gap=7,t0=.40,cross=.9,outline=5.5,halo=5)
    for x,y,a in ((-24,-14,13),(16,-22,10),(30,8,14),(-6,14,9),(-40,10,8)): p.shape(blobby(HX+248+x,HY-96+y,a,a*.7,-20,r),inks={'Y':.62,'N':.4,'R':.15},flat=.6,lines=False,outline=2.8,halo=0)
    Q=lambda s:T(tf(s,232,-72,1.0,8)); paw(p,Q,fingers=((-26,-26),(-6,-38),(16,-36))); p.ink([Q("-24,0 -20,22 0,26 22,20 25,0")],4,(.2,.2))
def thin(p):
    """il topo secco, di sotto, con la ciotola tesa"""
    B=blob(p); T=lambda s:tf(s,872,1378,1.18)
    p.shape("660,1376 800,1358 960,1360 1090,1380 1090,1404 900,1416 720,1404",inks={'B':.75,'N':.6},flat=.72,gap=7,n=(.03,1,0),cross=.5,n2=(1,.25,0),outline=0,halo=0,t0=.08)
    q="36,-70 90,-36 134,-60 132,-120 104,-156 128,-190 160,-176"
    p.shape(T(tube(q,[16,14,12,10,8,5])),n=(1,.3,.4),outline=4.6,halo=4,**PK)
    # gambe stecchite, ginocchia nodose
    for dx in (18,-18):
        p.shape(T(tube([(dx*.8,-104),(dx+(10 if dx>0 else -12),-56),(dx-2,-8)],[26,15,20,13,14])),n=(1,.3,.4),outline=4.6,halo=3,**GR)
        [p.shape(T(tf(tube([(-26,y0),(x1,y1)],[15,17],n=20),dx,0)),outline=4,halo=2,**PK) for y0,y1,x1 in ((-10,-13,-56),(-4,-3,-62),(1,6,-54))]; p.shape(T(tf("18,-14 -6,-22 -34,-15 -38,0 -30,10 8,9 22,-2",dx,0)),outline=0,halo=0,n=(.1,1,.2),**PK); p.ink([T(tf("-34,-17 -6,-22 18,-14 22,-2 8,9 -30,10",dx,0))],4.6,(.1,.1))
    # corpicino: costole fuori, pancia dentro
    b=closed(T("-10,-264 26,-258 50,-226 54,-186 40,-158 24,-136 30,-112 28,-92 4,-84 -20,-90 -26,-110 -14,-136 -20,-158 -46,-184 -54,-216 -38,-250"))
    p.shape(b,n=(.1,1,.3),outline=5.5,halo=5,**GR)
    p.shape(T("-30,-246 6,-248 24,-222 24,-188 10,-162 4,-138 8,-114 -2,-96 -14,-98 -18,-114 -6,-138 -12,-162 -36,-188 -44,-216"),flat=.2,lines=False,outline=2.6,halo=0,**{'inks':BL['inks']})
    p.ink([T(s) for s in ("-42,-222 -14,-212 24,-222","-38,-202 -12,-192 24,-202","-28,-182 -10,-173 18,-182","-14,-164 -4,-158 10,-164")],5,(.25,.25)); p.ink([T(s) for s in ("30,-224 40,-216 48,-218","30,-206 42,-198 50,-202","27,-188 38,-180 47,-184")],3.4,(.3,.4)); p.ink([T("-6,-116 -3,-112 -6,-108")],3.4,(.2,.3))
    H=lambda s:T(tf(s,-2,-314,1.0,4))
    p.shape(T(tube([(-6,-246),(-4,-286)],[34,38])),n=(.1,1,.2),outline=5,halo=3,**GR)
    p.shape(H(el(-40,-122,40,48,-16)),n=(1,.4,.3),outline=5,halo=4,**GR); p.shape(H(el(-43,-121,26,33,-16)),n=(1,.3,.1),outline=3,halo=0,**PK)
    hd=closed(H("70,-10 66,-48 36,-78 -8,-88 -50,-86 -92,-92 -122,-98 -134,-82 -116,-62 -96,-40 -70,-14 -40,20 -14,42 26,40 56,22"))
    p.shape(hd,n=(.2,1,.2),outline=6,halo=5,tone=[(B(H(el(0,40,60,16)),10),-.3)],**GR)
    p.shape(H(el(68,-64,52,58,18)),n=(1,.4,.3),outline=5.5,halo=4,**GR); p.shape(H(el(66,-60,35,41,18)),n=(1,.3,.1),outline=3.2,halo=0,**PK)
    # muso, bocca aperta ad aspettare
    p.shape(H("-56,-4! -88,-32 -112,-64! -98,-66 -70,-52 -40,-20 -30,8!"),inks={'R':.85,'N':.4},flat=.5,gap=5,cross=None,outline=5,halo=1)
    p.shape(H("-50,0! -40,-14 -54,-30 -68,-34 -72,-20!"),inks={'R':.55,'P':.8},lines=False,outline=3,halo=0)
    p.shape(H("-114,-64! -104,-44! -90,-56!"),inks={'W':1},lines=False,outline=3,halo=0)
    p.shape(H(el(-128,-92,17,14,-20)),inks={'R':(.6,.2),'P':.6},gap=5,cross=None,outline=4.4,halo=2); gloss(p,[H("-138,-94 -132,-100 -126,-101")],5)
    for cx,cy,rx,ry in ((-52,-82,21,27),(-8,-66,29,34)):
        p.shape(H(el(cx,cy,rx,ry,-12)),inks={'W':1},flat=.08,lines=False,outline=4.6,halo=3); p.fillK(H(el(cx-9,cy-11,rx*.42,ry*.42))); p.white(H(el(cx-12,cy-15,rx*.15,ry*.15)))
    p.ink([H("-24,-114 2,-116 20,-100")],5.5,(.3,.4)); p.ink([H("20,-24 10,-12 -6,-12"),H("22,-16 12,-4 0,-3")],3,(.3,.4))
    p.ink([H("-88,-72 -108,-112 -100,-146"),H("-82,-74 -88,-120 -76,-150"),H("-60,-40 -40,-20 -4,-10"),H("-64,-34 -46,-10 -18,2")],3,(.05,.6))
    # braccine e ciotola
    p.shape(T(tube("-28,-240 -70,-226 -118,-262",[20,16,15])),n=(.3,1,.4),outline=4.4,halo=3,**GR)
    w=dict(inks={'B':(.5,.4),'W':(.6,-.3)},gap=6,t0=.32,cross=.8); D=lambda s:T(tf(s,-12,-34,1.05))
    p.shape(D("-204,-268! -194,-230 -166,-210 -134,-210 -104,-230 -94,-268! -148,-256"),n=(.1,1,.3),outline=5.2,halo=4,**w); p.shape(D("-166,-212! -134,-212! -130,-202! -170,-202!"),outline=4,halo=2,lines=False,inks=w['inks'])
    p.shape(D(el(-149,-268,55,13)),inks={'B':.7,'N':.8,'R':.3},flat=.95,gap=5,cross=None,outline=4.6,halo=0)
    for x,y in ((-158,-264),(-140,-262)): p.shape(D(el(x,y,7,5)),inks={'W':.95,'Y':.2},lines=False,outline=2.6,halo=0)
    p.shape(T(tube("34,-236 12,-196 -40,-200 -122,-252",[25,19,16,15])),n=(.3,1,.4),outline=4.6,halo=4,**GR)
    for x,y in ((-122,-256),(-126,-273)): p.shape(T(tube([(x+10,y+4),(x-15,y-4)],[15,13],n=20)),outline=3.6,halo=2,**PK)
def crumbs(p):
    r=rng(8)
    # il fagotto del poveraccio
    p.shape("120,1340 220,1322 330,1330 470,1300 480,1312 350,1352 230,1366 130,1358",inks={'B':.75,'N':.6},flat=.72,gap=7,n=(.03,1,0),cross=.5,n2=(1,.25,0),outline=0,halo=0,t0=.08)
    p.shape(tube([(150,1262),(300,1290),(470,1300)],[17,18,15]),inks={'N':(.5,.3),'Y':.6,'R':.2},n=(.1,1,.3),gap=5.5,t0=.3,outline=5,halo=4); p.ink(["340,1290 390,1296 430,1296"],2.8,(.3,.4))
    rd=dict(inks={'R':(.92,.12),'Y':.35,'B':(0,.2)},gap=6.5,t0=.30,t1=1.05,cross=.65)
    for q in ("232,1262! 214,1226 176,1212 150,1222! 176,1238 190,1262 216,1276!","240,1260! 262,1222 296,1210 318,1222! 296,1236 286,1262 256,1276!"): p.shape(q,n=(1,.6,.3),outline=5,halo=4,**rd)
    G=closed("236,1262 284,1274 314,1306 312,1340 272,1354 218,1356 168,1350 142,1324 154,1290 190,1268"); p.shape(G,n=(.15,1,.2),outline=5.8,halo=5,**rd)
    for x,y in ((180,1300),(222,1288),(270,1296),(200,1332),(248,1324),(292,1326),(164,1328),(300,1300)): p.shape(el(x,y,7.5,6.5),inks={'W':1},lines=False,outline=0,halo=0)
    p.ink(["236,1276 224,1296 204,1310","244,1276 252,1296 270,1310"],4,(.15,.5)); p.shape(el(238,1264,19,14,8),n=(.2,1,.4),outline=5,halo=1,**rd)
    for x,y,k in ((726,690,13),(748,748,9),(704,790,8),(730,836,13),(690,880,9),(672,934,10),(560,1180,14),(600,1204,9),(520,1216,8),(150,1184,10),(980,1210,10),(1010,1236,7),(660,1260,9)):
        if y>1100: p.shape(el(x+4,y+k*.7,k*1.3,k*.4),inks={'B':.8,'N':.6},flat=.9,gap=5,outline=0,halo=0,lines=False)
        p.shape(blobby(x,y,k,k*.8,r.uniform(0,90),r,7,.2),inks={'W':.95,'Y':.28},flat=.2,lines=False,outline=3.4,halo=3)
    p.ink(["722,722 723,742 722,762","732,794 733,808 732,820","690,846 690,858 689,868","674,900 674,912 673,922"],3.4,(.3,.3))

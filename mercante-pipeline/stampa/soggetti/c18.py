"""La Ciaccia coi Friccioli."""
from stampa import *
from arnesi import *
_tf=tf
def tf(P,*a,**k):   # come tf, ma accetta anche il risultato di un altro tf
    if isinstance(P,list): P=' '.join(f"{q[0]},{q[1]}"+('!' if len(q)>2 and q[2] else '') for q in P)
    return _tf(P,*a,**k)
def el(cx,cy,rx,ry,rot=0,n=50):
    t=np.linspace(0,2*np.pi,n+1)[:-1]; x,y=rx*np.cos(t),ry*np.sin(t); c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); return np.c_[cx+x*c-y*s,cy+x*s+y*c]
def lens(q,w):
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def gloss(p,qs,w=9):
    for q in qs: p.white(lens(q,w))
AX,AY,RI,RO=540,600,425,528      # arco del forno
def draw(S):
    p=Press(1080,1440,S,seed=18); B=p.blob
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    # intonaco azzurrino, scaldato dal fuoco
    d=np.clip((np.hypot(xx-AX,yy-AY)-RO)/260,0,1)
    p.shape(full,inks={'B':.30+.45*d,'G':.10+.15*d,'Y':.35-.25*d},flat=0,tone=[(.30+.30*d,1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.62,n=(0,1,0),wob=.7)
    mazzetto(p); oven(p,xx,yy); shelf(p); ciaccia(p); boy(p); return p
def oven(p,xx,yy):
    r=rng(18); B=p.blob
    A=lambda R,a:(AX+R*math.cos(a),AY+R*math.sin(a))
    # mattoni dell'arco, uno a uno
    N=17
    for i in range(N):
        a0=math.pi+i/N*math.pi; a1=a0+math.pi/N; e=.010; R1=RO+r.uniform(-9,9); q=[(*A(RI,a0+e),1),(*A(R1,a0+e),1),A(R1,(a0+a1)/2),(*A(R1,a1-e),1),(*A(RI,a1-e),1),A(RI,(a0+a1)/2)]
        v=r.uniform(-.12,.12); p.shape(q,inks={'R':(.60+v,.3),'Y':.5,'N':(.10,.3),'B':(0,.1)},n=(math.cos(a0+.1),math.sin(a0+.1),.5),gap=7,t0=.28,t1=1.05,cross=.75,outline=4.5,halo=2,tone=[(1,v*.6)])
    for f in (0,1):
        for j in range(6):
            y=AY+4+j*84; x0,x1=(AX-RO-6+r.uniform(-6,6),AX-RI) if not f else (AX+RI,AX+RO+6+r.uniform(-6,6)); v=r.uniform(-.12,.12)
            p.shape(f"{x0},{y}! {x1},{y}! {x1},{y+78}! {x0},{y+78}!",inks={'R':(.60+v,.3),'Y':.5,'N':(.10,.3),'B':(0,.1)},n=(.1,1,.4),gap=7,t0=.28,t1=1.05,cross=.75,outline=4.5,halo=2,tone=[(1,v*.6)])
    # bocca nera, con la volta rischiarata
    M=np.array([A(RI-6,a) for a in np.linspace(math.pi,2*math.pi,70)]+[(AX+RI-6,1140),(AX-RI+6,1140)])
    glow=np.exp(-(((xx-520)/300)**2+((yy-560)/230)**2))
    p.shape(M,inks={'N':1.0-.5*glow,'R':.55+.4*glow,'Y':.15+.8*glow,'B':.55*(1-glow)},flat=0,tone=[(1.08-.62*glow,1)],gap=9,t0=.12,t1=1.05,cross=.72,outline=6,halo=2,phi=lambda X,Y,Z:np.hypot(X-AX,(Y-AY)*1.0)/9,phi2=lambda X,Y,Z:np.arctan2(Y-AY-200,X-AX)*30)
    # la catasta che arde
    for q in ("196,560! 420,470! 440,510! 220,610!","880,560! 660,474! 640,512! 850,612!"): p.shape(q,inks={'N':.9,'R':.6,'B':.3},n=(1,.4,0),flat=.9,gap=6,outline=4,cross=None)
    fl=[("300,620! 236,560 226,470 262,400 254,330 214,270! 300,300 336,370 330,430! 352,390 350,330 330,280! 410,350 420,440 396,520 390,620!",.0),
        ("690,620! 650,540 660,450 700,390 690,320 664,276! 740,310 770,380 762,440! 790,410 792,366 780,320! 850,390 860,480 830,560 800,620!",.0),
        ("410,620! 370,540 384,440 440,360 446,270 410,190! 500,230 540,310 530,390! 560,350 562,300 550,240! 640,320 668,430 640,530 610,620!",.0)]
    for q,_ in fl:
        P=closed(q,3); c=P.mean(0); p.shape(P,inks={'R':(.86,.14),'Y':(.80,-.3),'B':(0,.12)},n=(1,.25,.35),gap=7,t0=.40,t1=1.1,cross=.85,outline=5,halo=3)
        lo=np.array([c[0],600.]); 
        for k,ik in ((.70,{'R':.38,'Y':.95}),(.38,{'Y':.55,'W':.4,'R':.03})): p.shape((P-lo)*[k*.92,k]+lo+[0,8],inks=ik,n=(1,.25,.3),gap=7,t0=.55,t1=1.3,duty=.4,cross=None,lines=k>.5,outline=0 if k<.5 else 3,halo=0)
    for x,y,s in ((250,330,7),(340,262,6),(612,216,7),(690,250,8),(800,292,6),(870,420,7),(186,440,6),(896,500,6),(560,206,5)): p.shape(el(x,y,s*.7,s*1.3,20),inks={'Y':.95,'R':.35},lines=False,outline=0,halo=2)
def mazzetto(p):
    # rosmarino appeso a seccare
    p.ink(["985,-10 985,34"],5,(0,0)); r=rng(6); st=[]
    for a in np.linspace(-46,46,9):
        L=r.uniform(120,150); q=[(985+math.sin(math.radians(a))*L*u*(.55+.45*u),36+math.cos(math.radians(a))*L*u) for u in np.linspace(0,1,8)]; st.append((a,q))
    for a,q in sorted(st,key=lambda t:-abs(t[0])):
        q=opened(q,4); lv=[]
        for i in range(6,len(q)-1,3):
            for sg in (-1,1): 
                b=math.radians(90-a+sg*38); lv.append(lens([tuple(q[i]),(q[i][0]+9*math.cos(b),q[i][1]+9*math.sin(b)),(q[i][0]+20*math.cos(b),q[i][1]+20*math.sin(b))],7))
        p.shape(lv,inks={'G':.80,'Y':.45,'B':.10},lines=False,outline=0 if p.simple else 1.8,halo=1); p.ink([q],3,(0,.3))
    p.shape("962,30 985,24 1008,30 1010,52 985,58 960,52",inks={'Y':.7,'N':.3},gap=5,n=(.1,1,.3),outline=4,halo=2,cross=None)
def shelf(p):
    r=rng(5); B=p.blob
    # muro sotto e lastra di pietra
    p.shape("-20,1140! 1100,1140! 1100,1470! -20,1470!",inks={'B':.4,'N':.5},flat=.95,gap=7,outline=0,halo=0,t0=.1)
    for j in range(4):
        x=-60-(j%2)*80
        while x<1090:
            w=r.uniform(140,190); y=1196+j*64; v=r.uniform(-.12,.12)
            p.shape(f"{x},{y}! {x+w},{y}! {x+w},{y+57}! {x},{y+57}!",inks={'R':(.56+v,.3),'Y':.45,'N':(.16,.3),'B':(.05,.15)},n=(.05,1,.35),gap=7,t0=.22,t1=1.0,cross=.7,outline=4,halo=2,tone=[(1,.10+v*.6),(B("0,1190 1080,1190 1080,1240 0,1240",14),.35)]); x+=w+7
    p.shape("-30,1096! 1110,1096! 1110,1190! -30,1190!",inks={'N':(.22,.4),'B':(.10,.3),'W':.4},n=(.02,1,.4),gap=8,t0=.3,t1=1.1,cross=.75,outline=5.5,halo=4,tone=[(B("100,1080 900,1060 960,1190 120,1200",22),.42)])
    # pala di legno
    wd=dict(inks={'Y':(.55,.15),'N':(.35,.4),'R':(.12,.2)},gap=8,t0=.24,t1=1.05,cross=.72,outline=5.5,halo=4)
    p.shape("330,1180! 430,1196! 250,1480! 130,1480!",inks={'R':.7,'N':.8,'B':.4},flat=1.0,gap=7,n=(.05,1,0),cross=.4,outline=0,halo=0,t0=.08)
    p.shape("270,1090! 372,1130! 150,1480! 40,1480!",n=(1,.45,.3),**wd); p.ink(["318,1120 220,1280 110,1460","290,1130 180,1300 80,1450"],3,(.2,.3))
    p.shape("66,840 76,980 130,1100 236,1176 400,1206 600,1192 760,1140 850,1070 700,900 400,700",n=(.5,1,.1),flat=.55,**wd)
TEAR="998,752! 976,786 948,776 938,818! 910,822 906,856 872,850! 870,894 838,904 844,938! 812,946 814,986 782,990 778,1052!"
def ciaccia(p):
    r=rng(41); B=p.blob
    tear=opened(TEAR,4); out="778,1052! 716,1084 640,1086 560,1116 470,1112 380,1132 290,1106 214,1092 160,1036 136,970 104,910 118,830 106,752 146,676 214,618 300,614 372,584 460,590 540,560 640,570 720,546 820,556 900,548 962,590 976,660 1000,700 998,752!"
    top=np.vstack([opened(out,4)[:-1],tear[:-1]])
    gold=dict(inks={'Y':(.90,.05),'R':(.05,.46),'N':(0,.34)},halo=5)
    # fianco: crosta davanti, poi la mollica dello strappo
    ob=opened(out,4); fr=ob[:int(np.argmin(ob[:,0]))+4]; p.shape(np.vstack([fr,(fr+np.c_[0*fr[:,0],62-22*np.linspace(0,1,len(fr))**3])[::-1]]),n=(.05,1,.2),gap=7,t0=.16,t1=1.0,cross=.62,outline=6.5,tone=[(1,.12)],**gold)
    cr=np.vstack([tear,(tear+[10,62])[::-1]]); p.shape(cr,inks={'W':(1,-.2),'Y':(.16,.3),'N':(0,.25)},n=(1,.3,.1),flat=.22,gap=7,t0=.3,cross=None,outline=5.5,halo=4)
    hs=[]
    for i in range(34):
        u=r.random(); c=tear[int(u*(len(tear)-1))]+[r.uniform(2,8),r.uniform(17,44)]; k=r.uniform(3.5,8); hs.append((c,k))
    for c,k in hs: p.shape(el(c[0],c[1],k*1.2,k*.8,r.uniform(-40,10),16),inks={'Y':.62,'N':.30,'R':.10},lines=False,outline=2.6,halo=0)
    p.ink([tear+[9,56]],7,(.02,.02))
    # faccia di sopra
    rim=p.lowmask(top); rim=np.clip(rim-gblur(rim,34/LR),0,1)*rim*1.7
    bl=sum(B(el(x,y,a,b),16)*k for x,y,a,b,k in ((250,760,60,30,.5),(620,640,80,26,.45),(850,700,60,30,.5),(400,1040,90,30,.55),(700,980,70,36,.5),(180,920,40,60,.5),(520,840,60,30,.35)))
    p.shape(top,n=(.16,1,.05),gap=9,t0=.38,t1=1.15,duty=.6,cross=.8,outline=6.5,puff=1.0,mix=(.18,.66),tone=[(rim,.42),(bl,.16)],tint={'R':rim*.45+bl*.26,'N':rim*.24+bl*.04},**gold)
    P=p.last
    # ditate
    D=[]
    for j,(y,x0,x1,n) in enumerate([(642,300,880,5),(730,206,916,6),(824,196,830,5),(920,206,770,5),(1022,290,680,4)]):
        for i in range(n):
            u=(i+.5*(0 if j%2 else .0))/(n-1); D.append((x0+(x1-x0)*u+r.uniform(-24,24),y+(0.5-u)*44+r.uniform(-16,16),r.uniform(30,50)*(.84+.06*j),r.uniform(17,26)*(.80+.08*j)))
    for x,y,a,b in D:
        E=el(x,y,a,b,-5); p.shape(E,inks={'Y':(.80,.1),'R':(.16,.42),'N':(.02,.34)},n=(.16,1,-.35),gap=7,t0=.46,t1=1.2,duty=.6,cross=None,puff=.7,outline=0,halo=0,light=(.50,.66,.56))
        t=np.linspace(math.pi*.86,math.pi*1.86,24); p.ink([np.c_[x+a*np.cos(t),y+b*np.sin(t)-1]],4.2,(.35,.4)); t=np.linspace(.15,math.pi*.62,14); p.ink([np.c_[x+a*1.0*np.cos(t),y+b*1.0*np.sin(t)+1]],2.8,(.4,.4))
        gloss(p,[np.c_[x+a*.66*np.cos(t)+2,y+b*.62*np.sin(t)]],5.5)
    gloss(p,["150,830 160,750 214,684","234,664 262,646 290,632","660,574 760,568 830,574"],12)
    # friccioli lustri
    F=[]
    def ok(x,y):
        q=(x-540,y-836+(x-540)*.05); return (abs(q[0])/412)**2.6+(abs(q[1])/250)**2.6<1 and not (x>690 and y>932-(x-778)*1.25)
    for _ in range(34):
        best=None
        for _ in range(60):
            x,y=r.uniform(150,960),r.uniform(590,1090)
            if not ok(x,y): continue
            m=min([math.hypot(x-a_,(y-b_)*1.35) for a_,b_ in F]+[math.hypot(x-a_,(y-b_)*1.35)*1.35-c_*.5 for a_,b_,c_,_ in D]+[200])
            if best is None or m>best[0]: best=(m,x,y)
        F.append(best[1:])
    for x,y in sorted(F,key=lambda q:q[1]): fricciolo(p,x,y,r.choice([.8,1.0,1.2,1.4]),r.uniform(0,360),r)
    # sale grosso e lustro d'olio
    for i in range(34):
        x=r.uniform(190,900); y=r.uniform(620,1070)
        if ok(x,y): p.shape(tf("-6,-3! 1,-7! 7,-1! 4,5! -4,6!",x,y,r.uniform(.8,1.2),r.uniform(0,90)),inks={'W':1},lines=False,outline=0 if p.simple else 1.8,halo=0)
def fricciolo(p,x,y,k,a,r):
    """un cicciolo: ritaglio arricciato e lucido, con la vena chiara del grasso"""
    n=11; q=[]
    for i,t in enumerate(np.linspace(0,2*np.pi,n+1)[:-1]):
        m=r.uniform(.98,1.16) if i%2 else r.uniform(.80,.94); q.append((27*m*math.cos(t),15*m*math.sin(t)+9*math.cos(t)**2,r.random()<.22))
    c=np.array([(u,v) for u,v,_ in q]); s=tf(c,x,y,k,a); s[:,1]=y+(s[:,1]-y)*.85
    p.shape(closed([tuple(v) for v in s+[5,8]],3),inks={'N':.6,'R':.5,'Y':.7},flat=.9,gap=4.5,n=(.1,1,0),t0=.1,outline=0,halo=0,cross=None)
    P=closed([(u,v,q[i][2]) for i,(u,v) in enumerate(s)],3)
    p.shape(P,inks={'R':(.74,.2),'N':(.26,.5),'Y':.62},n=(.2,1,.6),gap=5.5,t0=.26,t1=1.0,cross=.75,outline=4.4,halo=2)
    v=tf(np.array([(-17,3),(-7,-1),(4,5),(16,2)]),x,y+3*k,k,a); v[:,1]=y+(v[:,1]-y)*.85; bb=p.bbox(P); A,B_,C_,D_=bb; m=p.mask(lens(opened([tuple(q) for q in v],3),6.5*k),bb)*p.mask(P,bb); p.K[B_:D_,A:C_]*=1-m
    for i_,w_ in (('R',.12),('N',.05),('Y',.42)): p.C[i_][B_:D_,A:C_]=p.C[i_][B_:D_,A:C_]*(1-m)+w_*m
    gloss(p,[np.array([(x-9*k,y-4*k),(x-3*k,y-8*k),(x+5*k,y-8*k)])],6*k)
BXY=(872,1252,.88,5)
def boy(p):
    H=lambda s:tf(s,*BXY)
    sk=dict(inks={'P':(.60,.33),'R':(.05,.27)},gap=7,t0=.46,t1=1.15,duty=.6,cross=.9,n=(.1,1,.32))
    # spalle, maglia e bretelle
    p.shape("660,1470! 690,1420 760,1386 840,1372 930,1376 1010,1396 1064,1440 1080,1470!",inks={'B':(.62,.35),'G':.1},n=(.05,1,.4),gap=7.5,t0=.3,t1=1.05,cross=.65,outline=6,halo=4)
    p.shape("766,1384! 802,1376! 824,1470! 784,1470!",inks={'R':.95,'Y':.35},n=(0,1,.3),gap=6,t0=.4,outline=4,halo=2,cross=None)
    p.shape("950,1378! 986,1388! 976,1470! 936,1470!",inks={'R':.95,'Y':.35},n=(0,1,.3),gap=6,t0=.4,outline=4,halo=2,cross=None)
    for f in (0,1):
        E=lambda s:H(tf(s,0,0,1,0,bool(f)))
        p.shape(E("-132,-44 -164,-72 -196,-58 -200,-14 -180,22 -148,30"),outline=5.5,halo=4,**sk); p.ink([E("-150,-36 -176,-46 -184,-14 -164,8"),E("-152,-10 -166,-14 -166,0")],3.6,(.2,.4))
    ck=[p.blob(closed(H("-168,30 -110,20 -84,70 -110,120 -160,104")),18),p.blob(closed(H("168,30 110,20 84,70 110,120 160,104")),18)]
    F=closed(H("0,-160 80,-150 128,-100 140,-34 168,10 188,66 172,122 116,156 50,166 0,168 -50,166 -116,156 -172,122 -188,66 -168,10 -140,-34 -128,-100 -80,-150"))
    p.shape(F,outline=6.5,halo=5,tone=[(ck[0],-.14),(ck[1],-.12),(p.blob(closed(H('-110,118 110,118 90,180 -90,180')),14),-.34)],tint={'R':(ck[0]+ck[1])*.62},**sk)
    p.ink([H("-84,28 -66,60 -66,96"),H("84,28 66,60 66,96")],4.2,(.35,.5)); p.ink([H("-150,122 -120,140 -84,146"),H("150,122 120,140 84,146")],3,(.4,.4))
    # occhi che fanno finta di niente
    for s_,rx,ry in ((-1,38,46),(1,40,49)):
        e=lambda a,b,ox=0,oy=0:H(el(s_*50+ox,-52+oy,a,b))
        p.shape(e(rx,ry),inks={'W':1},flat=.1,lines=False,outline=5.2,halo=2)
        p.shape(e(17,18,18,-17),inks={'N':.8,'R':.5,'Y':.4},flat=.6,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(e(9.5,10,19,-18)); p.white(e(4,4,14,-24))
        p.ink([H(el(s_*50,-50,rx+9,ry+10)[5:21])],3,(.35,.35))
    p.ink([H("-104,-124 -74,-148 -34,-142"),H("30,-146 74,-156 106,-130")],13,(.3,.4))
    # naso a patata, bocchina strizzata, briciole
    N=closed(H("0,-14 20,-8 34,12 34,34 18,48 0,50 -18,48 -34,34 -34,12 -20,-8")); p.shape(N,inks={'P':(.58,.3),'R':(.34,.4)},gap=6.5,t0=.42,n=(.1,1,.6),outline=5,halo=1,cross=.85); gloss(p,[H("-18,10 -10,0 2,-3")],9)
    p.shape(H("-34,92 -18,82 0,87 18,82 34,92 22,108 0,112 -22,108"),inks={'P':.5,'R':(.62,.2)},n=(.1,1,.4),gap=5.5,t0=.4,outline=4.4,halo=1,cross=None); p.ink([H("-42,90 -18,97 0,94 18,97 42,90")],5,(.25,.25)); gloss(p,[H("-14,104 0,106 12,104")],4.5)
    r=rng(3)
    for x,y in ((-58,88),(-48,112),(54,104),(44,78),(-20,134),(18,138),(66,128),(-78,118),(2,130)): p.shape(H([(x-6*r.uniform(.7,1.3),y-3,1),(x+2,y-6,1),(x+7*r.uniform(.7,1.2),y+1,1),(x-1,y+6,1)]),inks={'Y':.7,'N':.15},lines=False,outline=2.4,halo=0)
    # ciuffo spettinato
    hr=dict(inks={'R':(.62,.2),'N':(.50,.35),'Y':.45},n=(1,.3,.4),gap=7,t0=.2,t1=1.0,cross=.7,outline=5.5,halo=4)
    C=closed(H("-140,-30! -152,-80 -146,-130 -116,-170! -150,-180 -164,-204! -120,-206 -84,-200! -96,-226 -88,-252! -52,-222 -20,-212! 0,-246 34,-256! 26,-226 40,-210! 80,-226 116,-216! 98,-196 112,-180! 146,-160 158,-104 142,-34! 130,-60 122,-96! 108,-120 84,-138! 80,-120 62,-112! 48,-134 20,-146! 12,-124 -8,-112! -24,-136 -52,-142! -64,-122 -88,-112! -92,-130 -104,-134! -124,-100 -128,-66"),3)
    p.shape(C,**hr); p.ink(comb([H("-20,-206 -80,-170 -118,-120 -134,-60"),H("0,-206 -30,-170 -30,-140"),H("30,-206 40,-170 30,-142"),H("60,-206 116,-160 136,-70")],26,4),3,(.2,.6),clip=C)
    # la mano col pezzo strappato
    G=lambda s:tf(s,690,1290,1.0,-10)
    for x,y,a in ((40,-66,-50),(66,-44,-38),(82,-14,-24)): p.shape(G(tf("-16,-14 6,-18 24,-12 28,2 20,14 0,16 -18,12",x,y,1,a)),outline=4.4,halo=3,**dict(sk,gap=6))
    top=closed(G("-92,-20! -84,-62 -44,-92 6,-94! 14,-72 34,-68 36,-46! 60,-40 58,-16 80,-6! 66,16 40,18 28,34! 4,26 -14,40 -32,28! -56,34 -84,14"),3)
    p.shape(top+[4,30],inks={'W':(1,-.3),'Y':(.3,.3),'N':(.05,.3)},n=(1,.2,0),flat=.35,gap=6,t0=.3,cross=None,outline=5.5,halo=4)
    p.shape(top,inks={'Y':(.82,.08),'R':(.14,.5),'N':(0,.4)},n=(.16,1,.1),gap=8,t0=.36,cross=.85,outline=5.5,halo=1,mix=(.2,.4))
    p.shape(G(el(-34,-34,26,16,-8)),inks={'Y':(.80,.1),'R':(.24,.5),'N':(.05,.42)},n=(.16,1,-.5),gap=6,t0=.22,cross=.75,outline=3.6,halo=0,light=(.5,.66,.56))
    for x,y,k in ((20,-26,1.0),(-10,6,.9),(-56,-4,.8)): fricciolo(p,*G([(x,y)])[0][:2],k,x*7,r)
    p.shape("716,1470! 704,1420 712,1380 748,1352 800,1360! 822,1400 830,1470!",inks={'B':(.62,.35),'G':.1},n=(.1,1,.4),gap=7,t0=.3,t1=1.0,cross=.65,outline=5.5,halo=4)
    p.shape(G("30,104! 8,80 -8,50 0,28 22,18 40,28 50,46 64,44 78,26 84,4 98,-14 116,-10 126,14 126,52 116,84 102,114!"),outline=5.4,halo=4,**sk)
    p.shape(G("8,24 20,16 32,22 34,36 22,40 10,36"),inks={'P':.25,'W':.6},outline=2.6,halo=0,lines=False); p.ink([G("50,46 47,60 52,76"),G("104,-2 100,16 104,34"),G("30,94 60,104 96,102")],3.4,(.3,.4))

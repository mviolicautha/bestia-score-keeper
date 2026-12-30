"""L'Orcellino."""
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

RX,RY=540,400
def draw(S):
    p=Press(1080,1440,S,seed=29)
    rays(p); kidbody(p,0); kidbody(p,1); behind(p); heel(p); tear(p); kid(p,0); kid(p,1); spark(p); table(p)
    return p
def rays(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    a=np.arctan2(yy-RY,xx-RX); r=np.hypot(xx-RX,yy-RY); N=22
    saw=np.abs(((a/(2*np.pi)*N+.25)%1)-.5)*2; ray=np.clip((saw-.5)*r*2*np.pi/N/2/7+.5,0,1); d=np.clip((r-250)/650,0,1)
    p.shape(full,inks={'G':(1-ray)*(.72+.25*d),'B':(1-ray)*(.12+.30*d),'Y':ray*(.30+.35*d)+(1-ray)*.12,'W':ray*.5},flat=0,tone=[((1-ray)*(.30+.42*d)+ray*(.08+.22*d),1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.64,phi=lambda X,Y,Z:np.hypot(X-RX,Y-RY)/9)
    for i in range(N*2):
        t=(i/2+.0)/N*2*np.pi; p.ink([np.array([(RX+math.cos(t)*u,RY+math.sin(t)*u) for u in np.linspace(250,1200,60)])],3,(.2,0))
CR=dict(inks={'Y':(.70,.10),'R':(.26,.42),'N':(.20,.45)},gap=8,t0=.28,t1=1.05,duty=.7,cross=.62)
SK=dict(inks={'P':(.58,.35),'R':(.05,.27)},gap=7,t0=.46,t1=1.18,duty=.58,cross=.9,n=(.1,1,.3))
WH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=7,t0=.42,t1=1.15,duty=.62,cross=.88)
BLU=dict(inks={'B':(.76,.25),'N':(.05,.3),'W':(.1,0)},gap=7.5,t0=.28,t1=1.05,duty=.68,cross=.62)
RO=dict(inks={'R':(.62,.25),'P':.45,'W':.1},gap=7.5,t0=.34,t1=1.1,duty=.62,cross=.75)
RED=dict(inks={'R':(.94,.1),'Y':.35},gap=6.5,t0=.30,t1=1.05,cross=.65)
def flour(p,P,spots,k=.55,seed=77):
    B=blob(p); f=0
    for x,y,a,b,rt,v in spots: f=f+B(el(x,y,a,b,rt),7)*v
    bb=(0,0,p.w,p.h); F=p.up(np.clip(f,0,.62),bb)*p.mask([P],bb); nz=noise(p.h,p.w,2*p.S,12*p.S,seed); d=np.clip((F*1.05-nz)/.16+.5,0,1)*(F>.03)
    if p.simple: d=np.clip((F-.42)/.1,0,1)*.8
    p.K*=1-d*k
    for q in INKS: p.C[q]=p.C[q]*(1-d)+{'W':.9,'Y':.14}.get(q,0)*d
def crumbface(p,C,holes,tone=()):
    e=p.lowmask([C]); e=np.clip(e-gblur(e,34/LR),0,1)*e*1.8
    p.shape(C,inks={'W':.95,'Y':np.clip(.15+.55*e,0,1),'R':.01+.15*e,'N':.05},n=(.12,1,.02),gap=8.5,t0=.42,t1=1.2,duty=.55,cross=None,mix=(.16,.8),tone=[(e,.36)]+list(tone),outline=3,halo=0)
    r=rng(4)
    for x,y,a,b,rt in holes:
        P=blobby(x,y,a,b,rt,r,7 if a<18 else 9)
        if a<13:
            if not (p.simple and a<11): p.shape(P,inks={'Y':.65,'R':.22,'N':.45},flat=.7,lines=False,outline=2.6,halo=0)
            continue
        p.shape(P,inks={'Y':(.42,.25),'R':(.03,.28),'N':(.02,.42),'W':(.7,-.5)},n=(.2,1,-.12),gap=6,t0=.34,t1=1.05,duty=.66,cross=.95,light=(.50,.60,.55),puff=.9,outline=0,halo=0)
        c=P.mean(0); g=(P-c)@np.array((-.55,-.83)); i0=int(np.argmin(g)); o=np.roll(np.arange(len(P)),-i0); up=[i for i in o if g[i]>-.1*b]; o=np.roll(np.arange(len(P)),-int(np.argmax(g))); dn=[i for i in o if g[i]<-.35*b]
        p.ink([P[up]],4.6 if a>24 else 3.4,(.25,.25)); 
        if len(dn)>6 and a>18: p.ink([P[dn]],2.4,(.4,.4))
def heel(p):
    B=blob(p); r=rng(2)
    BODY=closed("440,142 540,124 650,146 742,206 806,300 826,396 808,494 748,574 660,626 560,648 440,642 372,606 320,530 290,430 292,330 326,226 376,164")
    p.shape(BODY,tone=[(B(el(716,446,100,46,24),14),.34),(B(el(760,560,130,70,-40),30),-.16)],n=(.9,.6,.08),outline=7.5,halo=6,**CR)
    fs=[]
    for k in range(20):
        a=math.radians(-80+155*(k+r.uniform(0,1))/20); m=r.uniform(.62,.98); fs.append((540+280*m*math.cos(a),390+250*m*math.sin(a),r.uniform(30,70),r.uniform(8,18),math.degrees(a)+90+r.uniform(-12,12),r.uniform(.3,.8)))
    flour(p,BODY,fs)
    for q,w in (("620,176 672,240 690,316",34),("700,336 726,404 718,474",32),("620,470 664,520 668,580",26)):
        P=lens(q,w); p.shape(P,inks={'Y':(.55,.2),'W':.4,'R':(.10,.2)},flat=.42,n=(1,.5,.2),gap=6,t0=.25,cross=None,outline=4.5,halo=2); Q=opened(q); p.ink([Q+[-w*.34,w*.12]],6,(.3,.3)); p.ink([Q+[w*.10,-w*.05]],2.6,(.3,.4))
    p.ink(["762,300 776,330 768,356 784,380","604,352 626,366 624,392 642,410","640,420 634,442 650,462","756,520 742,534 740,552","590,150 604,166 600,184"],4,(.3,.4))
    F=el(446,392,178,250,4,120); k=np.linspace(0,2*np.pi,121)[:-1]; F=F+np.c_[4*np.sin(k*4+1),5*np.sin(k*3)]
    p.shape(F,inks={'Y':.62,'R':.50,'N':.62},flat=.62,gap=5.5,n=(1,.6,0),t0=.2,cross=None,outline=6.5,halo=3)
    C=(F-[446,392])*[.86,.90]+[448,392]
    crumbface(p,C,[(400,290,34,20,-60),(480,250,26,15,-40),(520,330,30,18,60),(440,380,40,24,-70),(520,430,24,14,70),(380,440,28,17,-80),(460,490,34,20,70),(410,540,20,12,-60),(500,540,18,11,40),(350,360,18,11,80),(430,212,15,10,0),(540,380,10,7,0),(470,320,10,7,30),(400,350,9,7,0),(486,390,9,6,0),(350,470,9,6,0),(440,570,10,7,0),(420,440,8,6,0),(540,480,9,7,0),(376,260,10,7,0),(500,200,9,6,0),(560,300,9,7,0),(420,250,8,6,0)],
              [(B(el(372,440,96,44,-24),14),.42)])
def tear(p):
    """la crosta comincia a cedere: crepa a zig-zag e briciole che saltano"""
    q="548,127! 562,162! 536,190! 556,232! 530,262! 546,300! 532,330!"; Q=opened(q); w=np.linspace(30,3,len(Q)); w[:3]=26
    t=np.c_[np.full(len(Q),1.),np.zeros(len(Q))]; P=np.vstack([Q-t*w[:,None]/2,(Q+t*w[:,None]/2)[::-1]])
    p.shape(P,inks={'W':.9,'Y':.4,'R':.1},flat=.3,lines=False,outline=5,halo=3); p.fillK(np.vstack([Q-t*w[:,None]*.16,(Q+t*w[:,None]*.30)[::-1]]))
    p.shape("535,124! 556,121! 564,128! 560,146! 553,156!",inks={'G':.86,'B':.2,'Y':.1},flat=.3,gap=9,n=(0,1,0),t0=.12,cross=None,outline=0,halo=0); p.ink(["530,125 545,140 553,158","568,124 563,140 557,156"],5.5,(.05,.2))
    r=rng(9)
    for x,y,k in ((520,84,13),(566,62,10),(598,96,15),(486,58,9),(540,34,8),(626,56,9),(470,104,8)): p.shape(blobby(x,y,k,k*.8,r.uniform(0,90),r,7,.22),inks={'W':.8,'Y':.5,'R':.08},flat=.2,lines=False,outline=4,halo=4)
    p.ink(["528,104 516,88 508,76","552,100 554,76 552,58","578,106 590,86 596,74"],0.1) if False else None
def fingers(p,T,F,nails=True):
    fk=dict(SK,gap=6,outline=4.8,halo=3)
    for q,w in F:
        P=opened(q); p.shape(T(tube(q,[w,w*1.06,w*.94,w*1.02,w*.86])),**fk); a,b=P[-1],P[-6]; d=(a-b)/np.hypot(*(a-b)); ang=math.degrees(math.atan2(d[1],d[0])); c=a+d*w*.06
        if nails: p.shape(T(tf("-10,-11 2,-12 11,-5 11,5 2,12 -10,11",c[0],c[1],w/34,ang)),inks={'P':.25,'W':.6},outline=2.6,halo=0,lines=False)
        m=P[len(P)*6//10]; e=np.array((-d[1],d[0])); p.ink([T([tuple(m-e*w*.28),tuple(m+d*3),tuple(m+e*w*.28)])],2.8,(.3,.3))
def M(f): return (lambda s:tf(s,0,0,1,0,bool(f),(540,0)))
def behind(p):
    """le dita dell'altra mano, che sbucano da sopra: braccio dietro"""
def kidbody(p,f):
    T=M(f); B=blob(p); cl=BLU if not f else RO
    # braccio che sale di fuori
    p.shape(T(tube("170,1120 70,1010 62,850 120,680 200,520",[150,140,120,104,96])),n=(1,.35,.25),outline=6.5,halo=5,**cl)
    p.ink([T(q) for q in ("40,1000 76,1010 110,990","24,930 60,944 100,930","30,860 60,872 96,866","130,760 100,740 84,742","170,690 140,664 116,662")],4,(.3,.5))
    # busto
    p.shape(T("120,1060 180,1010 280,990 400,1000 490,1030 536,1080 536,1300! 90,1300! 84,1160"),n=(.06,1,.3),outline=6.5,halo=5,**cl)
def kid(p,f):
    B=blob(p); W=M(f); T=lambda s:W(tf(s,336,846,1.14,-3))
    # la mano che stringe
    H=lambda s:W(tf(s,206,500,1.0,-22 if not f else -26))
    p.shape(H("-46,-56! -8,-62 10,-58! 18,0 10,56! -10,62 -50,56!"),n=(1,.1,.3),outline=5.5,halo=4,**WH)
    p.shape(H("4,-44 50,-58 100,-56 122,-20 122,24 96,54 50,56 4,44"),outline=5,halo=3,tone=[(B(H(el(56,50,60,22)),12),-.3)],**dict(SK,n=(.1,1,.12)))
    fingers(p,H,[("88,40 130,50 170,44 196,32",36),("100,14 150,20 192,12 214,2",39),("100,-18 150,-18 196,-24 216,-34",40),("86,-46 134,-52 176,-58 196,-66",37)])
    p.shape(H("14,-42 60,-54 104,-48 116,-14 116,20 92,50 50,53 14,42"),outline=0,halo=0,tone=[(B(H(el(56,50,60,22)),12),-.3)],**dict(SK,n=(.1,1,.12)))
    p.ink([H(q) for q in ("92,-30 108,-30 122,-32","98,-2 114,0 128,-2","94,28 110,32 124,32","20,-50 60,-60 92,-58","20,48 56,58 92,58")],4.4,(.2,.3))
    # collo, colletto, fiocco
    p.shape(W("250,960! 420,970! 430,1060! 260,1060!"),outline=5,halo=0,**SK)
    p.shape(W("214,1016! 300,1030 372,1072! 340,1130 280,1128 200,1080!"),n=(.6,1,.3),outline=5.5,halo=3,**WH); p.shape(W("372,1072! 420,1040 480,1020! 520,1070 480,1120 420,1130!"),n=(-.6,1,.3),outline=5.5,halo=3,**WH)
    fk=RED if not f else BLU
    for q in ("372,1088! 330,1056 286,1066 276,1106 300,1146 340,1138!","384,1088! 420,1056 470,1064 482,1100 460,1142 414,1138!"): p.shape(W(q),n=(1,.5,.3),outline=5.5,halo=4,**fk)
    p.ink([W("366,1098 334,1092 306,1100"),W("392,1098 420,1092 450,1098")],4,(.1,.5)); p.shape(W(el(378,1106,24,24)),n=(.2,1,.3),outline=5.5,halo=1,**fk)
    if f: # trecce che volano
        yl=dict(inks={'Y':(.80,.1),'R':(.30,.35),'N':(.02,.3)},gap=6.5,t0=.32,t1=1.05,cross=.75)
        q=opened(T([(a,b) for a,b in ((-140,-10),(-200,10),(-236,70),(-226,140),(-196,190))]))
        n=7
        for i in range(n):
            c=q[int((i+.4)/n*(len(q)-1))]; d=q[min(len(q)-1,int((i+.9)/n*(len(q)-1)))]-c; a=math.degrees(math.atan2(d[1],d[0]))
            for sg in (-1,1): p.shape(tf(el(0,0,34-i*1.6,22-i,sg*32),c[0],c[1],1,a)+np.array((-math.sin(math.radians(a)),math.cos(math.radians(a))))*sg*13,n=(1,.4,.3),outline=5,halo=3,**yl)
        e=q[-1]; p.shape(tf("-10,-16 20,-26 60,-30! 50,-8 66,8! 44,14 40,36! 10,22 -8,12",e[0],e[1],1,60),n=(1,.4,.3),outline=5,halo=3,**yl)
        for rt in (20,190): p.shape(tf("0,0! 24,-30 54,-26 58,6 40,26 16,18!",e[0],e[1]-4,1,rt),n=(1,.4,.3),outline=4.8,halo=3,**BLU)
        p.shape(el(e[0],e[1]-2,14,13),outline=4.5,halo=1,**BLU)
    face(p,T,f); hair(p,T,f)
    for x,y,k,a in ((-66,-26,1.0,-8),(-82,26,.7,-4)): p.shape(T(tf("0,-22! 11,0 9,14 0,19 -9,14 -11,0",x,y,k,a)),inks={'W':.95,'B':.14},lines=False,outline=4,halo=2)
def face(p,T,f):
    B=blob(p)
    if not f: p.shape(T("-108,-26 -140,-66 -186,-66 -204,-14 -186,40 -150,58 -116,46"),outline=5.5,halo=4,**SK); p.ink([T("-122,-22 -156,-44 -180,-18 -168,18 -148,34"),T("-130,6 -150,-4 -150,14")],3.8,(.2,.5))
    else: p.shape(T("-112,-20 -138,-42 -164,-30 -168,6 -152,34 -124,38"),outline=5.5,halo=4,**SK); p.ink([T("-124,-14 -148,-20 -152,6 -138,20")],3.8,(.2,.5))
    F=closed(T("16,-176 90,-158 130,-108 138,-58 132,-20 148,30 148,82 122,130 80,158 24,172 -40,164 -104,130 -142,80 -146,14 -138,-60 -106,-126 -50,-164") if not f else
             T("16,-176 90,-158 130,-108 138,-58 132,-22 152,26 150,82 122,130 78,158 24,170 -36,164 -104,134 -148,84 -152,20 -138,-60 -106,-126 -50,-164"))
    ch=B(T(el(-44,66,64,50) if not f else el(-56,72,76,60)),20); c2=B(T(el(128,66,22,36)),14)
    p.shape(F,outline=6.5,halo=5,tone=[(ch,-.14),(B(T(el(24,160,100,24)),12),-.34),(B(T("-20,-90 60,-84 130,-90 120,-30 80,-10 -20,0"),18),.08)],tint={'R':ch*.74+c2*.5+.05},**dict(SK,n=(.1,1,.12)))
    if not f:   # bocca digrignata, con la finestrella
        m=closed(T("-6,86! 24,74 70,76 104,74 130,84! 138,104 128,122! 94,130 44,132 6,124! -12,106")); p.shape(m,inks={'R':.5,'N':.7},flat=.9,gap=5,cross=None,outline=6,halo=2)
        tx=[-4,24,52,80,106,132]
        for i in range(5):
            for up in (1,0):
                if (i,up)==(1,1): continue
                a,b=tx[i]+1.5,tx[i+1]-1.5; y0,y1=(79+abs(i-2)*2.2,102) if up else (105,126-abs(i-2)*1.6)
                p.shape(T(f"{a},{y0}! {b},{y0}! {b-1},{y1}! {a+1},{y1}!"),inks={'W':1,'Y':.06},lines=False,outline=2.8,halo=0)
        p.ink([T("-6,86 24,74 70,76 104,74 130,84"),T("-12,106 6,124 44,132 94,130 128,122")],5,(.05,.05)); p.ink([T("-14,72 -30,92 -24,124"),T("40,146 66,150 90,145")],4.4,(.3,.4))
    else:       # guance gonfie, trattiene il fiato
        p.shape(T("34,112 60,104 90,102 122,108 128,122 104,136 70,138 42,130"),inks={'P':.6,'R':(.46,.25)},n=(.1,1,.2),gap=5.5,t0=.42,cross=None,outline=4.6,halo=1)
        for a,b,h in ((56,80,122),(83,107,121)): p.shape(T(f"{a},92! {b},91! {b-1},{h-4} {b-5},{h}! {a+5},{h+1}! {a+1},{h-3}"),inks={'W':1,'Y':.06},lines=False,outline=4,halo=0)
        p.ink([T("16,104 34,96 60,93 90,91 120,96 134,106")],6.5,(.15,.15)); p.ink([T("8,92 4,106 12,120"),T("-108,40 -122,76 -108,112")],4.2,(.3,.4))
    # naso schiacciato contro l'altro
    N=closed(T("94,-8 120,-20 156,-14 177,6! 179,34 175,54! 152,64 116,58 92,42 84,16") if not f else T("108,8 128,-8 158,-10 178,4! 180,30 175,46! 152,54 122,50 104,34")); p.shape(N,inks={'P':(.58,.3),'R':(.34,.4)},n=(.2,1,.2),gap=6,t0=.42,cross=.85,outline=5.5,halo=2); gloss(p,[T("108,8 124,-6 142,-6") if not f else T("122,10 134,0 148,-1")],9)
    p.fillK(T("124,50 136,44 148,50 138,56") if not f else T("130,43 140,38 150,43 140,48")); p.ink([T("92,-34 86,-20 88,-6"),T("104,-36 104,-26 108,-18")],4,(.3,.3))
    # occhi: si fulminano
    for cx,cy,rx,ry,px in ((14,-40,46,47,24),(106,-44,31,42,15)):
        e=lambda a,b,ox=0,oy=0:T(el(cx+ox,cy+oy,a,b))
        p.shape(e(rx,ry),inks={'W':1},flat=.08,lines=False,outline=5,halo=3)
        p.shape(e(17,19,px,8),inks={'N':.7,'R':.4,'Y':.5} if not f else {'B':.75,'G':.3},flat=.5,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(e(9,10,px+2,8)); p.white(e(4.2,4.2,px-4,2))
        p.ink([T(f"{cx-rx+4},{cy+ry-4} {cx},{cy+ry+10} {cx+rx-4},{cy+ry-2}")],3.4,(.35,.35))
    lid=closed(T("-40,-44! -36,-88 14,-100 66,-74 68,-30! 40,-60 -4,-74!")); p.shape(lid,outline=0,halo=0,**SK); p.ink([T("-38,-54 0,-72 38,-56 66,-30")],7,(.2,.15))
    lid=closed(T("72,-34! 78,-80 112,-96 142,-86 144,-64! 116,-66 94,-54!")); p.shape(lid,outline=0,halo=0,**SK); p.ink([T("74,-30 94,-56 116,-68 142,-66")],6.5,(.15,.2))
    if f: p.ink([T("-34,-58 -52,-66 -60,-80"),T("-20,-68 -34,-82 -38,-96")],5,(.05,.7))
    hk=dict(inks={'N':.95,'B':.5,'R':.3}) if not f else dict(inks={'Y':.75,'R':.6,'N':.35})
    for q in ("-46,-112! -10,-124 34,-110 76,-76! 78,-62 70,-56! 32,-88 -8,-102!","88,-62! 94,-84 118,-104 146,-112! 142,-96 118,-84 102,-62!"): p.shape(closed(T(q)),n=(.3,1,.2),gap=5,t0=.2,cross=None,outline=5,halo=2,**hk)
    p.ink([T("80,-92 86,-108 84,-120"),T("92,-94 98,-108 100,-120")],4,(.2,.5))
    if not f: # cerotto in fronte
        G=lambda s:T(tf(s,-62,-104,.9,-24)); p.shape(G("-34,-12! 34,-12! 40,0 34,12! -34,12! -40,0"),inks={'P':.35,'Y':.45,'W':.3},flat=.15,lines=False,outline=4.2,halo=2); p.shape(G("-11,-12! 11,-12! 11,12! -11,12!"),inks={'W':.9},lines=False,outline=2.6,halo=0)
def hair(p,T,f):
    if not f:
        hr=dict(inks={'N':(.85,.2),'B':(.50,.4),'R':.25},gap=6.5,t0=.14,t1=.95,duty=.74,cross=.5,n=(1,.4,.12),outline=6,halo=4)
        C=closed(T("-118,-6! -146,-36 -156,-90 -140,-146! -172,-160 -186,-184! -140,-186 -110,-196! -122,-226 -114,-256! -78,-226 -44,-222! -34,-262 -4,-284! 0,-246 22,-226! 58,-246 94,-244! 84,-222 92,-206! 128,-186 146,-146 142,-98! 124,-116 118,-142! 104,-120 88,-114! 84,-134 72,-146! 52,-120 26,-118! 22,-136 10,-146! -14,-122 -40,-122! -44,-136 -54,-142! -78,-120 -98,-116! -96,-90 -110,-60!"))
        p.shape(C,**hr)
        for q in ("-150,-168 -124,-170 -96,-184","-100,-236 -80,-206 -40,-196","-12,-262 -14,-230 10,-206","76,-236 58,-222 40,-200","-140,-100 -130,-140 -96,-170","-60,-190 -90,-168 -104,-140","20,-200 50,-190 70,-166","-20,-196 -10,-176 -14,-152"):
            if p.simple: continue
            m,bb=p.ink([T(q)],4.4,(.25,.5),K=0); a,b,c,d=bb; p.C['B'][b:d,a:c]=p.C['B'][b:d,a:c]*(1-m)+.35*m; p.C['N'][b:d,a:c]*=1-m*.8
    else:
        hr=dict(inks={'Y':(.80,.1),'R':(.30,.35),'N':(.02,.3)},gap=6.5,t0=.34,t1=1.05,duty=.62,cross=.8,n=(1,.4,.15),outline=6,halo=4)
        C=closed(T("-112,30! -152,0 -166,-70 -146,-140 -90,-196 -10,-218 70,-208 126,-168 146,-112 142,-92! 118,-112 92,-128! 80,-114 62,-120! 40,-136 20,-140! 8,-120 -14,-124! -30,-134 -44,-134! -60,-96 -92,-70! -90,-20 -98,20!"))
        p.shape(C,**hr); p.ink(comb([T("-40,-206 -110,-150 -140,-70 -128,10"),T("-20,-210 -80,-150 -106,-100 -108,-70"),T("0,-212 -20,-170 -34,-140"),T("10,-212 50,-170 56,-130"),T("20,-212 100,-176 132,-110")],34,5),3,(.2,.6),clip=C)
        p.ink([T("-10,-216 6,-190 4,-160")],5,(.1,.4))
def spark(p):
    pts=[]
    for i in range(20):
        a=i*math.pi/10; k=(66 if i%4==0 else 46) if i%2==0 else 24; pts.append((540+k*math.cos(a),778+k*math.sin(a),1))
    p.shape(closed(pts,3),inks={'Y':.95,'R':.18},flat=.1,lines=False,outline=5.5,halo=4); p.shape(closed([(540+(x-540)*.45,778+(y-778)*.45,1) for x,y,_ in pts],3),inks={'W':1},lines=False,outline=0,halo=0)
def table(p):
    B=blob(p); r=rng(6)
    wd=dict(inks={'Y':(.45,.1),'N':(.45,.35),'R':(.20,.2)},gap=9,t0=.26,t1=1.05,cross=.75)
    p.shape("-30,1196! 1110,1196! 1110,1470! -30,1470!",n=(.03,1,0),flat=.34,outline=6.5,halo=5,tone=[(B("0,1190 1080,1190 1080,1226 0,1226",16),.35)],**wd)
    p.ink(["-20,1262 300,1258 700,1264 1100,1260","-20,1352 300,1356 700,1350 1100,1354"],4,(0,0))
    # tagliere
    p.shape("60,1392 300,1406 700,1406 1030,1392 1030,1414 700,1428 300,1428 60,1414",inks={'N':.8,'R':.4,'B':.4},flat=.85,gap=7,n=(.03,1,0),cross=.4,outline=0,halo=0,t0=.08)
    lb=dict(inks={'Y':(.62,.1),'N':(.14,.35),'R':(.08,.2)},gap=8,t0=.34,t1=1.1,cross=.8)
    p.shape("110,1234! 900,1234! 1010,1376! 30,1376!",n=(.03,1,0),flat=.24,outline=6,halo=4,**lb); p.shape("30,1376! 1010,1376! 1010,1404! 30,1404!",n=(0,1,0),flat=.6,outline=5.5,halo=0,**lb)
    p.ink(["140,1262 400,1258 700,1262","700,1300 860,1296 950,1300","60,1356 260,1350 500,1354"],2.8,(.3,.4))
    # il filone
    p.shape("120,1340 300,1356 560,1356 720,1330 740,1350 560,1374 260,1374",inks={'N':.8,'R':.4,'B':.4},flat=.85,gap=7,n=(.03,1,0),cross=.4,outline=0,halo=0,t0=.08)
    L=closed("66,1270 96,1210 180,1172 320,1152 480,1146 620,1156 690,1190 700,1270 680,1336 600,1352 420,1362 230,1356 110,1330"); p.shape(L,n=(.1,1,.2),outline=6.5,halo=6,**CR)
    flour(p,L,[(r.uniform(130,620),r.uniform(1166,1250),r.uniform(40,80),r.uniform(7,14),-4,r.uniform(.3,.7)) for _ in range(12)],seed=78)
    for q,w in (("180,1186 230,1220 240,1270",26),("300,1164 354,1204 368,1262",28),("430,1156 486,1196 502,1256",28)):
        P=lens(q,w); p.shape(P,inks={'Y':(.55,.2),'W':.4,'R':(.10,.2)},flat=.42,n=(1,.5,.2),gap=6,t0=.25,cross=None,outline=4.5,halo=2); p.ink([opened(q)+[-w*.34,w*.12]],5,(.3,.3))
    F=el(652,1254,76,100,4,70); p.shape(F,inks={'Y':.62,'R':.50,'N':.62},flat=.62,gap=5.5,n=(1,.6,0),t0=.2,cross=None,outline=6,halo=3)
    crumbface(p,(F-[652,1254])*[.82,.87]+[654,1254],[(640,1210,17,10,-60),(676,1250,18,11,70),(636,1270,15,10,-70),(664,1310,14,9,40),(620,1234,8,6,0),(660,1226,8,6,0),(650,1296,8,6,0),(690,1282,8,6,0),(652,1186,8,6,0)])
    # coltello
    st=dict(inks={'W':(.9,-.3),'B':(.10,.45),'N':(0,.2)},gap=7,t0=.36,t1=1.05,cross=None)
    p.shape("740,1372 860,1352 1000,1318 1090,1290 1090,1312 960,1350 820,1380",inks={'N':.8,'R':.4,'B':.4},flat=.85,gap=7,n=(.03,1,0),cross=.4,outline=0,halo=0,t0=.08)
    p.shape("728,1350! 762,1316 820,1290 926,1262! 936,1296!",n=(.3,1,0),flat=.28,outline=5,halo=4,**st); p.ink(["748,1340 830,1312 930,1286"],3,(.2,.2))
    p.shape("924,1256! 1000,1230 1090,1206! 1090,1256! 1010,1282 938,1302!",inks={'R':(.6,.2),'N':(.55,.3),'Y':.4},n=(.2,1,.2),gap=6.5,t0=.26,cross=.7,outline=5.5,halo=4)
    for x,y in ((960,1270),(1020,1250),(1072,1234)): p.shape(el(x,y,7,7),inks={'O':.9,'Y':.5},lines=False,outline=3,halo=0)

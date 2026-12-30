"""Di Squincio: l'Ape dei cocomeri parcheggiata di traverso, col davanti sul casco del vigile."""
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
    """solo colore, sotto le righe incise"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
def lens(q,w):
    """segno affusolato pieno (lustri)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def circ(cx,cy,r,n=60): return ell(cx,cy,r,r,0,n)
SK=dict(inks={'P':(.60,.35),'R':(.05,.26)},gap=7,t0=.42,t1=1.18,duty=.58,cross=.88)
APE=dict(inks={'R':(.90,.12),'Y':.36,'B':(0,.22)},gap=8,t0=.30,t1=1.02,duty=.66,cross=.62)
BLK=dict(inks={'N':.9,'B':.7},gap=6.5,t0=.10,t1=.95,duty=.78,cross=.5)
CHR=dict(inks={'W':(.9,-.4),'B':(.10,.45)},gap=6,t0=.34,t1=1.0,duty=.7,cross=.7)
WHI=dict(inks={'W':(1,-.4),'N':(0,.36),'B':(.02,.22)},gap=7.5,t0=.42,t1=1.15,duty=.62,cross=.88)
BLU=dict(inks={'B':(.86,.2),'N':(.12,.3)},gap=7.5,t0=.24,t1=1.0,duty=.7,cross=.55)
ROT,K0=-14,1.08
def A(q): return tf(q,78,1210,K0,ROT,o=(200,0))
def draw(S):
    p=Press(1080,1440,S,seed=15)
    wall(p); road(p); cargo_back(p); truck(p); wheel(p,200,-72,72); cargo(p); spill(p); driver(p); vigile(p); slice_(p)
    return p
def wall(p):
    B=p.blob; full=np.array([(-20,-20),(1100,-20),(1100,1000),(-20,1000)],float)
    p.shape(full,inks={'Y':.50,'R':.10,'W':.5,'N':.04},flat=.30,tone=[(B("-20,-20 1100,-20 1100,60 -20,60",60),.10),(B("0,820 1080,820 1080,960 0,960",50),.18)],gap=11,cross=None,outline=0,halo=0,t0=.16,duty=.5,n=(.02,1,0),wob=.7)
    # intonaco scrostato: si vedono i mattoni
    for q,sd in (("330,470! 392,452 430,476 410,512 440,540! 380,566 330,548 300,510",1),("960,420! 1030,400 1110,410! 1110,560! 1040,556 1000,520 966,500 984,460",2)):
        P=closed(q); p.shape(P,inks={'R':.62,'Y':.6,'N':.15},flat=.35,gap=6,n=(0,1,0),t0=.25,cross=None,outline=4,halo=2)
        x0,y0=P.min(0); x1,y1=P.max(0); L=[]
        for j,y in enumerate(np.arange(y0+4,y1,26)):
            L.append([(x0-5,y),(x1+5,y)]); L+= [[(x,y),(x,y+26)] for x in np.arange(x0+(j%2)*24,x1,48)]
        p.ink([np.array(cr_open(l)) for l in L],3.4,(0,0),clip=P)
    for x in (62,410): window(p,x,-50)
    r=rng(9)
    for x0,x1 in ((70,300),(420,640)):
        for x in np.arange(x0+20,x1-10,24):
            for k in range(2):
                a=r.uniform(-2.6,-.5); X,Y=x+r.uniform(-8,8),240-r.uniform(4,26); p.shape(ell(X,Y,17,13,r.uniform(-40,40)),inks={'G':(.62,.3),'Y':.5},n=(.3,1,.3),gap=6,t0=.3,cross=None,outline=3.6,halo=2)
        for x in np.arange(x0+26,x1-10,44):
            X,Y=x+r.uniform(-8,8),208+r.uniform(-14,14)
            p.ink([[(X,Y),(X+3,240)]],4,(0,0)); p.shape([ell(X+15*math.cos(t),Y+12*math.sin(t),11,10) for t in np.linspace(0,6.28,6)[:-1]]+[ell(X,Y,10,9)],inks={'R':.9,'Y':.25},n=(.2,1,.4),gap=6,t0=.35,cross=None,outline=3.8,halo=2)
        T=lambda s:s; p.shape(f"{x0-6},236! {x1+6},236! {x1-6},276! {x0+6},276!",inks={'R':.62,'Y':.72},n=(0,1,.2),flat=.3,gap=7,t0=.2,cross=None,outline=5,halo=2)
    # zoccolo e marciapiede
    p.shape("-20,846! 1100,846! 1100,930! -20,930!",inks={'N':.50,'B':.22,'W':.2},flat=.42,gap=8,n=(0,1,0),t0=.2,cross=None,outline=4.5,halo=2)
    p.ink([f"{x},848 {x},928" for x in range(70,1080,170)],3.6,(0,0))
    # divieto di sosta
    p.shape("958,340! 982,340! 982,940! 958,940!",n=(1,0,.4),**dict(CHR,outline=5,halo=4))
    p.shape(circ(970,250,104),inks={'W':.9},lines=False,outline=6.5,halo=5); p.shape(circ(970,250,96),inks={'R':.92,'Y':.35},flat=.2,gap=7,n=(.3,1,0),t0=.15,cross=None,outline=0,halo=0)
    p.shape(circ(970,250,68),inks={'B':.92,'G':.1},flat=.35,gap=7,n=(.3,1,0),t0=.2,cross=None,outline=4,halo=0)
    a=math.radians(45); u=np.array((math.cos(a),math.sin(a))); v=np.array((-u[1],u[0])); c=np.array((970,250.)); 
    p.shape(np.array([c-u*76+v*13,c+u*76+v*13,c+u*76-v*13,c-u*76-v*13]),inks={'R':.92,'Y':.35},flat=.2,gap=7,n=(.3,1,0),t0=.15,cross=None,outline=0,halo=0)
    p.ink([[tuple(c-u*67+v*13),tuple(c+u*67+v*13)],[tuple(c-u*67-v*13),tuple(c+u*67-v*13)]],4,(0,0)); p.white(lens("900,214 916,186 940,170",10))
def window(p,x,y):
    T=lambda s:tf(s,x,y); g=dict(inks={'G':(.85,.1),'B':.3},outline=5,halo=2)
    p.shape(T("-16,-16! 246,-16! 246,306! -16,306!"),inks={'W':.8,'N':.14},flat=.2,gap=6,n=(1,0,0),t0=.15,cross=None,outline=5,halo=3)
    for a in (4,118):
        p.shape(T(f"{a},4! {a+108},4! {a+108},288! {a},288!"),flat=.5,lines=False,**g)
        for i in range(14):
            yy=22+i*18.6; p.shape(T(f"{a+14},{yy}! {a+94},{yy}! {a+94},{yy+11}! {a+14},{yy+11}!"),inks={'G':.95,'B':.65},flat=.9,gap=5,n=(0,1,0),t0=.1,cross=None,outline=2.6,halo=0)
    p.shape(T("-30,300! 260,300! 254,326! -24,326!"),inks={'W':.7,'N':.25},flat=.35,gap=6,n=(0,1,0),t0=.2,cross=None,outline=5,halo=3)
def road(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    p.shape("-20,926! 1100,926! 1100,1470! -20,1470!",inks={'B':.36,'N':.42,'W':.1},flat=.44,tone=[(B("0,900 1080,900 1080,960 0,960",20),.2),(B("0,1360 1080,1360 1080,1480 0,1480",50),.18)],gap=8.5,n=(.02,1,0),t0=.22,cross=.75,outline=5,halo=2)
    r=rng(5); p.ink([[(x,y),(x+5,y+1)] for x,y in zip(r.uniform(0,1080,120),r.uniform(960,1440,120))],4,(.2,.2),K=0)
    # le righe del parcheggio: dritte, loro
    V=np.array((520,330.)); 
    for x0 in (-560,-150,260,670,1080,1490):
        P=[]
        for x,y in ((x0-24,1450),(x0+24,1450)):
            d=V-(x,y); P.append((x,y,1)); P.append(tuple(np.array((x,y))+d*(1450-944)/(1450-V[1]))+(1,))
        q=[P[0],P[1],P[3],P[2]]; p.shape(q,inks={'W':.95},flat=.12,gap=8,n=(0,1,0),cross=None,outline=4,halo=2,lines=False)
    # ombra dell'Ape
    p.shape("20,1220 120,1190 330,1180 600,1180 860,1200 900,1240 760,1262 420,1258 140,1252",inks={'B':.75,'N':.7},flat=1.0,gap=6.5,n=(.05,1,0),t0=.05,cross=.35,outline=0,halo=0)
def melon(p,x,y,a,b,rot=0,F=None,stem=True,o=6,dark=0):
    F=F or (lambda q:q); c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); W=lambda u,v:(x+u*c-v*s,y+u*s+v*c)
    P=closed([W(a*math.cos(t),b*math.sin(t)*(1+.04*math.cos(t))) for t in np.linspace(0,2*np.pi,29)[:-1]]); P=np.asarray(F(P))
    p.shape(P,inks={'G':(.50+dark,.35),'Y':.55,'B':(.0,.25)},n=(.2,1,.38),gap=7.5,t0=.30,t1=1.02,duty=.66,cross=.62,outline=0,halo=4)

    for ph in (-1.15,-.72,-.26,.22,.68,1.12):
        q=[W(a*math.cos(t)*.99,b*.99*math.sin(t)*math.sin(ph)+ (5*math.sin(t*16+ph*9) if 0<i<27 else 0)) for i,t in enumerate(np.linspace(.12,np.pi-.12,28))]
        q=[W(a*math.cos(t)*.99,b*math.sin(ph)*math.sin(t)+b*.055*math.sin(t*15+ph*9)*math.sin(t)) for t in np.linspace(.10,np.pi-.10,40)]
        q=np.asarray(F(np.array(q))); paint(p,[q],b*.20*math.cos(ph)+4,{'G':.98,'B':.62,'N':.1},P,.95)
    p.outline(P,o)
    e=np.asarray(F(np.array([W(-a*.5,-b*.62),W(-a*.25,-b*.78),W(0,-b*.80)]))); p.white(lens(e,b*.13))
    if stem: e=np.asarray(F(np.array([W(a*.96,-2),W(a*1.10,-b*.10),W(a*1.16,-b*.30),W(a*1.08,-b*.34)]))); p.strand([e],7,2.6,(0,.4),inks={'G':.6,'Y':.6})
def wheel(p,x,y,r,F=A):
    p.shape(np.asarray(F(circ(x,y,r))),n=(.3,1,.3),outline=6.5,halo=5,**BLK)
    p.shape(np.asarray(F(circ(x,y,r*.56))),n=(.3,1,.4),**dict(WHI,outline=5,halo=2)); p.shape(np.asarray(F(circ(x,y,r*.40))),n=(.3,1,.5),**dict(APE,outline=4,halo=0))
    p.shape(np.asarray(F(circ(x,y,r*.18))),n=(.3,1,.5),**dict(CHR,outline=4,halo=0))
    q=np.asarray(F(circ(x,y,r*.80,60))); p.ink([q[33:47]],5,(.3,.3),K=0)
def truck(p):
    B=p.blob
    # sotto: telaio, molla e forcella
    p.shape(A("60,-130! 560,-130! 700,-120! 700,-84! 540,-76! 90,-84!"),n=(0,1,.2),**dict(BLK,outline=5,halo=3))
    p.shape(A(tube("806,-196 784,-120 760,-62",[34,30,28])),n=(1,.3,.4),**dict(CHR,outline=5,halo=3))
    wheel(p,760,-62,62)
    # cabina
    C=closed(A("514,-88! 512,-300 516,-470 534,-536 580,-566 660,-576 730,-572 772,-548 800,-480 832,-380 858,-300 874,-220 868,-150 846,-112! 834,-152 800,-176 750,-180 712,-158 694,-120 688,-84!"))
    p.shape(C,n=(.3,1,.22),outline=7,halo=6,tone=[(B([closed(A("514,-140 700,-140 700,-80 514,-80"))],14),.25)],**APE)
    # tetto più chiaro, gocciolatoio, parabrezza di taglio
    p.ink([A("520,-520 600,-540 700,-540 776,-528")],5,(.05,.1))
    W=closed(A("548,-500 556,-514 600,-520 734,-518 752,-500 784,-400 800,-338! 548,-338!")); p.shape(W,inks={'B':.62,'N':.7},flat=.95,gap=6,n=(.3,1,0),t0=.05,cross=.4,outline=6.5,halo=0)
    p.shape(A("766,-506! 784,-510! 836,-352! 818,-344!"),inks={'B':.25,'W':.7},flat=.1,lines=False,outline=4.5,halo=0)
    # portiera, maniglia, fregi
    p.ink([A("536,-520 534,-330 540,-130 556,-116 664,-116 684,-170 740,-206 806,-214 808,-330"),A("524,-250 640,-250 800,-250 866,-256")],4.6,(.05,.05))
    p.ink([A("536,-238 800,-238")],4,(.05,.1),K=0)
    p.shape(A(tube("562,-290 610,-290",[16,16])),n=(0,1,.4),**dict(CHR,outline=4,halo=1))
    # parafango e fanale
    p.shape(A("674,-96! 684,-160 724,-206 776,-214 830,-196 858,-150 862,-118! 838,-128! 812,-164 772,-178 734,-170 708,-140 700,-96!"),n=(.2,1,.4),**dict(APE,outline=6,halo=2))
    p.shape(A("846,-300 878,-304 900,-282 902,-252 882,-232 854,-234"),n=(.3,1,.5),**dict(CHR,outline=5.5,halo=4)); p.shape(A(ell(892,-268,13,33,-4)),inks={'Y':.75,'W':.5},n=(1,0,.4),gap=5,t0=.35,cross=None,outline=5,halo=1)
    p.white(lens(A("562,-560 640,-570 720,-566"),9))
    # tubo di scarico che sputa
    p.shape(A(tube("120,-96 50,-90 -6,-84",[24,24,26])),n=(0,1,.4),**dict(CHR,outline=5,halo=3)); p.fillK(np.asarray(A(ell(-10,-84,6,12))))
def cargo_back(p):
    F=lambda q:np.asarray(A(np.asarray(q,float)))
    for q in ((90,-330,96,74,10),(430,-330,92,76,-12),(262,-352,100,78,4),(60,-440,80,66,-20),(180,-470,100,80,12),(330,-466,104,82,-8),(452,-448,74,64,16),(120,-576,84,68,-14),(262,-596,98,78,8),(392,-572,80,66,-20)): melon(p,*q,F=F,stem=q[4]>0)
def cargo(p):
    B=p.blob
    # sponda di legno, coi montanti
    P=closed(A("4,-292! 512,-292! 512,-122! 4,-122!")); p.shape(P,inks={'G':(.22,.1),'B':(.40,.25),'W':.35},n=(0,1,0),flat=.34,gap=8,t0=.2,cross=None,outline=6.5,halo=5)
    p.ink([A("8,-236 508,-236"),A("8,-180 508,-180")],5,(.02,.02))
    for x in (30,176,322,468): p.shape(A(f"{x},-300! {x+24},-300! {x+24},-114! {x},-114!"),n=(1,0,.3),**dict(CHR,outline=4.5,halo=1)); [p.fillK(np.asarray(A(circ(x+12,y,4.5)))) for y in (-264,-208,-150)]
    p.shape(A("-6,-134! 520,-134! 520,-106! -6,-106!"),n=(0,1,.3),**dict(BLK,outline=5,halo=1))
    p.shape(A("112,-100 124,-150 160,-176 204,-182 250,-174 282,-146 292,-100! 274,-100! 262,-136 236,-156 204,-162 166,-156 140,-134 130,-100!"),n=(.2,1,.4),**dict(BLK,outline=5.5,halo=2))
PULP=dict(inks={'R':(.84,.12),'Y':.22},gap=7,t0=.36,t1=1.05,duty=.6,cross=.75)
def seed(p,x,y,a,k=1.0): p.fillK(closed(tf("0,-9 5,1 0,8 -5,1",x,y,k,a)))
def spill(p):
    B=p.blob
    p.shape("20,1396 120,1372 260,1380 300,1400 180,1424 60,1420",inks={'B':.75,'N':.7},flat=1.0,gap=6.5,n=(.05,1,0),t0=.05,cross=.35,outline=0,halo=0)
    p.shape("300,1360 420,1340 520,1352 540,1370 440,1386 330,1382",inks={'B':.75,'N':.7},flat=1.0,gap=6.5,n=(.05,1,0),t0=.05,cross=.35,outline=0,halo=0)
    melon(p,150,1326,112,86,-16)
    melon(p,352,372,104,82,24)
    p.ink(["250,470 262,440 266,414","300,488 306,470 306,456","448,474 452,452 450,434"],6,(.5,.1))
    # quello che si è aperto
    melon(p,428,1318,88,64,10,stem=False)
    p.shape("352,1286! 372,1258! 398,1272! 420,1246! 446,1264! 474,1252! 490,1276! 512,1300! 500,1330 450,1340 396,1326 362,1308",inks={'W':.9,'G':.10,'Y':.1},flat=.1,lines=False,outline=5,halo=1)
    p.shape("364,1288! 378,1270! 402,1282! 422,1260! 448,1276! 472,1264! 484,1284! 500,1302! 490,1322 448,1330 398,1318 370,1304",n=(.1,1,.3),**dict(PULP,outline=0,halo=0))
    for x,y,a in ((394,1300,20),(420,1286,-10),(446,1300,30),(470,1290,10),(424,1312,60),(460,1318,-40)): seed(p,x,y,a)
def driver(p):
    B=p.blob; T=lambda s:tf(s,664,630,.82,9); b=lambda s,r:B([closed(T(s))],r)
    CL=closed(A("540,-700! 900,-700! 900,-338! 548,-338! 520,-520!"))
    # maglia dentro il finestrino
    p.shape(A("556,-338! 566,-392 610,-416 690,-420 750,-400 784,-338!"),n=(.1,1,.3),outline=5.5,halo=2,**WHI)
    p.shape(T("-40,90 -34,150 20,166 60,140 60,80"),n=(.1,1,.3),outline=5,halo=0,tone=[(1,.35)],**SK)
    p.shape(A("540,-346! 806,-346! 812,-324! 540,-324!"),n=(0,1,.4),**dict(APE,outline=5,halo=1))
    for f,(x,y) in ((0,(-92,-6)),(1,(118,0))):
        U=lambda s:T(tf(s,x,y,1,0,bool(f))); p.shape(U("14,-30 -14,-58 -48,-50 -58,-14 -44,28 -16,46 14,30"),n=(.1,1,.4),outline=5.5,halo=4,**SK); p.ink([U("0,-34 -26,-40 -38,-14 -22,16"),U("-14,-14 -20,4 -6,18")],4,(.2,.5))
    F=closed(T("10,-110 80,-100 108,-56 110,0 112,46 98,96 60,136 14,150 -34,138 -74,98 -90,46 -90,0 -90,-56 -60,-100")); ck=b("60,30 104,20 100,70 66,80",14)+b("-84,30 -44,34 -50,84 -78,70",14)
    p.shape(F,n=(.1,1,.18),outline=6,halo=4,tone=[(b("-100,-110 120,-110 120,-62 -100,-62",10),.42),(ck,-.1)],tint={'R':ck*.6},**SK)
    # occhi innocenti, giù verso il vigile
    for cx,cy,rx,ry in ((-30,-30,29,34),(48,-30,34,39)):
        p.shape(T(ell(cx,cy+3,rx+9,ry+9)),outline=0,halo=0,tone=[(1,.1)],**SK); p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5,halo=1)
        p.fillK(T(ell(cx+rx*.30,cy+ry*.46,11.5,12.5))); p.white(T(ell(cx+rx*.30-4,cy+ry*.46-5,4,4.2))); p.ink([T([(cx-rx*.8,cy+ry*.98),(cx,cy+ry+10),(cx+rx*.8,cy+ry*.98)])],4,(.3,.4))
    # sorriso a due denti
    M=closed(T("-62,62! -30,82 14,90 60,80 92,54! 88,96 54,122 14,130 -28,118 -54,92")); p.shape(M,inks={'N':1,'R':.75},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=5.5,halo=0)
    p.shape(T("-24,114 0,102 36,104 60,116 30,128 0,128"),inks={'R':(.70,.2),'P':.4},lines=False,outline=3.4,halo=0)
    for q in ("-30,81! -8,87! -10,108! -28,102!","38,86! 60,78! 58,100! 42,106!"): p.shape(T(q),inks={'W':1},lines=False,outline=4,halo=0)
    p.ink([T("-58,54 -74,60 -76,72"),T("84,46 102,50 106,62")],5,(.2,.3)); p.ink([T("-8,140 14,143 36,139")],3.6,(.3,.3))
    for x,y,a in ((72,122,30),(-46,116,-20)): seed(p,*tf(np.array([[x,y]],float),664,630,.82,9)[0],a,1.0)
    N=closed(T("2,-20 -6,16 -14,40 0,58 34,64 74,60 96,42 88,22 56,10 28,-10"))
    p.shape(N,inks={'P':(.54,.3),'R':(.32,.42)},n=(.1,1,.5),gap=7,t0=.40,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2); p.ink([T("2,-16 -6,16 -15,40 0,59 34,65 74,61 97,42 88,21 60,10")],5.6,(.2,.2)); p.white(T(ell(74,32,8,6,20))); p.ink([T("8,56 18,48 30,54")],5,(.1,.2))
    # mezzo cocomero in testa
    H=closed(T("-128,-70! -124,-132 -90,-190 -30,-222 40,-222 100,-192 136,-134 146,-66! 60,-84 0,-88 -70,-82")); p.shape(H,inks={'G':(.50,.35),'Y':.55,'B':(0,.25)},n=(.2,1,.38),gap=7.5,t0=.30,t1=1.02,duty=.66,cross=.62,outline=0,halo=5)
    for u,w in ((-1.0,13),(-.62,19),(-.18,24),(.28,24),(.70,19),(1.05,13)):
        q=np.array([(8+ (132*math.sin(u))*(math.sin(t))+5*math.sin(t*13+u*7),-78-146*math.cos(t)) for t in np.linspace(.12,1.5,30)]); paint(p,[T(q)],w,{'G':.98,'B':.62,'N':.1},H,.95)
    p.outline(H,6.5); p.white(lens(T("-92,-138 -70,-174 -36,-196"),12)); p.strand([T("10,-220 14,-240 32,-248 40,-238")],8,2.8,(0,.4),inks={'G':.6,'Y':.6})
    p.shape(T("-134,-72! -70,-92 0,-98 70,-94 152,-68! 148,-52! 70,-76 0,-80 -70,-74 -130,-54!"),inks={'W':.9,'G':.12,'Y':.2},flat=.15,lines=False,outline=5,halo=1)
    # il braccio fuori dal finestrino
    p.shape(tube("570,776 524,850 536,930",[84,88,78]),n=(1,.4,.4),outline=6,halo=5,**WHI); p.ink(["560,790 546,826 546,860","512,850 508,884 514,916"],4,(.2,.6))
    p.shape(tube("540,950 574,1010 640,1046",[66,64,48]),n=(.5,1,.4),outline=6,halo=4,**SK)
    p.shape("488,908! 536,926 586,908! 590,946! 538,966 490,946!",n=(.1,1,.4),**dict(WHI,outline=5,halo=2))
def slice_(p):
    # la fetta offerta, e le dita che la reggono
    T=lambda s:tf(s,668,1074,1.0,-16)
    k=dict(SK,gap=6.5,outline=5,halo=3)
    for q in ("-26,-10 -4,12 0,40","-8,-26 20,-4 26,26"): p.shape(T(tube(q,[30,30,25])),n=(1,.4,.4),**k)
    P=closed(T("-104,14! -60,-12 0,-22 60,-12 104,14! 70,80 4,170! -66,86")); 
    p.shape(P,inks={'G':.85,'B':.35,'Y':.4},flat=.3,gap=6,n=(.1,1,.2),outline=6,halo=5,cross=None)
    p.shape(T("-96,20! -58,4 0,-6 58,4 96,20! 66,80 4,168! -64,84"),inks={'W':.95,'G':.10},lines=False,flat=.1,outline=0,halo=0)
    p.shape(T("-88,30! -54,17 0,8 54,17 88,30! 62,80 4,160! -58,84"),n=(.2,1,.2),**dict(PULP,outline=3.6,halo=0)); p.outline(P,6)
    for x,y,a in ((-48,44,20),(-14,36,-10),(22,40,15),(54,46,-20),(-26,76,0),(12,74,10),(40,80,-15),(2,110,5)): seed(p,*tf(np.array([[x,y]],float),668,1074,1.0,-16)[0],a-16,1.05)
    p.shape(T(tube("-50,-20 -34,2 -22,30",[32,34,28])),n=(1,.4,.4),**k); p.shape(T(ell(-21,34,9,10)),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
    p.shape(T("-70,-34 -40,-50 0,-40 22,-18 6,-4 -30,-4 -56,-8"),n=(.4,1,.3),**dict(k,outline=0,halo=0)); p.ink([T("-46,-52 -14,-46 12,-32 24,-14")],5,(.2,.3))
def vigile(p):
    B=p.blob; X,Y=848,1212; T=lambda s:tf(s,X,Y,1.0,0); b=lambda s,r:B([closed(T(s))],r)
    p.shape("700,1470! 690,1390 730,1330 800,1312 900,1312 970,1330 1010,1390 1010,1470!",n=(.1,1,.4),outline=6,halo=5,**BLU)
    p.shape("770,1470! 800,1320! 840,1326! 826,1470!",n=(1,0,.2),**dict(WHI,outline=4.6,halo=1)); p.shape("940,1470! 900,1320! 862,1326! 880,1470!",n=(1,0,.2),**dict(WHI,outline=4.6,halo=1))
    p.shape(T("-86,100! 0,150 86,100! 96,140! 30,168! 0,154! -30,168! -96,140!"),n=(.1,1,.3),**dict(WHI,outline=5,halo=2))
    F=closed(T("0,-90 80,-84 100,-40 104,10 124,50 120,96 80,130 0,140 -80,130 -120,96 -126,50 -106,10 -100,-40 -80,-84")); ck=b("60,20 116,30 110,90 60,80",16)+b("-60,20 -116,30 -110,90 -60,80",16)
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f))); p.shape(U("-98,-30 -126,-46 -144,-30 -142,8 -124,32 -98,26"),n=(.1,1,.4),outline=5,halo=4,**SK)
    p.shape(F,n=(.1,1,.14),outline=6,halo=4,tone=[(b("-110,-90 110,-90 110,-50 -110,-50",10),.4),(ck,-.12)],tint={'R':ck*.75+b("-90,-60 90,-60 110,110 -110,110",30)*.16},**SK)
    # occhi storti verso la fetta e chi la offre
    for cx,cy,rx,ry in ((-46,-16,35,37),(40,-18,35,38)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5,halo=1); p.fillK(T(ell(cx-rx*.44,cy+ry*.04,11.5,12.5))); p.white(T(ell(cx-rx*.44-4,cy+ry*.04-4,3.8,4))); p.ink([T([(cx-rx*.8,cy+ry*.98),(cx,cy+ry+10),(cx+rx*.8,cy+ry*.98)])],4.2,(.3,.4))
        p.ink([T([(cx+rx*.95,cy+4),(cx+rx*.55,cy+8)]),T([(cx+rx*.9,cy+14),(cx+rx*.5,cy+14)])],2.6,(0,.6))
    # un sopracciglio solo, a V
    P=closed(T("-104,-58! -60,-62 -20,-40 -4,-28 12,-40 56,-64 102,-60! 104,-40! 60,-42 20,-16 -2,-6 -24,-16 -62,-40 -102,-38!")); p.shape(P,n=(1,.3,0),**dict(BLK,outline=5,halo=1))
    # bocca serrata sul fischietto
    p.shape(T("-66,92! -40,74 40,72 74,90! 60,120 0,128 -50,120"),inks={'N':1,'R':.7},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=5.5,halo=0)
    for x in (-54,-26,30,54): p.shape(T(f"{x-13},84! {x+13},82! {x+12},114! {x-11},116!"),inks={'W':1},lines=False,outline=3.8,halo=0)
    p.shape(T("-22,86! 24,84! 26,104! 40,110 44,132 26,150 0,150 -16,134 -18,112!"),n=(.3,1,.5),**dict(CHR,outline=5.5,halo=3)); p.fillK(T("-6,92! 12,91! 10,102! -4,102!")); p.white(lens(T("-6,122 -2,134 8,140"),7))
    N=closed(T("-6,-14 -20,14 -36,34 -34,58 -10,70 16,70 36,58 38,34 20,14 8,-14")); p.shape(N,inks={'P':(.50,.3),'R':(.46,.42)},n=(.1,1,.6),gap=7,t0=.42,t1=1.1,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("-8,-8 -20,14 -37,34 -35,58 -10,71 16,71 37,58 39,34 22,14")],5.6,(.2,.2)); p.white(T(ell(-14,34,7,9,15))); p.ink([T("-46,58 -70,72 -84,96"),T("48,58 74,72 88,96")],4.6,(.2,.5))
    # casco bianco, ammaccato dalla gomma
    H=closed(T("-134,-56! -132,-100 -108,-136 -70,-152 -44,-138 0,-126 40,-138 68,-152 110,-134 134,-98 138,-56! 60,-72 0,-76 -66,-72")); p.shape(H,n=(.1,1,.4),outline=6.5,halo=5,**WHI)
    p.shape(T("-160,-58! -90,-84 0,-92 90,-84 162,-58! 168,-36! 90,-60 0,-68 -90,-60 -166,-36!"),n=(.05,1,.4),outline=6,halo=3,**WHI)
    p.shape(T("0,-122! 14,-112 26,-114! 24,-92 0,-78! -24,-92 -26,-114! -14,-112"),inks={'Y':.95,'R':.2},gap=5,n=(.3,1,.3),t0=.4,cross=None,outline=4.6,halo=1)
    p.ink([T("-60,-146 -52,-124 -30,-112"),T("58,-146 52,-126 36,-114"),T("-96,-138 -84,-118 -80,-100")],4.4,(.1,.5))
    p.ink([T("-132,-44 -128,30 -100,110"),T("134,-44 130,30 104,110")],7,(.05,.05))
    # le braccia che reggono la ruota
    for f in (0,1):
        U=lambda s:tf(s,0,0,1,0,bool(f),(X,0))
        p.shape(tube(U("744,1420 700,1340 688,1250"),[110,104,88]),n=(1,.4,.4),outline=6,halo=4,**BLU); p.shape(tube(U("690,1262 706,1160 736,1080"),[90,80,62]),n=(1,.3,.4),outline=6,halo=4,**BLU)
        p.shape(U("648,1300 650,1240 690,1216 730,1236 736,1290 700,1320"),n=(1,.4,.3),**dict(BLU,outline=0,halo=0)); p.ink([U("652,1340 642,1290 646,1230"),U("738,1230 734,1270 736,1310")],6,(.2,.2)); p.ink([U("650,1276 672,1284 696,1282"),U("652,1296 670,1300 688,1298")],4,(.05,.6))
        p.shape(U("680,1106! 712,1120 756,1112! 770,1052! 740,1056 706,1048!"),n=(.2,1,.4),**dict(WHI,outline=5,halo=3))
        for q in ("734,1050 742,1010 764,976","752,1052 766,1016 792,994","760,1062 782,1036 806,1026","724,1050 722,1016 736,986"): p.shape(tube(U(q),[34,34,28]),n=(1,.4,.4),**dict(WHI,gap=6.5,outline=4.8,halo=3))
        p.shape(U("712,1062 716,1030 742,1012 772,1024 778,1052 756,1070 730,1072"),n=(.6,1,.3),**dict(WHI,outline=0,halo=0)); p.ink([U("709,1056 713,1032 722,1018"),U("776,1050 764,1064 750,1070")],5,(.1,.3))

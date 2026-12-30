"""Il Ramaiolo."""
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
def ell(cx,cy,a,b,rot=0,n=46):
    c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); t=np.linspace(0,2*np.pi,n+1)[:-1]
    x,y=a*np.cos(t),b*np.sin(t); return np.c_[cx+x*c-y*s,cy+x*s+y*c]
def paint(p,paths,w,cols,clip=None,k=1.0):
    """solo colore, sotto le righe incise: strisce e quadri che seguono la stoffa"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
SK=dict(inks={'P':(.60,.35),'R':(.04,.24)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=8.5,t0=.40,t1=1.15,duty=.62,cross=.88)
RED=dict(inks={'R':(.92,.15),'Y':.35},gap=8,t0=.32,t1=1.05,duty=.66,cross=.65)
BO=dict(inks={'R':(.62,.12),'B':(.42,.35),'N':(.05,.2)},gap=8,t0=.30,t1=1.05,duty=.68,cross=.6)
COP=dict(inks={'R':(.44,.42),'Y':(.74,.12),'N':(0,.35)},gap=8,t0=.36,t1=1.05,duty=.68,cross=.7)
OC=dict(inks={'Y':(.80,.12),'R':(.08,.28),'N':(0,.22)},gap=8,t0=.34,t1=1.06,duty=.66,cross=.66)
BX,BY,BA=876,218,11
def draw(S):
    p=Press(1080,1440,S,seed=10)
    glory(p); body(p); hiparm(p); nonna(p); arm(p); ladle(p); fist(p); nonno(p)
    return p
def glory(p):
    CX,CY=BX,BY+40; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    ang=np.arctan2(yy-CY,xx-CX); r=np.hypot(xx-CX,yy-CY); N=26
    saw=np.abs(((ang/(2*np.pi)*N+.2)%1)-.5)*2; ray=np.clip((saw-.5)*r*2*np.pi/N/2/7+.5,0,1); d=np.clip((r-200)/900,0,1)
    p.shape(full,inks={'B':(1-ray)*(.62+.3*d)+ray*(.03+.12*d),'G':(1-ray)*(.42+.2*d)+ray*(.05+.10*d),'Y':ray*(.26+.12*d)+.03,'W':ray*.5},flat=0,
        tone=[((1-ray)*(.30+.45*d)+ray*(.12+.22*d),1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.62,phi=lambda X,Y,Z:np.hypot(X-CX,Y-CY)/9)
    for i in range(N*2):
        a=((i/2+.25)-.2)/N*2*np.pi; p.ink(np.array([(CX+math.cos(a)*u,CY+math.sin(a)*u) for u in np.linspace(190,1500,60)]),2.6,(.2,0))
    # wainscot behind the war zone
def sprigs(p,P):
    for x,y in P: p.shape([ell(x-7,y,6,6),ell(x+7,y,6,6),ell(x,y-9,6,6)],inks={'Y':.75,'W':.4},lines=False,outline=0 if p.simple else 2,halo=1)
def body(p):
    B=p.blob
    p.shape("300,640 214,690 166,790 150,900 156,980 176,1040 130,1120 88,1240 66,1470! 770,1470! 756,1260 716,1130 672,1040 690,940 690,840 656,720 560,644 430,620",n=(.08,1,.4),outline=6.5,halo=5,tone=[(B("560,720 700,760 720,1000 760,1440 600,1440 620,1000",40),.18)],**BO)
    # little sprigs on the cloth
    sprigs(p,((196,850),(236,770),(640,860),(604,780),(118,1210),(100,1310),(150,1140),(90,1400),(712,1230),(690,1130),(736,1330),(650,960),(186,930)))
    # bust under the bib, then the skirt of the apron
    p.shape("270,830! 262,900 246,980 300,1030 420,1046 540,1030 598,980 580,900 566,830! 420,860",n=(.05,1,.16),outline=5.5,halo=3,tone=[(B("250,970 600,970 600,1050 250,1050",18),.10)],**SH)
    p.ink(["418,880 424,940 416,1000","290,900 280,960 300,1000","548,900 560,960 546,996"],3.8,(.3,.6))
    for q in ("330,850 322,770 318,650","520,850 530,770 536,650"): p.shape(tube(q,[40,38,36]),n=(1,.3,.3),**dict(SH,outline=5,halo=3))
    for x in (328,522): p.shape(ell(x,846,11,11),inks={'R':.9,'Y':.3},lines=False,outline=3.6,halo=1); p.white(ell(x-3,843,3,3))
    p.shape("252,1040! 330,1060 420,1066 510,1060 596,1040! 640,1160 664,1300 668,1470! 178,1470! 186,1300 210,1160",n=(1,.12,.12),tone=[(1,-.10)],outline=5.5,halo=3,**SH)
    p.shape("240,1016! 330,1040 420,1046 510,1040 610,1016! 616,1062! 510,1086 420,1092 330,1086 236,1062!",n=(.05,1,.4),outline=5,halo=2,**SH)
    p.ink(["300,1092 280,1200 262,1400","360,1096 346,1180 340,1290","470,1096 486,1200 494,1330","550,1090 580,1200 600,1380","420,1100 424,1160 420,1220"],4.4,(.05,.6))
def hiparm(p):
    p.shape(tube("72,930 98,1010 190,1078",[112,104,76]),n=(.6,1,.35),outline=6,halo=4,**SK)
    p.ink(["150,1080 176,1100 204,1112","110,1040 130,1062"],3.6,(.3,.5))
    # hand on the hip, fingers forward
    T=lambda q:tf(q,196,1090,1.02,14); k=dict(SK,gap=7,outline=5,halo=3)
    for q,w in (("88,44 122,58 146,70",(42,42,36)),("98,20 140,28 172,36",(45,44,38)),("100,-8 146,-6 182,0",(46,45,38)),("92,-34 136,-38 172,-36",(44,43,36))): p.shape(T(tube(q,w)),**k)
    p.shape(T("-6,-44 30,-54 66,-56 98,-50 114,-24 114,10 104,42 84,62 50,62 14,54 -8,44 -14,0"),tone=[(p.blob([closed(T("0,20 110,20 90,70 0,64"))],10),-.5)],**dict(k,outline=0,halo=0,n=(.1,1,.12)))
    p.ink([T("-6,-46 30,-56 48,-58 84,-56 98,-50"),T("-10,46 16,56 50,64 84,64")],5,(.05,.3)); p.ink([T("4,-34 -4,-6 6,30"),T("20,-30 14,-6 20,20")],3.4,(.3,.4))
    p.ink([T(q) for q in ("106,-46 114,-36 110,-24","112,-20 120,-8 114,4","112,10 118,20 110,32","100,36 104,46 96,56")],4,(.3,.3))
    p.ink([T(q) for q in ("88,-32 96,-28 96,-20","94,-6 102,-2 100,6","92,20 98,24 96,32")],3.4,(.3,.3))
    for x,y,a in ((163,-36,2),(173,-1,8),(163,34,12),(138,66,22)): p.shape(T(ell(x,y,10,11,a)),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
    # puffed sleeve with its band
    p.shape("300,650 200,680 104,756 44,846 34,930 72,970 130,968 170,930! 220,880 270,820",n=(.3,1,.5),outline=6,halo=4,**BO)
    p.shape("30,902! 70,950 124,952 178,908! 188,944! 134,990 62,988 22,940!",n=(.1,1,.4),**dict(SH,outline=5,halo=3))
    p.ink(["240,730 170,780 120,850","270,770 200,820 164,890","120,800 84,860 74,920"],4,(.2,.6))
    sprigs(p,((206,726),(136,790),(186,830),(94,880),(250,690)))
def nonna(p):
    B=p.blob; T=lambda s:tf(s,398,462,1.04,5); b=lambda s,r:B([closed(T(s))],r)
    p.shape("300,600 292,690 330,740 420,764 510,740 552,690 540,600",outline=0,halo=0,tone=[(1,.5)],**SK)
    p.shape("296,648! 262,690 250,730! 300,772 420,796 540,772 584,730! 570,690 544,648! 420,700",n=(.1,1,.2),tone=[(B("300,640 544,640 540,720 300,720",12),.3)],**dict(SH,outline=5,halo=3))
    # scarf: hood first, the face sits in it
    S_=closed(T("10,-262 100,-246 170,-186 204,-90 212,20 206,110 176,180 120,226 40,262 -20,258 -100,226 -166,170 -204,90 -212,-10 -200,-110 -158,-196 -84,-248"))
    p.shape(S_,n=(.2,1,.16),outline=6.5,halo=5,**OC)
    r=rng(2)
    for x,y in ((-20,-226),(60,-224),(-94,-206),(130,-176),(-160,-136),(176,-108),(-188,-50),(196,-26),(-184,36),(188,56),(-160,118),(158,134)):
        p.shape(T(np.vstack([[(x+(13+5*math.cos(5*t))*math.cos(t),y+(13+5*math.cos(5*t))*math.sin(t))] for t in np.linspace(0,2*np.pi,41)[:-1]])),inks={'R':.95,'Y':.3},lines=False,outline=3,halo=1)
        p.shape(T(ell(x,y,4.5,4.5)),inks={'W':1},lines=False,outline=0,halo=0)
    F=closed(T("0,-176 80,-166 134,-120 154,-50 162,20 168,80 152,136 104,178 44,204 -20,202 -84,180 -136,138 -158,80 -156,10 -150,-60 -124,-126 -70,-168"))
    cl,cr=b("-140,20 -80,0 -40,50 -60,110 -130,110",24),b("154,20 110,0 76,50 96,110 150,110",22)
    p.shape(F,n=(.1,1,.28),outline=6,halo=0,tone=[(b("-150,-190 150,-190 150,-126 0,-150 -150,-120",14),.40),(b("-170,-120 -140,-120 -140,120 -170,120",12),.22),(cl,-.10),(cr,-.08),(b("-90,150 100,150 80,210 -70,210",16),-.30)],tint={'R':(cl+cr)*.55},**SK)
    # white hair parted under the scarf
    for q,g,sd in (("8,-176! -40,-172 -90,-150 -126,-118 -146,-66! -110,-92 -60,-116 -10,-128 10,-150!",["6,-168 -60,-156 -140,-78","8,-156 -50,-134 -138,-76"],1),("8,-176! 50,-172 96,-150 130,-116 150,-60! 118,-92 76,-114 30,-128 10,-150!",["10,-168 70,-156 144,-74","10,-156 60,-134 140,-72"],2)):
        P=closed(T(q)); p.shape(P,inks={'W':(1,-.35),'N':(0,.3)},gap=8,t0=.6,cross=None,outline=5,halo=2,n=(.2,1,.4)); p.ink(comb([T(x) for x in g],8,sd),2.8,(.15,.5),clip=P)
    # eyes, sliding down to the culprit
    for s,cx in ((-1,-52),(1,76)):
        cy=-22; e=lambda a,c,dx=0,dy=0:T(ell(cx+dx,cy+dy,a,c))
        p.shape(e(46,40,0,4),outline=0,halo=0,tone=[(1,.14)],**dict(SK,gap=6))
        p.shape(e(34,31),inks={'W':1},flat=.1,lines=False,outline=4.6,halo=1)
        p.shape(e(16,17,14,11),inks={'N':.8,'R':.4,'Y':.4},flat=.6,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(e(8.5,9,16,13)); p.white(e(4,4,10,7))
        # upper lid pressed down by the brow
        lid=closed(T([(cx-38,cy+(-20 if s>0 else -8),0),(cx-38,cy-40),(cx+38,cy-40),(cx+38,cy+(-8 if s>0 else -20)),(cx+38 if s>0 else cx+38,cy-6 if s>0 else cy-16,1),(cx,cy-16),(cx-38,cy-16 if s>0 else cy-6,1)]))
        p.shape(lid,outline=0,halo=0,**dict(SK,gap=5.5,t0=.25)); p.ink([T([(cx-38,cy-(4 if s<0 else 18)),(cx-10,cy-(12 if s<0 else 16)),(cx+12,cy-(16 if s<0 else 12)),(cx+38,cy-(18 if s<0 else 4))])],5.5,(.15,.15))
        p.ink([T([(cx-30,cy+30),(cx,cy+42),(cx+32,cy+28)]),T([(cx-20,cy+44),(cx+4,cy+54),(cx+28,cy+42)])],4,(.3,.4))
        w=closed(T([(12+s*14,-46,1),(12+s*30,-78),(12+s*62,-104),(12+s*104,-132),(12+s*150,-150,1),(12+s*128,-112),(12+s*142,-108,1),(12+s*96,-78),(12+s*40,-36)]))
        p.shape(w,inks={'W':(1,-.4),'N':(.1,.4)},gap=6,t0=.5,n=(.6,1,0),outline=5,halo=2,cross=None); p.ink(comb([T([(12+s*22,-54),(12+s*64,-92),(12+s*142,-142)]),T([(12+s*32,-42),(12+s*76,-76),(12+s*134,-108)])],6,3),2.6,(.2,.4),clip=w)
        p.ink([T([(cx+s*42,cy+6),(cx+s*58,cy+2),(cx+s*66,cy-8)]),T([(cx+s*42,cy+16),(cx+s*56,cy+18),(cx+s*66,cy+16)])],3.8,(.1,.5))
    p.ink([T("2,-66 -4,-86 0,-104"),T("22,-66 28,-88 22,-106")],4.6,(.2,.5))
    # mouth clamped shut, underlip out
    p.shape(T("-30,143 -8,134 18,131 48,134 70,143 62,159 42,168 18,170 -8,168 -24,159"),inks={'P':.5,'R':(.42,.35)},n=(.1,1,.5),gap=6,t0=.42,outline=4,halo=0,cross=None)
    p.ink([T("-70,162 -56,142 -22,131 18,128 60,131 92,142 108,162")],9,(.15,.15)); p.ink([T("-14,180 18,184 48,180"),T("-72,150 -78,164 -70,176"),T("108,148 116,162 110,174")],4.4,(.3,.4))
    p.ink([T(q) for q in ("-22,108 -20,114 -21,121","-4,106 -3,112 -4,118","40,106 40,112 42,118","58,108 58,114 62,121")],3.4,(.2,.3))
    p.ink([T("-40,64 -72,92 -84,128"),T("72,64 102,92 116,128")],5,(.2,.5))
    # nose
    N=closed(T("16,-56 30,-20 40,16 66,34 72,62 52,84 18,92 -18,82 -36,60 -28,34 -4,16 2,-20"))
    p.shape(N,tone=[(b('-10,66 46,66 40,96 -4,96',7),-.4)],inks={'P':(.56,.3),'R':(.20,.40)},n=(.1,1,.4),gap=7,t0=.40,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("2,-48 0,-16 -8,14 -30,34 -37,60 -18,83 18,93 54,84 73,62 66,34 46,18")],5.8,(.25,.25)); p.ink([T("-14,80 -4,70 8,76"),T("28,78 40,70 50,76")],5,(.2,.2)); p.white(T(ell(4,48,8,11,15)))
    p.shape(T(ell(-66,158+18,11,10)),**dict(SK,outline=3.6,halo=2)); p.ink([T("-68,182 -78,196 -76,208"),T("-64,184 -64,200 -56,210")],3.4,(0,.6))
    # knot under the chin
    p.shape(T("20,232! -20,270 -70,300 -96,340! -52,338 -30,362! 0,320 34,262"),n=(1,.4,.5),outline=5.5,halo=4,**OC); p.shape(T("40,232! 80,266 120,286 150,322! 108,328 92,356! 58,318 28,262"),n=(-1,.4,.5),outline=5.5,halo=4,**OC)
    p.shape(T("-4,222 28,212 62,222 68,250 48,272 16,274 -6,254"),n=(.1,1,.6),outline=5.5,halo=3,**OC); p.ink([T("6,276 -20,304 -46,326"),T("54,274 80,300 106,318")],4,(.1,.5))
def arm(p):
    # sleeve out to the elbow, forearm up
    p.shape(tube("820,956 798,880 748,790",[124,120,96]),n=(.4,1,.35),outline=6,halo=4,**SK)
    p.ink(["838,900 826,860 806,826","770,900 764,880"],3.6,(.3,.5))
    p.shape("540,650 640,690 716,772 780,830! 850,860 872,940 846,1010 780,1024 700,990 620,930 560,840",n=(-.3,1,.5),outline=6,halo=4,**BO)
    p.shape("726,838! 772,868 826,858 862,826! 884,860! 838,902 768,910 712,872!",n=(.1,1,.4),**dict(SH,outline=5,halo=3))
    p.ink(["610,740 690,800 730,860","600,800 670,880 760,950","640,910 720,970 800,980"],4,(.2,.6))
    sprigs(p,((590,730),(650,800),(604,850),(690,880),(760,930)))
def ladle(p):
    B=p.blob; T=lambda s:tf(s,BX,BY,1,BA)
    # inside
    p.shape(T(ell(0,0,190,66)),outline=0,halo=6,**COP)
    body_=closed(T("-190,0! -190,80 -160,162 -92,222 0,242 92,222 160,162 190,80 190,0! 150,40 80,60 0,66 -80,60 -150,40"))
    p.shape(body_,n=(.05,1,.35),outline=6.5,halo=5,**dict(COP,gap=8.5))
    # hammered facets
    r=rng(4); h=[]
    for j,(R,n) in enumerate(((112,9),(154,8),(196,6))):
        for i in range(n):
            x=(i-(n-1)/2)*(300/n)*(1-.12*j)+r.uniform(-5,5); y=R*math.sqrt(max(.05,1-(x/190)**2))+6; h.append(T([(x-13,y),(x,y+7),(x+13,y-1)]))
    if not p.simple: p.ink(h,3,(.3,.3),clip=body_)
    p.white(T("-140,70 -128,60 -104,120 -66,160 -80,162 -118,130")); p.white(T("-96,84 -84,80 -72,108 -82,110"))
    p.shape(T(ell(0,0,190,66)),inks={'R':.35,'Y':.8,'N':.1},flat=.2,lines=False,outline=6,halo=0)
    p.shape(T(ell(0,1,176,55)),n=(.1,1,.3),light=(.5,.6,.59),outline=4,halo=0,**dict(COP,tone=[(1,.3)]))
    # soup to the brim, slopping over
    sp=dict(inks={'R':(.78,.2),'Y':(.75,.1)},gap=7,t0=.34,t1=1.05,cross=.8,outline=5,halo=2)
    L=closed(T("-150,8 -100,-22 -20,-34 70,-34 140,-20 182,2 192,20 188,60 180,110 168,124 156,108 156,70 142,48 124,58 122,120 116,186 98,206 82,186 84,120 80,66 58,60 46,78 44,104 30,112 18,102 18,72 0,54 -70,46 -130,30"))
    p.shape(L,n=(.1,1,.4),**sp)
    for x,y,a in ((-90,4,20),(-30,-12,-30),(20,14,10),(86,-10,40),(130,14,-20),(-46,24,0)): p.shape(T(ell(x,y,17,10,a)),inks={'W':.85,'Y':.25},outline=3.6,halo=0,gap=5,t0=.5,cross=None)
    p.white(T("88,120 93,120 92,170 87,172")); p.white(T("170,46 176,46 172,88 167,88")); p.shape(T("30,-22! 48,-44 78,-40 88,-24! 64,-12 44,-12"),inks={'G':.8,'Y':.4},gap=5,n=(1,.4,0),outline=3.6,halo=0,cross=None)
    # falling drop
    p.shape("914,500! 936,552 938,586 914,606 890,586 894,552",**sp); p.white("904,562 910,558 908,584 902,584")
    # handle: strap riveted on, long shaft, hook
    st=dict(COP,gap=7)
    p.shape("690,176 706,150 734,156 742,190 746,260 750,330 734,372 724,420 718,520 712,640 706,760 702,900 698,962! 666,962! 670,900 676,760 682,640 688,520 692,420 684,370 676,320 682,240",n=(.25,1,.3),outline=6,halo=5,**st)
    p.strand([tf("698,930 698,990 680,1022 646,1020 634,990 644,972",-14,0)],22,4.6,(0,.35),inks={'R':.55,'Y':.75,'N':.1})
    for y in (214,268,322): p.shape(ell(713,y,11,11),inks={'Y':.8,'R':.3},gap=5,t0=.4,outline=4,halo=1)
    p.ink(["698,440 692,560 688,650"],4,(.2,.4),K=0)
def fist(p):
    k=dict(SK,gap=7,outline=5.5,halo=3)
    p.shape("760,640 790,690 800,760 780,806 740,816 716,800 720,700",**dict(k,outline=0,halo=0)); p.ink(["758,642 790,690 801,760 790,800"],5.5,(.1,.1))
    for i,(y,l,w) in enumerate(((652,646,50),(698,638,52),(744,642,50),(787,654,44))): p.shape(tube(f"{772-i*2},{y+6} 716,{y-6} {l+16},{y}",[w,w,w*.92]),**k)
    p.ink(["780,676 772,672","786,722 776,720","784,766 774,766"],4,(.2,.3)); p.ink(["748,640 758,648 758,660","750,688 760,696 760,708","746,734 756,742 754,754"],3.4,(.3,.3))
    p.shape(tube("640,776 632,720 652,672 690,640",[36,42,42,34]),**k)
    p.shape(ell(690,638,13,11,-40),inks={'P':.25,'W':.6},outline=3.2,halo=0,lines=False); p.ink(["634,716 644,712 650,716"],3.6,(.2,.3))
def nonno(p):
    B=p.blob; T=lambda s:tf(s,884,1108,.97,-7); b=lambda s,r:B([closed(T(s))],r)
    p.shape("690,1470! 700,1340 740,1262 800,1216 874,1206 950,1216 1020,1256 1062,1340 1074,1470!",n=(.1,1,.4),outline=5.5,halo=5,**dict(SH,inks={'B':(.35,.4),'W':.2}))
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f)))
        p.shape(U("-108,-30 -138,-50 -158,-36 -156,6 -138,34 -108,30"),outline=5,halo=4,**SK); p.ink([U("-116,-24 -140,-34 -144,-6 -130,16")],3.8,(.2,.5))
    F=closed(T("0,-110 70,-100 104,-60 108,-10 134,30 142,76 116,116 60,136 0,140 -60,136 -118,116 -144,74 -134,30 -108,-10 -104,-60 -70,-100"))
    c=b("-134,40 -90,20 -60,70 -110,110",16)+b("134,40 90,20 60,70 110,110",16)
    p.shape(F,n=(.1,1,.3),outline=6,halo=4,tone=[(b("-110,-110 110,-110 110,-64 -110,-64",10),.4),(c,-.15)],tint={'R':c*.6},**SK)
    for s in (-1,1):
        cx=s*42-4; cy=-20; e=lambda a,q,dx=0,dy=0:T(ell(cx+dx,cy+dy,a,q))
        p.shape(e(36,40),inks={'W':1},flat=.1,lines=False,outline=5,halo=2); p.fillK(e(11,12,-13,-16)); p.white(e(4,4,-17,-20))
        p.ink([T([(cx-28,cy+44),(cx,cy+54),(cx+28,cy+44)])],4,(.3,.4))
    # drumstick, caught in the act
    bn=dict(inks={'W':.9,'Y':.2},gap=6,t0=.45,outline=5,halo=3)
    p.shape(T(tube("-50,98 -120,132 -176,158",[24,20,20])),**bn); p.shape([T(ell(-190,150,17,15)),T(ell(-178,176,17,15))],**bn); p.shape(T(ell(-176,160,14,12)),**dict(bn,outline=0,halo=0,lines=False))
    p.fillK(closed(T("-56,84 -20,70 24,70 58,86 40,118 0,126 -44,116")))
    p.shape(T("-20,72 10,74 24,96 6,122 -40,134 -84,132 -92,110 -70,88"),inks={'R':(.45,.4),'Y':.8,'N':(.1,.4)},n=(.3,1,.5),gap=6,t0=.25,outline=5,halo=2)
    p.shape(T("-30,68! 0,64 34,68! 28,86! 2,84 -24,86!"),inks={'W':1},lines=False,outline=3,halo=0); p.ink([T("4,65 4,84")],3,(0,0))
    # pepper-and-salt moustache
    for s in (-1,1):
        P=closed(T([(0,44,1),(s*30,40),(s*62,52),(s*84,74),(s*92,92,1),(s*60,84),(s*30,76),(0,72,1)])); p.shape(P,inks={'N':(.45,.4)},n=(.2,1,.4),gap=6,t0=.3,outline=5,halo=2,cross=None); p.ink(comb([T([(s*6,50),(s*44,54),(s*84,84)]),T([(s*6,66),(s*40,70),(s*76,86)])],7,5),3,(.1,.5),clip=P)
    N=closed(T("-4,-30 16,0 34,16 36,42 18,58 -4,62 -26,58 -44,42 -40,16 -22,0"))
    p.shape(N,inks={'P':(.52,.3),'R':(.40,.42)},n=(.1,1,.6),gap=7,t0=.42,t1=1.1,cross=.85,outline=0,halo=0,puff=1.2); p.ink([T("-20,-12 -24,2 -41,16 -45,42 -26,58 -4,63 18,58 37,42 34,16 18,2")],5.4,(.2,.2)); p.white(T(ell(-20,20,7,9,15)))
    # colander helmet
    en=dict(inks={'W':(.95,-.4),'B':(.10,.45),'N':(0,.2)},gap=7.5,t0=.38,t1=1.1,cross=.8)
    for f in (0,1): p.strand([T(tf("-138,-104 -176,-112 -184,-86 -150,-70 -132,-74",0,0,1,0,bool(f)))],15,4.4,(0,0),inks={'B':.75,'G':.2})
    C=closed(T("-146,-84! -140,-140 -100,-196 0,-222 100,-196 140,-140 146,-84! 80,-66 0,-60 -80,-66"))
    p.shape(C,n=(.1,1,.4),outline=6,halo=5,**en)
    for (y,n,w) in ((-196,3,46),(-162,5,44),(-126,7,38)):
        for i in range(n):
            x=(i-(n-1)/2)*w; p.fillK(T(ell(x,y+abs(x)*abs(x)*(-.0006)+8,8.5,8)))
    p.shape(T("-156,-98! -80,-76 0,-70 80,-76 156,-98! 158,-74! 80,-50 0,-44 -80,-50 -158,-74!"),inks={'B':(.75,.2),'G':.2},n=(.05,1,.3),gap=6.5,outline=5.5,halo=3)
    # the lid
    X,Y=866,1424; red=dict(RED,gap=8)
    p.shape(ell(X,Y,196,142),n=(.1,1,.12),outline=6.5,halo=5,**red); p.shape(ell(X,Y+2,160,112),n=(.1,1,.4),outline=5,halo=0,**red)
    p.ink([np.array(ell(X,Y,179,127))[24:42]],5,(.3,.3),K=0)
    p.shape(ell(X,Y-6,36,28),inks={'N':1,'B':.5},gap=6,t0=.15,outline=5,halo=4); p.white(ell(X-12,Y-16,7,5))
    # ten white knuckles
    for x0,sg in ((740,1),(992,-1)):
        for i in range(4):
            x=x0+sg*i*31-(0 if sg>0 else 0); yy=Y-142*math.sqrt(max(0,1-((x-X)/196)**2)); a=(x-X)*.12
            p.shape(tube([(x-a*.3,yy-14),(x,yy+8),(x+a*.4,yy+36)],[31,32,26]),**dict(SK,gap=6.5,outline=4.8,halo=2)); p.shape(ell(x+a*.4,yy+38,8,9),inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)

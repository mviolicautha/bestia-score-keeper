"""Bello Gadollo."""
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
class Shift:
    """la stessa pressa, col foglio spostato: per muovere un gruppo intero"""
    def __init__(s,p,dx,dy): s.p,s.d=p,(dx,dy)
    def m(s,q):
        if isinstance(q,str) or (isinstance(q,list) and isinstance(q[0],tuple)): return tf(q,*s.d)
        return [s.m(x) for x in q] if isinstance(q,list) else q+np.array(s.d,float)
    def shape(s,q,**k): return s.p.shape(s.m(q),**k)
    def blob(s,q,r): return s.p.blob([closed(x) if not isinstance(x,np.ndarray) else x for x in s.m(q if isinstance(q,list) and not isinstance(q[0],tuple) else [q])],r)
    def ink(s,q,w=3,taper=(.35,.35),clip=None,K=1): return s.p.ink(s.m(q if isinstance(q,list) else [q]),w,taper,None if clip is None else s.m(clip),K)
    def strand(s,q,*a,**k): return s.p.strand(s.m(q),*a,**k)
    def fillK(s,q): s.p.fillK(np.array(closed(s.m(q)) if not isinstance(q,np.ndarray) else s.m(q)))
    def white(s,q): s.p.white(closed(s.m(q)) if not isinstance(q,np.ndarray) else s.m(q))
def paint(p,paths,w,cols,clip=None,k=1.0):
    """solo colore, sotto le righe incise: strisce e quadri che seguono la stoffa"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
SK=dict(inks={'P':(.60,.35),'R':(.04,.24)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=8.5,t0=.40,t1=1.15,duty=.62,cross=.88)
WC=dict(inks={'Y':(.80,.12),'R':(.10,.25),'N':(0,.2)},gap=8.5,t0=.34,t1=1.08,duty=.66,cross=.7)
FX=lambda q,f:tf(q,0,0,1,0,bool(f),(540,0))
def draw(S):
    p=Press(1080,1440,S,seed=33)
    room(p); body(p); arms(p); napkin(p); head(p); pop(p); table(p)
    return p
def room(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; B=p.blob
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    r=np.hypot(xx-540,(yy-600)*.8); st=np.clip((np.abs(((xx/90)%1)-.5)-.25)*40+.5,0,1)
    p.shape(full,inks={'B':.40+.22*st,'G':.62+.2*st,'Y':.18*(1-st)},flat=0,tone=[(.30+.30*np.clip((r-350)/500,0,1)+.12*st,1)],gap=8,cross=None,outline=0,halo=0,t0=.15,duty=.62,n=(0,1,0),wob=.4)
    for i in range(12):   # wallpaper sprigs
        for j in range(11):
            x=22+i*90; y=40+j*110+(i%2)*55
            p.shape([np.array(closed(tf("0,-15! 6,-4 0,5! -6,-4",x,y))),np.array(closed(tf("0,4! 12,-2 16,-12! 5,-8",x,y))),np.array(closed(tf("0,4! -12,-2 -16,-12! -5,-8",x,y)))],inks={'Y':.75,'G':.2},flat=.2,lines=False,outline=2.6,halo=1)
    # ham on its rope
    p.strand(["150,-20 152,120 150,300"],8,2.6,(0,0),inks={'Y':.5,'N':.2})
    p.shape("150,280 172,290 168,330 190,390 236,470 240,560 196,628 130,640 70,600 50,520 74,430 116,370 134,320 130,290",inks={'R':(.55,.3),'N':(.35,.3),'Y':.35},n=(.3,1,.5),gap=8,t0=.26,t1=1.05,cross=.6,outline=5.5,halo=4)
    p.shape("150,290 176,296 172,322 150,330 130,320 128,298",inks={'Y':.4,'W':.5},n=(0,1,.4),gap=6,outline=4,halo=1); p.ink(["132,310 150,316 172,308"],3.4,(.1,.1))
    p.shape("84,500 112,430 160,420 200,470 208,550 176,604 122,612 80,570",inks={'W':.85,'P':.25},n=(.3,1,.2),gap=8,outline=4.5,halo=0,cross=None,t0=.6)
    p.shape("100,506 122,450 156,442 184,480 190,546 164,586 124,592 96,560",inks={'R':(.62,.2),'P':.5},n=(1,.5,.2),gap=7,outline=3.4,halo=0,cross=None,t0=.4)
    p.shape(ell(140,506,18,16),inks={'W':.9},flat=.2,lines=False,outline=3.8,halo=0); p.fillK(ell(140,506,7,6))
    p.ink(["168,470 178,510 172,556","120,560 140,572 160,566"],5,(.3,.3),K=0)
    # the ancestor: portrait of a pig, watching the button come
    e=lambda a,b,x=880,y=190:ell(x,y,a,b)
    p.shape(tf(e(134,158),14,14),inks={'N':.6},flat=.9,gap=6,outline=0,halo=0,cross=.5,n=(0,1,0))
    p.shape(e(134,158),inks={'O':.85,'Y':.55},n=(.4,1,.8),gap=7,t0=.3,cross=.8,outline=5.5,halo=4); p.shape(e(106,130),inks={'B':.35,'Y':.35},n=(1,1,0),flat=.55,gap=7,cross=None,outline=5,halo=0)
    pk=dict(inks={'P':(.60,.3),'R':(.12,.25)},gap=6.5,t0=.42,cross=.9,outline=4.5,halo=3)
    p.shape("800,316 814,272 850,256 910,256 946,272 960,316! 920,320 880,321 840,320",n=(.1,1,.3),**dict(pk,inks={'B':.75,'N':.5}))
    p.shape("852,262! 880,300! 908,262!",inks={'W':1},flat=.1,lines=False,outline=3.4); p.shape("868,272! 880,280! 892,272! 890,308! 880,316! 870,308!",inks={'R':.95,'Y':.3},flat=.3,lines=False,outline=3)
    for f in (0,1): p.shape(tf("830,140! 806,98 818,76! 856,96 864,122!",0,0,1,0,bool(f),(880,0)),n=(1,1,.4),**pk)
    p.shape("880,104 926,118 950,160 952,210 928,252 880,266 832,252 808,210 810,160 834,118",n=(.1,1,.35),**pk)
    for x in (848,908):
        p.shape(ell(x,160,20,23),inks={'W':1},flat=.1,lines=False,outline=3.8,halo=0); p.fillK(ell(x-2,173,8.5,9)); p.white(ell(x-5,170,3,3))
    p.ink(["824,134 840,122 860,126","932,134 918,122 898,126"],5,(.2,.4))
    p.shape("880,184 910,190 918,210 906,230 880,236 854,230 842,210 850,190",n=(.1,1,.4),**dict(pk,inks={'P':.6,'R':(.3,.3)}))
    p.fillK(ell(867,210,6,10,8)); p.fillK(ell(893,210,6,10,-8)); p.fillK(ell(880,247,11,6))
def body(p):
    B=p.blob
    # upper sleeves, behind the belly
    for f in (0,1):
        T=lambda q:FX(q,f)
        p.shape(T("400,570 300,588 196,640 116,736 62,850 50,960 90,1040 200,1060 330,1000 380,760"),n=(.15 if not f else -.15,1,.5),outline=6,halo=5,tone=[(B([closed("880,700 1010,760 1060,1000 860,1050 820,760")],30),.14)] if f else None,**SH)
        p.ink([T(q) for q in ("236,652 180,720 156,780","128,770 92,850 82,920","196,800 160,870 150,930")],3.8,(.25,.6))
    # the belly: one great ball of shirt, waistcoat hanging on by a button
    belly="540,560 690,580 810,650 900,770 940,930 926,1110 850,1270 700,1360 540,1376 380,1360 230,1270 154,1110 140,930 180,770 270,650 390,580"
    p.shape(belly,n=(.05,1,.45),outline=6.5,halo=5,tone=[(B("420,840 660,840 660,1100 420,1100",30),-.10)],**SH)
    p.ink(["541,800 548,900 550,1000 541,1150"],3.6,(.1,.1))
    p.ink(["536,892 490,880 440,900","538,898 500,912 456,946","560,892 604,880 640,896","560,900 600,914 626,940","538,1024 490,1030 424,1010","538,1030 496,1054 450,1080","562,1024 610,1030 660,1010","562,1032 600,1056 636,1080"],3.8,(.1,.6))
    for y in (896,1028): p.shape(ell(549,y,13,12),inks={'W':.9,'B':.1},flat=.2,lines=False,outline=4,halo=2); p.fillK(ell(545,y,2.4,2.4)); p.fillK(ell(553,y,2.4,2.4))
    ctr=opened("390,580 270,650 180,770 140,930 154,1110 230,1270 380,1360 540,1376")
    for f in (0,1):
        half=closed(FX("400,576! 270,650 180,770 140,930 154,1110 230,1270 380,1360 545,1376! 540,1144! 470,1112 412,1050 392,970 408,880 460,810 541,760! 480,700 440,630",f))
        p.shape(half,n=(.12 if not f else -.12,1,.45),tone=[(B([closed("840,640 960,760 980,1100 860,1300 640,1380 760,1200 840,1000")],34),.22)] if f else None,outline=6,halo=3,**WC)
        inn=resamp("440,600 470,700 440,820 392,900 380,980 410,1070 480,1140 541,1170 542,1376",60); out=resamp(ctr[4:],60)
        cs=[(inn*(1-k)+out*k) for k in (.12,.34,.56,.78)]
        paint(p,[FX(c,f) for c in cs],11,{'R':.75,'Y':.7},clip=half)
        p.ink([FX(q,f) for q in ("534,1156 460,1160 390,1140","534,1164 480,1186 420,1196","530,1148 460,1120 400,1070","534,1172 510,1196 496,1216")],4.2,(.1,.6))
    x,y=541,1160
    p.shape(ell(x,y,23,22),inks={'W':.9,'Y':.30},n=(.3,1,.5),gap=6,outline=5,halo=3,t0=.5,cross=None); p.shape(ell(x,y,13,12),inks={'W':.9,'Y':.30},outline=2.8,halo=0,lines=False); p.fillK(ell(x-4,y-1,2.8,2.8)); p.fillK(ell(x+4,y+1,2.8,2.8))
    # torn threads where the other button used to be
    p.ink(["664,846 648,834 640,850 654,862 640,876 622,866"],4.6,(.05,.4)); p.ink(["424,838 404,826"],10,(.1,.1))
def arms(p):
    B=p.blob
    for f in (0,1):
        T=lambda q:FX(q,f)
        p.shape(T("52,930 60,900 110,880 176,892 246,916! 262,960 256,1010 236,1052! 170,1064 104,1050 62,1006"),n=(.3 if not f else -.3,1,.5),outline=0,halo=0,**SH)
        p.ink([T("246,918 200,900 150,890"),T("240,1052 170,1066 104,1052 62,1008 50,960")],6,(.02,.35)); p.ink([T(q) for q in ("232,960 190,950 150,960","226,1004 180,1010 140,1000","120,900 100,930 104,960")],3.8,(.2,.6))
        p.shape(T("240,900! 274,904 294,956 288,1024 254,1066! 228,1054 240,1000 230,936"),n=(1,.1,.3),**dict(SH,outline=5.5,halo=3))
        hand(p,(276,984),f)
def hand(p,o,f):
    """a plump hand resting on the slope of the belly"""
    T=lambda q:FX(tf(q,o[0],o[1],1.0,-6),f); k=dict(SK,gap=7,outline=5,halo=3)
    p.shape(T(tube("40,-34 78,-66 112,-86 134,-84",[50,48,42,30])),**k)
    F=[("88,44 122,58 146,70",(42,42,36)),("98,20 140,28 172,36",(45,44,38)),("100,-8 146,-6 182,0",(46,45,38)),("92,-34 136,-38 172,-36",(44,43,36))]
    for q,w in F: p.shape(T(tube(q,w)),**k)
    p.shape(T("-6,-44 30,-54 66,-56 98,-50 114,-24 114,10 104,42 84,62 50,62 14,54 -8,44 -14,0"),**dict(k,outline=0,halo=0))
    p.ink([T("-6,-46 30,-56 48,-58"),T("-10,46 16,56 50,64 84,64"),T("66,-56 84,-56 98,-50")],5,(.05,.3))
    p.ink([T(q) for q in ("106,-46 114,-36 110,-24","112,-20 120,-8 114,4","112,10 118,20 110,32","100,36 104,46 96,56")],4,(.3,.3))
    p.ink([T(q) for q in ("88,-32 96,-28 96,-20","94,-6 102,-2 100,6","92,20 98,24 96,32")],3.4,(.3,.3))
    for x,y,a in ((163,-36,2),(173,-1,8),(163,34,12),(138,66,22),(126,-84,4)): p.shape(T(ell(x,y,10,11,a)),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
    # a ring, naturally too tight
    p.strand([T("128,-28 134,-6 130,16")],9,2.8,(0,0),inks={'O':.9,'Y':.6})
def napkin(p):
    B=p.blob
    # knot ears behind the neck
    for f in (0,1): p.shape("366,520! 326,484 292,470 250,466! 262,500 252,536! 296,556 344,570!" if not f else "714,520! 754,490 790,484 822,456! 822,502 840,534! 796,556 740,570!",n=(.8,1,.4),outline=5.5,halo=4,**SH); p.ink(["344,540 310,510 278,490","340,554 300,542 272,524"] if not f else ["732,540 770,512 802,496","736,558 780,546 812,532"],3.6,(.1,.5))
    N=closed("330,540 400,590 540,612 680,590 750,540! 786,600 780,670! 730,700 690,742! 640,740 600,790 560,836! 520,800 470,752 410,748! 370,706 322,690 300,664! 306,600")
    p.shape(N,n=(.1,1,.4),outline=5.5,halo=4,**SH)
    paint(p,["318,650 350,680 392,694 424,730 480,738 526,778 560,814 594,772 634,724 680,724 718,684 764,658"],8,{'R':.9,'Y':.3},clip=N); 
    p.ink(["400,600 410,660 440,710","470,614 480,690 520,760","610,606 610,690 580,760","690,590 690,650 670,700","350,570 340,620 350,660"],3.8,(.15,.6))
    for q in ("452,650 474,640 492,656 484,680 460,684 444,670","500,694 512,690 518,702 508,710","628,640 648,634 656,650 642,664 626,656"): p.shape(q,inks={'R':.9,'Y':.45},flat=.2,lines=False,outline=2.8,halo=0)
def head(p):
    B=p.blob
    # chins, one per course
    p.shape("330,520 420,470 660,470 750,520 736,574 650,608 540,618 430,608 344,574",tone=[(B("400,560 680,560 680,600 400,600",16),-.35)],n=(.05,1,.35),outline=5.5,halo=4,**SK)
    p.shape("326,470 420,430 660,430 754,470 748,526 660,560 540,568 420,560 332,526",tone=[(B("400,510 680,510 680,556 400,556",16),-.35)],n=(.05,1,.35),outline=5.5,halo=3,**SK)
    T=lambda s:tf(s,540,330,1.0,-5); b=lambda s,r:B([closed(T(s))],r)
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f)))
        p.shape(U("-138,-40 -170,-66 -190,-44 -186,-4 -166,26 -140,20"),outline=5,halo=4,**SK); p.ink([U("-148,-34 -170,-44 -176,-18 -162,6"),U("-152,-14 -164,-14 -160,4")],3.6,(.2,.5))
    F=closed(T("0,-222 76,-206 122,-150 140,-70 176,-4 214,64 212,134 160,186 76,206 0,210 -76,206 -160,186 -212,134 -214,64 -176,-4 -140,-70 -122,-150 -76,-206"))
    cl,cr=b("-200,40 -120,10 -70,60 -90,130 -170,140",24),b("200,40 120,10 70,60 90,130 170,140",24)
    p.shape(F,n=(.1,1,.3),outline=6.5,halo=4,tone=[(b("-120,160 120,160 100,215 -100,215",18),-.42),(cl,-.10),(cr,-.12),(b("-110,-60 -20,-60 -20,-10 -110,0",10),.10),(b("110,-60 20,-60 20,-10 110,0",10),.12)],tint={'R':(cl+cr)*.62},**SK)
    # cheek apples, smile creases
    p.ink([T(q) for q in ("-64,44 -86,70 -92,106 -78,132","64,44 86,70 92,106 78,132","-196,40 -180,20 -152,8","196,40 180,20 152,8")],5,(.2,.5))
    # eyes shut in bliss
    for s in (-1,1):
        cx=s*56; cy=-30
        p.shape(T(ell(cx,cy,37,29)),outline=0,halo=0,**dict(SK,gap=6,t0=.38))
        p.ink([T([(cx-36,cy-2),(cx-24,cy-24),(cx,cy-32),(cx+24,cy-24),(cx+36,cy-2)])],3.6,(.2,.2))
        p.ink([T([(cx-40,cy+2),(cx-22,cy+18),(cx,cy+23),(cx+22,cy+18),(cx+40,cy+2)])],8,(.2,.2))
        p.ink([T([(cx+s*a,cy+b_),(cx+s*(a+d),cy+b_+e)]) for a,b_,d,e in ((38,4,13,3),(30,13,12,9),(18,20,7,12))],4,(0,.5))
        p.ink([T([(cx-24,cy+34),(cx,cy+40),(cx+24,cy+34)])],3.4,(.3,.3))
        P=closed(T([(s*16,-98,1),(s*36,-128),(s*72,-134),(s*106,-108),(s*114,-90,1),(s*84,-108),(s*52,-110)])); p.shape(P,inks={'N':1,'B':.6},flat=.85,gap=5,n=(.6,1,0),t0=.1,outline=4.5,halo=2,cross=None)
    # mouth: a satisfied little bow, toothpick in the corner
    p.shape(T("-44,112 -20,122 0,120 24,122 46,108 34,140 0,150 -32,142"),inks={'P':.45,'R':(.6,.3)},n=(.1,1,.4),gap=6,t0=.45,outline=0,halo=0,cross=None)
    p.ink([T("-62,92 -46,114 -20,124 2,122 26,124 50,110 66,86")],7.5,(.15,.15)); p.ink([T("-30,144 0,153 32,142"),T("-34,176 0,186 36,176")],4,(.3,.3))
    p.strand([T("34,118 76,150 122,176")],6.5,2.6,(0,.4),inks={'Y':.6,'W':.3})
    # waxed moustache
    for s in (-1,1):
        P=closed(T([(0,70,1),(s*34,64),(s*70,80),(s*104,74),(s*126,48),(s*122,24),(s*106,22),(s*104,34),(s*112,42,1),(s*122,14),(s*142,28),(s*140,62),(s*112,96),(s*68,104),(s*28,98),(0,90,1)]))
        p.shape(P,inks={'N':1,'B':.6},n=(.2,1,.5),gap=6,t0=.1,t1=.8,outline=5,halo=3,cross=.6); p.ink([T([(s*14,76),(s*50,78),(s*90,86),(s*124,66)]),T([(s*18,84),(s*56,90),(s*94,92)])],2.8,(.2,.5),K=0)
    # nose
    N=closed(T("0,-34 16,-4 40,14 46,40 28,58 0,62 -28,58 -46,40 -40,14 -16,-4"))
    p.shape(N,inks={'P':(.55,.3),'R':(.36,.4)},n=(.1,1,.6),gap=7,t0=.42,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("-14,-24 -18,-2 -42,14 -47,40 -28,58 0,63 28,58 47,40 42,14 24,0")],5.5,(.25,.25)); p.ink([T("-18,56 -8,48 2,52"),T("8,56 18,48 28,52")],4,(.2,.2)); p.white(T(ell(-20,18,7,9,15)))
    # brilliantined hair with a kiss-curl
    H=closed(T("-6,-196! -40,-176 -88,-160 -126,-104 -140,-56! -152,-90 -150,-150 -118,-206 -60,-242 0,-252 60,-242 118,-206 150,-150 152,-90 140,-56! 128,-106 92,-160 40,-178"))
    p.shape(H,inks={'N':1,'B':.8},n=(.3,1,.5),gap=6.5,t0=.06,t1=.72,duty=.85,cross=.3,outline=6,halo=4)
    p.ink(comb([T("-10,-206 -70,-196 -126,-140"),T("-6,-226 -70,-220 -138,-150"),T("-4,-244 -60,-236 -130,-184")],9,2,trim=.2),3,(.2,.6),clip=H,K=0); p.ink(comb([T("0,-206 60,-198 120,-140"),T("4,-226 70,-220 138,-150")],6,3,trim=.3),2.6,(.2,.6),clip=H,K=0)
    p.ink([T("-4,-250 -2,-222 -4,-196")],3.5,(0,.2),K=0)
    p.ink([T("-2,-200 -10,-176 -34,-160 -52,-172 -46,-190 -30,-186 -30,-176")],7.5,(.05,.5))
def pop(p):
    # the button takes off: speed scrolls and a burst where it left
    x,y=930,478
    A,C_,D=np.array((664.,832.)),np.array((868.,742.)),np.array((x,y),float)
    def q(d):
        u=np.linspace(.03,.84,60)[:,None]; P=(1-u)**2*A+2*u*(1-u)*C_+u*u*D; t=np.gradient(P,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]; return P+np.c_[-t[:,1],t[:,0]]*d*(.35+.65*u)
    Q=resamp(q(0),100)
    for a,b,w in ((4,15,9),(23,37,12),(46,62,15),(72,92,18)): p.strand([Q[a:b]],w,3.4,(.25,.12),inks={'W':.95,'Y':.12})
    a0=math.atan2(y-742,x-868)
    for i,a in enumerate(np.linspace(-1.9,1.9,9)):
        c=(x+62*math.cos(a0+a),y+62*math.sin(a0+a)); L=44 if i%2 else 66
        p.shape([(c[0]+12*math.sin(a0+a),c[1]-12*math.cos(a0+a),1),(c[0]+L*math.cos(a0+a),c[1]+L*math.sin(a0+a),1),(c[0]-12*math.sin(a0+a),c[1]+12*math.cos(a0+a),1)],inks={'Y':.95,'R':.2},flat=.1,lines=False,outline=3.6,halo=2)
    bt={'W':.9,'Y':.30,'N':.04}
    p.shape(tf(ell(x,y,47,43,-20),6,7),inks={'Y':.6,'N':.6,'R':.2},flat=.7,gap=5,outline=5,halo=4); p.shape(ell(x,y,47,43,-20),inks=bt,n=(.3,1,.6),gap=6.5,t0=.42,cross=None,outline=5,halo=0)
    p.shape(ell(x,y,31,28,-20),inks={'W':.9,'Y':.34},n=(.3,1,.3),light=(.5,.6,.59),gap=6.5,t0=.42,cross=None,outline=3.6,halo=0)
    for dx,dy in ((-10,-6),(8,-9),(-7,9),(11,6)): p.fillK(ell(x+dx*1.1,y+dy*1.1,5.2,5.2))
    p.ink([f"{x-20},{y+42} {x-10},{y+60} {x-28},{y+72} {x-18},{y+92}"],4.6,(.05,.4)) if not p.simple else None
def bone(p,c,w,k=1.0,o=5):
    q=resamp(c,30); iv=dict(inks={'Y':(.06,.34),'N':(0,.3),'W':(.8,-.4)},gap=6.5,t0=.42,cross=.9,n=(.3,1,.4))
    a=q[1]-q[0]; a/=np.hypot(*a); b=q[-1]-q[-2]; b/=np.hypot(*b); K=[]
    for e,t in ((q[0],-a),(q[-1],b)):
        m=np.array((-t[1],t[0])); K+= [e+m*w*.62+t*w*.25,e-m*w*.62+t*w*.25]
    R=[ell(*z,w*.72,w*.68) for z in K]; T_=tube(q,[w*1.2,w*.95,w*.85,w*.95,w*1.2])
    for r in R: p.shape(r,outline=o,halo=3,**iv)
    p.shape(T_,outline=o,halo=0,**iv)
    for z in R+[]: pass
    for e,t in ((q[0],-a),(q[-1],b)): p.shape(ell(*(e-t*w*.1),w*.8,w*.7,math.degrees(math.atan2(t[0],-t[1]))),outline=0,halo=0,**dict(iv,t0=.8))
def table(p):
    B=p.blob
    C=closed("-30,1216! 200,1206 540,1202 880,1206 1110,1216! 1110,1470! -30,1470!")
    p.shape(C,inks={'W':(1,-.3),'N':(0,.3),'B':(0,.12)},flat=.16,tone=[(B("120,1190 960,1190 900,1250 540,1286 200,1250",16),.55)],n=(.02,1,0),gap=9,t0=.34,duty=.6,cross=.8,outline=6,halo=4)
    red={'R':.9,'Y':.35}
    paint(p,[np.array([(-20,y),(540,y-6),(1100,y)]) for y in (1236,1276,1332,1410)],15,red,C,.75)
    paint(p,[np.array([(540+k*92,1200),(540+k*150,1470)]) for k in range(-7,8)],17,red,C,.75)
    # plate and its cemetery
    sh=dict(inks={'R':.4,'Y':.35,'N':.7},flat=.8,gap=7,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    p.shape(ell(262,1326,226,44),**sh)
    w=dict(inks={'W':(1,-.4),'B':(.02,.35)},gap=7,t0=.42,cross=.9,halo=4)
    p.shape(ell(236,1302,208,58),n=(.1,1,.4),outline=6,**w); p.shape(ell(236,1294,160,38),n=(.1,1,.2),light=(.5,.6,.59),outline=4,**dict(w,halo=0))
    bone(p,"120,1286 190,1262 262,1262",26); bone(p,"212,1296 290,1290 352,1262",27); bone(p,"150,1238 210,1206 250,1160",26); bone(p,"330,1236 270,1216 206,1226",25); bone(p,"128,1300 200,1302 262,1306",25)
    fiasco(p,sh)
def fiasco(p,sh):
    p=Shift(p,-22,0)
    p.shape("660,1334 780,1318 960,1324 1050,1340 960,1360 760,1366",**sh)
    gl=dict(inks={'G':(.62,.35),'Y':.3,'B':(.05,.3)},gap=6.5,t0=.35,cross=.7,halo=4)
    p.shape("840,1218 890,1240 940,1262 1004,1272! 1012,1310! 946,1308 890,1320 830,1330 800,1280",n=(1,.2,.4),outline=5.5,**gl)
    p.shape("996,1262! 1020,1264! 1026,1316! 1002,1318!",n=(0,1,.4),outline=5,**gl); p.white("880,1252 930,1272 980,1280 930,1278 884,1264")
    P=closed("700,1190 770,1180 832,1204 866,1262 852,1322 790,1346 710,1342 660,1308 648,1262 660,1216")
    p.shape(P,inks={'Y':(.72,.2),'N':(.08,.3),'R':.06},n=(1,.1,.6),gap=9,t0=.24,t1=1.0,duty=.62,cross=.7,outline=6,halo=4)
    p.ink(comb(["682,1200 664,1262 684,1332","716,1186 706,1262 716,1342","762,1180 768,1262 762,1344","806,1190 826,1262 806,1336","836,1212 858,1262 842,1322"],19,4,trim=.12),3,(.2,.3),clip=P)
    p.strand(["672,1204 700,1240 706,1290 690,1330"],13,3.2,(0,0),inks={'Y':.45,'W':.4}); p.strand(["820,1200 850,1240 852,1290 834,1326"],13,3.2,(0,0),inks={'Y':.45,'W':.4}); p.strand(["652,1262 740,1258 858,1262"],12,3.2,(0,0),inks={'Y':.45,'W':.4})
    # the last drop
    p.shape("1030,1326 1050,1318 1074,1326 1064,1340 1040,1342 1026,1336",inks={'R':.95,'B':.35},flat=.4,lines=False,outline=4,halo=2)

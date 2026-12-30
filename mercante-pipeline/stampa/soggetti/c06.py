"""Il Druscione."""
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
def lens(q,w):
    """segno affusolato pieno (lustri, semi)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
SK=dict(inks={'P':(.60,.35),'R':(.06,.26)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
LADY=dict(inks={'P':(.26,.36),'R':(0,.14),'W':(.4,-.3)},gap=7.5,t0=.50,t1=1.2,duty=.58,cross=.92)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.88)
CREAM=dict(inks={'W':(.9,-.5),'Y':(.16,.18),'N':(0,.28)},gap=8.5,t0=.38,t1=1.12,duty=.62,cross=.8)
GRN=dict(inks={'G':(.80,.25),'B':(.22,.3),'Y':.1},gap=8,t0=.28,t1=1.02,duty=.68,cross=.6)
BLK=dict(inks={'N':1,'B':.8},gap=6.5,t0=.06,t1=.72,duty=.85,cross=.3)
IX,IY=596,650   # dove arriva la botta
def draw(S):
    p=Press(1080,1440,S,seed=6)
    burst(p); hat(p); bust(p); ear(p); head(p); hand(p); teeth(p); rose(p)
    return p
def burst(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    a=np.arctan2(yy-IY,xx-IX); r=np.hypot(xx-IX,yy-IY); N=26
    saw=np.abs(((a/(2*np.pi)*N)%1)-.5)*2; ray=np.clip((saw-.5)*r*2*np.pi/N/2/7+.5,0,1); d=np.clip((r-300)/650,0,1)
    p.shape(full,inks={'R':.80+.14*ray,'Y':.52*ray+.22,'N':(1-ray)*(.22+.3*d),'B':(1-ray)*.30},flat=0,tone=[((1-ray)*(.30+.32*d)+ray*(.12+.22*d),1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.62,
            phi=lambda X,Y,Z:np.hypot(X-IX,Y-IY)/9)
    for k,(ro,ri,ink,sd,o) in enumerate(((640,440,{'Y':.95,'R':.20},4,7),(500,350,{'Y':.42,'W':.6},9,5))):
        g=rng(sd); M=15; q=[]
        for i in range(M):
            t=(i+.5*k)/M*2*np.pi+g.uniform(-.06,.06); R=ro*g.uniform(.86,1.14); q.append((IX+R*math.cos(t),IY+R*math.sin(t),1)); t+=np.pi/M; q.append((IX+ri*g.uniform(.94,1.05)*math.cos(t),IY+ri*math.sin(t),1))
        p.shape(q,inks=ink,flat=.2,tone=[(np.clip((r-ri*.8)/(ro-ri*.8),0,1),.45)],gap=9,t0=.3,duty=.5,cross=None,outline=o,halo=4,phi=lambda X,Y,Z:np.arctan2(Y-IY,X-IX)*46)
def hat(p):
    T=lambda s:tf(s,520,170,1.06,17); st=dict(inks={'Y':(.62,.2),'W':.3,'N':(0,.3)},gap=7,t0=.34,cross=.7)
    # brim seen from below, crown beyond: it is leaving
    p.shape(T("-128,-104! -60,-122 60,-122 128,-104! 136,18! 0,40 -136,18!"),n=(.1,1,.3),outline=6,halo=4,**st)
    p.shape(T("-131,-52! 0,-30 131,-52! 136,6! 0,30 -136,6!"),inks={'B':(.80,.2),'R':.12},n=(.1,1,.3),gap=7,t0=.25,outline=5,halo=0)
    p.shape(T(ell(0,20,214,46)),n=(.1,1,.6),outline=6,halo=4,**st)
    p.shape(T(ell(0,28,134,24)),inks={'N':.8,'R':.3},flat=.85,gap=6,n=(.1,1,0),outline=4.5,halo=0,cross=.5)
    p.ink([T("-200,16 -100,-14 0,-20 100,-14 200,16"),T("-196,36 -110,56 0,62 110,56 196,36")],3.4,(.2,.2))
    p.strand([T("-150,96 -120,150 -132,196"),T("-60,112 -40,150 -52,184"),T("150,92 176,130 172,170")],12,3.2,(.4,.2),inks={'W':.95,'Y':.1})
def bust(p):
    B=p.blob
    C=closed("392,1050 270,1086 160,1140 96,1250 60,1700! 940,1700! 910,1270 840,1150 720,1086 590,1046")
    p.shape(C,n=(.08,1,.06),outline=6.5,halo=5,tone=[(B("700,1060 960,1120 960,1470 760,1470",40),.16)],**CREAM)
    for f in (0,1):
        cs=[[(500+(-1 if not f else 1)*(k*44),1060),(500+(-1 if not f else 1)*(k*50),1250),(500+(-1 if not f else 1)*(k*50),1470)] for k in range(1,10)]
        paint(p,[np.array(opened(c)) for c in cs],15,{'B':.72,'N':.1},C,.9)
    p.ink(["200,1240 214,1340 208,1450","800,1240 786,1340 794,1450"],5,(.3,.05))
    # shirt front, then lapels
    p.shape("400,1040! 590,1040! 560,1300 520,1600! 470,1600! 440,1300",n=(.05,1,.3),outline=5,halo=2,**SH)
    for y in (1240,1330,1410): p.shape(ell(500,y,9,9),inks={'O':.8,'Y':.5},lines=False,outline=3.4,halo=1)
    for f in (0,1):
        T=lambda s:tf(s,0,0,1,0,bool(f),(497,0))
        L=closed(T("392,1040! 340,1070 300,1130 262,1190! 330,1206! 300,1244! 400,1360 484,1470! 500,1600! 500,1400 440,1240 410,1130")); p.shape(L,n=(1,.4,.3) if not f else (-1,.4,.3),outline=5.5,halo=3,**CREAM)
        paint(p,[T("372,1064 330,1160 400,1300 480,1430"),T("336,1090 300,1160")],13,{'B':.72,'N':.1},L,.9)
    # neck, wrung like a cloth
    p.shape("340,900 380,960 392,1060 470,1090 580,1070 586,980 560,880",n=(.25,1,.35),outline=5,halo=2,tone=[(B("320,880 600,860 600,960 340,980",16),.42)],**SK)
    p.ink(["396,980 450,1010 540,990","394,1016 460,1046 560,1020","430,960 500,966 556,940"],4.6,(.2,.4))
    p.shape("382,1020! 420,1058 500,1072 580,1048 606,1000! 622,1060! 590,1108 500,1126 410,1112 376,1080!",n=(.1,1,.4),outline=5.5,halo=3,**SH)
    # bow tie, gone vertical
    T=lambda s:tf(s,500,1112,1.0,-32); r=dict(inks={'R':(.92,.15),'Y':.35},gap=7.5,t0=.30,t1=1.0,cross=.6,outline=5.5,halo=4)
    for f in (0,1): U=lambda s:T(tf(s,0,0,1,0,bool(f))); p.shape(U("-14,-16 -60,-50 -112,-58! -124,0 -112,58! -60,46 -14,16"),n=(.3,1,.5),**r); p.ink([U("-24,-8 -60,-20 -88,-18"),U("-24,8 -56,18 -80,30")],4,(.05,.6))
    p.shape(T("-20,-22 20,-22 26,0 20,22 -20,22 -26,0"),n=(.3,1,.5),**r)
    # carnation in the buttonhole
def ear(p):
    p.shape("236,500 204,466 168,470 156,520 170,580 196,612 226,604",outline=5.5,halo=4,n=(.1,1,.4),**SK); p.ink(["222,510 194,486 176,506 184,556 204,582","214,530 198,532 200,560"],4,(.2,.5))
def head(p):
    B=p.blob
    F=closed("430,322 336,340 262,400 224,490 212,590 186,680 180,770 214,866 300,934 410,952 520,926 600,880 650,820! 604,790 590,720 592,660! 640,600 660,510 624,414 540,342")
    hot=B("470,620 600,600 620,800 540,860 470,780",30)
    p.shape(F,n=(.1,1,.28),outline=6.5,halo=5,tone=[(B("250,430 390,430 390,600 250,600",12),.14),(B("290,900 560,880 560,960 290,960",16),-.35),(hot,-.18),(B("560,600 640,600 640,800 560,800",16),-.35)],tint={'R':hot*.75},**SK)
    # shock waves running through the cheek
    for i,(r,w) in enumerate(((92,7),(128,6),(166,4.6))):
        a=np.linspace(math.pi*.74,math.pi*1.24,26); a=a[(i%2):]; p.ink([np.c_[610+r*1.0*np.cos(a),715+r*1.12*np.sin(a)+4*np.sin(a*16)]],w,(.25,.25))
    p.ink(["636,810 600,820 566,812","644,590 606,588 580,602"],6,(.05,.6))
    # the eye that pops
    e=ell(318,512,62,70,-8)
    p.shape(ell(320,520,78,86,-8),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.12)],**SK)
    p.shape(e,inks={'W':1},flat=.1,lines=False,outline=5.5,halo=2)
    p.shape(ell(346,520,22,24),inks={'G':.7,'Y':.5},flat=.6,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(ell(350,521,11,12)); p.white(ell(343,512,5,5.5))
    p.ink(["262,484 276,490 288,500","264,536 278,534 288,528","298,570 304,556 310,550"],2.8,(0,.7))
    p.ink(["250,560 280,600 330,612 376,590","262,592 296,622 336,630","246,470 256,446 276,430"],4.6,(.25,.4))
    # the eye next door, screwed shut
    p.shape("424,540 450,492 510,476 570,500 590,550 560,596 500,610 446,590",outline=0,halo=0,n=(.1,1,.4),tone=[(1,.10)],**SK)
    p.ink(["424,510 480,532 536,548 480,556 428,584"],10,(.18,.18)); 
    p.ink(["544,536 566,524 584,504","548,548 574,548 600,540","544,560 568,574 588,590","440,484 484,488 520,506","446,610 490,606 526,590","470,628 510,620 540,604"],4.8,(.05,.5))
    # brows
    for q in ("246,436! 258,398 298,380 350,392 392,430! 352,420 312,410 274,418","440,468! 452,446 500,440 556,456 596,492! 552,484 500,474 462,480"):
        p.shape(q,inks={'N':1,'B':.6},flat=.8,gap=5,n=(.6,1,0),t0=.1,outline=4.5,halo=2,cross=None)
    p.ink(["400,470 410,450 404,430","420,466 434,440 430,420"],4,(.2,.5))
    # nose, blown sideways
    N=closed("424,500 404,560 366,606 310,630 262,640 236,672 242,712 276,730 312,722 340,738 372,730 396,700 420,660 440,600 446,540")
    p.shape(N,inks={'P':(.56,.3),'R':(.30,.42)},n=(.1,1,.6),gap=7,t0=.40,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink(["416,512 404,560 366,606 310,630 260,640 235,674 243,714 278,731 314,722 342,739 374,730 398,698 414,664"],6,(.15,.3)); p.ink(["306,716 322,700 342,706","352,650 332,676 336,696"],5,(.2,.3)); p.white(lens("258,672 268,656 290,650",11))
    # lips on their way to the next parish
    lip=closed("338,800 300,764 236,746 160,752 104,792 88,850 112,908 176,936 256,926 318,890 346,846")
    p.shape(lip,inks={'R':(.62,.3),'P':.5},n=(.3,1,.3),gap=7,t0=.40,cross=.85,outline=6,halo=4)
    M=closed("290,816 236,792 176,794 136,820 126,856 148,888 200,898 258,884 296,850"); p.fillK(M)
    p.shape("286,856 240,846 196,852 150,872! 160,886 204,896 258,882",inks={'R':(.55,.3),'P':.6},n=(.1,1,.4),gap=6,t0=.4,outline=3.6,halo=0); p.outline(M,4.5)
    p.ink(["346,790 372,820 372,870","368,776 398,820 396,880"],5,(.25,.45))
    # pencil moustache
    baffo(p,"330,752! 286,734 220,724 160,732 118,716 104,690! 98,730 130,756 190,756 260,762 318,778!")
    # hair: brilliantine, parted, now on the move
    H=closed("648,540! 640,450 590,390 520,372 440,372! 384,350 306,358 250,410 232,474! 222,430! 196,430 160,408! 204,398 232,374! 186,366 142,330! 208,336 262,328! 230,300 206,262! 270,296 330,296! 316,268 320,236! 360,282 430,288 520,294 610,344 660,430 668,520")
    p.shape(H,n=(1,.4,.5),outline=6,halo=4,**BLK)
    p.ink(comb(["440,366 340,330 230,344 160,336","436,366 360,320 280,310 224,276","440,380 330,364 230,392 176,406","446,372 380,316 340,280 326,248"],13,2,trim=.25),3.2,(.2,.6),clip=H,K=0)
    p.ink(comb(["446,378 540,360 620,420 656,520","446,366 560,326 640,400 662,500"],9,3,trim=.25),3.2,(.2,.6),clip=H,K=0); p.ink(["442,384 440,340 452,292"],4.4,(.1,.3),K=0)
def baffo(p,q): p.shape(q,n=(.2,1,.5),outline=4.5,halo=3,**BLK)
def nail(p,T,x,y,a,b,rot):
    p.shape(T(ell(x,y,a,b,rot)),inks={'R':.95,'B':.12,'Y':.2},outline=4,halo=0,lines=False); p.white(T(lens(tf(f"{-a*.4},{b*.45} {-a*.5},0 {-a*.2},{-b*.6}",x,y,1,rot),6)))
def hand(p):
    B=p.blob; T=lambda s:tf(s,772,1016,1.17,-5); k=dict(LADY,outline=6,halo=4)
    # sleeve, cuff, forearm
    p.shape(tube("782,1010 838,1100 910,1170 990,1220",[172,166,176,186]),n=(1,-.6,.35),**k)
    U=lambda s:tf(s,60,70,1.08,0,o=(880,1120))
    p.shape("1110,1040 1040,1050 960,1130 900,1240 890,1330 920,1700! 1200,1700! 1200,1040!",n=(.6,1,.2),outline=6.5,halo=5,**GRN)
    p.ink(["1090,1120 1030,1140 985,1190","1090,1190 1030,1210 980,1250","1090,1290 1030,1290 960,1310"],5,(.05,.6))
    p.shape(U("944,1016! 960,1060! 976,1084! 960,1100! 968,1130! 944,1138! 942,1170! 914,1172! 906,1204! 878,1200! 862,1230! 838,1218! 816,1236! 800,1206! 846,1140 900,1060!"),n=(1,-.6,.3),outline=5.5,halo=3,**SH)
    # thumb
    p.shape(T(tube("58,-20 128,-80 176,-160 196,-236 232,-292",[96,92,74,64,38])),n=(.2,1,.4),**k)
    F=[("86,-240 104,-360 128,-452 176,-520",(76,68,62,38)),("28,-270 30,-400 48,-506 92,-580",(78,70,62,38)),("-34,-268 -44,-386 -34,-486 0,-552",(76,68,60,38)),("-92,-236 -112,-324 -106,-400 -78,-460",(68,62,54,34))]
    for q,w in F: p.shape(T(tube(q,w)),n=(.1,1,.4),**k)
    P=T("-62,6 -100,-70 -126,-150 -130,-236 -92,-282 -34,-306 28,-308 88,-280 122,-226 118,-140 104,-70 86,0 40,50 -20,50")
    p.shape(P,outline=0,halo=0,n=(.1,1,.35),tone=[(B([closed(T("-130,-300 130,-300 120,-230 -130,-230"))],14),-.55),(B([closed(T("-100,-60 110,-60 100,80 -100,80"))],18),-.8)],**{a:b for a,b in k.items() if a not in('outline','halo')})
    p.ink([T("-40,40 -72,-10 -102,-70 -127,-150 -127,-226")],6.5,(.02,.15)); p.ink([T("122,-236 122,-160 112,-110")],6,(.05,.3)); p.ink([T("78,-10 100,-36 118,-60")],5,(.4,.4))
    p.ink(["866,1036 896,1050 930,1078 976,1096"],6.5,(.25,.05))
    # knuckles and tendons
    for x,y in ((-90,-240),(-34,-272),(28,-276),(84,-244)): p.ink([T([(x-22,y+4),(x-8,y-16),(x+14,y-14),(x+24,y+6)]),T([(x-10,y+14),(x+4,y+8),(x+14,y+16)])],4,(.25,.35))
    p.ink([T(q) for q in ("-84,-206 -62,-130 -34,-60","-32,-234 -22,-150 -8,-70","28,-236 24,-150 16,-70","78,-206 64,-130 42,-70")],3.6,(.15,.6))
    p.ink([T(q) for q in ("-62,-274 -64,-304 -70,-330","-3,-296 -4,-326 -6,-350","58,-290 62,-320 66,-346")],5.5,(.1,.5))
    for x,y,s in ((-110,-350,1),(-42,-410,1),(34,-424,1),(110,-392,1),(180,-176,1)): p.ink([T([(x-20,y+2),(x-4,y-7),(x+16,y-2)]),T([(x-16,y+14),(x-2,y+6),(x+14,y+10)])],3.6,(.3,.3))
    for x,y,r in ((-88,-436,14),(-14,-526,20),(74,-552,24),(158,-496,28),(220,-274,28)): nail(p,T,x,y,15,24,r)
    # an engagement ring, and she means it
    p.strand([T("-76,-330 -44,-318 -10,-332")],14,3.4,(0,0),inks={'O':.95,'Y':.5}); p.shape(T("-62,-344! -44,-366! -24,-344! -30,-318! -56,-318!"),inks={'B':.35,'W':.6},flat=.3,gap=6,n=(1,.4,0),cross=None,outline=5,halo=3); p.ink([T("-62,-344 -24,-344"),T("-50,-344 -44,-320")],3,(0,0))
    # the cheek wells up around it
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    J=closed("500,800 560,762 618,752 662,786 676,846 650,900 600,922 540,926 490,880")
    p.shape(J,outline=0,halo=0,flat=.28,tone=[(np.clip((yy-800)/120,0,1),.62),(np.clip((xx-600)/90,0,1),.22),(B("560,770 640,770 640,830 560,830",16),-.2)],tint={'R':.62*B("610,740 740,740 740,880 610,880",36)},n=(.18,1,0),**SK)
    p.ink(["552,772 584,756 620,752 662,784 678,846 652,900 604,922 560,932"],7,(.25,.1)); p.white(lens("630,782 652,808 654,834",10)); p.ink(["548,796 574,782 600,780","520,826 536,812 548,806"],4,(.3,.5))
    baffo(p,"346,752! 384,756 430,784 476,790 516,764! 506,806 460,824 410,808 370,782 342,776!")
    # the swing
    p.strand(["1066,930 1078,800 1052,690","1014,610 1004,490 958,372","1064,630 1056,480 996,326"],20,3.6,(.05,.7),inks={'W':.95,'Y':.1})
def teeth(p):
    T=lambda s:tf(s,128,1010,1.0,-24)
    g=dict(inks={'R':(.62,.3),'P':.6},n=(.2,1,.5),gap=6,t0=.4,outline=5,halo=4)
    p.shape(T("-86,-6 -70,-58 0,-80 70,-58 86,-6! 60,-22 0,-34 -60,-22 -86,-6!"),**g)
    p.shape(T("-80,34! -56,50 0,60 56,50 80,34! 78,78 40,100 0,104 -40,100 -78,78"),**g)
    for i in range(6):
        x=-62+i*24.6; y=-26-10*math.sin((i+.5)/6*np.pi); p.shape(T(f"{x-11},{y-4} {x+11},{y-4}  {x+11},{y+26} {x},{y+31} {x-11},{y+26}"),inks={'W':1},flat=.1,lines=False,outline=3.6,halo=0)
        y=46+8*math.sin((i+.5)/6*np.pi); p.shape(T(f"{x-10},{y-22} {x},{y-27} {x+10},{y-22} {x+10},{y+8} {x-10},{y+8}"),inks={'W':1},flat=.1,lines=False,outline=3.6,halo=0)
    for x,y,a,k in ((40,900,215,1.2),(62,830,190,1.0),(250,985,240,1.0)): p.shape(tf('-16,0 -6,-10 8,-8 26,0! 8,8 -6,10',x,y,k,a),inks={'W':1,'B':.12},flat=.15,lines=False,outline=4,halo=2)
def rose(p):
    T=lambda s:tf(s,850,128,1.15,-54); r=dict(inks={'P':(.35,.4),'R':(.10,.5),'W':.3},gap=6,t0=.4,cross=.8,outline=5,halo=3)
    p.strand([T("0,40 -10,110 10,180 0,230")],11,3.4,(0,.1),inks={'G':.85,'Y':.3})
    for q in ("-6,120 -50,96 -80,116! -50,140 -8,130","6,160 50,134 84,150! 56,180 8,172"): p.shape(T(q),inks={'G':(.7,.3),'Y':.4},n=(1,.5,.3),gap=6,t0=.35,outline=4.5,halo=3,cross=None)
    p.shape(T("-26,36! -40,62! -10,50! 0,74! 12,50! 40,60! 26,34!"),inks={'G':.8,'Y':.4},flat=.3,lines=False,outline=4.5,halo=3)
    p.shape(T("-40,-34 -46,-66 -18,-84 6,-72 34,-84 52,-58 40,-30 0,-10"),n=(.3,1,.4),**r)
    p.shape(T("-50,-46 -20,-34 20,-34 50,-46 58,0 36,44 0,58 -36,44 -58,0"),n=(.2,1,.5),**r)
    p.shape(T("-50,-46 -22,-66 24,-66 50,-46 20,-32 -20,-32"),inks={'R':(.62,.3),'P':.4},n=(.1,1,.3),gap=5,t0=.3,outline=4.5,halo=0)
    p.shape(T("-14,-60 10,-62 20,-48 6,-36 -14,-38 -22,-50"),n=(.3,1,.5),**dict(r,outline=4,halo=0)); p.ink([T("12,-54 -2,-56 -8,-48 2,-44")],3.6,(.2,.4))
    p.shape(T("-52,-42! -80,-44 -84,-6 -66,34 -22,60 14,58! -8,38 -30,6"),n=(1,.5,.5),**dict(r,halo=2))
    p.shape(T("52,-42! 78,-52 88,-14 72,32 34,62 -2,58! 4,30 26,2"),n=(-1,.6,.5),**dict(r,halo=2))
    p.ink([T("-66,-26 -62,6 -36,36"),T("66,-28 60,6 36,34")],3.6,(.3,.5))

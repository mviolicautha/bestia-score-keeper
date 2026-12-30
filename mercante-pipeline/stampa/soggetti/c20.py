"""L'Acqua Turbola: il pesce rosso non ne può più."""
from stampa import *
from arnesi import *
def cstroke(p,q,w,taper,ink,k=1,clip=None):
    """riga di colore graffiata nel nero"""
    m,bb=p.ink([q],w,taper,clip,K=0); a,b,c,d=bb
    for i in INKS: p.C[i][b:d,a:c]=p.C[i][b:d,a:c]*(1-m*k)+ink.get(i,0)*m*k
def ell(cx,cy,rx,ry,n=70,a0=0,a1=360): 
    e=a1-a0==360; return np.array([(cx+rx*math.cos(t),cy+ry*math.sin(t)) for t in np.radians(np.linspace(a0,a1,n+(1 if e else 0)))])[:n]
def vis(P):
    P=np.asarray(P if isinstance(P,np.ndarray) else closed(P)); return P[:,0].max()>12 and P[:,0].min()<1066 and P[:,1].max()>12 and P[:,1].min()<1428
WL=706   # pelo dell'acqua
BOWL="196,560 206,586 246,618 236,664 184,730 128,830 112,930 136,1050 206,1160 310,1236 400,1262! 680,1262! 770,1236 874,1160 944,1050 968,930 952,830 896,730 844,664 834,618 874,586 884,560!"
def draw(S):
    p=Press(1080,1440,S,seed=20); yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    room(p,xx,yy); glassback(p); fish(p,xx,yy); water(p,xx,yy); glassfront(p); tongue(p); fins(p); tap(p)
    return p
def room(p,xx,yy):
    B=p.blob; full=np.array([(-20,-20),(1100,-20),(1100,800),(-20,800)],float); r=np.hypot(xx-500,yy-330)
    d=np.clip((r-240)/620,0,1)
    p.shape(full,inks={'B':.16+.56*d,'G':.05+.14*d,'W':.35-.35*d},flat=0,tone=[(.10+.62*d,1)],gap=10,cross=None,outline=0,halo=0,t0=.2,duty=.55,phi=lambda X,Y,Z:np.hypot(X-500,Y-330)/10)
    # zoccolo di mattonelle
    W=150; y0=640
    for j in range(4):
        for i in range(-1,8):
            x=i*W-30; y=y0+j*W; q=f"{x},{y}! {x+W},{y}! {x+W},{y+W}! {x},{y+W}!"
            if not vis(q): continue
            p.shape(q,inks={'W':.8,'Y':.12,'N':.10},flat=.32,gap=9,n=(.3,1,0),t0=.26,cross=None,outline=3,halo=0,wob=.5)
            c=(x+W/2,y+W/2); T=lambda s,a:tf(s,c[0],c[1],1,a)
            for a in (0,90,180,270):
                if vis(T("0,-12! 20,-30 16,-52 0,-66! -16,-52 -20,-30",a)): p.shape(closed(T("0,-12! 20,-30 16,-52 0,-66! -16,-52 -20,-30",a)),inks={'B':.72},flat=.3,gap=6,t0=.2,n=(0,1,0),cross=None,outline=2.6,halo=0)
                if vis(T("75,-75! 75,-44! 62,-46 48,-60 44,-75!",a)): p.shape(closed(T("75,-75! 75,-44! 62,-46 48,-60 44,-75!",a)),inks={'B':.72},flat=.1,lines=False,outline=2.6,halo=0)
    p.shape("-30,612! 1110,612! 1110,646! -30,646!",inks={'B':.75,'G':.2},flat=.45,gap=7,n=(0,1,0),t0=.2,cross=None,outline=4,halo=2)
    # tavola con la tovaglia a quadri, in prospettiva
    Y0,Y1=1130,1450; vx=540
    p.shape(f"-30,{Y0}! 1110,{Y0}! 1110,1470! -30,1470!",inks={'W':.9},lines=False,outline=4,halo=2)
    ys=[Y0+(Y1-Y0)*(k/7)**1.35 for k in range(8)]; X=lambda i,y:vx+(i-.5)*(98+(y-Y0)*.16)
    for k in range(7):
        a,b=ys[k],ys[k+1]
        for i in range(-7,9):
            q=[(X(i,a),a,1),(X(i+1,a),a,1),(X(i+1,b),b,1),(X(i,b),b,1)]
            if not vis(closed(q)): continue
            t=(i%2)+(k%2)
            if t: p.shape(closed(q),inks={'R':.42 if t==1 else .92,'Y':.12 if t==1 else .3},flat=.30 if t==1 else .5,gap=8,n=(.2,1,0) if t==1 else (.1,1,0),t0=.2,cross=None,outline=0,halo=0)
    p.shape("300,1262 460,1222 760,1214 1010,1236 1110,1270 1040,1322 800,1340 520,1330 360,1306",inks={'R':.6,'N':.8,'B':.35},flat=.85,gap=8,n=(.05,1,0),cross=.45,n2=(1,.3,0),outline=0,halo=0,t0=.06)
BR=dict(inks={'Y':(.80,.15),'O':(.40,.45)},gap=7,t0=.34,t1=1.05,duty=.66,cross=.7)
def tap(p):
    Q=lambda q:tf(q,-40,-58)
    # il rubinetto d'ottone che butta acqua sporca
    p.shape(Q("1030,232 1060,222 1190,222! 1190,428! 1060,428 1030,418"),n=(1,.3,.4),outline=5.5,**BR)
    p.shape(Q("1050,292! 980,292 930,286 890,290 850,306 818,340 806,392 804,430! 880,430! 884,398 902,376 940,366 990,364 1050,366!"),n=(1,.6,.5),outline=6,halo=4,**BR)
    p.shape(Q("794,424 842,418 890,424 892,452 842,460 792,452"),n=(.1,1,.4),outline=5,halo=3,**BR)
    p.shape(Q("912,292! 916,232! 958,232! 964,292!"),n=(.1,1,.4),outline=5,halo=3,**BR)
    p.shape(Q("936,236 868,240 838,224 842,196 872,186 936,196 1000,186 1030,196 1034,224 1004,240"),n=(1,.2,.4),outline=5.5,halo=3,**BR)
    p.shape(Q("908,212 936,190 964,212 960,238 936,246 912,238"),n=(.1,1,.4),outline=4.5,halo=2,**BR)
    mud=dict(inks={'N':.75,'G':.42,'Y':.6},gap=6,t0=.3,t1=1.0,cross=None)
    p.shape(Q("812,456! 818,480 806,508 822,540 842,548 862,532 874,500 866,476 874,456!"),n=(.2,1,.4),outline=5,halo=4,**mud)
    q=Q("842,560! 855,590 862,612 854,632 838,636 823,626 821,608 831,586"); p.shape(tf(closed(q,3),0,4,.95,0,False,(802,540)),n=(.2,1,.4),outline=5,halo=4,**mud)
    for q in (Q("828,476 824,500"),Q("833,592 833,602")): cstroke(p,q,7,(.2,.4),{'W':.9})
def glassback(p):
    P=closed(BOWL,3); p.shape(P,inks={'B':.10,'G':.10,'W':.62},flat=0,lines=False,outline=0,halo=0)
    p.shape(ell(540,560,344,48),inks={'B':.22,'G':.16,'W':.35},flat=.35,gap=7,n=(.1,1,0),t0=.2,cross=None,outline=5,halo=2)
    p.shape(ell(540,WL,310,30),inks={'N':.55,'Y':.62,'G':.22},flat=.3,gap=8,n=(.05,1,0),t0=.24,cross=None,outline=4,halo=0)
def inner(s=.968):
    P=closed(BOWL,3); return np.c_[540+(P[:,0]-540)*s,925+(P[:,1]-925)*s]
VX=[(270,930,74,128,1),(806,1050,74,124,-1),(824,806,44,80,1),(372,1140,48,82,-1)]
def water(p,xx,yy):
    B=p.blob
    P=inner(); P=P[P[:,1]>WL]; k=np.argmin(P[:,0]*0+np.arange(len(P))); e=ell(540,WL,310,30,50,0,180)
    i0=np.argmax(np.hypot(*(np.roll(P,-1,0)-P).T)); P=np.vstack([np.roll(P,-i0-1,0),e if P[(i0+1)%len(P)][0]<540 else e[::-1]])
    psi=lambda X,Y:Y+22*np.sin(X/120+.6)+sum(g*A*np.exp(-((X-x)**2+(Y-y)**2*1.25)/(2*s*s)) for x,y,s,A,g in VX)
    f=psi(xx,yy); sw=.5+.5*np.sin(f/15.5); deep=np.clip((yy-WL)/560,0,1)
    p.shape(P,inks={'N':.66+.30*sw,'Y':.72-.1*sw,'G':.26+.34*(1-sw),'B':.04+.22*deep},tone=[(sw,.24),(np.clip((xx-300)/900,-.1,.6)*.22+.06*deep,1)],mix=None,gap=9,t0=.24,t1=1.15,duty=.70,cross=None,outline=5,halo=0,adapt=True,
            phi=lambda X,Y,Z:psi(X,Y)/9.5,wob=.2)
    # il corpo che si perde nel torbido, con la coda
    F=closed("330,732! 352,800 400,868 470,930 540,980 566,1022! 520,1060 486,1120 500,1180! 550,1150 590,1134 616,1120! 660,1150 716,1160 768,1140! 736,1100 716,1050 720,990! 676,996 640,1000 628,1000! 640,940 672,860 694,790 698,734! 514,760",3)
    fd=np.clip((yy-740)/420,0,1)
    p.shape(F,inks={'R':.86-.34*fd,'N':.34+.3*fd,'Y':.55,'G':.10+.2*fd},tone=[(sw,.20),(.10+.18*fd,1)],mix=(np.full_like(yy,.3),.5),gap=9,t0=.24,t1=1.15,duty=.70,cross=None,outline=3.6,halo=0,adapt=True,phi=lambda X,Y,Z:psi(X,Y)/9.5,wob=.2)
    q=[]
    for j in range(5):
        for i in range(8):
            x=392+j*12+i*38+(j%2)*19; y=800+j*30
            if x<676-j*14: q.append([(x-17,y-8),(x-10,y+8),(x,y+13),(x+10,y+8),(x+17,y-8)])
    p.ink(q,3.4,(.25,.25),clip=F); p.ink(["590,1020 560,1080 524,1150","606,1024 612,1070 612,1110","622,1016 670,1070 730,1130","634,1008 680,1020 704,1010","576,1030 540,1070 508,1110"],4,(.1,.4),clip=F)
    for x,y,s,A,g in VX:   # mulinelli
        for k in range(2):
            t=np.linspace(0,4.6*np.pi,90); a0=k*np.pi+.5*x; R=s*1.22*(1-t/(4.9*np.pi))
            q=np.c_[x+R*np.cos(g*t+a0),y+R*.86*np.sin(g*t+a0)]
            if k==0: cstroke(p,q,s*.11+1.5,(.35,.35),{'Y':.62,'N':.40,'G':.22},1)
            else: p.ink([q],s*.10+2,(.3,.3))
    # coda e corpo che si perdono nel torbo
    # lisca e bolle
    for x,y,r in ((300,790,14),(274,758,9),(874,900,17),(898,858,11),(620,1218,15),(440,1020,12),(462,986,8),(640,1196,10)):
        p.shape(ell(x,y,r,r,30),inks={'Y':.35,'G':.18,'W':.3},lines=False,outline=3.4,halo=0); p.white(ell(x-r*.35,y-r*.35,r*.26,r*.26,12))
SQ=dict(gap=8,t0=.36,t1=1.15,duty=.62,cross=.82)
ROSSO=dict(inks={'R':(.84,.14),'Y':(.46,.1)},**SQ)
DX=-26
DY=-16
def sp(q): return tf(q,DX,DY)
def fish(p,xx,yy):
    B=p.blob; S_=lambda q:closed(sp(q),3)
    # cresta
    C=S_("600,150! 588,88 540,44 462,24 376,34! 398,54 396,76! 420,82 422,104! 446,108 452,146!")
    p.shape(C,n=(1,.5,.4),outline=5.5,halo=4,**dict(ROSSO,inks={'R':(.9,.1),'Y':(.55,.1)})); p.ink([sp(q) for q in ("572,140 530,80 392,42","530,136 500,96 406,72","496,136 480,112 432,98")],4,(.1,.3))
    # corpo che esce
    P=S_("340,820! 338,660 318,540 298,440 300,330 340,220 420,144 520,116 620,138 702,212 746,322 752,440 742,540 734,660 730,820! 340,820!")
    front=np.clip(B([S_("440,380 520,330 600,380 680,430 680,560 660,760 420,760 376,560 372,430")],26),0,1)
    ck=B([S_("330,400 400,390 410,480 350,520"),S_("660,400 730,390 730,490 670,510")],20)
    p.shape(P,n=(.1,1,.4),outline=6.5,halo=5,inks={'R':np.clip(.88-.80*front,0,1),'Y':.46-.24*front,'G':np.clip(ck*.42,0,1),'W':.5*front,'N':.12*front},**SQ)
    # squame ai lati
    q=[]
    for j in range(8):
        for sx in (0,1):
            for i in range(3):
                x=(346+i*30+(j%2)*15) if not sx else (736-i*30-(j%2)*15); y=556+j*24; 
                if 580<y<716: q.append([(x-14+DX,y-6),(x-8+DX,y+7),(x+DX,y+11),(x+8+DX,y+7),(x+14+DX,y-6)])
    p.ink(q,2.8,(.2,.2),clip=P)
    p.ink([sp("366,330 340,400 342,480 368,560"),sp("704,330 726,400 722,480 698,556")],6,(.25,.35)); p.ink([sp("350,360 326,420 328,480"),sp("720,360 740,420 736,476")],3.4,(.3,.5))
    p.ink([sp("452,176 480,164 512,170"),sp("540,170 572,164 600,176"),sp("470,196 510,186 560,192")],4,(.3,.5))
    # occhi a palla, palpebra calante, sguardo al rubinetto
    for cx,cy,r,drop,tilt,k in ((398,238,76,.02,-12,0),(652,226,80,.22,9,1)):
        cx+=DX; cy+=DY; p.shape(ell(cx,cy+4,r+13,r+13),n=(.1,1,.4),outline=5,halo=0,**ROSSO)
        E=ell(cx,cy,r,r); p.shape(E,inks={'W':1,'Y':.10},n=(.1,1,.3),gap=7,t0=.80,t1=1.5,cross=None,outline=4.5,halo=0)
        p.ink([[(cx-r*.9,cy+r*.35),(cx-r*.66,cy+r*.36),(cx-r*.5,cy+r*.22)],[(cx-r*.7,cy+r*.66),(cx-r*.5,cy+r*.55),(cx-r*.36,cy+r*.58)]],2.6,(0,.7))
        ix,iy=cx+r*.42,cy+r*.24; I=ell(ix,iy,r*.44,r*.44,40)
        p.shape(I,inks={'Y':.75,'G':.35,'N':.3},flat=.5,gap=5,n=(1,0,0),cross=None,outline=4,halo=0); p.fillK(ell(ix+r*.05,iy+r*.02,r*.25,r*.25,30)); p.white(ell(ix-r*.10,iy-r*.10,r*.10,r*.10,16))
        a=math.radians(tilt); L=ell(0,0,r+5,r+5,120); L=L[(L[:,1]<r*drop)]; L=L[np.argsort(np.arctan2(L[:,1]-r*drop-.01,L[:,0]))]
        L=np.c_[cx+L[:,0]*math.cos(a)-L[:,1]*math.sin(a),cy+L[:,0]*math.sin(a)+L[:,1]*math.cos(a)]
        p.shape(L,n=(.1,1,.6),outline=5.5,halo=0,tone=[(1,.05)],**ROSSO)
        e0,e1=L[0],L[-1]; p.ink([[tuple(e0),tuple((e0+e1)/2+np.array((0,7))),tuple(e1)]],11,(.08,.08))
        p.ink([[(cx-r*.8,cy+r*1.0),(cx,cy+r*1.36),(cx+r*.8,cy+r*1.02)],[(cx-r*.4,cy+r*1.38),(cx+r*.05,cy+r*1.48),(cx+r*.45,cy+r*1.37)]],4.4,(.3,.35))
    # bocca all'ingiù, lingua fuori
    lips=dict(inks={'R':(.62,.3),'P':(.7,.2)},gap=7,t0=.44,t1=1.15,duty=.6,cross=.9)
    p.shape(S_("384,574 384,516 424,466 478,446 520,456 566,444 618,464 658,512 662,570 634,596 594,576 522,566 452,578 414,602"),n=(.1,1,.4),outline=6,halo=4,**lips)
    p.fillK(S_("422,556 434,510 480,486 520,492 564,484 610,508 626,552 592,542 522,530 452,544"))
    p.ink([sp("436,474 452,482 462,496"),sp("600,470 588,482 580,494"),sp("380,586 372,606 374,626"),sp("664,582 674,600 672,622")],4,(.3,.5))
    # naso e molletta
    wood=dict(inks={'Y':(.62,.15),'N':(.20,.4)},gap=6.5,t0=.34,t1=1.1,duty=.6,cross=None)
    M=lambda q:tf(q,500+DX,386+DY,.95,8)
    p.shape(closed(M("-4,-14! 30,-16 34,16! -4,14!"),3),inks={'R':.9,'Y':.4,'N':.3},flat=.7,gap=5,cross=None,outline=0,halo=0)
    N=closed(M("6,-12! -10,-34 -44,-46 -80,-30 -94,4 -82,40 -48,56 -12,42 6,12!"),3); p.shape(N,n=(.1,1,.5),gap=6.5,t0=.40,t1=1.15,cross=.8,outline=6,halo=4,inks={'R':(.93,.07),'Y':.36})
    p.white(closed(M("-76,-4 -68,-22 -52,-30 -58,-12 -68,2"))); p.ink([M("-2,-8 -18,-14 -30,-24"),M("-2,0 -22,0 -36,-4"),M("-2,8 -18,14 -28,24")],3.4,(.05,.7))
    p.strand([M("120,-50 104,-30 104,30 120,50")],7,2.6,(0,0),inks={'N':.45,'B':.35})
    for k in (-1,1):
        q=[(x,y*k,c) for x,y,c in parse("-8,8! 8,3! 70,4 120,5 190,22 262,48! 274,60! 262,82! 190,58 124,42 60,44 4,42! -8,32!")]
        p.shape(closed([(*a[:2],b[2]) for a,b in zip(M([v[:2] for v in q]),q)],3),n=(.15*k,1,.25),outline=5.5,halo=3,**wood); p.ink([M(v) for v in ([(20,24*k),(60,24*k),(92,22*k)],[(146,34*k),(200,44*k),(244,62*k)],[(150,24*k),(190,32*k)])],2.8,(.2,.4))
    for r0 in (21,12): p.shape(M(ell(120,0,r0,r0,36)),inks={'N':.45,'B':.35},flat=.4,gap=4,n=(1,1,0),t0=.2,cross=None,outline=3.6,halo=1)
    for x in (112,120,128): p.strand([M(f"{x-8},-46 {x-2},-30 {x},-18")],4.5,2,(0,0),inks={'N':.45,'B':.35})
def glassfront(p):
    P=closed(BOWL,3)
    # riflesso della finestra
    for q in ("176,846! 196,808 224,780! 250,800! 224,830 206,864!","168,862! 198,880! 188,914 184,952! 152,946! 156,900!"):
        p.shape(closed(q,3),inks={'W':.75,'B':.06},lines=False,outline=0,halo=0)
    p.shape(closed("896,1092! 918,1040 930,976! 940,980! 930,1048 908,1102!",3),inks={'W':.6,'N':.2},lines=False,outline=0,halo=0)
    p.outline(P,6.5);
    rim=np.vstack([ell(540,562,346,52,70,0,180),ell(540,556,332,42,70,0,180)[::-1]])
    p.shape(rim,inks={'W':.95,'B':.12},lines=False,outline=4.5,halo=2)
    p.ink(["264,640 256,664 234,692","816,640 826,664 850,692"],4,(.3,.4))
    p.ink(["404,1262 540,1270 676,1262"],8,(.05,.05))
def tongue(p):
    S_=lambda q:closed(sp(q),3)
    p.shape(S_("488,520 522,508 560,520 580,556 588,606 588,650 558,674 528,650 506,590"),n=(.2,1,.4),gap=7,t0=.42,cross=None,outline=5,halo=2,inks={'R':(.55,.3),'P':.6,'G':.18}); p.ink([sp("526,526 540,570 562,646")],4,(.2,.4))
def fins(p):
    for q,r_ in (("362,520 340,496 298,504 256,536 230,580 204,640! 234,640 236,680! 266,662 280,700! 304,668 326,692! 338,644 352,612 372,576",("330,530 282,560 250,600 226,632","340,546 300,580 270,630 244,664","350,556 318,600 296,650 284,686","360,566 340,610 330,650 324,678")),
                 ("692,522 712,498 750,508 778,540 796,586 812,636! 786,640 780,674! 756,656 738,690! 722,660 700,676! 696,632 690,612 676,570",("724,526 758,552 782,596 798,630","712,540 744,580 766,624 774,662","704,552 724,600 738,646 738,680","696,562 704,606 708,640 704,664"))):
        P=closed(sp(q),3); p.shape(P,n=(.6,1,.4),outline=6,halo=5,**dict(ROSSO,inks={'R':(.9,.1),'Y':(.55,.1)})); p.ink([sp(v) for v in r_],4,(.3,.3),clip=P)
    # baffi da carpa, arricciati
    for q in ("398,532 350,520 300,470 262,400 216,372 190,396 210,416","650,526 692,512 724,532 744,580 750,640 774,672 796,652"): p.strand([sp(q)],14,3.6,(.02,.75),inks={'R':.5,'Y':.7})

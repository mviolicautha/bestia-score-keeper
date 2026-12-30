"""La Guazza."""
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
class Lente:
    """la stessa pressa vista attraverso la goccia: ogni punto passa per f"""
    def __init__(s,p,f): s.p,s.f=p,f; s.simple=p.simple
    def one(s,q,cl): q=q if isinstance(q,np.ndarray) else (closed(q,3) if cl else opened(q,3)); return s.f(q)
    def many(s,q,cl): return [s.one(x,cl) for x in q] if isinstance(q,list) and not isinstance(q[0],tuple) else s.one(q,cl)
    def shape(s,q,**k): return s.p.shape(s.many(q,True),**k)
    def ink(s,q,w=3,taper=(.35,.35)): return s.p.ink([s.one(x,False) for x in (q if isinstance(q,list) else [q])],w,taper)
    def fillK(s,q): s.p.fillK(s.one(q,True))
SOLE=(250,930)
def draw(S):
    p=Press(1080,1440,S,seed=5)
    dawn(p); far(p); blades(p); stem(p); goccia(p); bug(p); ground(p); snail(p); front(p)
    return p
def dawn(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); r=np.hypot(xx-SOLE[0],yy-SOLE[1]); g=np.clip(yy/960,0,1); h=np.clip(1-r/900,0,1)
    p.shape(full,inks={'Y':np.clip(.22+.60*h,0,.85),'R':np.clip(.10+.55*np.exp(-((r-420)/300)**2),0,1),'B':np.clip(.62*(1-g)**1.3*np.clip((r-350)/500,0,1.2),0,1)},flat=0,
        tone=[(np.clip(.06+.50*np.clip((r-300)/900,0,1),0,1),1)],gap=10,cross=None,outline=0,halo=0,t0=.12,duty=.55,wob=.3,phi=lambda X,Y,Z:np.hypot(X-SOLE[0],Y-SOLE[1])/10)
    p.shape(el(*SOLE,150,150,0,90),inks={'W':.8,'Y':.55},flat=.05,lines=False,outline=5,halo=5)
    p.shape(el(*SOLE,118,118,0,90),inks={'W':1,'Y':.25},flat=.05,lines=False,outline=0,halo=0)
def far(p):
    B=blob(p)
    p.shape("-30,930! 90,900 260,912 430,940 620,912 800,872 960,880 1110,914! 1110,1200! -30,1200!",inks={'B':(.34,.3),'R':.20,'Y':.12,'W':.3},n=(.2,1,.1),gap=8,t0=.3,flat=.34,outline=3.5,cross=.8)
    p.shape("-30,990! 140,960 320,976 520,996 760,960 940,950 1110,972! 1110,1370! -30,1370!",inks={'G':(.42,.35),'Y':.45,'B':.1},n=(-.2,1,.1),gap=8.5,t0=.3,flat=.36,outline=4,cross=.8)


GRA=dict(inks={'G':(.74,.26),'Y':(.55,-.2),'B':(.06,.40)},gap=7.5,t0=.26,t1=1.0,duty=.7,cross=.6)
GRC=dict(inks={'G':(.50,.35),'Y':(.70,-.1),'B':(.0,.30)},gap=7.5,t0=.34,t1=1.05,duty=.66,cross=.72)
def blade(p,c,w,sty=GRA,vein=True,o=5.5,tip=2):
    """filo d'erba: nastro che si assottiglia, meta' in luce e meta' in ombra, con la costola"""
    q=resamp(c,90); u=np.linspace(0,1,90); W=w*np.clip(1-u**2.4,0,1)**.8*(.72+.28*np.sin(np.pi*np.clip(u*1.2,0,1)))+tip; t=np.gradient(q,axis=0); t/=np.hypot(*t.T)[:,None]; m=np.c_[-t[:,1],t[:,0]]*W[:,None]/2
    P=np.vstack([q+m,(q-m)[::-1]]); p.shape(P,n=(.8,.6,.1),outline=o,halo=4,**sty)
    side=m if (m@np.array((.5,.8))).mean()>0 else -m
    H=np.vstack([q,(q+side)[::-1]]); p.shape(H,n=(.8,.6,0),flat=.62,outline=0,halo=0,**sty); p.outline(P,o)
    if vein: p.ink([q[2:-6]],3.6,(.05,.5))
    return q
def bead(p,x,y,a,b=None,rot=0):
    """goccia piccola: scura in alto, chiara in fondo, lustro bianco"""
    b=b or a*.92; E=el(x,y,a,b,rot,30); p.shape(E,inks={'B':(.10,.55),'W':.7,'G':(.0,.18)},n=(.1,1,.4),gap=6,t0=.42,light=(.45,.55,.6),cross=None,outline=4.6 if a>12 else 3.8,halo=3); p.white(el(x-a*.36,y-b*.38,a*.26,b*.22,-30,14)); 
    if a>16: p.ink([el(x,y,a*.66,b*.66,0,40)[3:14]],2.6,(.4,.4))
def blades(p):
    dk=dict(GRA,inks={'G':(.60,.3),'B':(.35,.35),'Y':.25})
    for c,w in (("40,1460 20,1100 40,760 100,470 190,330",74),("180,1460 170,1200 110,900 30,700 -40,600",66),("1060,1460 1080,1100 1050,800 1010,620 1040,500",70),("900,1460 880,1240 930,1040 1010,900 1100,820",60)): blade(p,c,w,dk)
    blade(p,"-30,1460 30,1200 120,960 230,760 330,650",82,GRC); blade(p,"1110,1300 1040,1150 960,1060 860,1020",58,GRC)
    for x,y,a in ((70,640,17),(140,420,15),(248,742,22),(170,872,17),(96,1010,20),(1036,690,18),(1052,900,20),(960,980,15)): bead(p,x,y,a)
STEM="1000,1460 1040,1180 1050,900 1010,610 930,390 810,240 690,166 602,172 562,238"
def stem(p):
    q=blade(p,STEM,116,GRC,o=6.5,tip=8)
    for x,y,a in ((1000,560,24),(1064,1010,26),(1010,1230,22),(952,432,18)): bead(p,x,y,a)
DX,DY=566,560
GO=closed("561,222! 570,290 604,366 684,462 760,566 788,674 760,784 678,856 566,880 454,856 372,784 344,674 372,566 448,462 528,366 554,290",3)
def goccia(p):
    B=blob(p); yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    m=p.lowmask([GO]); edge=np.clip(m-gblur(m,52/LR),0,1)*m*1.7; ul=np.clip(-((xx-DX)*.55+(yy-660)*.55)/230,0,1); lr=np.clip(((xx-DX)*.45+(yy-690)*.8)/200,0,1)
    HY=570+30*(1-((xx-DX)/215)**2); land=np.clip((HY-yy)/3+.5,0,1); up=np.clip((yy-350)/130,0,1); up=up*up*(3-2*up); top=land*(1-up); land=land*up; sky=1-land-top; glow=np.exp(-((xx-DX-110)**2+(yy-HY-40)**2)/120**2)*sky
    ink={'G':np.clip(land*(.42+.3*edge)+top*.12,0,1),'Y':np.clip(land*.50+sky*(.10+.5*glow),0,1),'B':np.clip(land*(.04+.45*edge)+top*(.34+.4*edge)+sky*(.42*(1-glow)-.30*lr+.45*edge*(1-lr)),0,1),'W':np.clip(.35+.5*lr+.4*glow,0,1),'R':glow*.22}
    p.shape(GO,inks=ink,flat=0,tone=[((land+top)*(.18+.45*edge+.08*ul)+sky*(.16+.55*edge*(1-lr)),1)],n=(.06,1,.10),gap=8.5,t0=.2,t1=1.1,duty=.62,cross=.85,outline=7.5,halo=7)
    # le colline capovolte
    f=lambda y0,a:np.array([(x,y0+a*(1-((x-DX)/215)**2)) for x in np.linspace(346,786,50)])
    p.ink([f(570,30)],5,(.02,.02),clip=GO); p.ink([f(512,26)+np.c_[np.zeros(50),12*np.sin(np.linspace(0,7,50))],f(460,20)+np.c_[np.zeros(50),9*np.sin(np.linspace(2,9,50))]],3.4,(.1,.1),clip=GO)
    for k in (-4,-3,-2,-1,1,2,3,4): p.ink([np.array([(DX+k*46+k*3,592-abs(k)**1.6*4-54*u) for u in np.linspace(0,1,8)])],3,(.05,.5),clip=GO)
    p.shape(el(DX+128,664,27,27),inks={'W':.9,'Y':.5},lines=False,outline=3.6,halo=2)
    # casa e cipressi a testa in giu', curvati dalla goccia
    def lente(x0,y0,k):
        def g(q):
            X=x0-q[:,0]*k-DX; Y=y0-q[:,1]*k-640; e=1-.10*(X*X/215**2+Y*Y/230**2); return np.c_[DX+X*e,640+Y*e]
        return Lente(p,g)
    cypress(lente(DX-134,588,1.0),0,0,52,196); cypress(lente(DX+80,602,1.0),7,0,46,150)
    house(lente(DX+46,604,1.30),0,0)
    # lustri
    gloss(p,["398,640 402,574 446,506 494,448"],26); gloss(p,["424,676 420,692 424,710"],17); gloss(p,["552,310 556,346 548,376"],10); gloss(p,["620,846 694,820 742,760"],14); p.ink(["756,620 762,676 742,738","452,828 520,858 590,860"],3.4,(.4,.4))
def bug(p):
    """la coccinella che ci salta sopra apposta"""
    T=lambda s:tf(s,772,150,1.12,24); B=blob(p)
    for q in ("-40,26 -52,46 -46,60","-10,34 -14,54 -4,66","24,30 32,50 46,56"): p.shape(T(tube(q,[12,10,9])),inks={'N':.9,'B':.5},flat=.9,gap=4,cross=None,outline=3.6,halo=2)
    p.shape(T("-52,-6 -70,-26 -98,-30 -118,-12 -118,16 -98,34 -70,34 -52,20"),inks={'N':.8,'B':.6},n=(.1,1,.2),gap=5,t0=.0,t1=.8,duty=.8,cross=.4,outline=5,halo=4)
    p.shape(T("-62,20 -66,-26 -36,-62 10,-70 52,-48 72,-8 66,28 20,38 -30,36"),inks={'R':(.95,.05),'Y':.35,'N':(0,.2)},n=(.2,1,.2),gap=6,t0=.32,cross=.7,outline=5.6,halo=4)
    for x,y,a,b in ((-28,-18,12,13),(12,-40,12,10),(20,2,14,14),(50,-20,9,12),(-8,20,11,9),(48,18,9,8)): p.fillK(T(el(x,y,a,b)))
    p.ink([T("-20,-64 0,-20 6,36")],4,(.1,.1)); gloss(p,[T("-46,-22 -36,-44 -18,-54")],8)
    for x,y in ((-104,-10),(-78,-12)): p.shape(T(el(x,y,14,16)),inks={'W':1},lines=False,outline=3.4,halo=2); p.fillK(T(el(x-4,y+6,6,7)))
    p.shape(T("-112,12! -92,18 -70,12! -74,28 -94,32 -108,24"),inks={'W':1},lines=False,outline=3.4,halo=1)
    p.ink([T("-104,-28 -112,-50 -128,-56"),T("-84,-30 -82,-54 -92,-66")],5,(0,.1)); [p.fillK(T(el(x,y,6,6))) for x,y in ((-130,-57),(-94,-68))]
def ground(p):
    B=blob(p)
    p.shape("-30,1330! 200,1300 480,1318 760,1300 1110,1324! 1110,1470! -30,1470!",inks={'G':(.72,.3),'B':(.20,.4),'Y':.3},n=(.1,1,.1),flat=.55,gap=8,t0=.2,cross=.5,outline=5.5,halo=5,tone=[(B(el(400,1336,400,26),14),.45)])
BO=dict(inks={'P':(.34,.25),'Y':(.26,.14),'N':(.04,.42),'W':(.4,-.3)},gap=7.5,t0=.42,t1=1.15,duty=.62,cross=.85)
SHL=dict(inks={'Y':(.62,.1),'R':(.30,.42),'N':(.08,.4)},gap=8,t0=.30,t1=1.05,duty=.68,cross=.65)
def snail(p):
    B=blob(p)
    # il piede e il collo
    P=closed("60,1372! 90,1336 180,1310 300,1290 420,1280 486,1220 524,1160 556,1104 610,1076 680,1080 724,1120 734,1190 704,1250 676,1290 690,1340 760,1366! 700,1384 500,1390 300,1390 140,1386")
    for q in ("690,1200 744,1218 770,1250","690,1176 762,1182 794,1206"): p.shape(tube(q,[26,19,19]),n=(.2,1,.1),outline=5.5,halo=5,**BO)   # cornini
    p.shape(P,n=(.2,1,.14),outline=6.5,halo=6,tone=[(B(el(640,1230,60,14,-20),12),.22)],**BO)
    p.ink(["100,1366 300,1352 520,1356 700,1364"],4,(.2,.2)); p.ink([[(x,1364+3*math.sin(x)),(x-6,1384)] for x in range(130,720,34)],3,(.1,.4))
    p.ink([f"{x},{y} {x+12},{y+7} {x+26},{y+4}" for x,y in ((520,1240),(560,1200),(540,1290),(590,1270),(580,1140),(610,1320),(500,1320),(650,1300))],3,(.3,.4))
    # guscio
    S_=closed("300,930 390,946 462,1000 500,1084 494,1180 446,1262 366,1312 262,1324 166,1296 96,1232 68,1140 86,1046 142,972 218,936"); p.shape(S_,n=(1,.5,.10),outline=7,halo=6,tone=[(B(el(290,1290,150,30),18),.12)],**SHL)
    a=np.linspace(0,5.2*np.pi,260); R=np.interp(a,[0,2*np.pi,4*np.pi,5.2*np.pi],[204,122,54,8]); cx=np.interp(a,[0,5.2*np.pi],[284,276]); cy=np.interp(a,[0,5.2*np.pi],[1128,1132]); ph=a+.55
    sp=np.c_[cx+R*np.cos(ph)*1.03,cy+R*np.sin(ph)*.97]
    it=[(q,w) for q,w in ((sp,8.5),)]
    # fasce scure che seguono la spira
    mid=np.c_[cx+(R*.80)*np.cos(ph)*1.03,cy+(R*.80)*np.sin(ph)*.97]; bb=(0,0,p.w,p.h); u=np.linspace(0,1,260)
    M,_=p._ribbon([(mid[:230],np.interp(np.linspace(0,1,230),[0,1],[26,5]))],S_,target=1); a0,b0,c0,d0=_; 
    for k_,v_ in (('R',.75),('N',.55),('Y',.6)): p.C[k_][b0:d0,a0:c0]=p.C[k_][b0:d0,a0:c0]*(1-M*.8)+v_*M*.8
    p._ribbon([(sp,np.interp(u,[0,.04,.9,1],[2,10,6,3]))],S_)
    p.ink([np.array([(cx[i]+R[i]*f*math.cos(ph[i])*1.03,cy[i]+R[i]*f*math.sin(ph[i])*.97) for f in (.98,.86,.72)]) for i in range(6,150,9)],3.2,(.05,.7),clip=S_)
    gloss(p,["118,1070 142,1010 196,966"],16); gloss(p,["104,1110 102,1126 106,1142"],11)
    for x,y,b in ((190,1220,15),(330,1240,12),(440,1180,18),(236,1040,13)): bead(p,x,y,b)
    cap(p)
    # antenne cogli occhi, tese all'insu'
    for q,w in (("618,1150 604,1086 570,1030 546,990",[54,38,28,28]),("682,1146 704,1078 726,1026 732,980",[52,38,28,28])): p.shape(tube(q,w),n=(.2,1,.1),outline=6,halo=5,**BO)
    p.shape(closed("592,1136 612,1120 640,1128 668,1118 706,1122 716,1150 708,1174 660,1188 610,1190 584,1168"),outline=0,halo=0,flat=.40,**BO)
    p.ink(["634,1128 646,1136 660,1130"],3.6,(.3,.3))
    for x,y in ((536,970),(738,952)):
        e=lambda a,b,ox=0,oy=0:el(x+ox,y+oy,a,b); sx=(630-x)*.12
        p.shape(e(56,60,0,5),outline=6,halo=6,**BO); p.shape(e(47,50),inks={'W':1},flat=.08,lines=False,outline=4.8,halo=1); p.fillK(e(18,20,sx,-25)); p.white(e(6,6,sx-6,-32))
        p.ink([f"{x-30},{y+28} {x},{y+42} {x+30},{y+28}"],3.4,(.3,.3))
    p.ink(["598,1074 584,1054","712,1070 724,1050"],0.1) if False else None
    # bocca a "oh no", guance
    p.shape(el(654,1200,27,32,-8),inks={'R':.7,'N':.75},flat=.95,gap=5,cross=None,outline=5.8,halo=2); p.shape(closed("634,1214 654,1206 676,1212 670,1226 652,1230 638,1224"),inks={'R':.6,'P':.8},lines=False,outline=2.8,halo=0)
    p.shape("642,1172! 666,1169! 664,1182! 644,1184!",inks={'W':1},lines=False,outline=2.8,halo=0)
    F=B(el(588,1196,30,22),10); f=p.up(F,(0,0,p.w,p.h))*p.mask([P],(0,0,p.w,p.h)); p.C['R']=np.clip(p.C['R']+f*.6,0,1)
def cap(p):
    """berretta da notte, floscia sul guscio"""
    L="546,1118 530,1080 500,1050 462,1034 424,1040 392,1066"; U="716,1062 690,1000 634,956 560,934 484,940 420,984 388,1062"
    G=[resamp(opened(q),60) for q in (L,U)]; C=np.vstack([G[0],G[1][::-1]])
    p.shape(C,inks={'W':(1,-.3),'N':(0,.3),'B':(0,.15)},n=(.5,1,.10),gap=7.5,t0=.42,cross=.85,outline=6,halo=6)
    for k in range(4):
        u0=.10+k*.235; u1=u0+.115; I=np.arange(int(59*u0),int(59*u1)+1); bow=lambda i,sg:[tuple(G[0][i]*(1-v)+G[1][i]*v+(G[0][min(59,i+3)]-G[0][i])*-1.6*math.sin(math.pi*v)) for v in np.linspace(0,1,9)]
        Q=np.array(bow(I[0],1)+[tuple(q) for q in G[1][I]]+bow(I[-1],1)[::-1]+[tuple(q) for q in G[0][I][::-1]]); bb=p.bbox(Q); x0,y0,x1,y1=bb; M=p.mask([Q],bb)*p.mask([C],bb)
        for k_ in INKS: p.C[k_][y0:y1,x0:x1]=p.C[k_][y0:y1,x0:x1]*(1-M)+{'R':.92,'Y':.35}.get(k_,0)*M
    p.shape(tube("548,1132 580,1088 640,1062 722,1072",[40,46,46,40]),inks={'W':1,'N':(0,.3)},n=(1,.3,.1),gap=6.5,t0=.42,cross=None,outline=5.6,halo=3)
    r=rng(4); q=[]
    for i in range(22): a=i*math.pi/11; k=(40 if i%2 else 31)*r.uniform(.92,1.08); q.append((384+k*math.cos(a),1092+k*math.sin(a),i%2==1))
    p.shape(closed(q,3),inks={'W':(1,-.3),'N':(0,.3)},n=(.3,1,.15),gap=6,t0=.42,cross=None,outline=5.4,halo=5); p.ink([[(384+a*math.cos(t),1092+a*math.sin(t)) for a in (10,18,26)] for t in np.linspace(0,6.28,10)[:-1]],3,(.2,.5))
def front(p):
    for c,w in (("-20,1470 40,1400 120,1360 230,1350",44),("120,1470 90,1380 30,1300 -40,1260",50),("820,1470 850,1380 930,1300 1030,1270",56),("700,1470 740,1410 800,1370 870,1362",38),("330,1470 310,1420 270,1390 210,1380",30)): blade(p,c,w,GRC)
    for x,y,a in ((130,1372,16),(860,1366,20),(960,1290,17),(60,1330,14)): bead(p,x,y,a)

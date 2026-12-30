"""La Cannella: al mascherone hanno messo il rubinetto per naso, e l'asino ci beve."""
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
def T_(dx,dy,s=1,rot=0): return lambda q:tf(q,dx,dy,s,rot)
STO=dict(inks={'W':(.75,-.35),'N':(.12,.40),'Y':(.10,.10),'B':(.03,.14)},gap=8,t0=.36,t1=1.1,duty=.64,cross=.78)
BRA=dict(inks={'Y':(.92,.08),'R':(.0,.34),'O':(.0,.35),'N':(0,.12)},gap=7.5,t0=.40,t1=1.05,duty=.66,cross=.72)
ASI=dict(inks={'N':(.60,.35),'B':(.22,.25),'W':.1},gap=7.5,t0=.30,t1=1.05,duty=.64,cross=.66)
MUS=dict(inks={'W':(.75,-.35),'N':(.12,.36),'P':.16,'R':.03},gap=7,t0=.44,t1=1.15,duty=.6,cross=.9)
COP=dict(inks={'R':(.50,.40),'Y':(.72,.12),'N':(0,.3)},gap=8,t0=.34,t1=1.05,duty=.68,cross=.68)
WAT=dict(inks={'W':(1,-.2),'B':(.10,.34)},gap=7,t0=.5,t1=1.2,duty=.55,cross=None)
RED=dict(inks={'R':(.90,.12),'Y':.32},gap=6.5,t0=.32,t1=1.02,duty=.64,cross=.7)
NX,NY,NR=390,545,372
def draw(S):
    p=Press(1080,1440,S,seed=17)
    wall(p); niche(p); basin(p); mask(p); brocca(p); neck(p); stream(p); tap(p); donkey(p); splash(p)
    return p
def arch(r,y1): return [(NX-r,y1,1),(NX-r,NY,1)]+[(NX-r*math.cos(t),NY-r*math.sin(t)) for t in np.linspace(0,np.pi,40)[1:-1]]+[(NX+r,NY,1),(NX+r,y1,1)]
def wall(p):
    B=p.blob; r=rng(7); full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    p.shape(full,inks={'R':.40,'Y':.40,'N':.75,'B':.2},flat=.8,gap=6,n=(0,1,0),t0=.1,cross=None,outline=0,halo=0)
    # muro di mattoni
    for j in range(24):
        y=-30+j*52
        for i in range(-1,9):
            x=i*150+(j%2)*75-20+r.uniform(-3,3); 
            if math.hypot(x+70-NX,y+22-NY)<NR-60 and y<NY or (abs(x+70-NX)<NR-80 and y>=NY): continue
            k=r.uniform(-.12,.12); p.shape([(x+4,y+5+r.uniform(-2,2),1),(x+142,y+4+r.uniform(-2,2),1),(x+143,y+45+r.uniform(-2,2),1),(x+3,y+46+r.uniform(-2,2),1)],inks={'R':.44+k,'Y':.44,'N':.34-k*.4,'B':.08},flat=.42+k,gap=7,n=(.05,1,.2),t0=.16,t1=1.0,cross=None,outline=3.4,halo=0)
def niche(p):
    B=p.blob
    P=closed(arch(NR+78,1500),4); p.shape(P,n=(.1,1,.2),outline=6.5,halo=5,**dict(STO,flat=.3))
    # conci dell'arco
    L=[]
    for t in np.linspace(0,np.pi,12): L.append([(NX-(NR+4)*math.cos(t),NY-(NR+4)*math.sin(t)),(NX-(NR+76)*math.cos(t),NY-(NR+76)*math.sin(t))])
    for y in (700,860,1020,1180): L+= [[(NX-NR-76,y),(NX-NR-4,y)],[(NX+NR+4,y),(NX+NR+76,y)]]
    p.ink(L,4.6,(0,0)); 
    p.shape(closed(arch(NR+18,1500),4),n=(.1,1,.2),outline=5,halo=0,**dict(STO,flat=.55))
    # la conchiglia della nicchia
    I=closed(arch(NR,1500),4); yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; cx,cy=NX,850.; a=np.arctan2(xx-cx,cy-yy); f=np.abs(np.sin(a*9.5)); m=np.clip((cy+40-yy)/220,0,1); f=f*m+.18*(1-m); R=np.hypot(xx-cx,yy-cy)
    p.shape(I,inks={'B':np.clip(.92-.56*f,0,1),'G':np.clip(.42-.20*f,0,1),'N':.10,'W':.1+.3*f},flat=0,tone=[(np.clip(1.06-.92*f+.25*np.clip((xx-NX)/600,-.5,.6),0,1.2),1)],gap=8,n=(0,1,0),t0=.12,t1=1.0,duty=.7,cross=.7,outline=6,halo=0,phi=lambda X,Y,Z:np.hypot(X-cx,Y-cy)/8.5)
    E=[]
    for k in range(-8,9):
        t=k*math.pi/9.5; 
        if abs(t)>1.5: continue
        E.append(np.array([(cx+u*math.sin(t),cy-u*math.cos(t)) for u in np.linspace(240,1000,60)]))
    p.ink(E,5,(.1,0),clip=I)
def basin(p):
    B=p.blob
    p.shape("40,1190 200,1160 420,1154 640,1162 790,1186 800,1230! 30,1230!",inks={'B':(.46,.3),'G':.18,'W':.25},n=(.05,1,.1),flat=.45,gap=9,t0=.25,cross=None,outline=5,halo=2)
    for q in ("300,1190 380,1182 470,1186","200,1206 260,1200 330,1204","560,1200 640,1196 700,1202"): p.white(lens(q,8))
    p.shape("-30,1222! 860,1222! 872,1290! -30,1290!",n=(.02,1,.35),outline=6.5,halo=4,**STO)
    p.shape("-30,1290! 840,1290! 800,1480! -30,1480!",n=(.02,1,.12),outline=6,halo=2,tone=[(B("-30,1280 860,1280 860,1330 -30,1330",14),.4),(1,.16)],**STO)
    p.ink(["180,1226 172,1256 184,1288","520,1224 528,1260 516,1288","330,1350 344,1372 336,1400"],4,(.05,.4))
    p.ink(["60,1344 400,1348 760,1342","60,1344 58,1450"],5,(.05,.05)); p.ink(["66,1352 400,1356 756,1350"],4,(.05,.05),K=0)
    for i,(x,y,a,b) in enumerate(((10,1286,44,20),(84,1294,34,16),(140,1288,22,11),(690,1290,40,18),(760,1296,30,15),(636,1286,20,10),(380,1290,24,11))): musco(p,x,y,a,b,0,i)
def musco(p,x,y,a,b,rot=0,sd=0):
    """cuscinetto di muschio: contorno a bozzi"""
    t=np.linspace(0,2*np.pi,72)[:-1]; k=1+.20*np.abs(np.sin(t*3.5+sd)); c,q=math.cos(math.radians(rot)),math.sin(math.radians(rot)); X,Y=a*k*np.cos(t),b*k*np.sin(t)
    p.shape(np.c_[x+X*c-Y*q,y+X*q+Y*c],inks={'G':(.56,.3),'Y':.60},n=(.2,1,.4),gap=6,t0=.28,cross=None,outline=4.2,halo=2)
def leaf_(p,x,y,a,L,w,b=.25,sty=STO):
    """foglia d'acanto di pietra"""
    c,s=math.cos(a),math.sin(a); F=lambda q:[(x+u*c-(v+b*u*u/L)*s,y+u*s+(v+b*u*u/L)*c,*r) for u,v,*r in q]
    p.shape(F([(-20,-w*.34),(L*.22,-w*.52),(L*.40,-w*.40,1),(L*.56,-w*.50),(L*.72,-w*.28,1),(L*.86,-w*.26),(L*1.04,0,1),(L*.84,w*.26),(L*.70,w*.30,1),(L*.54,w*.50),(L*.38,w*.42,1),(L*.20,w*.52),(-20,w*.34)]),n=(-s,c,.4),outline=5.4,halo=4,**sty)
    p.ink([F([(0,0),(L*.5,0),(L*.94,0)]),F([(L*.20,-w*.06),(L*.34,-w*.22),(L*.48,-w*.32)]),F([(L*.20,w*.06),(L*.34,w*.22),(L*.48,w*.32)])],4,(.05,.5))
def mask(p):
    B=p.blob; CX,CY=352,520; b=lambda s,r:B([closed(s)],r)
    # ombra nella nicchia
    p.shape(ell(CX+34,CY+44,270,345),inks={'B':.95,'G':.5,'N':.3},flat=1.05,gap=6,t0=.05,n=(.1,1,0),cross=.4,outline=0,halo=0)
    for a,L,w in ((-2.75,120,112),(-.38,120,112),(2.90,120,112),(.22,110,112),(-2.38,132,118),(-.76,132,118),(2.52,132,116),(.62,130,116),(-1.98,140,122),(-1.16,140,122),(2.12,150,122),(1.02,150,122),(1.36,170,126),(1.78,170,126),(-1.57,150,130)):
        leaf_(p,CX+200*math.cos(a),CY+250*math.sin(a),a,L,w,.25*(1 if math.cos(a)>0 else -1)*(-1 if math.sin(a)>0 else 1))
    F=closed("352,250 450,262 530,320 566,410 566,520 560,610 520,710 450,780 360,800 270,784 194,716 152,620 146,510 156,400 200,310 270,260")
    p.shape(F,n=(.1,1,.22),outline=6.5,halo=5,tone=[(b("230,740 500,740 470,800 250,800",14),-.42),(b("180,380 340,360 340,470 180,480",18),.18),(b("400,360 550,370 550,470 400,470",18),.16),(b("170,560 270,540 280,640 200,660",20),-.14)],**STO)
    # occhi di pietra, tutti e due sul proprio naso (e su chi ci beve)
    for cx,cy,rx,ry in ((268,420,60,56),(446,414,58,58)):
        p.shape(ell(cx,cy+4,rx+16,ry+16),n=(.1,1,.4),outline=5,halo=0,**STO); p.shape(ell(cx,cy,rx,ry),inks={'W':1,'N':.02},n=(.2,1,.3),gap=8,t0=.6,cross=None,outline=5.5,halo=0)
        d=1 if cx<400 else .25; ix,iy=cx+rx*.40*d,cy+ry*.36; p.shape(ell(ix,iy,27,28),inks={'N':.45,'W':.4},n=(.2,1,.2),gap=6,t0=.3,cross=None,outline=4.6,halo=0); p.fillK(ell(ix+2,iy+2,14,15)); p.white(ell(ix-5,iy-6,5,5.4))
        q=[(cx-rx-14,cy-6,1),(cx-rx*.7,cy-ry*1.05),(cx,cy-ry*1.36),(cx+rx*.7,cy-ry*1.05),(cx+rx+14,cy-6,1),(cx+rx*.6,cy-ry*.62),(cx,cy-ry*.86),(cx-rx*.6,cy-ry*.62)]; p.shape(q,n=(.1,1,.4),outline=5,halo=0,**STO)
        p.ink([[(cx-rx*.8,cy+ry*1.22),(cx,cy+ry*1.46),(cx+rx*.8,cy+ry*1.2)]],4.4,(.3,.4))
    # sopracciglia: orrore
    for q in ("346,292! 316,300 266,320 216,360 176,410! 192,424 226,398 280,362 330,344 356,338!","382,284! 420,288 474,300 520,334 560,386! 544,402 510,374 460,344 414,330 384,330!"): p.shape(q,n=(.2,1,.4),outline=5.5,halo=3,**STO)
    p.ink(["352,300 346,320 352,344","376,298 384,318 378,342","300,276 340,268 372,274","330,258 366,250 400,258"],4.6,(.2,.4))
    # bocca a rovescio, spalancata
    M=closed("246,752! 256,700 300,664 356,650 414,658 458,690 474,742! 440,722 400,716 356,712 310,722 270,734!"); 
    p.shape("226,764! 236,690 290,644 356,630 428,638 480,680 496,752! 470,760 420,744 356,738 300,748 252,768",n=(.1,1,.4),outline=5.5,halo=2,**STO)
    p.shape(M,inks={'N':1,'B':.5},flat=1.15,t0=0,t1=.6,gap=4,cross=None,outline=6,halo=0)
    for q in ("290,672! 322,658! 326,690! 300,700!","326,656! 360,652! 360,686! 330,688!","400,657! 430,670! 422,698! 398,690!"): p.shape(q,inks={'W':1},lines=False,outline=4.2,halo=0)
    p.ink(["268,776 350,762 440,768","206,640 196,690 210,740","512,640 520,690 508,730"],5,(.2,.4))
    p.ink(["318,600 280,614 246,650 230,690","470,610 500,640 512,676","176,560 196,590 228,600"],5,(.15,.5)); p.ink(["300,786 350,796 410,788"],4,(.3,.3))
    for i,(x,y,a,t) in enumerate(((150,296,38,-24),(104,706,36,-10),(258,874,34,-30),(206,790,18,40))): musco(p,x,y,a,a*.52,t,i)
    # crepe e scheggiature del tempo
    p.ink(["196,520 214,548 206,572 226,600","214,548 232,556","520,560 506,590 516,612"],3.8,(.1,.5)); 
    for x,y,a,c in ((180,470,9,6),(232,690,8,6),(300,350,7,5),(520,640,8,6)): p.fillK(ell(x,y,a*.6,c*.6))
def tap(p):
    B=p.blob
    # rosetta al posto del naso
    p.shape(ell(392,548,62,78,0),n=(.3,1,.3),outline=6.5,halo=5,**BRA); p.shape(ell(402,548,46,60,0),n=(.3,1,.5),outline=5,halo=0,**BRA)
    # canna: orizzontale, poi curva in giù
    p.shape(tube("404,548 500,540 590,546 640,590 650,668",[92,88,100,92,84],(0,.2)),n=(1,.5,.5),outline=6.5,halo=5,**BRA)
    p.shape(tube("452,494 450,546 454,598",[26,30,26]),n=(.2,1,.5),outline=5,halo=1,**BRA)
    p.shape("594,660! 650,672 706,656! 710,690! 650,706 592,694!",n=(1,.2,.4),outline=5.5,halo=3,**BRA)
    # corpo della valvola, stelo e farfalla
    p.shape("524,506! 522,470 540,448! 608,446! 626,468 626,504! 576,520",n=(1,.2,.5),outline=6,halo=4,**BRA)
    p.shape("532,452! 544,424! 604,422! 618,450! 574,458",n=(1,.2,.5),outline=5.5,halo=3,**BRA)
    p.shape("556,426! 558,372! 590,370! 592,424!",n=(1,0,.5),outline=5.5,halo=3,**BRA)
    p.shape("572,390 524,388 494,404 456,402 434,372 448,336 486,326 520,342 572,346 626,338 658,318 698,324 714,360 694,390 656,396 624,382",n=(.2,1,.45),outline=6.5,halo=5,**BRA)
    p.shape(ell(573,364,27,26),n=(.3,1,.6),outline=5.5,halo=2,**BRA)
    for q,w in (("454,350 468,338 486,336",11),("652,338 672,330 688,334",10),("490,518 540,510 600,518",15),("618,560 628,584 632,616",12),("538,474 536,486 538,496",9),("362,520 372,496 390,486",11),("606,676 620,682 634,684",8)): p.white(lens(q,w))
def stream(p):
    p.shape("622,690! 680,690! 676,760 682,840 674,930 668,1010! 624,1010! 630,930 620,840 628,760",n=(1,.05,.3),outline=5.5,halo=5,**WAT)
    p.ink(["640,720 638,820 644,920 640,980","660,740 664,850 656,950"],4,(.2,.3))
def brocca(p):
    B=p.blob
    p.shape("60,1236 200,1220 330,1226 360,1240 260,1256 100,1254",inks={'B':.7,'N':.6},flat=1.0,gap=6,n=(.05,1,0),t0=.05,cross=.4,outline=0,halo=0)
    p.shape("104,968! 268,960! 262,1000 252,1020 296,1060 316,1120 300,1190 262,1240! 118,1240! 78,1190 66,1120 86,1060 124,1022 114,1000",n=(.08,1,.32),outline=6.5,halo=6,**COP)
    p.shape("96,972! 60,946 74,936! 184,926 276,946! 280,968! 190,984",n=(.1,1,.35),outline=5.5,halo=3,**COP); p.shape("90,950 180,938 262,952 186,968",inks={'N':1,'R':.7},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=4.4,halo=0)
    p.shape("120,1014! 190,1026 256,1012! 262,1032! 190,1048 114,1034!",n=(.05,1,.4),outline=5,halo=1,**COP); p.shape("76,1100! 190,1118 306,1098! 312,1120! 190,1142 70,1122!",n=(.05,1,.4),outline=5,halo=1,**COP)
    p.shape(tube("262,966 330,956 358,1010 344,1080 300,1106",[24,26,26,24,22]),n=(1,.5,.5),outline=5.5,halo=5,**COP)
    for q,w in (("98,1086 106,1064 124,1046",14),("94,1140 102,1176 120,1206",12),("130,996 140,1004 150,1006",7)): p.white(lens(q,w))
def neck(p):
    B=p.blob
    P=closed("870,1080 800,1160 752,1270 730,1380 726,1500! 1120,1500! 1120,1010! 1040,1010")
    p.shape(P,n=(.4,1,.3),outline=6.5,halo=6,tone=[(B("860,1080 1000,1140 900,1240 800,1220",26),.3)],**ASI)
    p.ink(comb(["800,1240 790,1330 800,1420","900,1260 890,1340 900,1430","1020,1220 1020,1320 1030,1420"],18,3,trim=.5),3.2,(.2,.6))
def donkey(p):
    B=p.blob; T=lambda s:tf(s,908,1064,.83,40); b=lambda s,r:B([closed(T(s))],r)
    pk=dict(inks={'P':(.56,.3),'R':(.24,.25)},gap=7,t0=.38,cross=.85)
    # orecchie ritte
    for q,i,m in (("70,-130 20,-240 -60,-330 -140,-372 -168,-320 -140,-230 -70,-150 0,-110","30,-150 -20,-236 -84,-306 -138,-336 -140,-290 -104,-216 -46,-152",0),("140,-140 130,-260 80,-370 10,-440 -34,-400 -36,-300 10,-190 60,-120","104,-160 96,-262 56,-350 8,-400 -8,-340 6,-260 46,-170",1)):
        E=lambda s:T(tf(s,0,0,1,-22 if m else -4,o=(100,-130) if m else (40,-130))); p.shape(E(q),n=(1,.5,.4),outline=6.5,halo=6,**ASI); p.shape(E(i),n=(1,.5,.3),outline=4.6,halo=0,**pk)
    # criniera a spazzola
    # mandibola
    J=closed(T("-60,60! -150,96 -220,140 -290,170 -312,204 -290,234 -236,232 -160,214 -70,190 20,150 40,90")); p.shape(J,n=(.4,1,.35),outline=6.5,halo=5,**MUS)
    M=closed(T("-300,46! -200,44 -110,50 -70,74! -150,108 -230,150 -290,176!")); p.shape(M,inks={'N':1,'R':.75},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=6,halo=0)
    for x,y in ((-286,158),(-256,142),(-228,126)): p.shape(T([(x-15,y+16,1),(x-12,y-14),(x+10,y-22),(x+17,y+2,1)]),inks={'W':1,'Y':.12},lines=False,outline=4.6,halo=0)
    # testa
    H=closed(T("150,-130 90,-168 20,-160 -60,-126 -140,-96 -210,-92 -280,-80 -330,-44 -344,6 -330,46 -290,62 -240,56 -180,50 -110,56 -70,74 -40,130 20,164 90,160 150,110 176,20 178,-70"))
    p.shape(H,n=(.3,1,.30),outline=6.5,halo=5,**ASI)
    p.shape(T("-210,-92 -280,-80 -330,-44 -344,6 -330,46 -290,62 -240,56 -196,50 -176,10 -180,-50"),n=(.3,1,.4),outline=0,halo=0,**MUS); p.ink([T("-190,-93 -280,-80 -331,-44 -345,6 -331,47 -290,63 -240,57 -170,50")],6.5,(.1,.1))
    p.ink([T(q) for q in ("-196,-86 -176,-60 -188,-40","-176,-30 -168,-4 -180,14","-178,24 -166,40")],4,(.2,.5))
    # dentoni di sopra
    for x in (-300,-268,-238): p.shape(T([(x-16,46,1),(x+15,46,1),(x+12,82),(x-12,84)]),inks={'W':1,'Y':.12},lines=False,outline=4.6,halo=0)
    p.ink([T("-326,50 -280,62 -226,56 -190,50")],6,(.1,.2))
    p.shape(T("-322,-26 -306,-40 -284,-34 -270,-16 -284,-12 -300,-22 -312,-10"),inks={'N':1,'R':.4},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=4,halo=0); p.ink([T("-332,-36 -302,-56 -266,-44 -252,-20"),T("-318,20 -290,30 -262,24")],5,(.2,.4))
    # occhio beato che guarda in su
    p.shape(T(ell(-40,-62,62,54,-14)),n=(.3,1,.4),outline=0,halo=0,**MUS); p.shape(T(ell(-42,-62,46,42,-14)),inks={'W':1},flat=0,lines=False,outline=5.6,halo=0)
    p.fillK(T(ell(-66,-64,16,17))); p.white(T(ell(-72,-58,5,5.4))); p.shape(T("-90,-76! -84,-112 -40,-122 4,-104 14,-64! -10,-88 -44,-98 -72,-92"),n=(.2,1,.4),**dict(ASI,outline=5,halo=0)); p.ink([T(q) for q in ("-84,-96 -104,-116","-62,-108 -76,-132","-34,-114 -42,-140")],5,(.02,.5))
    # cavezza rossa col fiocco
    p.shape(tube(T("-150,-92 -134,-20 -146,52"),[22,24,22],(0,0)),n=(.3,1,.4),outline=5,halo=2,**RED); p.shape(tube(T("-140,8 -40,30 60,10 172,-72"),[22,24,24,22],(0,0)),n=(.3,1,.4),outline=5,halo=2,**RED)
    p.outline(H,6.5)
    for x,y in ((-138,6),): p.shape(T(ell(x,y,20,20)),n=(.3,1,.5),outline=5,halo=2,**BRA); p.white(T(ell(x-8,y+2,5,5)))
    for q in ("120,-150 60,-190 -10,-190 -60,-150","130,-140 60,-170 0,-160 -36,-116","140,-130 80,-146 30,-130 6,-90","150,-116 110,-120 70,-100 56,-70"): p.shape(tube(T(q),[40,44,34,6],(1,.3)),inks={'N':.9,'B':.5},n=(.6,1,.4),gap=6,t0=.2,cross=.5,outline=4.6,halo=1)
def splash(p):
    # la lingua a canaletto, e gli schizzi
    U=lambda q:tf(q,14,4)
    p.shape(U("756,1060! 712,1014 672,986 626,976 598,994 606,1022 640,1034 690,1056 744,1076!"),inks={'R':(.62,.25),'P':.45},n=(.4,1,.4),gap=6.5,t0=.36,cross=None,outline=5.5,halo=3); p.ink([U("726,1062 684,1022 640,1002")],4,(.2,.4))
    p.shape(U("606,1014! 612,988 588,974 600,960 620,970 626,946 640,962 648,942 658,964 674,950 676,972 692,974 684,994! 658,1006 630,1016"),n=(.3,1,.4),outline=5,halo=3,**WAT)
    for x,y,k,a in ((568,960,1.1,-60),(592,914,.9,-35),(560,1022,.9,-95),(566,1092,1,0),(604,1140,.8,0),(590,1190,.9,0)): p.shape(tf("0,-24! 9,2 8,14 0,19 -8,14 -9,2",x,y,k*1.25,a),outline=4.4,halo=3,**WAT)

"""I Gatti Attriccati: due gatti, uno nero e uno rosso, una zuffa sola sui tetti."""
from stampa import *
from arnesi import *
def furry(path,L=24,h=14,lean=.7,seed=0,where=None):
    """contorno di pelo: ciuffi inclinati nel verso del tracciato. where=[(u0,u1),..] tratti pelosi (0..1)"""
    r=rng(seed); C=closed(path,2) if not isinstance(path,np.ndarray) else path
    D=np.vstack([C,C[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(D,axis=0).T))]; T=l[-1]
    ar=np.sum(D[:-1,0]*D[1:,1]-D[1:,0]*D[:-1,1]); sg=1 if ar>0 else -1
    at=lambda s:np.array([np.interp(s%T,l,D[:,0]),np.interp(s%T,l,D[:,1])])
    out=[]; s=0
    while s<T-L*.4:
        u=s/T; on=where is None or any(a<=u<b for a,b in where); st=L*r.uniform(.7,1.35) if on else 9
        a=at(s); b=at(s+st); t=(b-a)/(np.hypot(*(b-a))+1e-6); nn=np.array((t[1],-t[0]))*sg
        if on:
            H=h*r.uniform(.6,1.3); tip=a+t*st*(.55+lean*.7)+nn*H
            out+= [(a[0],a[1],1),tuple(a+t*st*.35+nn*H*.62),(tip[0],tip[1],1),tuple(a+t*st*.92+nn*H*.22)]
        else: out.append(tuple(a))
        s+=st
    return closed(out,3)
def cstroke(p,q,w,taper,ink,k=1,clip=None):
    """riga di colore graffiata nel nero"""
    m,bb=p.ink([q],w,taper,clip,K=0); a,b,c,d=bb
    for i in INKS: p.C[i][b:d,a:c]=p.C[i][b:d,a:c]*(1-m*k)+ink.get(i,0)*m*k
def ticks(p,P,n,seed,flow,avoid=None,L=20,w=3):
    '''peli corti sparsi dentro la sagoma, nel verso flow(x,y)'''
    r=rng(seed); P=P[0] if isinstance(P,list) else P; m=p.lowmask([P]); m=gblur(m,14/LR)
    if avoid is not None: m=m*(1-gblur(p.lowmask([avoid]),4)*1.5)
    x0,y0=P.min(0); x1,y1=P.max(0); h=[]
    while len(h)<n:
        x,y=r.uniform(x0,x1),r.uniform(y0,y1); i,j=int(np.clip(y/LR,0,p.lh-1)),int(np.clip(x/LR,0,p.lw-1))
        if m[i,j]<.92: n-=.05; continue
        dx,dy=flow(x,y); d=math.hypot(dx,dy)+1e-6; dx,dy=dx/d*L*r.uniform(.7,1.4),dy/d*L*r.uniform(.7,1.4)
        for k in range(r.integers(2,4)): u=k*8; h.append([(x-dy/L*u,y+dx/L*u),(x+dx*.5-dy/L*u*1.05,y+dy*.5+dx/L*u*1.05+2),(x+dx-dy/L*u*.8,y+dy+dx/L*u*.8)])
    if h: p.ink(h,w,(.15,.6))
def stripes(p,qs,w=26,blur=4): 
    f=0
    for q in qs: f=np.maximum(f,p.blob([q],blur,w))
    return np.clip(f*1.3,0,1)

RED=dict(inks={'Y':(.80,.15),'R':(.34,.36)},gap=8,t0=.36,t1=1.15,duty=.62,cross=.8)
BLK=dict(inks={'B':(.74,.25),'N':(.62,.4),'R':.10},gap=7.5,t0=.10,t1=.88,duty=.78,cross=.42)
PAWR=dict(inks={'W':(1,-.4),'Y':(.02,.25),'N':(0,.35)},gap=7.5,t0=.46,t1=1.2,duty=.6,cross=.95)
LUCE={'B':.42,'N':.12,'W':.2}   # pelo del nero schiarito dalla luna
C0=(540,668)
def ringpt(a,r): return (C0[0]+r*math.cos(math.radians(a)),C0[1]+r*math.sin(math.radians(a)))
def tube(pts,ws,n=60):
    """sagoma lungo una linea di mezzo con larghezze variabili: prima il lato sinistro, poi il destro al ritorno"""
    q=resamp(pts,n); t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]; nn=np.c_[t[:,1],-t[:,0]]
    w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)[:,None]/2
    return np.vstack([q-nn*w,(q+nn*w)[::-1]]),q
def rim(p,P,off=9,w=4.6,th=.45):
    """filo di luce dentro il bordo in alto: stacca nero da nero"""
    Q=resamp(np.vstack([P,P[:1]]),max(40,int(len(P)/5))); Q=np.c_[np.convolve(np.r_[Q[-4:-1,0],Q[:,0],Q[1:4,0]],np.ones(7)/7,'valid'),np.convolve(np.r_[Q[-4:-1,1],Q[:,1],Q[1:4,1]],np.ones(7)/7,'valid')]
    t=np.gradient(Q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; ar=np.sum(Q[:-1,0]*Q[1:,1]-Q[1:,0]*Q[:-1,1]); sg=1 if ar>0 else -1
    nn=np.c_[t[:,1],-t[:,0]]*sg; on=(nn@np.array((-.45,-.89)))>th; k=0
    while k<len(Q):
        if not on[k]: k+=1; continue
        e=k
        while e<len(Q) and on[e]: e+=1
        if e-k>5: cstroke(p,resamp(Q[k:e]-nn[k:e]*off,(e-k)*3),w,(.25,.35),LUCE)
        k=e
def jag(P,w):
    """bordo a dentini dove il pelo della zampa finisce e comincia la manina"""
    n=len(P)//2; a,b=P[n-1],P[n]; d=(b-a); o=np.array((d[1],-d[0]))/np.hypot(*d); o=o if np.dot(o,P[n-1]-P[n-6])>0 else -o
    z=np.array([a+d*u+o*(15 if i%2 else -5) for i,u in enumerate(np.linspace(0,1,8)[1:-1],1)]); return np.vstack([P[:n],z,P[n:]])
def fur(p,path,kind,seed,where,L=26,h=16,lean=.7,st=(),n=(.3,1,.45),w=24,hair=None,outline=6,halo=4,tone=()):
    P=furry(path,L,h,lean,seed,where)
    if kind=='r':
        s=stripes(p,list(st),w) if st else np.zeros((p.lh,p.lw),np.float32)
        p.shape(P,n=n,outline=outline,halo=halo,tone=[(s,.22)]+list(tone),tint={'R':s*.35,'N':s*.4},**RED)
    else: p.shape(P,n=n,outline=outline,halo=halo,tone=list(tone),**BLK); rim(p,P)
    return P
def locks(p,qs,kind,w=3.4):
    for q in qs:
        if kind=='r': p.ink([q],w,(.15,.6))
        else: cstroke(p,q,w,(.15,.6),LUCE)
def paw(p,x,y,rot,s,kind,flip=False,spread=1):
    """zampa con le dita aperte e le unghie fuori"""
    T=lambda q:tf(q,x,y,s,rot,flip); sty=PAWR if kind=='r' else BLK; ln=(lambda q,w,t:p.ink([q],w,t)) if kind=='r' else (lambda q,w,t:cstroke(p,q,w*.9,t,LUCE))
    for q in ("40,-58 62,-78 92,-84!  78,-66 66,-46","72,-24 100,-36 128,-30! 106,-18 84,-8","70,16 100,22 124,40! 98,36 76,32","40,48 62,66 76,92! 52,78 34,62"):
        p.shape(closed(T(q)),inks={'W':1,'Y':.1},flat=.1,lines=False,outline=3.6,halo=2)
    p.shape(closed(T("-78,-32 -40,-42 0,-54 24,-74 52,-74 66,-56 58,-34! 82,-36 98,-18 90,2 70,6! 90,14 92,34 74,46 56,38! 62,60 46,76 24,66 6,48 -40,40 -78,36"),3),n=(1,.3,.4),outline=5.5,halo=4,**sty)
    ln(T("56,-36 36,-32 20,-22"),4,(.05,.7)); ln(T("68,6 44,4 26,8"),4,(.05,.7)); ln(T("54,38 36,30 22,28"),4,(.05,.7))
def draw(S):
    p=Press(1080,1440,S,seed=30)
    night(p); roofs(p); fight(p); return p
def night(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); mx,my,R=560,560,486; r=np.hypot(xx-mx,yy-my)
    gl=np.exp(-np.clip(r-R,0,None)/130)
    p.shape(full,inks={'B':.98-.34*gl,'N':.45-.35*gl,'Y':.25*gl},flat=0,tone=[(.92-.48*gl,1)],gap=9,cross=None,outline=0,halo=0,t0=.10,duty=.7,phi=lambda X,Y,Z:np.hypot(X-mx,Y-my)/9.5)
    rr=rng(5)
    for x,y,s in ((70,330,15),(1010,90,17),(1042,452,10),(330,40,11),(800,36,9),(36,560,9),(46,820,12),(1040,760,10),(250,96,8),(930,40,7)):
        q=[]; 
        for i in range(10): a=i*math.pi/5-math.pi/2+.2; k=s*(1.25 if i%2==0 else .5); q.append((x+k*math.cos(a),y+k*math.sin(a),1))
        p.shape(q,inks={'Y':.45,'W':.7},lines=False,outline=2.5,halo=3)
    M=np.array([(mx+R*math.cos(t),my+R*math.sin(t)) for t in np.linspace(0,2*np.pi,160)[:-1]])
    B=p.blob; cr=0
    for q in ("220,330 330,250 400,330 300,430","760,180 880,250 930,400 840,330","150,620 210,560 230,700 180,760","880,640 960,560 970,700 920,780","480,130 600,120 620,190 520,200"): cr=cr+B(q,16)
    p.shape(M,inks={'Y':.30+.34*np.clip(cr,0,1),'W':.55,'O':.10*np.clip(cr,0,1)},flat=.05,tone=[(np.clip(cr,0,1),.28),(np.clip((r-R+120)/120,0,1),.22)],n=(.3,1,0),gap=10,t0=.18,duty=.45,cross=None,outline=5,halo=5)
def coppo(p,i,y0,y1,ink):
    """un coppo: mezzo cilindro che scende verso chi guarda, col bordo ad arco e l'ombra sotto"""
    pit=lambda y:66+(y-1150)*.085; X=lambda y:540+(i+.5)*pit(y); w0,w1=pit(y0)*.40,pit(y1)*.50; x0,x1=X(y0),X(y1)
    if max(x0+w0,x1+w1)<20 or min(x0-w0,x1-w1)>1060: return
    arc=[(x1+w1*math.cos(t),y1-w1*.5*math.sin(t)) for t in np.linspace(0,np.pi,14)]
    if y1-w1<1430: p.fillK(np.array(arc+[(x,y+4+10*math.sin(t)) for (x,y),t in zip(arc[::-1],np.linspace(0,np.pi,14))]))
    q=[(x0-w0,y0,1),(x0+w0,y0,1),(arc[0][0],arc[0][1],1)]+arc[1:-1]+[(arc[-1][0],arc[-1][1],1)]
    p.shape(closed(q,3),inks=ink,n=(.05,1,-.35),gap=8,t0=.24,t1=1.05,outline=4,halo=0,cross=.72)
def roofs(p):
    # tetti lontani
    dk=dict(gap=7,cross=.7,outline=4,halo=3)
    p.shape("-30,1010! 60,1010! 60,1300! -30,1300!",inks={'B':.6,'N':.5},flat=.6,n=(0,1,0),**dk)
    p.shape("-40,1016! -40,930! 20,930! 92,1016!",inks={'R':.7,'B':.4,'N':.3},flat=.5,n=(.6,1,0),**dk)
    p.shape("985,1000! 1110,1000! 1110,1300! 985,1300!",inks={'B':.6,'N':.5},flat=.55,n=(0,1,0),**dk)
    p.shape("960,1006! 1030,900! 1110,900! 1110,1006!",inks={'R':.7,'B':.4,'N':.3},flat=.5,n=(-.6,1,0),**dk)
    for q in ("8,1050! 38,1050! 38,1096! 8,1096!","1020,1036! 1052,1036! 1052,1086! 1020,1086!"): p.shape(q,inks={'Y':.9,'R':.12},lines=False,outline=4,halo=2)
    ink={'R':(.72,.15),'Y':(.38,.0),'N':(.25,.4),'B':(.10,.35)}
    p.shape("-30,1130! 1110,1130! 1110,1470! -30,1470!",inks={'N':1,'B':.7,'R':.4},flat=1,gap=6,cross=.4,outline=0,halo=0)
    for y0,y1 in ((1356,1500),(1240,1392),(1130,1268)):
        for i in range(-10,10): coppo(p,i,y0,y1,ink)
    # colmo del tetto
    for i in range(9):
        x=-60+i*140; p.shape(closed([(x,1100,1),(x+30,1086),(x+150,1090,1),(x+158,1122),(x+150,1158,1),(x+20,1160),(x,1160,1),(x-8,1130)],3),n=(1,.15,.4),gap=7,t0=.2,t1=1.0,outline=4.5,halo=3,cross=.7,inks=ink)
def fight(p):
    B=p.blob
    p.shape("180,1118 400,1088 700,1088 920,1114 880,1150 560,1164 240,1150",inks={'R':.6,'N':.7,'B':.6},flat=.9,gap=7,n=(.05,1,0),cross=.4,n2=(1,.25,0),outline=0,halo=0,t0=.05)
    # giravolta: segni di moto attorno alla palla
    p.ink([[ringpt(a,r) for a in np.linspace(a0,a1,30)] for r,a0,a1 in ((444,-98,-52),(466,-88,-58),(446,-40,-22))],6,(.4,.4))
    for a in ((250,1096,64,44,7,3),(872,1092,70,46,7,5),(180,1122,38,26,6,8)): puff(p,*a)
    # code gonfie
    big=dict(L=30,h=24,lean=.95)
    P,q=tube([(310,560),(190,520),(96,450),(74,356),(140,292),(236,290)],[70,96,116,116,96,56,16]); fur(p,P,'b',1,[(0,1)],n=(1,.5,.4),**big)
    P2,q=tube([(770,800),(880,850),(968,930),(992,1030),(930,1100),(840,1104)],[70,94,112,112,96,56,16]); fur(p,P2,'r',2,[(0,1)],n=(1,.5,.4),st=["840,760 840,830 800,890","920,810 900,880 840,930","1000,890 950,950 890,970","1050,1010 980,1020 910,1010","1020,1110 960,1060 910,1030"],**big)
    arc=lambda a0,a1,r,n=14:[ringpt(a,r) for a in np.linspace(a0,a1,n)]
    Pb,_=tube(arc(14,-172,282),[150,190,214,220,222,226,214,170])
    Pr,_=tube(arc(194,8,282),[150,190,214,220,222,226,214,170])
    st=[[ringpt(a,408),ringpt(a-5,330),ringpt(a-2,262)] for a in (168,152,136,120,104,88,72,56,40,26)]
    fur(p,Pb,'b',3,[(.02,.46)],L=30,h=28,lean=.9,n=(.9,.6,.5))
    fur(p,Pr,'r',4,[(.02,.46)],L=30,h=24,lean=.9,n=(.9,.6,.5),st=[[(x,y) for x,y in s] for s in st],w=26)
    locks(p,[[ringpt(a,352),ringpt(a-6,348),ringpt(a-11,338)] for a in range(-30,-160,-15)]+[[ringpt(a,308),ringpt(a-6,306),ringpt(a-11,296)] for a in range(-38,-160,-17)],'b',4.5)
    locks(p,[[ringpt(a,350),ringpt(a-6,346),ringpt(a-11,336)] for a in range(160,30,-16)],'r')
    # zampe di dietro avvinghiate al corpo dell'altro
    P,_=tube([(250,600),(176,690),(158,800),(196,900),(268,962)],[150,150,132,112,96]); P=jag(P,96)
    paw(p,330,994,20,1.0,'b'); fur(p,P,'b',5,[(.04,.42)],n=(.6,1,.5),L=24,h=15)
    locks(p,["150,740 142,770 144,800","176,800 180,830 190,856","206,890 222,912 242,926"],'b',4.5)
    P,_=tube([(716,800),(800,790),(896,706),(934,580),(904,462),(836,398)],[30,130,156,132,112,96]); P=jag(P,96)
    paw(p,770,370,201,1.0,'r'); fur(p,P,'r',6,[(.04,.42)],n=(.6,1,.5),L=24,h=15,st=["1010,640 930,630 850,600","1010,540 930,550 850,540","980,440 910,480 850,500","900,370 870,430 840,470"])
    chead(p,356,752,1.0,-10,False,'r')
    # il nero tira l'orecchio al rosso
    paw(p,268,612,172,.95,'b')
    fur(p,"590,520 500,512 420,526 324,550! 338,570! 318,588! 336,606! 320,628! 338,650! 420,636 520,620 610,610",'b',7,[(.03,.3)],n=(1,.2,.4),L=22,h=12)
    locks(p,["540,552 500,554 460,562","500,590 450,594 410,604"],'b',4.5)
    chead(p,712,580,1.0,-6,True,'b')
    # il rosso gli molla un cazzotto sotto il mento
    paw(p,734,742,-38,.98,'r')
    fur(p,"470,880 500,940 580,950 650,900 722,822! 700,818! 706,796! 684,794! 688,772! 664,770! 666,746! 600,780 520,820",'r',8,[(.72,.98)],n=(1,-.8,.4),L=22,h=12,st=["600,750 640,800 700,850","550,780 590,840 640,900","490,820 530,880 570,950"])
    for a in ((330,190,1.0,-50,'r'),(640,130,.9,170,'b'),(978,300,1.0,20,'r'),(108,1010,1.0,150,'r'),(860,190,.9,-60,'b')): tuft(p,*a)
def tuft(p,x,y,s,rot,kind):
    """un ciuffo strappato: quattro ricci a virgola"""
    T=lambda q:tf(q,x,y,s,rot); ik={'Y':.88,'R':.42} if kind=='r' else {'B':.85,'N':.85}
    for q,w in (("-30,8 -34,-22 -18,-46 8,-58",17),("-30,20 -4,24 24,40 38,64",17),("-32,10 -12,-22 26,-40 62,-36",22),("-32,16 0,-4 36,-6 74,14",24)):
        P,_=tube([tuple(v) for v in opened(q)],[4,w*.8,w,w*.8,w*.45,1],24); p.shape(np.asarray(T(P)),inks=ik,lines=False,outline=3,halo=2.5)
def chead(p,x,y,s,rot,flip,kind):
    T=lambda q:tf(q,x,y,s,rot,flip); B=p.blob; C=lambda q:closed(T(q),3); r_=kind=='r'; sty=RED if r_ else BLK
    ln=(lambda q,w,t:p.ink([T(a) for a in q],w,t)) if r_ else (lambda q,w,t:[cstroke(p,T(a),w,t,LUCE) for a in q])
    # orecchie schiacciate indietro
    for q,i in (("-126,-50! -170,-92 -226,-112! -176,-138 -110,-136 -50,-110!","-128,-74! -160,-98 -196,-110! -150,-124 -104,-120 -80,-104!"),("60,-112! 110,-140 170,-146 214,-122! 180,-96 140,-50!","92,-108! 124,-126 160,-130 188,-120! 160,-100 134,-74!")):
        p.shape(C(q),n=(.3,1,.4),outline=6,halo=4,**sty); p.shape(C(i),inks={'P':(.75,.2),'R':(.25,.3)},n=(1,.3,.3),gap=6,t0=.3,outline=2.5,halo=0,cross=None)
    H=furry(T("0,-126 -70,-122 -122,-84 -152,-14 -150,60 -116,118 -56,152 26,160 96,140 142,88 156,14 140,-62 92,-110"),28,20,.8,9 if r_ else 12,[(.18,.80)])
    stf=stripes(p,[T(q) for q in ("0,-136 2,-100 6,-78","-40,-134 -30,-104 -18,-82","40,-132 34,-104 28,-82","-176,-10 -140,-6 -112,2","-176,40 -140,34 -112,30","176,0 146,0 126,4","174,46 146,38 124,34")],20) if r_ else None
    p.shape(H,n=(.12,1,.45),outline=6.5,halo=6,tone=[(stf,.24)] if r_ else [],tint={'R':stf*.35,'N':stf*.4} if r_ else None,**sty)
    # occhi
    for cx,cy,rx,ry,sg in ((-58,-26,44,40,1),(70,-28,42,40,-1)):
        E=np.array([(cx+rx*math.cos(t),cy+ry*math.sin(t)) for t in np.linspace(0,2*np.pi,50)[:-1]])
        p.shape(tf(E,x,y,s,rot,flip),inks={'Y':.35 if r_ else .75,'G':.0 if r_ else .30,'W':1 if r_ else .2},flat=.1,lines=False,outline=5,halo=3)
        px=cx+17; p.fillK(C(f"{px},{cy-22} {px+12},{cy+4} {px},{cy+30} {px-12},{cy+4}"))
        p.white(C(f"{px-6},{cy-4} {px-1},{cy-9} {px+3},{cy-4} {px-2},{cy+2}"))
        lid=C(f"{cx-sg*(rx+10)},{cy-34}! {cx},{cy-60} {cx+sg*(rx+8)},{cy-34} {cx+sg*(rx+8)},{cy+6}! {cx},{cy-12} {cx-sg*(rx+8)},{cy-22}!")
        p.shape(lid,n=(.1,1,.3),outline=0,halo=0,**sty)
        p.ink([T(f"{cx-sg*(rx+10)},{cy-26} {cx},{cy-13} {cx+sg*(rx+8)},{cy+8}")],11,(.12,.15))
        if not r_: cstroke(p,T(f"{cx-sg*(rx+6)},{cy-36} {cx},{cy-24} {cx+sg*(rx+2)},{cy-6}"),4,(.2,.3),LUCE)
    ln(["-8,-62 -2,-46 0,-30","18,-64 14,-48 12,-30","5,-76 5,-60"],4,(.2,.5))
    # bocca spalancata
    if r_: p.shape(C("6,2 -34,14 -88,34 -108,72 -92,112 -60,124 14,110 80,120 112,104 120,66 100,32 46,12"),outline=0,halo=0,n=(.1,1,.3),**PAWR)
    p.shape(C("-78,66! -56,46 -20,46 8,60! 36,44 70,42 94,60! 98,100 66,134 12,142 -44,132 -76,104"),inks={'R':(.92,.1),'N':.35},n=(.1,1,.5),gap=6,t0=.0,t1=.8,duty=.8,outline=6.5,halo=3 if r_ else 2,cross=None)
    p.fillK(C("-60,64 -30,54 8,66 44,52 78,62 74,92 8,100 -56,92"))
    p.shape(C("-40,120 -16,98 8,104 34,96 62,114 40,132 10,136 -20,133"),inks={'R':.72,'P':.75},n=(.1,1,.3),gap=6,t0=.5,outline=3,halo=0,cross=None)
    p.ink([T("10,106 11,118 10,132")],3,(.2,.2))
    for q in ("-58,49! -34,47! -44,96!","46,46! 72,45! 62,95!","-52,128! -38,134! -46,104!","54,138! 68,130! 62,102!"): p.shape(C(q),inks={'W':1},flat=0,lines=False,outline=3.2,halo=0)
    for x0 in (-24,-10,24,36): p.shape(C(f"{x0-5},{52+(-x0*.05 if x0<8 else 0)}! {x0+6},{53}! {x0},{66}!"),inks={'W':1},flat=0,lines=False,outline=2,halo=0)
    p.shape(C("-18,8! 6,0 30,6! 22,26 8,34! -8,28"),inks={'R':(.6,.3),'P':.6},n=(.1,1,.4),gap=6,t0=.4,outline=5,halo=2,cross=None)
    p.ink([T("7,34 8,46 8,58")],6,(0,0))
    ln(["-34,10 -52,14 -72,26","-32,22 -52,28 -68,38","46,8 66,12 86,24","44,20 64,26 80,36"],4,(.2,.6))
    for q in ("-88,40 -160,4 -240,-4","-92,54 -176,44 -254,60","-88,68 -160,86 -226,128","104,40 170,8 236,6","106,54 180,48 246,66","102,68 164,86 216,122"):
        q=opened(T(q)); p.ink([q],7.5,(.02,.6)); cstroke(p,q,3.8,(.02,.6),{'W':1})

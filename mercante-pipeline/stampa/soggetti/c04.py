"""Le Pulezze: il trofeo e chi se lo mangia."""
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
    """solo colore, sotto le righe incise: strisce che seguono la stoffa"""
    it=[(q if isinstance(q,np.ndarray) else opened(q),) for q in paths]; it=[(q,np.full(len(q),float(w))) for q, in it]
    m,bb=p._ribbon(it,clip,target=1); a,b,c,d=bb; m=m*k
    for q in INKS: p.C[q][b:d,a:c]=p.C[q][b:d,a:c]*(1-m)+cols.get(q,0)*m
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
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma (nuvole, polvere)"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def lens(q,w):
    """segno affusolato pieno (lustri, semi)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def gloss(p,qs,w=9):
    for q in qs: p.white(lens(q,w))
def cstroke(p,q,w,taper,ink,k=1,clip=None):
    """riga di colore graffiata nel nero"""
    m,bb=p.ink([q],w,taper,clip,K=0); a,b,c,d=bb
    for i in INKS: p.C[i][b:d,a:c]=p.C[i][b:d,a:c]*(1-m*k)+ink.get(i,0)*m*k
SK=dict(inks={'P':(.60,.35),'R':(.05,.26)},gap=7,t0=.40,t1=1.15,duty=.6,cross=.85)
LE=lambda k:dict(inks={'G':(.60+.20*k,.28),'Y':(.62-.25*k,-.12),'B':(.04+.24*k,.30)},gap=7,t0=.40-.10*k,t1=1.08,duty=.66,cross=.78)
ST=dict(inks={'G':(.26,.34),'Y':(.62,.05),'W':.25},gap=6.5,t0=.42,t1=1.05,duty=.62,cross=None)
GR=dict(inks={'N':(.42,.38),'B':(.30,.30),'W':(.25,-.2)},gap=7.5,t0=.32,t1=1.08,duty=.66,cross=.74)
WH=dict(inks={'W':(1,-.35),'N':(0,.36),'Y':(.03,.10)},gap=7.5,t0=.46,t1=1.2,duty=.6,cross=.95)
STR=dict(inks={'Y':(.72,.16),'N':(.08,.36),'W':.25},gap=7,t0=.40,t1=1.1,duty=.6,cross=.85)
RED=dict(inks={'R':(.92,.12),'Y':.35},gap=7,t0=.34,t1=1.05,duty=.62,cross=.7)
TX,TY=486,770
def draw(S):
    p=Press(1080,1440,S,seed=4)
    sagra(p); neck(p); back(p); body(p); stalks(p); front(p); jaw(p); bite(p); dhead(p); tie(p); mhead(p); arm(p); fist(p); crumbs(p)
    return p
def sagra(p):
    """la piazza il giorno della sagra: cielo chiaro, bandierine, case"""
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(1-yy/900,0,1)
    p.shape(full,inks={'W':.45,'Y':.16+.20*(1-g),'R':.03+.13*(1-g),'B':.20*g**1.3},flat=0,tone=[(.10+.30*g,1)],gap=10,cross=None,outline=0,halo=0,t0=.12,duty=.52,n=(0,1,0),wob=.6)
    for pts,sd in (("-30,40 260,176 560,196 840,140 1110,10",0),("-30,300 200,400 520,430 860,380 1110,230",1)): pass
    def bunting(c,n,ph):
        q=resamp(c,200); p.ink([q],4.4,(0,0)); cols=({'R':.92,'Y':.35},{'B':.80,'G':.15},{'Y':.95,'R':.12},{'W':1})
        for i in range(n):
            a=q[int((i+.12)/n*199)]; b=q[int((i+.88)/n*199)]; m=(a+b)/2; L=np.hypot(*(b-a)); s=math.sin(i*2.1+ph)*9
            p.shape([(*a,1),(m[0],m[1]+3),(*b,1),(m[0]+L*.26+s*.6,m[1]+L*.56),(m[0]+s,m[1]+L*1.16,1),(m[0]-L*.26+s*.6,m[1]+L*.56)],inks=cols[(i+int(ph))%4],n=(1,.12,.2),gap=7,t0=.34,cross=None,flat=.30,tone=[(.35*np.sin(xx/19+i),1)],outline=4.4,halo=3)
    bunting("-40,30 240,120 540,140 840,110 1120,20",12,0); bunting("-60,250 160,330 420,360 700,340 1120,190",13,2)
    # case
    def casa(x,y,w,h,ink,sh,roof=True):
        p.shape(f"{x},{y}! {x+w},{y}! {x+w},1460! {x},1460!",inks=ink,flat=sh,gap=8,n=(0,1,0),cross=None,outline=5,halo=3,t0=.2)
        if roof:
            p.shape(f"{x-18},{y+4}! {x+10},{y-34}! {x+w-10},{y-34}! {x+w+18},{y+4}!",inks={'R':.72,'Y':.6,'N':.1},flat=.4,gap=7,n=(1,0,0),cross=None,outline=5,halo=3)
            for i in range(int((w+20)/26)): p.shape(ell(x-6+i*26,y+4,13,9),inks={'R':.72,'Y':.6,'N':.1},lines=False,outline=3.6,halo=1)
    def fin(x,y,w=54,h=86):
        p.shape(f"{x},{y}! {x+w},{y}! {x+w},{y+h}! {x},{y+h}!",inks={'B':.8,'N':.8},flat=1,gap=5,t0=.1,n=(0,1,0),outline=4.5,halo=2,cross=None)
        for s in (-1,1):
            X=x-30 if s<0 else x+w; p.shape(f"{X},{y-3}! {X+30},{y-3}! {X+30},{y+h+3}! {X},{y+h+3}!",inks={'G':.75,'Y':.25,'B':.1},flat=.5,gap=9,n=(0,1,0),cross=None,outline=4,halo=1)
    casa(-40,700,190,0,{'Y':.55,'R':.16,'W':.2},.28); casa(880,640,240,0,{'Y':.46,'R':.24,'W':.2},.30); casa(150,820,300,0,{'Y':.06,'W':.5,'B':.20,'R':.03},.24); casa(560,800,330,0,{'Y':.56,'R':.12,'W':.2},.34)
    fin(26,760,54,78); fin(24,1200); fin(620,1080,54,86); fin(1010,760)
def leaf(p,c,W,sh,seed,front=False):
    """foglia di pulezza: picciolo, due lobetti, poi la gran foglia frastagliata"""
    r=rng(seed); q=resamp(c,160); t=np.gradient(q,axis=0); t/=np.hypot(*t.T)[:,None]; m=np.c_[-t[:,1],t[:,0]]; L=np.hypot(*np.diff(q,axis=0).T).sum()
    at=lambda u,v,b=0:q[int(np.clip(u,0,1)*159)]+m[int(np.clip(u,0,1)*159)]*v+t[int(np.clip(u,0,1)*159)]*b
    prof=lambda u:W*(math.sin(math.pi*min(1,max(0,(u-.36)/.64))**.80)**.72)
    def side(s):
        o=[(*at(0,s*13),0),(*at(.18,s*9),1),(*at(.17,s*W*.34,-8),1),(*at(.25,s*W*.27),0),(*at(.285,s*10),1),(*at(.275,s*W*.50,-10),1),(*at(.36,s*W*.40),0),(*at(.40,s*W*.20),1)]
        n=9
        for i in range(n):
            u=.42+.56*(i+.35)/n; w=prof(u)*r.uniform(.90,1.10); d=.56/n
            o+=[(*at(u,s*w*1.04,-6),1),(*at(u+d*.40,s*w*1.03),0),(*at(u+d*.72,s*prof(u+d*.7)*.80),1)]
        return o
    A,C=side(1),side(-1); tip=[(*q[-1],1)]; O=closed(A+tip+C[::-1],3); st=LE(sh)
    p.shape(O,n=(.5,1,.22),outline=6,halo=5,**st)
    dk=C if (m.mean(0)@np.array((.5,.85)))<0 else A
    H=closed(dk+tip+[(*v,0) for v in q[::-14]],3); p.shape(H,n=(.5,1,.08),flat=.66+.12*sh,outline=0,halo=0,**st); p.outline(O,6)
    vs=[]
    for i in range(6):
        u=.42+.48*(i+.2)/6
        for s in (1,-1): vs.append(np.array(cr_open([at(u-.02,0),at(u+.035,s*prof(u)*.42),at(u+.05,s*prof(u+.05)*.82)],4)))
    for v in vs: p.strand([v],3.4,1.6,(0,.7),inks={'Y':.5,'W':.4,'G':.15})
    p.shape(np.vstack([q+m*np.linspace(12,2,160)[:,None],(q-m*np.linspace(12,2,160)[:,None])[::-1]]),n=(m[80,0],m[80,1],.4),outline=4,halo=1,**ST)
def cima(p,x,y,s,seed,fl=((-70,-40),(30,-74),(74,0)),sh=0):
    """la cima: boccioli stretti stretti e qualche fiorellino giallo a croce"""
    r=rng(seed)
    for a in (-52,-20,16,48): p.shape(tube([(x+a*s*1.1,y+10*s),(x+a*.6*s,y+66*s),(x,y+116*s)],[22*s,18*s,18*s]),n=(1,.2,.4),outline=4.5,halo=3,**ST)
    for j,(n,w,h) in enumerate(((3,24,-66),(5,24,-54),(6,25,-38),(7,24,-20),(8,22,-1),(7,23,18),(6,23,34))):
        for i in range(n):
            u=i-(n-1)/2; a=x+(u*w+r.uniform(-4,4))*s; b=y+(h+u*u*2.1*(1 if j<4 else -.6)+r.uniform(-3,3))*s; q=np.clip(.25+.10*u+.06*j+sh,0,1)
            p.shape(ell(a,b,15*s,17*s,r.uniform(-20,20)),inks={'G':(.34+.30*q,.32),'Y':(.66-.2*q,-.1),'B':.12*q,'W':.35*(1-q)},n=(.2,1,.4),gap=5.5,t0=.40-.12*q,cross=None,outline=(2.2 if p.simple else 3.6),halo=1)
            if j>1 and not p.simple: p.ink([[(a-5*s,b-9*s),(a+1*s,b-1*s)]],2.2,(.2,.5))
    for i,(u,v) in enumerate(fl):
        fx,fy=x+u*s,y+v*s; f0=seed*.7+i*1.3
        for k in range(4): p.shape(closed(tf('0,-4 12,-15 27,-12 31,0 27,12 12,15 0,4',fx,fy,s*.98,math.degrees(f0+k*np.pi/2)),2),inks={'Y':.95,'W':.55},n=(1,1,.3),gap=6,t0=.5,cross=None,outline=(2.4 if p.simple else 4),halo=2)
        p.shape(ell(fx,fy,7*s,7*s),inks={'Y':.9,'R':.45},lines=False,outline=2.6,halo=0)
def ray(a,L,b=0,o=0): 
    """curva dal legaccio: angolo in gradi (0=in su), lunghezza, piega"""
    q=[(TX+o,TY)]; h=math.radians(a)*.45; 
    for i in range(12): h+=math.radians(a*.55+b)/12; q.append((q[-1][0]+math.sin(h)*L/12,q[-1][1]-math.cos(h)*L/12))
    return np.array(q)
def back(p):
    for i,(a,L,b,W,sh) in enumerate(((-96,470,-46,98,.95),(80,430,50,92,.95),(-60,600,-24,112,.8),(52,590,18,110,.85),(-22,680,-8,116,.7),(24,690,10,116,.8),(0,700,4,110,.9))): leaf(p,ray(a,L,b),W,sh,20+i)
def stalks(p): pass
def front(p):
    for x,y,a in ((330,330,-20),(640,320,22),(490,220,0)): p.shape(tube([(TX+a*.8,TY),(x+(TX-x)*.35,(y+TY)/2+30),(x,y+80)],[30,30,26]),n=(1,.2,.4),outline=5,halo=4,**ST)
    cima(p,306,352,1.16,1,((-66,-44),(-6,-78)),.05); cima(p,676,346,1.16,2,((60,-46),(-30,-70),(84,8)),.25); cima(p,488,226,1.42,3,((-74,-26),(-10,-80),(66,-44)),0)
    for i,(a,L,b,W,sh) in enumerate(((-82,430,-30,92,.45),(70,390,20,84,.6),(-44,440,-14,98,.25),(38,430,8,96,.45))): leaf(p,ray(a,L,b,a*.3),W,sh,40+i)
    p.shape(tube([(TX,TY),(TX-4,640),(488,560)],[30,30,26]),n=(1,.2,.4),outline=5,halo=4,**ST); cima(p,488,462,1.3,5,((-72,-30),(48,-62)),.05)
    leaf(p,ray(-14,330,-22,-16),74,.1,50); leaf(p,ray(16,310,24,16),70,.3,51)
def neck(p):
    B=p.blob
    # orecchie
    for c,w,i,wi in (("884,800 862,690 852,600 880,520",(54,92,84,40),"876,770 862,680 868,590",(26,46,30)),("972,800 1000,690 1012,590 990,500",(62,104,96,44),"980,770 1000,680 1006,580",(32,56,36))):
        p.shape(tube(c,w,(1,1.7)),n=(1,.3,.4),outline=6.5,halo=6,**GR); p.shape(tube(i,wi,(1,1.6)),inks={'P':(.55,.3),'R':(.12,.2)},n=(1,.3,.4),gap=6.5,t0=.34,outline=4,halo=0)
    p.shape("930,1000 1010,900 1110,860! 1110,1480! 760,1480! 790,1340 830,1200 860,1080",n=(.5,1,.2),outline=6.5,halo=5,tone=[(B("760,1300 860,1050 900,1100 840,1480 740,1480",26),.25)],**GR)
    p.ink(comb(["1000,1010 950,1160 930,1330","1070,980 1040,1160 1020,1360"],10,2,trim=.5),4,(.2,.6))
    # criniera
    M=closed("1000,860! 1040,820 1110,800! 1110,1010! 1080,980! 1084,950 1060,960! 1062,926 1034,934! 1036,900 1006,900!",3); p.shape(M,inks={'N':1,'B':.6},flat=.7,gap=6,n=(1,.5,0),outline=5.5,halo=4)
def body(p):
    """camicia e gilè del pulezzaio, che escono dal quadro"""
    p.shape("60,1500 70,1400 130,1330 220,1310 330,1326 410,1380 440,1500 440,1600 60,1600",n=(.1,1,.3),outline=6,halo=5,**WH)
    for q in ("110,1348! 190,1322! 214,1440 214,1600! 40,1600! 62,1440","390,1372! 296,1322! 262,1440 262,1600! 470,1600! 440,1440"): p.shape(q,inks={'B':(.80,.2),'R':(.10,.1)},n=(.2,1,.2),gap=7,t0=.26,t1=1.0,duty=.68,cross=.6,outline=5.5,halo=3)
    # collo secco col pomo
    p.shape(tube("214,1240 226,1310 240,1356",[86,82,96]),n=(.1,1,.4),outline=5.5,halo=4,tone=[(p.blob("150,1230 320,1230 320,1290 150,1290",12),.35)],**SK); p.shape("236,1300 262,1306 268,1326 246,1336",outline=0,halo=0,**SK); p.ink(["244,1294 268,1308 262,1330","206,1300 210,1330 222,1350"],4.4,(.1,.3))
    p.shape("150,1330! 178,1316 206,1350 238,1376! 214,1404 180,1390!",n=(1,.5,.3),**dict(WH,outline=5,halo=3)); p.shape("312,1330! 286,1320 268,1350 240,1376! 270,1402 300,1386!",n=(1,-.5,.3),**dict(WH,outline=5,halo=3))
def jaw(p):
    p.shape("980,1060 910,1080 840,1030 770,984 700,962 660,930 664,900 700,888 760,900 830,910 920,930",n=(.3,1,.35),outline=6.5,halo=5,**GR)
    p.shape("790,994 740,976 690,958 660,930 664,900 700,888 760,900 800,930",n=(.3,1,.35),outline=0,halo=0,**WH); p.ink(["820,1016 770,984 700,962 660,930 664,900 700,888"],6.5,(.05,.1))
    p.fillK(closed("672,820 760,830 850,890 860,930 790,930 700,904 668,890"))
    p.shape("700,900 740,878 800,888 840,914 800,930 740,916",inks={'R':.6,'P':.6},n=(.2,1,.4),gap=6,t0=.3,outline=4,halo=0,cross=None)
    # denti di sotto
    for i in range(4): x=674+i*25; y=898+i*5; p.shape(f"{x},{y}! {x+3},{y-34}! {x+23},{y-31}! {x+24},{y+5}!",inks={'W':.95,'Y':.22},flat=.05,lines=False,outline=4.4,halo=0)
def bite(p):
    leaf(p,np.array(cr_open([(TX,TY),(560,776),(620,806),(690,850),(748,886)])),96,.15,61)
def dhead(p):
    B=p.blob
    # denti di sopra, piantati nella foglia
    for i in range(5): x=652+i*27; y=790+i*8; p.shape(f"{x},{y}! {x+27},{y+4}! {x+25},{y+58-i*3}! {x+3},{y+58-i*3}!",inks={'W':1,'Y':.16},flat=.05,lines=False,outline=4.6,halo=2)
    # occhio lontano che sporge dal profilo
    p.shape(ell(836,744,38,46),n=(.3,1,.3),outline=6,halo=4,**GR); p.shape(ell(832,742,27,35),inks={'W':1},flat=0,lines=False,outline=5,halo=0); p.fillK(ell(820,742,12,14)); p.white(ell(815,736,4,4))
    H="1000,804 950,768 900,752 850,764 800,752 744,726 690,706 646,712 622,744 622,782 646,806 700,812 770,830 822,870 850,920 880,1000 930,1062 1000,1070 1056,1010 1070,920 1050,850"
    P=closed(H); p.shape(P,n=(.4,1,.22),outline=6.5,halo=5,tone=[(B("860,1010 1000,1080 1070,1000 1080,1100 860,1100",20),-.2),(B("960,900 1060,880 1060,1000 980,1020",30),.12)],**GR)
    m=closed("760,730 716,712 690,706 646,712 622,744 622,782 646,806 700,812 764,828 776,790 784,756"); p.shape(m,n=(.4,1,.3),outline=0,halo=0,**WH); p.ink(["800,752 744,726 690,706 646,712 622,744 622,782 646,806 700,812 770,830 822,870"],6.5,(.05,.05))
    p.shape("650,744 664,730 686,734 690,750 676,764 656,760",inks={'N':1,'R':.4},flat=1,gap=5,outline=4,halo=0); p.ink(["640,738 660,718 694,722"],4.4,(.2,.4)); p.ink(["636,790 650,776 664,790","700,796 712,780"],4,(.2,.4))
    p.ink(["780,826 806,846 824,870 826,896"],6,(.1,.4)); p.ink(["836,850 850,876 850,900"],4.4,(.2,.4))
    # occhio vicino, a mezza palpebra, che guarda il padrone
    p.shape(ell(906,846,66,62),n=(.4,1,.2),outline=0,halo=0,**WH); p.shape(ell(904,846,45,42),inks={'W':1},flat=0,lines=False,outline=6,halo=0)
    p.fillK(ell(886,864,18,19)); p.white(ell(878,856,6,6)); L=closed("852,844! 862,806 902,790 944,806 958,838! 900,832"); p.shape(L,n=(.3,1,.3),outline=5.5,halo=0,**GR); p.ink(["848,846 900,831 962,838"],8,(.12,.12)); p.ink(["866,888 902,898 940,884"],4.4,(.3,.3))
    p.ink(["850,846 838,850 830,844","850,834 838,834 830,826"],4.4,(0,.4)); p.ink(["872,772 906,762 938,776"],8,(.2,.4))
    # ciuffo fra le orecchie
    C=closed("866,700! 900,712 916,690! 930,712 962,684! 966,716 1000,716! 986,748 1000,776! 978,786 976,824! 956,804 946,842! 926,812 906,836! 902,804 872,812! 888,776 868,752! 890,736",3); p.shape(C,inks={'N':1,'B':.6},flat=.7,gap=6,n=(1,.2,.2),outline=5.5,halo=3)
    # cavezza
    p.shape("996,1068! 966,990 960,900 988,800! 1016,806! 992,904 996,984 1024,1064!",inks={'R':(.80,.12),'Y':.45},n=(0,1,.2),gap=7,t0=.3,outline=5,halo=2)
    p.shape(ell(976,966,17,17),inks={'Y':.9,'O':.4},outline=4.4,halo=1,gap=5)
def tie(p):
    r=rng(3)
    for i,(a,b,w) in enumerate(((-44,-50,30),(46,54,30),(-26,-22,32),(26,20,32),(0,2,34))):
        p.shape(tube([(TX+a*.7,TY-40),(TX+a*.9,TY+70),(TX+b*1.05,TY+250+(i%3)*14)],[w,w+4,w+6],(1,.0)),n=(1,.1,.4),outline=5,halo=3,**ST); p.shape(ell(TX+b*1.05,TY+250+(i%3)*14,w*.56,9),inks={'W':.7,'Y':.35,'G':.1},lines=False,outline=4,halo=0); p.shape(ell(TX+b*1.05,TY+250+(i%3)*14,w*.24,4),inks={'G':.4,'Y':.6},lines=False,outline=0,halo=0)
    k=dict(inks={'Y':(.52,.2),'N':(.12,.35),'W':.4},gap=5,t0=.4,cross=None,outline=4,halo=3)
    p.strand(["456,770 396,744 366,768 394,790 446,778","452,778 410,800 414,830 380,846"],9,2.8,(0,.05),inks={'Y':.5,'N':.15,'W':.4})
    for j in range(4): y=TY-14+j*13; p.shape(tube([(TX-52,y-3),(TX,y+8),(TX+52,y-3)],[13,14,13]),n=(1,.4,.3),**k)
    p.shape(ell(TX-36,TY+4,15,14),n=(.4,1,.5),**k)
def mhead(p):
    B=p.blob; T=lambda s:tf(s,226,1128,1.10,-5); b=lambda s,r:B([closed(T(s))],r)
    p.shape(T("-92,10 -118,-14 -138,2 -134,40 -114,66 -92,60"),outline=5.5,halo=4,**SK); p.ink([T("-104,14 -124,4 -124,30 -110,46")],4,(.2,.5))
    F=closed(T("-60,-110 10,-120 74,-104 100,-60 98,-6 112,20 106,52 92,80 90,120 66,172 16,194 -34,176 -70,126 -92,76 -102,20 -98,-50"))
    p.shape(F,n=(.1,1,.25),outline=6.5,halo=5,tone=[(b("-110,-120 110,-120 110,-66 -110,-66",12),.40),(b("-80,60 -40,50 -36,110 -60,130",14),.30)],tint={'R':b("-60,30 -10,20 0,60 -50,70",18)*.5},**SK)
    # ciuffi bianchi
    p.shape(T("-104,-60! -60,-70! -66,-30 -76,0! -84,-16 -92,10! -100,-14 -116,-6! -110,-34"),n=(1,.2,.3),**dict(WH,outline=5,halo=2,cross=None))
    # occhi di fuori
    for cx,cy,rx,ry in ((74,-34,28,38),(6,-28,40,48)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.5,halo=2); p.fillK(T(ell(cx+rx*.42,cy-ry*.34,10,11))); p.white(T(ell(cx+rx*.42-4,cy-ry*.34-4,3.6,3.6)))
        p.ink([T([(cx-rx*.8,cy+ry*.95),(cx,cy+ry+10),(cx+rx*.7,cy+ry)])],4,(.3,.4))
    # sopracciglia schizzate in su
    for q in ("-46,-92! -30,-112 0,-118 34,-104! 40,-88! 4,-98 -26,-90!","56,-98! 76,-112 100,-100! 104,-82! 82,-90 62,-84!"): p.shape(T(q),n=(.2,1,.3),**dict(WH,outline=4.6,halo=2,cross=None))
    # bocca spalancata, un dente solo
    p.fillK(closed(T("28,92 60,86 82,104 78,140 52,164 18,164 -4,142 0,110"))); p.shape(T("6,146 34,128 66,134 70,146 50,164 20,164"),inks={'R':(.7,.2),'P':.5},gap=6,t0=.35,outline=0,halo=0,cross=None,n=(.1,1,.4)); p.ink([T("28,92 60,86 82,104 78,140 52,164 18,164 -4,142 0,110 28,92")],6,(0,0))
    p.shape(T("44,90! 62,88! 62,114! 46,114!"),inks={'W':1,'Y':.15},lines=False,flat=0,outline=4,halo=0); p.ink([T("-26,74 -34,110 -18,152"),T("6,178 30,184 54,176")],4.6,(.2,.4))
    r=rng(3); h=[]
    for i in range(60):
        x,y=r.uniform(-70,80),r.uniform(96,190); 
        if not(-12<x<86 and 82<y<170): h.append(T([(x,y),(x+2,y+7)]))
    p.ink(h,2.6,(.2,.4),clip=F)
    # nasone a becco
    N=closed(T("28,-24 44,-34 62,-22 104,-8 146,16 170,46 168,72 142,82 112,70 78,68 44,66 22,48 24,16"),3)
    p.shape(N,inks={'P':(.55,.3),'R':(.28,.40)},n=(.2,1,.4),gap=7,t0=.40,t1=1.1,duty=.62,cross=.85,outline=0,halo=0,puff=1.1); p.ink([T("44,-34 62,-22 104,-8 146,16 171,46 168,73 142,83 112,70 78,68 44,67 21,48 22,24")],6,(.12,.2)); p.fillK(T(ell(96,66,11,6,10))); p.white(T(ell(140,30,11,6,40)))
    # cappello di paglia che salta
    H=lambda s:tf(s,204,952,1.06,-14)
    p.shape(H("-176,24 -120,-6 0,-14 120,-6 178,22 130,46 0,56 -130,46"),n=(.1,1,.2),flat=.72,**dict(STR,outline=6.5,halo=6)); p.shape(H(ell(0,26,96,20)),inks={'N':.9,'R':.3},flat=.95,gap=5,outline=4.4,halo=0)
    CR=closed(H("-92,12! -90,-50 -70,-96 0,-112 72,-94 90,-48 92,12! 0,32")); p.shape(CR,n=(.1,1,.3),outline=6.5,halo=0,**STR)
    BR=closed(H("-178,22! -120,-4 -92,-4! -60,14 0,22 60,14 92,-4! 124,-6 180,20! 130,30 60,40 0,42 -60,40 -130,32")); p.shape(BR,n=(.1,1,.2),outline=6,halo=2,**STR)
    p.shape(H("-93,-26! -50,-8 0,-2 50,-8 92,-26! 93,2! 60,18 0,26 -60,18 -93,2!"),n=(1,.1,.3),outline=5,halo=1,**RED)
    p.ink([H(q) for q in ("-70,-84 -76,-60 -78,-38","-36,-100 -40,-60 -40,-26","0,-104 0,-60 0,-18","38,-100 42,-60 42,-26","70,-84 76,-60 78,-38")],3,(.1,.3)); p.ink([H("-62,-70 0,-60 64,-70"),H("-74,-46 0,-34 76,-46")],3,(.1,.1))
    p.strand([H("150,24 176,34 190,30"),H("-150,26 -178,40 -196,38"),H("60,-100 80,-122 78,-138")],5,2.4,(0,.5),inks={'Y':.75})
    # sudore
    for x,y,a,k in ((-138,-60,200,1.1),(-150,-20,176,.9)): p.shape(T(tf('-16,0 -6,-10 8,-9 26,0! 8,9 -6,10',x,y,k,a)),inks={'W':1,'B':.16},flat=.1,lines=False,outline=4,halo=2)
def arm(p):
    # omero nella manica, avambraccio tutto ossa
    p.shape(tube("574,1390 590,1260 566,1120 548,990",[92,86,76,72]),n=(1,.4,.4),outline=6,halo=5,**SK)
    p.ink(["572,1300 566,1200 540,1080","594,1310 592,1210 566,1100","548,1010 552,1040"],4,(.2,.5)); p.shape(ell(566,1010,14,17,-10),outline=0,halo=0,**SK); p.ink(["574,994 584,1010 576,1026"],4.4,(.2,.4))
    p.shape("300,1370 400,1340 500,1330 590,1356 650,1420 660,1520 560,1560 420,1560 320,1500",n=(.1,1,.3),outline=6,halo=4,**WH); p.shape("402,1352! 300,1322! 262,1440 262,1600! 430,1600! 440,1480 424,1400",n=(.2,1,.2),inks={"B":(.80,.2),"R":(.10,.1)},gap=7,t0=.26,t1=1.0,duty=.68,cross=.6,outline=5.5,halo=3); p.shape("312,1330! 286,1320 268,1350 240,1376! 270,1402 300,1386!",n=(1,-.5,.3),**dict(WH,outline=5,halo=3)); p.shape("514,1328! 580,1318 646,1338! 660,1376! 590,1364 520,1372!",n=(1,.1,.3),outline=5.5,halo=3,**WH); p.ink(["452,1352 470,1396 462,1440","494,1350 506,1386 500,1426"],4,(.2,.6))
def fist(p):
    k=dict(SK,gap=6.5,outline=5.5,halo=3)
    p.shape(tube("500,850 452,836 424,812",[44,44,36]),n=(1,.3,.4),**k); p.shape(ell(426,812,11,13,-40),inks={'P':.25,'W':.6},outline=3.2,halo=0,lines=False)
    p.shape("580,860 606,920 598,980 566,1020 520,1020 500,960 510,880",**dict(k,outline=0,halo=0)); p.ink(["578,858 606,920 598,980 572,1016"],6,(.1,.1))
    for i,(y,l,w) in enumerate(((866,420,44),(908,410,46),(950,414,44),(988,428,38))):
        p.shape(tube(f"{588-i*3},{y+10} {536-i*2},{y-12} {470},{y-4} {l+16},{y+6}",[w*.9,w*1.12,w*.84,w*1.0,w*.80]),n=(.1,1,.4),**k)
        p.shape(ell(l+12,y+6,11,12),inks={'P':.25,'W':.6},outline=3.2,halo=0,lines=False); p.ink([f"{540-i*2},{y-22} {530-i*2},{y-10} {536-i*2},{y+4}",f"{468},{y-14} {462},{y-2} {468},{y+10}"],3.8,(.3,.3))
    # dorso della mano: nocche e tendini fino al polso
    p.shape("566,852 596,866 612,920 604,984 580,1024 540,1024 530,1000 556,990 562,950 560,910 556,880",n=(.1,1,.15),**dict(k,outline=0,halo=0))
    p.ink(["560,850 594,862 613,920 605,984 578,1030","512,1012 516,1030 520,1050"],6,(.12,.15)); p.ink(["574,872 590,930 578,990","572,914 584,950 574,1000","566,956 574,980 566,1010"],3.8,(.15,.6))
    p.ink(["548,858 564,850 576,862","552,902 568,894 580,906","550,944 566,938 578,950","544,982 560,978 570,990"],4.6,(.25,.35))
def crumbs(p):
    for x,y,a,k in ((650,950,20,1),(690,1010,70,.8),(600,720,-40,.9),(640,1040,-20,.7)): p.shape(tf("-20,0! -8,-14 4,-8! 12,-16 22,2! 8,6 6,16! -6,8",x,y,k,a),**dict(LE(.1),outline=4,halo=3,cross=None))

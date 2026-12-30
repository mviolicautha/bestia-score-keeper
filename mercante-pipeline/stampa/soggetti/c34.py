"""La Commenda: il bacio sulla panchina della casa di riposo, con le corna."""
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
def along(c,ws,fr,n=70):
    q=resamp(c,n); w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]
    return [q+m*(w*f)[:,None] for f in fr]
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def curl(cx,cy,s,a,f=1): return np.array([(cx+f*s*(1-t/8.5)*math.cos(t+a),cy+s*(1-t/8.5)*math.sin(t+a)) for t in np.linspace(0,7,46)])
R4=lambda x0,y0,x1,y1:f"{x0},{y0}! {x1},{y0}! {x1},{y1}! {x0},{y1}!"
SK=dict(inks={'P':(.60,.35),'R':(.03,.25)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.38),'B':(0,.15)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.85)
HR=dict(inks={'W':(.85,-.3),'B':(.20,.34),'N':(.0,.12)},gap=7,t0=.42,t1=1.15,duty=.6,cross=.95)
KN=dict(inks={'Y':(.80,.12),'R':(.10,.30),'N':(.02,.22)},gap=8,t0=.32,t1=1.05,duty=.66,cross=.65)
DR=dict(inks={'B':(.66,.22),'G':(.12,.1),'N':(.02,.2)},gap=8,t0=.28,t1=1.02,duty=.68,cross=.6)
TR=dict(inks={'N':(.62,.3),'R':(.16,.15),'Y':.25},gap=8,t0=.26,t1=1.02,duty=.68,cross=.6)
RD=dict(inks={'R':(.92,.15),'Y':.35},gap=7,t0=.32,t1=1.05,duty=.64,cross=.65)
GR=dict(inks={'G':(.80,.2),'B':(.18,.3)},gap=7,t0=.2,t1=1.0,duty=.7,cross=.55)
NAIL=dict(inks={'P':.25,'W':.6},outline=2.8,halo=0,lines=False)
def draw(S):
    p=Press(1080,1440,S,seed=34)
    wall(p)
    if not p.simple: bell(p)   # nella versione telefono li' c'e' il numero
    window(p); nurse(p); sill(p); roses(p); bench(p); horns(p); her_low(p); him(p); his_head(p); her_top(p); her_head(p); cane(p); pull(p)
    return p
def wall(p):
    B=p.blob; full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    p.shape(full,inks={'G':.20,'B':(.16,.14),'Y':.20,'W':.1},flat=.30,tone=[(B("560,430 1100,430 1100,620 1000,1160 560,1160",60),.22),(np.clip((yy-700)/500,0,1),.25)],n=(1,-.55,0),gap=9,t0=.16,t1=1.05,duty=.6,cross=.62,outline=0,halo=0,wob=.5)
    # intonaco cascato: sotto ci sono i mattoni
    for q,sd in (("-40,470 60,440 130,480 120,560 170,620 110,700 40,690 -40,720",3),("930,560 1000,520 1110,540 1110,760 1030,770 1010,700 950,680",5)):
        P=closed(q); p.shape(P,inks={'R':.42,'Y':.5,'N':.2},flat=.45,n=(.1,1,0),gap=7,t0=.2,cross=None,outline=5,halo=2)
        x0,y0=P.min(0); x1,y1=P.max(0); j=0; L=[]
        for y in np.arange(440,800,30):
            L.append([(x0-10,y),(x1+10,y)]); j+=1
            for x in np.arange(-60+(j%2)*34,1120,68): L.append([(x,y),(x,y+30)])
        p.ink([np.array(q,float) for q in L],5,(0,0),clip=P)
    # ghiaia del giardino
    p.shape("-30,1190! 300,1180 700,1186 1110,1178! 1110,1470! -30,1470!",inks={'Y':(.55,.1),'N':(.22,.3),'R':.14},n=(.04,1,.05),gap=10,t0=.28,outline=5,flat=.34,tone=[(B('0,1330 1080,1330 1080,1500 0,1500',70),.3)],cross=.95,wob=.8)
    p.shape(R4(-30,1140,1110,1190),inks={'N':.45,'B':.2,'Y':.1},flat=.5,n=(1,.6,0),gap=7,outline=5,halo=0,cross=.8)
    r=rng(3)
    for i in range(26):
        x,y=r.uniform(10,1070),r.uniform(1300,1430); p.shape(ell(x,y,r.uniform(7,14),r.uniform(5,8)),inks={'W':.8,'N':.1},gap=5,t0=.5,cross=None,outline=3,halo=1)
WX0,WX1,WY0,WY1=640,944,-40,356
def bell(p):
    """la campanella dei pasti"""
    ir=dict(inks={'N':.8,'B':.6},gap=6,t0=.15,outline=5,halo=3,cross=.5)
    p.strand(["58,70 110,66 168,72 196,60","64,140 90,96 150,72","196,60 214,48 224,62 212,72"],12,4,(0,0),inks={'N':.8,'B':.6})
    p.shape(R4(42,48,66,166),n=(1,.1,.3),**ir)
    p.shape(ell(168,92,14,16),n=(1,.1,.3),**ir)
    p.shape("150,104 168,98 186,104 200,140 206,186 226,212! 168,222 110,212! 130,186 136,140",inks={'O':(.7,.3),'Y':.7,'R':(.05,.25)},n=(.1,1,.3),gap=7,t0=.3,t1=1.0,cross=.7,outline=6,halo=5); p.white(lens("152,122 146,152 144,186",10)); p.ink(["130,186 168,194 206,186"],4,(.1,.1))
    p.shape(ell(168,228,13,13),n=(1,.1,.3),**ir); p.strand(["168,240 172,280 164,330 170,372"],6,3,(0,.1),inks={'Y':.6,'N':.2}); p.shape(ell(169,382,10,14),inks={'R':.9,'Y':.3},lines=False,outline=4.5,halo=2)
def window(p):
    p.shape(R4(WX0-26,WY0,WX1+26,WY1+10),inks={'W':.75,'N':.12},flat=.25,n=(0,1,0),gap=7,outline=5,halo=3,cross=None)
    p.shape(R4(WX0,WY0,WX1,WY1),inks={'B':.95,'N':.6},flat=.9,n=(1,.3,0),gap=6,t0=.1,duty=.8,cross=.4,outline=5,halo=0)
    # persiane
    for x0,x1 in ((WX1+20,WX1+190),(WX0-170,WX0-20)):
        if x0<WX0: x0=WX0-128
        p.shape(R4(x0,WY0,x1,WY1+4),inks={'R':(.62,.2),'N':.35,'Y':.3},flat=.4,n=(1,0,0),gap=7,outline=5.5,halo=3,cross=None)
        for y in range(-20,340,34):
            p.shape(R4(x0+20,y,x1-20,y+25),inks={'R':.60,'N':.4,'Y':.3},flat=.35,tone=[(1,0)],n=(0,1,0),gap=6,outline=3.6,halo=0,cross=None); p.ink([f"{x0+20},{y+26} {x1-20},{y+26}"],6,(0,0))
def nurse(p):
    B=p.blob; T=lambda s:tf(s,806,200,1.07,6); b=lambda s,r:B([closed(T(s))],r)
    WH=dict(SH,outline=5.5,halo=4)
    p.shape("664,372! 676,316 730,292 806,286 884,292 934,320 942,372!",n=(.1,1,.4),**WH)
    p.shape("766,270 764,300 800,326 840,304 842,266",n=(.1,1,.4),tone=[(1,.35)],outline=4.5,halo=0,**SK)
    p.shape("740,302! 768,300 802,334! 780,356!",n=(1,.4,.3),**WH); p.shape("868,298! 840,300 802,334! 830,356!",n=(1,.4,.3),**WH)
    p.shape(T("-88,-40 -92,-96 -40,-130 40,-130 96,-92 98,-20 88,24 68,40 -68,40 -86,20"),n=(.6,1,.4),inks={'N':.8,'R':.35,'B':.35},gap=6,t0=.15,outline=5.5,halo=4,cross=.6)
    F=closed(T("0,-104 56,-92 80,-46 80,10 66,64 34,100 0,110 -34,102 -64,68 -80,14 -80,-46 -54,-92"))
    p.shape(F,n=(.1,1,.3),outline=5.5,halo=2,tint={'R':(b("-76,20 -44,14 -40,50 -66,56",9)+b("76,20 48,14 44,50 66,56",9))*.5},**dict(SK,gap=6.5,t0=.5,t1=1.3,inks={'P':(.46,.35),'R':(0,.2),'W':(.35,-.3)}))
    for cx in (-32,30):
        p.shape(T(ell(cx,-12,28,31)),inks={'W':1},flat=0,lines=False,outline=4.6,halo=0); p.fillK(T(ell(cx-13,2,9.5,10.5))); p.white(T(ell(cx-17,-2,3.4,3.4)))
        p.ink([T([(cx-24,22),(cx,32),(cx+24,21)])],3.4,(.3,.4))
    p.ink([T("-66,-56 -38,-62 -8,-42"),T("64,-56 38,-62 8,-42")],10,(.2,.15)); p.ink([T("-3,-46 -5,-62"),T("6,-46 9,-62")],3.6,(.2,.5))
    p.shape(T("0,-4 12,16 22,32 10,46 -10,47 -24,38 -14,18"),inks={'P':(.5,.3),'R':(.20,.3)},n=(.1,1,.6),gap=6,t0=.42,outline=0,halo=0,cross=None); p.ink([T("-8,8 -23,33 -11,47 10,47 23,33 15,20")],4.6,(.25,.25))
    # denti stretti
    p.shape(T("-34,66! -14,60 14,60 34,66! 34,86! 14,92 -14,92 -34,86!"),inks={'W':1},flat=0,lines=False,outline=5,halo=0); p.ink([T("-34,76 0,77 34,76"),T("-17,62 -17,90"),T("0,61 0,91"),T("17,62 17,90")],3.6,(0,0))
    C=closed(T("-88,-84! -98,-140 -60,-162 0,-154 60,-162 98,-138 90,-82! 40,-108 -40,-108")); p.shape(C,n=(.1,1,.3),**WH)
    p.shape(T("-8,-150! 8,-150! 8,-139! 20,-139! 20,-124! 8,-124! 8,-113! -8,-113! -8,-124! -20,-124! -20,-139! -8,-139!"),inks={'R':.95,'Y':.3},lines=False,outline=3.2,halo=1)
def sill(p):
    p.shape(tube("930,384 908,334 846,324",[74,66,54]),n=(.4,1,.4),**dict(SH,outline=5,halo=3))
    p.shape("604,356! 980,356! 980,392! 604,392!",inks={'W':.65,'N':.25},flat=.25,n=(.02,1,0),gap=7,outline=5.5,halo=3,cross=None)
    p.shape("618,392! 966,392! 956,412! 628,412!",inks={'N':.45,'B':.2},flat=.7,n=(.02,1,0),gap=6,outline=4.5,halo=0,cross=None)
    # il siringone, pronto
    p.shape(tube("722,350 684,356 640,322",[70,62,50]),n=(.4,1,.4),**dict(SH,outline=5.4,halo=3))
    T=lambda s:tf(s,606,300,1.0,-7); M=dict(inks={'W':(.9,-.3),'B':(.14,.3)},gap=6,t0=.35,outline=4.8,halo=3,cross=None,n=(1,.05,.4))
    p.strand([T("0,-190 0,-250")],7,3,(0,.15),inks={'W':.9,'B':.2})
    p.shape(T("-11,-196! 11,-196! 13,-176! -13,-176!"),**M)
    p.shape(T("-30,-176! 30,-176! 30,28! -30,28!"),inks={'W':.95,'B':.06},flat=.05,lines=False,outline=5.4,halo=4)
    p.shape(T("-26,-150! 26,-150! 26,-20! -26,-20!"),inks={'G':(.45,.3),'Y':.75},lines=False,outline=0,halo=0); p.ink([T("-30,-150 30,-150")],4,(0,0))
    p.shape(T("-28,-24! 28,-24! 28,-4! -28,-4!"),inks={'N':.9,'B':.5},gap=5,flat=.8,outline=4,halo=0)
    p.ink([T(f"4,{y} 27,{y}") for y in (-126,-98,-70,-42)],4,(0,.1)); p.white(T(lens("-17,-166 -18,-110 -17,-50",8)))
    p.shape(T("-6,-4! 6,-4! 6,66! -6,66!"),**M); p.shape(T("-44,26! 44,26! 44,40! -44,40!"),**M); p.shape(T(ell(0,72,22,10)),**M)
    for x,y,r,k in ((-16,-262,-50,1.0),(-40,-258,-75,.9),(-60,-238,-110,.8)): p.shape(T(tf("0,-15! 8,0 6,10 0,13 -6,10 -8,0",x,y,k*1.15,r)),inks={'G':.35,'Y':.85},lines=False,outline=3.6,halo=2)
    k=dict(SK,gap=6.5,outline=4.8,halo=3)
    p.shape("628,288 656,298 666,330 646,352 616,350 604,324",n=(.3,1,.4),**k)
    for y in (290,312,334): p.shape(tube([(640,y+2),(606,y-4),(578,y+4)],[28,29,25]),n=(.1,1,.4),**dict(k,halo=1))
    p.shape(tube("646,300 636,272 624,254",[30,28,23]),n=(1,.2,.4),**k)
def lens(q,w):
    """segno affusolato pieno (lustri)"""
    q=opened(q,4) if not isinstance(q,np.ndarray) else q; t=np.gradient(q,axis=0); l=np.hypot(*t.T)+1e-6; n=np.c_[-t[:,1]/l,t[:,0]/l]
    r=(w/2*np.sin(np.pi*np.linspace(.04,.96,len(q)))**.7)[:,None]; return np.vstack([q+n*r,(q-n*r)[::-1]])
def lf(p,x,y,a,L,w,sh,yel=.5):
    c,s=math.cos(a),math.sin(a); q=[(0,0,1),(L*.28,-w*.50),(L*.62,-w*.46),(L,0,1),(L*.62,w*.46),(L*.28,w*.50)]; F=lambda q:[(x+u*c-v*s,y+u*s+v*c,*r) for u,v,*r in q]
    p.shape(F(q),inks={'G':(.52+.30*sh,.25),'Y':yel,'B':(.04+.24*sh,.15)},n=(-s*.6+c*.5,c*.6+s*.5,.3),gap=6,t0=.42-.30*sh,t1=1.05-.1*sh,duty=.66,cross=None,outline=(2.4 if p.simple else 3.8),halo=2)
    p.ink([F([(L*.04,0),(L*.5,L*.02),(L*.86,0)])],3,(.05,.5))
def rose(p,x,y,R,seed=0):
    r=rng(seed); a0=r.uniform(0,6)
    k=dict(RD,gap=5.5,outline=4.2,cross=None)
    p.shape([np.array(ell(x+R*.52*math.cos(a0+i*1.257),y+R*.52*math.sin(a0+i*1.257),R*.55,R*.55)) for i in range(5)],n=(.2,1,.4),**dict(k,halo=3))
    p.shape(ell(x,y,R*.58,R*.55),n=(.2,1,.5),**dict(k,halo=0)); p.ink([curl(x,y,R*.40,a0)],3.6,(.1,.3))
def roses(p):
    """il rampicante sul muro a sinistra"""
    p.strand(["40,1200 70,1050 30,900 70,760 36,620 66,470 30,340","70,760 130,700 150,620","36,620 -10,560"],13,3,(0,.4),inks={'N':.7,'Y':.3})
    r=rng(6)
    for y in np.arange(330,1190,40):
        x=50+18*math.sin(y*.021)
        for s in (-1,1): a=(0 if s>0 else math.pi)+r.uniform(-.9,.5)*s; lf(p,x+s*4,y+r.uniform(-10,10),a,r.uniform(62,84),r.uniform(34,42),r.uniform(.2,.9))
    for i,(x,y,R) in enumerate(((70,372,32),(28,470,30),(104,560,30),(30,690,34),(112,790,30),(34,920,34),(100,1040,28))): rose(p,x,y,R,i)
def bench(p):
    p.shape("20,1322 200,1296 600,1290 1000,1300 1070,1330 800,1356 300,1358 80,1346",inks={'R':.45,'Y':.55,'N':.8},flat=.9,gap=8,n=(.05,1,0),cross=.45,outline=0,halo=0,t0=.1)
    ir=dict(inks={'N':.8,'B':.6},gap=6,t0=.15,outline=5,halo=3,cross=.5)
    for x in (84,1000): p.shape(tube(f"{x},1080 {x-4},1200 {x+(-20 if x<500 else 20)},1330",[34,28,40]),n=(1,.1,.3),**ir)
    for y in (770,850,930): p.shape(f"40,{y}! 300,{y-4} 700,{y+3} 1050,{y}! 1050,{y+58}! 700,{y+61} 300,{y+55} 40,{y+58}!",n=(.03,1,.2),flat=.35,outline=5.5,halo=3,tone=[(p.blob(R4(840,y,1100,y+60),40),.25)],**GR)
    for x in (72,1016): p.shape(tube(f"{x},748 {x},1080",[32,32]),n=(1,.1,.3),**ir); p.shape(ell(x,744,22,22),n=(1,.4,.4),**ir)
    p.shape("30,1040! 1060,1040! 1070,1080! 20,1080!",n=(.03,1,.2),flat=.3,outline=5.5,halo=3,**GR); p.shape("20,1080! 1070,1080! 1064,1108! 26,1108!",n=(.03,1,.2),flat=.75,outline=5,halo=0,**GR)
def horns(p):
    """la mano di lei che spunta dietro la pelata"""
    k=dict(SK,gap=6.5,outline=5.2,halo=4)
    p.shape(tube("452,470 440,390 418,310",[86,76,66],(1,.4)),n=(1,.2,.4),**k)
    T=lambda s:tf(s,412,290,1.06,-8)
    p.shape(T(tube("-34,-52 -50,-110 -60,-168",[38,36,30])),n=(1,.1,.4),**k); p.shape(T(tube("36,-48 58,-96 72,-142",[34,32,27])),n=(1,.1,.4),**k)
    p.shape(T("-36,20 -56,-20 -56,-62 -30,-84 10,-84 44,-70 56,-40 50,-4 36,22 0,32"),n=(.3,1,.4),**dict(k,outline=0,halo=3))
    p.ink([T("-34,26 -56,-18 -57,-60"),T("36,24 50,-4 56,-40 52,-60")],5.4,(.05,.1))
    for q in ("-12,-84 -14,-54 -8,-26","16,-82 18,-54 16,-28"): p.shape(T(tube(q,[34,36,32])),n=(.2,1,.4),**dict(k,halo=1,outline=4.6))
    p.shape(T(tube("-44,4 -18,-14 14,-22",[36,36,30])),n=(.3,1,.4),**dict(k,halo=1,outline=4.8)); p.shape(T(ell(18,-26,11,9,-14)),**NAIL)
    p.ink([T("-46,-112 -56,-110"),T("-50,-134 -58,-133"),T("52,-104 62,-108"),T("-30,12 -44,18"),T("-26,24 -8,28 16,26")],3.6,(.2,.3))
    # manica
    p.shape("394,410! 430,396 480,400! 500,470 480,520 420,520 396,470",n=(.1,1,.4),outline=5.5,halo=3,**DR); p.shape("388,398! 434,384 486,390! 488,420! 434,416 392,430!",n=(.1,1,.4),**dict(SH,outline=5,halo=2))
def dots(p,P,seed,step=58,r=7.5):
    """fiorellini sulla stoffa"""
    C=P if isinstance(P,np.ndarray) else closed(P); m=p.lowmask([C]); x0,y0=C.min(0); x1,y1=C.max(0); j=0; y=y0+14
    while y<y1:
        x=x0+(step/2 if j%2 else 8)
        while x<x1:
            a,b=int(np.clip(y/LR,4,p.lh-5)),int(np.clip(x/LR,4,p.lw-5))
            if m[a-4:a+5,b-4:b+5].min()>.9: p.shape([ell(x+r*1.1*math.cos(q),y+r*1.1*math.sin(q),r*.8,r*.8,0,14) for q in np.linspace(0,2*np.pi,6)[:-1]-1.57],inks={'W':1},lines=False,outline=0,halo=1.5); p.shape(ell(x,y,r*.6,r*.6,0,12),inks={'Y':.9,'R':.4},lines=False,outline=0,halo=0)
            x+=step
        y+=step*.62; j+=1
def slipper(p,T,col,pom=True):
    """ciabatta vista di fronte, punta verso chi guarda"""
    p.shape(T("-54,34! -58,-4 -40,-34 0,-46 40,-34 58,-4 54,34! 0,44"),n=(.1,1,.18),tone=[(p.blob([closed(T('-40,10 40,10 40,50 -40,50'))],8),-.3)],outline=5.5,halo=4,**col)
    p.shape(T("-58,30! 0,42 58,30! 58,48! 0,58 -58,48!"),inks={'N':.8,'Y':.3},flat=.8,gap=5,n=(.1,1,0),outline=4.5,halo=0,cross=None)
def her_low(p):
    # gambe: calze a mezz'asta e ciabatte coi pompon
    st=dict(inks={'P':(.42,.3),'N':(.22,.25),'R':(.05,.15)},gap=6.5,t0=.36,t1=1.1,duty=.6,cross=.8)
    PK=dict(inks={'R':(.46,.2),'P':.12},gap=6.5,t0=.35,t1=1.05,duty=.62,cross=.8)
    for x,y,rot,kn in ((716,1300,0,(700,1100)),(858,1262,-26,(846,1090))):
        p.shape(tube([kn,((kn[0]+x)/2+(10 if rot else 0),(kn[1]+y)/2-6),(x,y-20)],[88,82,56]),n=(.1,1,.4),outline=5.5,halo=4,**st)
        T=lambda s:tf(s,x,y,1.0,rot)
        p.shape(T("-40,-78! -10,-66 20,-66 44,-80! 46,-52 36,-30! 0,-22 -34,-30! -44,-54"),n=(.1,1,.4),**dict(SH,outline=5,halo=2)); p.ink([T("-34,-58 0,-48 38,-60"),T("-32,-42 0,-34 34,-44")],3.6,(.2,.3))
        slipper(p,T,PK); Pm=lobed(T("-26,-16 -20,-38 0,-46 20,-38 26,-16 18,2 0,8 -18,2"),9,4); p.shape(Pm,n=(.2,1,.5),**dict(SH,outline=4.6,halo=2)); p.ink([curl(*(T([(0,-18)])[0][:2]),13,1)],3.2,(.1,.4))
def him(p):
    B=p.blob
    # stinchi, calzini, ciabatte a quadri
    for x,kx in ((196,206),(412,392)):
        p.shape(tube(f"{kx},1090 {(x+kx)/2},1180 {x},1262",[128,108,92],(1,.2)),n=(.1,1,.3),outline=6,halo=4,**TR)
        p.shape(f"{x-34},1258! {x+34},1258! {x+38},1310! {x-38},1310!",inks={'R':(.85,.1),'Y':.35},n=(.1,1,.4),gap=6,outline=4.5,halo=0,cross=None)
        T=lambda s:tf(s,x,1316,1.08,0); CK=dict(inks={'G':(.55,.2),'B':(.2,.2),'Y':.35},gap=6.5,t0=.3,t1=1.05,duty=.62,cross=.75)
        slipper(p,T,CK); C=closed(T("-54,34! -58,-4 -40,-34 0,-46 40,-34 58,-4 54,34! 0,44"))
        paint(p,[T("-24,-50 -30,0 -30,44"),T("24,-50 30,0 30,44"),T("-60,-6 0,-16 60,-6"),T("-60,20 0,16 60,20")],7,{'Y':.9,'R':.2},C,.9); p.outline(C,5.5)
    # torso
    P=closed("250,760 180,800 140,880 128,980 140,1080! 470,1080! 500,980 500,880 470,800 400,760")
    p.shape(P,n=(.08,1,.35),outline=6.5,halo=5,**KN)
    p.shape("300,750! 390,750! 360,880 342,1000!",n=(.1,1,.2),**dict(SH,outline=5,halo=2))
    p.ink(["292,770 322,890 340,1010","396,766 372,890 346,1010"],5.5,(.05,.1))
    for y in (1010,1050): p.shape(ell(352,y,10,10),inks={'N':.7,'R':.5},gap=5,outline=4,halo=1)
    # cosce verso chi guarda
    for q in ("120,1060 150,1010 240,1000 292,1030 290,1100 262,1160 200,1166 140,1140","318,1030 370,1000 440,1006 478,1050 470,1120 430,1160 366,1160 326,1110"):
        p.shape(q,n=(.1,1,.4),outline=6,halo=4,**TR)
    p.ink(["150,1090 200,1108 250,1096","340,1090 396,1108 446,1092"],4,(.2,.5))
def kiss(p,x,y,k,rot):
    """stampo di rossetto"""
    T=lambda s:tf(s,x,y,k,rot); c=dict(inks={'R':.95,'Y':.12},lines=False,outline=0,halo=0)
    p.shape(T("-34,0! -20,-14 -8,-20 0,-14 8,-20 20,-14 34,0! 16,-3 0,-1 -16,-3"),**c); p.shape(T("-32,4! -14,4 0,7 14,4 32,4! 18,18 0,23 -18,18"),**c)
HX,HY=336,574
def his_head(p):
    B=p.blob; T=lambda s:tf(s,HX,HY,1.02,-7); b=lambda s,r:B([closed(T(s))],r)
    # collo e colletto
    p.shape("270,700 262,760 300,800 350,808 400,790 420,740 410,690",n=(.1,1,.4),outline=5,halo=3,tone=[(1,.4)],**SK)
    # orecchie a sventola
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f)))
        if f: continue
        p.shape(U("-130,-40 -166,-78 -202,-66 -208,-10 -190,50 -160,82 -128,60"),n=(.1,1,.4),outline=5.8,halo=4,**SK); p.ink([U("-142,-34 -172,-54 -188,-20 -172,30 -150,50"),U("-150,-6 -166,0 -160,26 -144,34")],4.4,(.2,.5))
    # nuvola di capelli sopra le orecchie
    W=closed(lobed(T("-150,-110 -120,-100 -120,-40 -150,-20 -186,-44 -196,-86"),8,2)); p.shape(W,n=(.2,1,.4),**dict(SH,outline=5.5,halo=3)); p.ink([curl(*(T([(-160,-68)])[0][:2]),17,2)],3.6,(.1,.4))
    F=closed(T("0,-204 78,-190 130,-138 146,-66 147,-10 154,26 172,50 184,76 178,106 156,132 118,152 84,170 60,204 10,214 -36,204 -64,172 -112,146 -152,104 -160,46 -144,-10 -148,-70 -130,-140 -76,-190"))
    ch=(b("-140,40 -90,20 -50,60 -80,110 -130,110",20),b("150,30 100,16 66,56 96,106 146,100",20))
    p.shape(F,n=(.1,1,.22),outline=6.5,halo=5,tone=[(ch[0],-.14),(ch[1],-.10),(b("-60,176 70,176 60,214 -40,214",14),-.3),(b("-60,140 90,140 70,166 -50,166",9),.26)],tint={'R':(ch[0]+ch[1])*.55},**SK)
    p.white(T("-84,-150 -66,-166 -40,-176 -50,-162 -70,-146 -80,-130"))
    # ricciolo superstite
    p.strand([T("6,-200 14,-236 -10,-262 -34,-246 -22,-226"),T("14,-200 34,-232 60,-238 66,-218")],7,3,(.05,.5),inks={'W':1})
    p.ink([T(q) for q in ("-60,-116 0,-128 64,-116","-70,-96 -4,-106 72,-94")],4,(.3,.4))
    kiss(p,*T([(-52,-150)])[0][:2],.95,-24); kiss(p,*T([(54,-158)])[0][:2],.8,20); kiss(p,*T([(-104,66)])[0][:2],.85,-14)
    p.ink([T(q) for q in ("150,36 134,26 126,10","146,60 122,52 108,38","150,112 134,122 124,136")],4.4,(.05,.6))
    # occhi in estasi, che scappano verso di lei
    for cx,cy,rx,ry in ((-62,-26,42,44),(42,-30,44,48)):
        p.shape(T(ell(cx,cy+3,rx+11,ry+12)),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.12)],**SK)
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.4,halo=1)
        p.shape(T(ell(cx+19,cy+2,20,21)),inks={'B':.6,'G':.3},flat=.5,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(cx+22,cy+3,12,13))); p.white(T(ell(cx+14,cy-5,5,5)))
        L=T([(cx-rx-4,cy-ry*.18,1),(cx-rx*.7,cy-ry*.92),(cx,cy-ry*1.18),(cx+rx*.7,cy-ry*.92),(cx+rx+4,cy-ry*.18,1),(cx,cy-ry*.42)]); p.shape(L,n=(.1,1,.4),**dict(SK,outline=5,halo=0,t0=.3)); p.ink([T([(cx-rx-5,cy-ry*.16),(cx,cy-ry*.42),(cx+rx+5,cy-ry*.16)])],6,(.1,.1))
        p.ink([T([(cx-rx*.8,cy+ry*.96),(cx,cy+ry+14),(cx+rx*.8,cy+ry*.96)]),T([(cx-rx*.5,cy+ry+18),(cx,cy+ry+25),(cx+rx*.5,cy+ry+17)])],3.8,(.3,.4))
    for q in ("-112,-86! -84,-116 -40,-114 -14,-92! -40,-98 -66,-96!  -80,-88","4,-98! 30,-124 74,-122 98,-94! 70,-104 46,-102! 24,-98"): p.shape(T(q),n=(.4,1,.3),**dict(SH,outline=4.8,halo=2,cross=None))
    # bocca sdentata, un sorriso che gli taglia la faccia
    M=closed(T("-104,92! -60,112 0,120 60,112 104,84! 90,130 46,156 0,162 -48,156 -90,134!")); p.shape(M,inks={'N':1,'R':.7},flat=1.1,t0=0,t1=.6,gap=4,cross=None,outline=6,halo=0)
    p.shape(T("-52,148 -20,128 20,126 54,142 30,158 0,161 -30,158"),inks={'R':.72,'P':.4},lines=False,outline=3.4,halo=0); p.shape(T("-70,103! -30,113 0,115 40,111 76,99! 60,122 0,130 -56,124!"),inks={'R':.40,'P':.35},n=(.1,1,.3),gap=5,t0=.5,cross=None,outline=3.4,halo=0)
    p.ink([T("-120,84 -106,92 -98,106"),T("118,74 106,84 100,98")],5,(.2,.3)); p.ink([T("-22,186 6,194 34,184"),T("-34,172 -44,184")],4,(.3,.4))
    # nasone che pende
    N=closed(T("-14,-34 -20,4 -40,30 -46,62 -26,86 6,92 36,82 50,56 42,28 24,6 18,-30"))
    p.shape(N,inks={'P':(.58,.3),'R':(.28,.4)},n=(.1,1,.6),gap=7,t0=.40,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2); p.ink([T("-15,-22 -21,4 -41,30 -47,62 -26,87 6,93 37,83 51,56 43,28 25,8")],5.8,(.2,.2)); p.white(T(ell(-20,46,8,11,15))); p.ink([T("-22,84 -12,74 0,80"),T("14,80 26,72 34,78")],4.6,(.2,.2))
    # farfallino
    k=dict(RD,outline=5,halo=3)
    for q in ("300,788 262,760 230,764 224,806 236,836 270,826 302,804","350,790 390,768 422,776 428,812 414,838 384,828 350,806"): p.shape(q,n=(.4,1,.4),**k)
    p.shape("300,780 326,772 354,782 356,810 328,820 300,810",n=(.2,1,.5),**k); p.ink(["290,794 268,788 254,794","364,798 386,796 400,804"],4,(.1,.5))
def her_top(p):
    B=p.blob
    D=closed("660,740 600,790 566,880 560,980 570,1090! 640,1140 760,1150 880,1140 960,1090! 958,980 940,880 900,800 820,740")
    p.shape(D,n=(.1,1,.3),outline=6.5,halo=5,**DR); dots(p,D,1)
    # grembo: la gonna sulle ginocchia
    G=closed("566,1050 640,1010 760,1004 880,1010 962,1056 974,1130 950,1190! 880,1176 830,1196 770,1178 700,1198 640,1182 604,1194! 566,1130")
    p.shape(G,n=(.1,1,.3),outline=6,halo=4,tone=[(B("600,1150 950,1150 950,1210 600,1210",16),.2)],**DR); dots(p,G,2); p.ink(["690,1070 684,1130 696,1190","830,1070 838,1130 830,1188","760,1120 766,1150 768,1176"],4.4,(.4,.1))
    p.ink([np.array([(566+i*4,1196)])] if 0 else ["566,1052 640,1012 760,1006 880,1012 960,1054"],3,(.2,.2))
QX,QY=692,562
def her_head(p):
    B=p.blob; T=lambda s:tf(s,QX,QY,1.05,-8); b=lambda s,r:B([closed(T(s))],r)
    p.shape("680,690 672,760 720,800 790,790 820,740 810,680",n=(.1,1,.4),outline=5,halo=3,tone=[(1,.4)],**SK)
    # permanente turchina, dietro
    H=closed(lobed(T("-70,-120 -30,-184 50,-206 130,-176 176,-100 184,0 160,90 100,130 40,110 20,0"),17,5,.8,.3)); p.shape(H,n=(.2,1,.3),outline=6.5,halo=5,**HR)
    # profilo a sinistra: fronte, naso all'insù, muso a ventosa
    F=closed(T("20,-130 -50,-128 -98,-96 -112,-56 -106,-24 -124,-6 -150,4 -162,20 -152,38 -124,42 -112,52 -130,64! -130,104! -106,112 -110,134 -92,164 -44,176 10,160 60,120 90,40 80,-60"))
    c=b("-60,30 -10,16 20,60 -20,110 -70,90",18)
    p.shape(F,n=(.1,1,.28),outline=6.5,halo=4,tone=[(c,-.12)],tint={'R':c*.60},**SK)
    # labbra a ventosa sulla guancia
    p.shape(T("-122,50! -148,44 -176,38 -196,48 -200,66 -190,80! -150,80 -118,86!"),n=(1,.3,.5),**dict(RD,outline=5.5,halo=3)); p.shape(T("-190,80! -204,92 -200,114 -178,124 -148,118 -120,112! -118,86!  -150,80"),n=(1,.3,.5),**dict(RD,outline=5.5,halo=0))
    p.ink([T(q) for q in ("-134,56 -156,56 -180,54","-130,70 -154,70 -176,68","-130,96 -154,100 -176,104")],3.4,(.1,.4)); p.white(T("-184,50 -172,46 -164,50 -176,56"))
    p.ink([T("-108,54 -96,72 -98,96 -106,112"),T("-88,56 -78,78 -84,104"),T("-96,130 -74,138 -58,130"),T("-20,160 10,140 30,110")],4.2,(.2,.4))
    # occhio furbo che si gira a guardare l'infermiera
    cx,cy,rx,ry=-52,-26,42,42
    p.shape(T(ell(cx,cy+2,rx+9,ry+10)),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.12)],**SK)
    p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.4,halo=1); p.shape(T(ell(cx+16,cy-14,18,19)),inks={'N':.7,'R':.5,'Y':.4},flat=.5,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(cx+18,cy-16,11,12))); p.white(T(ell(cx+12,cy-23,4.6,4.6)))
    p.ink([T("-100,-52 -112,-70"),T("-88,-66 -98,-86"),T("-70,-74 -76,-94"),T("-50,-76 -50,-98")],5,(.05,.6)); p.ink([T("-98,-40 -80,-66 -50,-76 -20,-64 -6,-36")],8,(.15,.1))
    p.ink([T("-84,14 -52,28 -18,14"),T("4,-24 24,-30 34,-42"),T("6,-12 28,-12 40,-18"),T("4,2 24,8 36,8")],4,(.2,.5))
    p.shape(T("-108,-104! -76,-132 -30,-130 -8,-108! -40,-114 -76,-112"),inks={'N':.6,'B':.4},n=(.3,1,.2),gap=5,t0=.2,outline=4.4,halo=2,cross=None)
    # occhiali rossi a gatto
    G=T("-108,-60! -128,-104! -84,-82 -40,-84 4,-104! 6,-50 -4,-4 -34,24 -74,22 -100,-8"); g=closed(G); p.strand([np.vstack([g,g[:3]])],10,3.2,(0,0),inks=RD['inks'] and {'R':.95,'Y':.3}); p.strand([T("4,-72 40,-76 84,-70")],9,3,(0,0),inks={'R':.95,'Y':.3})
    # orecchio e perla
    p.shape(T("60,-40 84,-62 110,-46 110,0 92,34 70,34 60,6"),n=(.1,1,.4),outline=5.4,halo=3,**SK); p.ink([T("72,-34 94,-44 98,-6 82,16")],4,(.2,.5)); p.shape(T(ell(84,52,17,17)),n=(.2,1,.6),**dict(SH,outline=5,halo=2)); p.white(T(ell(78,46,5,5)))
    # riccioli davanti
    H2=closed(lobed(T("-104,-108 -96,-160 -40,-196 40,-206 120,-176 168,-104 172,-20 150,30 118,10 100,-50 60,-90 0,-116 -60,-124"),17,8,.75,.3)); p.shape(H2,n=(.2,1,.35),outline=6.5,halo=4,**HR)
    for x,y,s,a in ((-62,-150,26,1),(4,-162,30,3),(70,-148,28,5),(112,-94,30,2),(138,-32,24,4),(52,-108,20,0)): p.ink([curl(*(T([(x,y)])[0][:2]),s,a)],4.4,(.1,.35))
def cane(p):
    wd=dict(inks={'N':(.55,.3),'R':(.40,.15),'Y':.45},gap=6,t0=.25,outline=5.5,halo=5,cross=.7)
    p.shape(tube("306,940 304,1140 302,1356",[30,27,24],(1,.3)),n=(.1,1,.4),**wd); p.shape(R4(286,1340,318,1366),inks={'N':1,'B':.5},gap=5,flat=.9,outline=4.5,halo=2)
    # maniche del golf e mani una sull'altra
    k=dict(SK,gap=6.5,outline=4.8,halo=3)
    p.shape(tube("160,840 124,930 176,1000 262,980",[104,112,100,78],(1,.3)),n=(.4,1,.35),outline=6,halo=5,**KN)
    p.shape(tube("470,850 494,930 440,990 356,980",[96,108,98,78],(1,.3)),n=(.4,1,.35),outline=6,halo=5,**KN)
    for q in ("236,940! 262,936 272,980 262,1022! 240,1020! 250,980","382,940! 356,936 346,980 354,1024! 378,1020! 370,980"): p.shape(q,n=(1,.2,.3),**dict(KN,outline=5,halo=2))
    p.shape(tube("214,934 236,914 270,930 320,942 372,938",[26,30,32,32,26]),n=(.1,1,.4),**wd)
    p.shape("350,944 312,934 268,944 254,976 268,1010 312,1016 350,1008 364,976",n=(.1,1,.4),**k)
    for x in (268,292,316,340): p.shape(tube(f"{x+2},958 {x-2},990 {x-2},1020",[28,29,24]),n=(.2,1,.4),**dict(k,halo=1)); p.shape(ell(x-2,1022,7.5,8),**NAIL)
    p.shape("256,950 280,922 320,914 352,924 362,948 340,962 300,962 270,966",n=(.1,1,.4),**k); 
    for x in (282,304,326): p.ink([f"{x},922 {x-3},940 {x},956"],3.8,(.3,.3))
def pull(p):
    """lei lo tira a sé per il bavero"""
    k=dict(SK,gap=6.5,outline=5,halo=3)
    p.shape("404,808! 440,800 490,804 540,816! 548,900! 500,906 452,930 404,990! 366,1010! 382,900",n=(.6,1,.25),outline=6,halo=4,**KN); p.ink(["404,846 456,852 516,866","396,900 450,888 512,888","388,950 440,916 496,902"],4.4,(.1,.4))
    c="880,840 846,950 740,960 626,890"; p.shape(tube(c,[128,126,104,82],(1,.3)),n=(.4,1,.35),outline=6,halo=5,**DR); dots(p,tube(c,[108,106,90,70]),3,54,6.5)
    p.shape("654,846! 628,838 600,870 588,908! 610,936 640,942! 636,900",n=(1,.3,.3),**dict(SH,outline=5.2,halo=3))
    p.shape("620,846 580,826 536,824 506,846 500,884 520,920 566,932 604,922 626,890",n=(.3,1,.4),**dict(k,outline=0)); p.ink(["618,848 580,826 540,823","606,922 566,933 524,920"],5.4,(.1,.1))
    for i,(a,b_,w) in enumerate((("556,836 512,834 492,850",0,36),("552,862 504,860 484,874",0,36),("554,888 508,886 490,898",0,35),("560,912 520,910 504,920",0,32))): p.shape(tube(a,[w,w,w*.85]),n=(.3,1,.4),**dict(k,halo=2))
    p.shape(tube("600,846 566,822 526,816",[36,36,28]),n=(.3,1,.4),**dict(k,halo=2)); p.shape(ell(522,814,10,8,10),**NAIL); p.ink(["590,870 578,880 584,896"],3.6,(.3,.4))

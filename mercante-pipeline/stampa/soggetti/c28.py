"""La Sciolta: la corsa disperata, e il casotto e' occupato."""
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
def between(A,B,ks,n=60):
    """linee intermedie fra due bordi: le righe del pigiama"""
    A,B=resamp(A,n),resamp(B,n); return [A*(1-k)+B*k for k in ks]
def along(c,ws,fr,n=70):
    """righe lungo un arto fatto con tube"""
    q=resamp(c,n); w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(ws)),ws)/2; t=np.gradient(q,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; m=np.c_[-t[:,1],t[:,0]]
    return [q+m*(w*f)[:,None] for f in fr]
SK=dict(inks={'P':(.20,.34),'Y':(.10,.10),'G':(.10,.05),'W':(.7,-.5),'R':(0,.10)},gap=7,t0=.46,t1=1.18,duty=.6,cross=.9)
PJ=dict(inks={'W':(1,-.35),'N':(0,.38),'B':(0,.2)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.85)
ST={'B':.80,'N':.08}
WD=dict(inks={'N':(.52,.35),'B':(.22,.3),'Y':.25},gap=7,t0=.24,t1=1.0,cross=.62)
HX,HY=884,590
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli attorno a una sagoma (nuvole, polvere)"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def draw(S):
    p=Press(1080,1440,S,seed=28)
    sky(p); shed(p); paper(p); man(p); roll(p)
    return p
def sky(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    a=np.arctan2(yy-HY,xx-HX); r=np.hypot(xx-HX,yy-HY); st=np.clip(np.sin(a*15+.4)*9+.5,0,1); d=np.clip(r/900,0,1)
    p.shape(full,inks={'Y':.62+.18*st,'R':.10+.60*st+.10*d,'W':.3*(1-st)},flat=0,tone=[(.12+.30*d+.18*st,1)],gap=9,cross=None,outline=0,halo=0,t0=.18,duty=.62,wob=.3,
            phi=lambda X,Y,Z:np.hypot(X-HX,Y-HY)/9)
    e=[]
    for k in range(-15,15):
        t=(k*math.pi-.4)/15; e.append([(HX+200*math.cos(t),HY+200*math.sin(t)),(HX+1500*math.cos(t),HY+1500*math.sin(t))])
    p.ink(e,3.4,(0,0))
    p.shape("-30,1130! 160,1104 420,1090 760,1096 1110,1120! 1110,1230! -30,1230!",inks={'G':(.7,.3),'B':(.25,.3),'Y':.35},flat=.6,n=(.1,1,.1),gap=8,t0=.2,cross=.8,outline=4.5,halo=3)
    p.shape("-30,1200! 200,1180 520,1186 800,1200 1110,1190! 1110,1470! -30,1470!",inks={'Y':(.62,.1),'N':(.18,.3),'R':.14},n=(-.05,1,.05),gap=10,t0=.28,outline=4,flat=.36,tone=[(B('0,1330 1080,1330 1080,1500 0,1500',70),.3)],cross=.95,wob=.8)
    r=rng(8); h=[]
    for i in range(90):
        y=r.uniform(1210,1430); x=r.uniform(0,1080); l=10+16*(y-1200)/230; h.append([(x,y),(x+l*.2,y-l*.6),(x+l*.8,y-l)])
    p.ink(h,3.2,(.05,.6))
def shed(p):
    B=p.blob; T=lambda s:tf(s,0,0,1,2.2,False,(880,1220))
    p.shape("640,1262 820,1236 1110,1240 1110,1300 800,1296",inks={'R':.5,'Y':.7,'N':.7},flat=.85,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    # tetto dietro, pareti di tavole
    p.shape(T("700,330! 1070,330! 1070,1230! 700,1230!"),n=(1,0,0),flat=.55,outline=6,halo=5,**WD)
    xs=[700,752,1012,1070]
    p.shape(T("752,1084! 1012,1084! 1012,1200! 752,1200!"),inks={'N':1,'B':.9},flat=1.1,gap=4,t0=0,t1=.6,duty=.95,n=(0,1,0),outline=4,halo=0,cross=None)
    # stivali e braghe calate: dentro c'e' gente
    for x,f in ((830,0),(934,1)):
        U=lambda s:T(tf(s,x,1200,1.0,0,bool(f)))
        p.shape(U("-20,-118! 26,-118! 24,-70 20,-30! -20,-30!"),n=(.1,1,.4),outline=4.5,halo=2,**SK); p.ink([U(q) for q in ("-10,-100 -14,-92","2,-90 -2,-82","14,-102 10,-94")],3,(0,.4))
        p.shape(U("-66,4! -68,-18 -48,-32 -16,-36 24,-40! 28,4!"),inks={'N':.7,'R':.6,'Y':.4},n=(.2,1,.5),gap=6,t0=.3,outline=4.5,halo=2)
    p.shape(T("790,1170 796,1146 830,1138 860,1148 884,1140 908,1148 936,1138 968,1146 976,1170 950,1184 916,1176 882,1184 850,1176 816,1184"),inks={'B':(.70,.3),'W':.2},n=(1,.4,.4),gap=6,t0=.35,outline=5,halo=2); p.ink([T(q) for q in ("820,1146 832,1160 826,1176","862,1150 870,1164 860,1176","904,1150 896,1164 906,1176","944,1146 934,1160 940,1176")],3.4,(.2,.4))
    # pareti laterali
    for a,b in ((700,752),(1012,1070)):
        p.shape(T(f"{a},330! {b},330! {b},1230! {a},1230!"),n=(1,.02,0),flat=.5 if a==700 else .8,outline=5,halo=0,**WD)
    p.shape(T("700,1200! 1070,1200! 1070,1234! 700,1234!"),n=(0,1,0),flat=.6,outline=5,halo=0,**WD)
    p.shape(T("752,410! 1012,410! 1012,446! 752,446!"),n=(0,1,0),flat=.5,outline=5,halo=0,**WD)
    # porta
    D=closed(T("752,446! 1012,446! 1012,1092! 752,1092!"))
    p.shape(D,inks={'N':(.40,.35),'Y':.45,'R':.12},n=(1,.03,0),gap=7,t0=.24,t1=1.0,cross=.7,flat=.42,tone=[(B("960,440 1020,440 1020,1130 960,1130",20),.25),(B("740,440 1020,440 1020,480 740,480",12),.35)],outline=6,halo=2)
    for x in (804,856,908,960): p.ink([T([(x,448),(x+1,1090)])],5,(0,0))
    r=rng(4)
    for i in range(16):
        x=r.choice([778,830,882,934,986])+r.uniform(-10,10); y=r.uniform(740,1080); l=r.uniform(40,100); p.ink([T([(x,y),(x+5,y+l*.5),(x,y+l)]) if 1 else 0],2.8,(.3,.4))
    p.ink([T(ell(830,900,11,17)),T(ell(934,1000,10,15))],3,(0,0)); 
    for y in (500,1000):
        p.shape(T(f"752,{y}! 1006,{y}! 1006,{y+40}! 752,{y+40}!") if y>600 else T("752,1006! 1006,1006! 1006,1046! 752,1046!"),inks={'N':(.40,.35),'Y':.45,'R':.12},n=(0,1,0),flat=.45,gap=7,outline=4.5,halo=2,cross=None)
    for x in (778,830,882,934,986): p.fillK(T(ell(x,1026,5,5)))
    # il cuore, e chi c'e' dentro
    H=T(tf("0,-46! 14,-84 50,-104 90,-92 108,-54 96,-10 60,40 0,96! -60,40 -96,-10 -108,-54 -90,-92 -50,-104 -14,-84",882,606,1.0))
    H=closed(H); p.shape(H,inks={'N':1,'B':.9},flat=1.2,gap=4,t0=0,t1=.5,duty=1,n=(0,1,0),cross=None,outline=7,halo=0); p.fillK(H)
    p.ink([T(tf("-96,-14 -60,36 0,92 60,36 98,-14",882,614))],4,(.2,.2),K=0) if 0 else None
    for x,rx in ((844,30),(912,32)):
        p.shape(T(ell(x,588,rx,34)),inks={'W':1},flat=0,lines=False,outline=0,halo=0); p.fillK(T(ell(x-13,598,11,13))); p.white(T(ell(x-17,592,4,4)))
    for q in ("812,582! 822,556 846,546 870,556 876,574! 846,566","880,574! 890,554 914,544 938,554 948,582! 914,566"): p.shape(T(q),inks={'P':.6,'R':.1},flat=.4,gap=5,n=(.1,1,0),outline=3,halo=0,cross=None)
    # maniglia di spago, gancio
    p.strand([T("778,800 766,830 778,856 794,832 780,802")],8,3,(0,0),inks={'Y':.6,'N':.1})
    # tetto
    p.shape(T("880,196! 1112,352! 1096,392! 880,250! 668,392! 648,352!"),inks={'R':(.62,.2),'N':(.35,.3),'Y':.4},n=(1,.6,0),flat=.4,gap=7,outline=6,halo=5,cross=.8,t0=.25)
    p.shape(T("880,254! 1012,340! 1012,412! 752,412! 752,338!"),n=(1,.02,0),flat=.55,outline=5,halo=0,**WD)
    for x in (800,840,880,922,966): p.ink([T([(x,300 if x in(800,840,922,966) else 262),(x,410)])],4,(0,0))
    p.shape(T(ell(880,346,22,22)),inks={'N':1,'B':.9},flat=1.1,gap=4,t0=0,t1=.5,duty=1,outline=5,halo=0,cross=None); p.fillK(T(ell(880,346,18,18)))
def band(p,c,v,w=0,style=None):
    """nastro di carta: penna larga lungo c, spostata del vettore v (che puo' cambiare); dritto e rovescio"""
    q=resamp(c,220) if isinstance(c,str) else c; t=np.gradient(q,axis=0); u=np.linspace(0,1,len(q))[:,None]; V=np.array(v[0])*(1-u)+np.array(v[1])*u
    sg=np.sign(t[:,0]*V[:,1]-t[:,1]*V[:,0]); i=0; seg=[]
    while i<len(q)-1:
        j=i
        while j<len(q)-1 and sg[j]==sg[i]: j+=1
        seg.append((i,j,sg[i])); i=j
    for i,j,s in seg:
        if j-i<3: continue
        A=q[i:j+1]; P=np.vstack([A,(A+V[i:j+1])[::-1]])
        p.shape(P,inks={'W':1} if s<0 else {'W':.8,'N':.22,'B':.08},n=(1,.2,.3),flat=.34 if s<0 else .62,gap=8,t0=.4,cross=None,outline=4.4,halo=3)
    return q,V
def paper(p):
    # il nastro che non finisce piu' e il rotolo che rimbalza
    band(p,"250,930 150,880 60,850 26,910 76,980 122,1036 90,1090 34,1120 16,1176 40,1226 106,1256 200,1266",((10,74),(66,-38)))
def roll(p):
    x,y=196,1332
    p.shape("120,1398 200,1384 330,1388 352,1400 250,1414 140,1410",inks={'R':.5,'Y':.7,'N':.7},flat=.85,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    c=np.array([(x+62*math.cos(t),y+66*math.sin(t)) for t in np.linspace(0,2*np.pi,60)[:-1]]); V=np.array((66,-38)); d=c@np.array((-V[1],V[0])); a,b=int(d.argmax()),int(d.argmin())
    m=len(c); f1=[c[(b+k)%m] for k in range((a-b)%m+1)]; f2=[c[(a+k)%m]+V for k in range((b-a)%m+1)]
    if np.dot(np.mean(f2,0)-(x,y),V)<np.dot(np.mean(f1,0)-(x,y),V): f1=[c[(a+k)%m] for k in range((b-a)%m+1)]; f2=[c[(b+k)%m]+V for k in range((a-b)%m+1)]
    p.shape(np.array(f1+f2),inks={'W':(1,-.3),'N':(0,.35)},n=(.5,1,.1),gap=8,t0=.34,cross=.9,outline=5.5,halo=4)
    p.shape(c,inks={'W':1,'N':.05},flat=.2,lines=False,outline=5.5,halo=0); p.shape(ell(x,y,22,24),inks={'N':.9,'Y':.5},flat=.9,gap=5,outline=4.5,halo=0)
    p.ink([ell(x,y,48,51)[3:40],ell(x,y,35,38)[20:44]],3,(.2,.2))
def man(p):
    B=p.blob
    p.shape("400,1352 560,1338 760,1336 850,1352 780,1374 600,1380 440,1372",inks={'R':.5,'Y':.7,'N':.7},flat=.85,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    # polvere della sgommata
    dust=dict(inks={'W':(.95,-.5),'Y':(.12,.25),'N':(0,.35)},n=(.3,1,.4),gap=7,t0=.42,cross=None,outline=5,halo=4)
    for (x,y,a,b),n,sd in (((420,1268,26,17),6,3),((474,1298,38,24),7,4),((556,1322,56,34),9,5)):
        p.shape(lobed(ell(x,y,a,b),n,sd,.95,.25),**dust); p.ink([ell(x-a*.3,y-b*.1,a*.3,b*.42)[4:32]] if a<40 else [ell(x-a*.45,y,a*.28,b*.42)[4:32],ell(x+a*.3,y-b*.2,a*.28,b*.42)[4:32]],4,(.1,.4))
    # braccio lontano (parte alta), dietro al corpo
    c="560,640 650,700 712,776"; w=[110,104,92]; P=tube(c,w); p.shape(P,n=(.2,1,.4),outline=5.5,halo=5,**PJ); paint(p,along(c,w,(-.62,-.05,.52)),12,ST,clip=P)
    # gamba lontana: prima lo stinco, poi la coscia
    p.shape(tube("680,1250 682,1322",[50,46]),n=(.1,1,.4),outline=5,halo=3,**SK); slip(p,674,1354,0,1.0)
    c="622,1030 652,1150 678,1284"; w=[112,110,122]; P=tube(c,w,(1,.12)); p.shape(P,n=(.1,1,.3),outline=5.5,halo=4,**PJ); paint(p,along(c,w,(-.62,-.08,.48)),12,ST,clip=P); p.outline(P,5)
    c="470,870 566,962 628,1056"; w=[140,130,118]; P=tube(c,w); p.shape(P,n=(.6,1,.4),outline=5.5,halo=4,mix=(.75,.35),**PJ); paint(p,along(c,w,(-.6,-.05,.5)),12,ST,clip=P); p.outline(P,5)
    # gamba vicina che scalcia
    foot(p)
    c="530,1070 396,1100 272,1108"; w=[112,108,116]; P=tube(c,w,(1,.12)); p.shape(P,n=(.4,1,.4),outline=5.5,halo=4,**PJ); paint(p,along(c,w,(-.55,0,.55)),12,ST,clip=P); p.outline(P,5)
    TH=closed("330,800 214,822 136,870 106,950 128,1022 200,1056 290,1058 376,1078 446,1118 516,1134 572,1104 580,1040 536,980 505,920 490,850")
    p.shape(TH,n=(.4,1,.3),outline=6,halo=5,tone=[(B("420,1060 560,1060 560,1130 440,1130",16),-.2)],**PJ)
    paint(p,between("214,822 136,870 106,950 128,1022 200,1056 290,1058 376,1078 446,1118 500,1132","470,840 500,920 536,980 580,1040 574,1090",(.14,.32,.50,.68,.86)),13,ST,clip=TH); p.outline(TH,6)
    p.ink(["540,1010 556,1040 558,1070","470,1060 490,1086 520,1100"],4,(.2,.5))
    # giacca
    J=closed("430,552 352,600 304,690 268,780 216,852! 256,902 350,932 460,938 560,922 640,880! 674,830 678,760 650,680 600,600 540,556")
    p.shape(J,n=(.12,1,.16),outline=6,halo=5,tone=[(B("280,860 640,860 600,950 300,950",26),-.22),(B("620,640 700,740 700,900 600,900",24),.12)],**PJ)
    paint(p,between("400,560 320,680 268,780 216,870","560,560 640,680 676,770 644,890",(.10,.27,.44,.61,.76,.91)),14,ST,clip=J); p.outline(J,6)
    p.ink(["560,560 622,660 652,770 640,840 612,900"],5,(.05,.05))
    for x,y in ((604,630),(636,716),(630,868)): p.shape(ell(x-8,y,11,12),inks={'R':.9,'Y':.3},lines=False,outline=3.6,halo=1)
    p.ink(["590,850 540,880 470,884","300,860 270,880 240,884"],4,(.2,.6))
    # avambraccio lontano: la mano sulla pancia
    c="712,770 668,816 612,838"; w=[96,86,76]; P=tube(c,w,(1,.1)); p.shape(P,n=(.4,1,.4),outline=5.5,halo=5,**PJ); paint(p,along(c,w,(-.5,.05,.6)),12,ST,clip=P); p.outline(P,5)
    hand(p,606,826,1.02,8,True)
    # braccio vicino, gomito in fuori, mano sul punto critico
    c="386,640 276,682 190,744"; w=[128,116,104]; c2="188,744 206,808 232,858"
    P2=tube(c2,[104,90,82],(1,.1)); p.shape(P2,n=(.2,1,.4),outline=5.5,halo=5,**PJ); paint(p,along(c2,[104,90,82],(-.5,0,.5)),12,ST,clip=P2); p.outline(P2,5)
    hand(p,240,866,1.05,84,False)
    P=tube(c,w); p.shape(P,n=(.4,1,.4),outline=5.5,halo=5,**PJ); paint(p,along(c,w,(-.55,0,.55)),13,ST,clip=P); p.outline(P,5.5)
    head(p)
def slip(p,x,y,rot,s,flip=False):
    """ciabatta di panno col pompon; aperta dietro"""
    T=lambda q:tf(q,x,y,s,rot,flip); G=dict(inks={'G':(.75,.3),'B':(.2,.3)},n=(.2,1,.6),gap=7,t0=.2,t1=1.0,cross=.55)
    if rot: p.shape(T("-66,-6! -40,-18 0,-22 20,-20! 20,4! -66,6!"),inks={'Y':.7,'N':.3},flat=.4,gap=5,n=(0,1,0),outline=5,halo=4,cross=None)
    p.shape(T("6,2! 0,-26 10,-52! 34,-62 74,-54 116,-32 130,-2! 126,10! 10,10!" if rot else "-52,-10! -46,-40 -20,-50 20,-60 70,-52 116,-30 130,-2! 126,10! -50,10!"),outline=5.5,halo=4,**G)
    if rot: p.ink([T("16,-46 8,-24 14,4")],5,(.1,.1))
    p.shape(T("-68,2! 134,2! 128,18! -62,18!" if rot else "-54,2! 132,2! 128,14! -52,14!"),inks={'N':.8,'R':.5,'Y':.3},flat=.7,gap=5,n=(0,1,0),outline=4,halo=0,cross=None)
    p.shape(T(ell(66 if rot else 88,-60 if rot else -46,18,16)),inks={'R':.95,'Y':.3},gap=5,outline=4,halo=2)
def foot(p):
    # piede nudo, preso per aria: pianta verso sinistra, dita in giu'
    k=dict(SK,gap=6.5); T=lambda q:tf(q,222,1118,1.0,14)
    p.shape(T(tube("40,0 0,2",[60,62])),n=(.1,1,.4),outline=5,halo=3,**k)
    for (x,y),w,l in (((10,92),22,20),((-6,98),22,22),((-22,100),23,24),((-40,98),25,26),((-60,92),36,34)): p.shape(T(tube([(x,y-20),(x+3,y+l*.6),(x+8,y+l)],[w,w,w*.95])),n=(.1,1,.4),outline=4.4,halo=2,**k)
    F=closed(T("24,-30 -24,-34 -62,-22 -74,6 -66,40 -72,74 -74,100 -40,108 0,106 22,90 28,50 30,20")); p.shape(F,n=(.5,1,.4),outline=0,halo=0,**k)
    p.ink([T("6,-34 -30,-34 -62,-22 -74,6 -66,40 -74,78 -78,104"),T("22,98 28,60 34,24")],5.5,(.05,.1))
def hand(p,x,y,s,rot,flip):
    """mano di dorso, polso nell'origine, dita verso destra"""
    T=lambda q:tf(q,x,y,s,rot,flip); k=dict(SK,gap=6.5,outline=5,halo=3,n=(.1,1,.4))
    p.shape(T(tube("36,-34 72,-68 108,-88 132,-88",[44,42,36,26])),**k)
    F=[("84,42 120,60 146,80",(36,36,30)),("94,20 142,32 176,46",(39,39,32)),("98,-6 148,-4 188,6",(40,39,32)),("92,-32 142,-36 180,-32",(38,37,31))]
    for q,w in F: p.shape(T(tube(q,w)),**k)
    p.shape(T("-10,-36 26,-48 62,-52 96,-46 112,-22 112,10 102,38 80,54 46,52 12,44 -12,34"),tone=[(p.blob([closed(T("78,-54 116,-40 122,30 96,60 74,56"))],10),-.6)],**dict(k,outline=0,halo=0))
    p.ink([T("-8,-37 26,-49 44,-52"),T("-10,36 14,45 46,54 82,58"),T("62,-52 84,-52 98,-46")],5,(.05,.3))
    p.ink([T(q) for q in ("104,-44 112,-32 108,-20","110,-18 118,-6 112,6","108,12 114,22 106,34")],4,(.3,.3))
    p.ink([T(q) for q in ("88,-32 96,-28 96,-20","92,-6 100,-2 98,6","88,20 94,24 92,32")],3.2,(.3,.3))
    for x_,y_,a in ((172,-32,2),(180,5,10),(167,44,16),(139,74,28),(125,-89,2)): p.shape(T(ell(x_,y_,9,9.5,a)),inks={'P':.25,'W':.6},outline=3,halo=0,lines=False)
def head(p):
    B=p.blob; O=(512,386); T=lambda s:tf(s,O[0],O[1],1.06,7); b=lambda s,r:B([closed(T(s))],r)
    # collo e colletto
    p.shape("428,520 440,600 500,634 566,600 580,520",outline=5,halo=3,n=(.1,1,.4),tone=[(B("420,510 590,510 590,580 420,580",12),.4)],**SK)
    p.shape("416,556! 450,610 520,640! 480,676 452,690! 408,640 392,590!",n=(1,.4,.4),**dict(PJ,outline=5.5,halo=3)); p.shape("590,552! 574,606 524,640! 560,668 596,676! 622,626 616,580!",n=(1,-.4,.4),**dict(PJ,outline=5.5,halo=3))
    # berretto da notte: la coda vola
    cap=dict(inks={'B':(.80,.2),'G':(.2,.2),'N':(.05,.3)},gap=8,t0=.22,t1=1.0,duty=.7,cross=.55)
    # testa
    F=closed(T("-20,-160 70,-150 116,-100 124,-40 120,10 134,60 138,104 116,142 74,172 14,178 -50,158 -102,104 -122,30 -122,-60 -90,-130"))
    p.shape(F,n=(.1,1,.3),outline=6.5,halo=5,tone=[(b("-110,60 -40,40 0,120 -20,170 -90,130",18),.18),(b("-40,-70 30,-80 40,0 -30,10",12),.12)],tint={'G':b("-100,40 -20,30 0,100 -60,140",22)*.10,'R':b("-90,40 -30,40 -20,90 -80,96",22)*.12},**SK)
    p.ink([T(q) for q in ("-40,60 -24,96 -34,134","-54,58 -44,96 -52,124","96,140 60,152 20,150")],4,(.2,.5))
    # ciuffo dietro l'orecchio
    H=closed(T("-104,-112! -128,-96 -150,-100! -146,-78 -166,-66! -150,-52 -160,-32! -132,-40 -100,-36! -84,-70")); p.shape(H,inks={'N':.95,'R':.4},n=(.6,1,.3),gap=5.5,t0=.1,outline=5,halo=3,cross=None); p.ink([T("-100,-96 -120,-86 -138,-88"),T("-100,-76 -126,-68 -146,-66"),T("-100,-56 -124,-50 -142,-42")],2.6,(.2,.5),K=0)
    # orecchio
    p.shape(T("-90,-30 -118,-54 -146,-40 -150,0 -132,36 -106,48 -88,30"),n=(.1,1,.4),outline=5,halo=3,**SK); p.ink([T("-100,-22 -124,-32 -136,-6 -124,18"),T("-108,2 -118,10 -108,24")],3.8,(.2,.5))
    # occhi a palla
    for cx,cy,rx,ry in ((98,-46,30,42),(14,-40,46,50)):
        p.shape(T(ell(cx,cy+3,rx+9,ry+10)),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.14)],**SK)
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=0,lines=False,outline=5.5,halo=2)
        p.fillK(T(ell(cx+rx*.45,cy+4,8.5,10))); 
        p.ink([T([(cx-rx+2,cy+8),(cx-rx+14,cy+4),(cx-rx+22,cy+8)]),T([(cx-rx*.6,cy+ry*.7),(cx-rx*.4,cy+ry*.45)])],2,(0,.7))
    p.ink([T("-36,8 -8,26 34,20"),T("-26,26 0,40 30,34")],4,(.3,.4))
    # sopracciglia: disperate
    for q in ("70,-112! 40,-124 0,-112 -40,-84! -46,-98 -10,-134 44,-146 74,-134!","92,-134! 112,-128 128,-104 134,-84! 144,-104 128,-142 98,-152!"): p.shape(T(q),inks={'N':.95,'R':.4},flat=.8,gap=5,n=(.6,1,0),t0=.1,outline=4,halo=2,cross=None)
    # denti stretti
    M=closed(T("-34,92! -10,76 40,80 90,74 140,80! 146,100 134,124! 90,130 40,136 -8,128 -32,112!")); p.shape(M,inks={'W':1},flat=.05,lines=False,outline=7,halo=3)
    p.ink([T("-32,104 10,106 60,108 110,102 140,100")],5,(.1,.1)); p.ink([T([(x,77-(1 if x>60 else 0)),(x+2,106),(x-1,131)]) for x in (-12,14,40,66,92,116)],4,(.05,.05))
    p.ink([T("-46,84 -38,92 -34,112 -44,122")],5,(.3,.3))
    # naso lungo a uncino
    N=closed(T("58,-46 74,-20 116,-10 168,8 196,34 192,58 166,66 140,54 112,60 82,62 58,46 52,10"))
    p.shape(N,inks={'P':(.42,.35),'R':(.22,.34),'Y':.12},n=(.1,1,.6),gap=6.5,t0=.42,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("60,-40 76,-20 116,-10 168,8 197,34 192,58 166,67 140,55"),T("146,54 120,64 88,64 62,48 60,28 74,18")],6,(.2,.25)); p.fillK(T(ell(136,50,11,6,10))); p.white(T(ell(160,18,11,5,24)))
    # berretto
    K=lambda q:T(tf(q,-4,-34,1.0,-4))
    tail=closed(K("50,-236 -30,-262 -110,-256 -176,-226 -222,-162 -240,-98! -204,-100 -176,-130 -146,-140 -128,-104 -60,-104 60,-150 120,-180"))
    p.shape(tail,n=(.5,1,.4),outline=6.5,halo=5,**cap)
    p.ink([K("-126,-112 -130,-160 -160,-196"),K("-40,-240 -84,-200 -90,-150"),K("40,-226 24,-190 30,-160"),K("-150,-150 -190,-150 -226,-134")],4,(.2,.6))
    p.shape(K(ell(-228,-76,36,34)),inks={'W':1,'N':(0,.3)},n=(.4,1,.5),gap=6,outline=5.5,halo=4,t0=.45); p.ink([K("-242,-90 -230,-78 -234,-62"),K("-216,-92 -214,-78 -204,-70")],3.6,(.2,.4))
    p.shape(K("-138,-76 -146,-112 -80,-140 0,-150 80,-154 134,-146 140,-116 80,-116 0,-110 -80,-98"),inks={'W':(1,-.3),'N':(0,.3)},n=(1,.2,.3),gap=8,t0=.4,outline=6,halo=4)
    # ciabatta che vola
    slip(p,92,640,-52,.95); p.strand(["38,736 44,776 68,804","74,728 88,768 118,792"],7,2.6,(.05,.6),inks={'W':1})
    # sudore
    for x,y,a,k in ((-190,-40,200,1.0),(-210,40,185,1.2),(-180,110,165,.9),(176,-110,-40,.9),(-150,-150,0,0)):
        if k: p.shape(T(tf('-20,0 -8,-13 10,-10 34,0! 10,10 -8,13',x,y,k,a+180)),inks={'W':1,'B':.16},flat=.15,lines=False,outline=4,halo=2)

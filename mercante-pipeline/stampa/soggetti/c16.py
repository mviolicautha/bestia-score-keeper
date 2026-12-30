"""Allopiato."""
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
PALE=dict(inks={'P':(.24,.30),'G':(.05,.03),'Y':(.14,.04),'R':(0,.10)},gap=7,t0=.52,t1=1.18,duty=.6,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=7.5,t0=.40,t1=1.15,duty=.62,cross=.88)
NAVY=dict(inks={'B':(.86,.14),'R':(.10,.12),'N':(.05,.3)},gap=8,t0=.30,t1=1.05,duty=.66,cross=.6)
RED=dict(inks={'R':(.92,.15),'Y':.35},gap=8,t0=.32,t1=1.05,duty=.66,cross=.65)
MX,MY=610,680   # la bocca: da li' parte tutto
def draw(S):
    p=Press(1080,1440,S,seed=16)
    back(p); chatter(p); chair(p); legs(p); man(p); woman(p); spit(p)
    return p
def back(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    a=np.arctan2(yy-MY,xx-MX); r=np.hypot(xx-MX,yy-MY); R=r*(1+.045*np.sin(a*14+r/120))
    st=np.clip((np.abs(((R/118)%1)-.5)-.25)*30+.5,0,1); d=np.clip(r/900,0,1)
    p.shape(full,inks={'Y':.30+.52*st,'R':.03+.30*st+.12*d*st,'W':.3*(1-st)},flat=0,tone=[(.16+.28*d+.16*st,1)],gap=9,cross=None,outline=0,halo=0,t0=.16,duty=.62,wob=.25,
            phi=lambda X,Y,Z:np.hypot(X-MX,Y-MY)*(1+.045*np.sin(np.arctan2(Y-MY,X-MX)*14+np.hypot(X-MX,Y-MY)/120))/9)
    # brick floor
    FL=closed("-30,1212! 1110,1212! 1110,1470! -30,1470!"); VX,VY=540,860
    p.shape(FL,inks={'R':.62,'Y':.55,'N':.18},flat=.42,tone=[(p.blob("0,1200 1080,1200 1080,1250 0,1250",20),.25)],n=(0,1,0),gap=9,t0=.3,cross=None,outline=5,halo=3)
    ys=[1212,1246,1290,1346,1416]
    for i,y in enumerate(ys[1:]): p.ink([f"-20,{y} 540,{y} 1100,{y}"],4,(0,0))
    for i in range(5):
        y0=ys[i]; y1=(ys+[1439])[i+1]
        for k in range(-14,15):
            q=(k+(.5 if i%2 else 0))*.30
            if 0<VX+q*(y0-VY)<1080: p.ink([[(VX+q*(y0-VY),y0),(VX+q*(y1-VY),y1)]],4,(0,0))
def chatter(p):
    ck=dict(inks={'W':.95,'Y':.06})
    def scroll(P0,P1,P2,r,up,w,turns=5.6):
        u=np.linspace(0,1,40)[:,None]; A,B,C=[np.array(q,float) for q in (P0,P1,P2)]; q=(1-u)**2*A+2*u*(1-u)*B+u*u*C
        t=q[-1]-q[-3]; h=math.atan2(t[1],t[0]); a=np.linspace(0,turns,64); k=r*(1-a/(turns*1.18)); pts=[q[-1]]; st=a[1]
        for i in range(1,64): hh=h+up*a[i]; pts.append(pts[-1]+np.array((math.cos(hh),math.sin(hh)))*k[i]*st)
        p.strand([np.vstack([q,np.array(pts[1:])])],w,3.4,(.35,.35),**ck)
    scroll((560,600),(500,430),(330,400),62,1,20); scroll((570,570),(560,360),(420,190),58,-1,18); scroll((585,560),(610,330),(560,110),44,-1,15)
    scroll((545,640),(400,520),(170,470),50,1,18);
def spit(p):
    for x,y,a,k in ((486,742,200,1.0),(452,800,215,.8),(505,820,225,.8),(470,680,185,.7)): p.shape(tf('-16,0 -6,-10 8,-8 26,0! 8,8 -6,10',x,y,k,a),inks={'W':1,'B':.12},flat=.15,lines=False,outline=4,halo=2)
def chair(p):
    wd=dict(inks={'N':(.55,.3),'R':(.45,.1),'Y':.5},gap=6.5,t0=.28,t1=1.0,cross=.6,outline=5,halo=3)
    sh=dict(inks={'R':.6,'Y':.6,'N':.7},flat=.85,gap=7,n=(.05,1,0),cross=.45,n2=(1,.25,0),outline=0,halo=0,t0=.1)
    p.shape("60,1372 240,1346 460,1350 620,1376 640,1396 460,1408 200,1408 80,1396",**sh)
    p.shape("660,1380 860,1350 1090,1350 1090,1440 760,1430",**sh)
    for x in (128,436): p.shape(tube([(x,1180),(x+(2 if x>300 else -2),1366)],[26,24,22]),n=(.1,1,.4),**wd)
    for x,l in ((140,-10),(424,10)): p.shape(tube([(x+l,664),(x+l*.6,820),(x,1190)],[24,26,28,28]),n=(.1,1,.4),**wd); p.shape(ell(x+l,650,17,20),**wd)
    for y in (720,836,950): p.shape(f"138,{y}! 200,{y-10} 282,{y-14} 364,{y-10} 428,{y}! 428,{y+42}! 364,{y+34} 282,{y+30} 200,{y+34} 138,{y+42}!",n=(.1,1,.2),**wd)
    p.shape("132,1284! 440,1284! 440,1304! 132,1304!",n=(0,1,.3),**wd)
    st=closed("106,1172! 180,1160 390,1160 460,1172! 466,1206 456,1222! 380,1232 190,1232 110,1222! 100,1200")
    p.shape(st,inks={'Y':(.7,.2),'N':(.05,.3)},n=(.05,1,.4),gap=6,t0=.2,outline=5.5,halo=3); p.ink(["118,1186 282,1178 450,1186"],3,(.1,.1))
TR=dict(inks={'G':(.72,.3),'B':(.20,.3),'Y':.12},gap=7.5,t0=.30,t1=1.05,duty=.66,cross=.65,outline=5.5,halo=4)
def legs(p):
    # legs dropped forward, soles to the audience
    for f in (0,1):
        T=lambda q:tf(q,0,0,1,0,bool(f),(283,0))
        S_=lambda q:T(tf(q,176,1330,1.0,-14))
        p.shape(T("286,1130 220,1122 160,1134 120,1166 116,1210 132,1262 146,1318! 180,1330 214,1318! 226,1266 246,1222 292,1206"),n=(-.1 if not f else .1,1,.5),**TR)
        p.ink([T(q) for q in ("132,1196 170,1222 222,1208","140,1230 176,1246 220,1234","150,1160 186,1150 230,1156")],4,(.2,.5))
        p.shape(S_("-44,40 -56,-10 -50,-56 -22,-88 16,-90 46,-62 54,-14 44,40 30,72 -30,72"),inks={'N':(.75,.3),'R':.35,'Y':.25},n=(.2,1,.5),gap=6.5,t0=.16,t1=1,outline=5.5,halo=4,cross=.5)
        p.shape(S_("-34,34 -46,-10 -40,-50 -18,-72 12,-74 36,-52 44,-12 34,34 30,62 0,74 -30,62"),inks={'N':(.34,.3),'Y':.55,'R':.18},n=(.1,1,.3),gap=7,t0=.45,outline=4.5,halo=0,cross=None)
        p.ink([S_("-36,26 0,34 36,26")],5,(.05,.05)); p.shape(S_("-30,36! 0,42 30,36! 26,60 0,70 -26,60"),inks={'N':.8,'R':.3},flat=.7,gap=5,n=(0,1,0),outline=3,halo=0,cross=None)
        if f==0:
            p.fillK(np.array(closed(S_("-20,-34 0,-52 22,-36 20,-10 0,2 -20,-10")))); p.shape(S_(ell(1,-24,15,17)),n=(.1,1,.4),outline=0,halo=0,**PALE); p.ink([S_("-8,-32 1,-37 10,-32")],3,(.2,.2))
        else: p.ink([S_(f"{a},{b} {a+9},{b+2}") for a,b in ((-22,-40),(-6,-46),(12,-40),(-22,-20),(-4,-24),(14,-20),(-18,0),(2,-2),(18,0))],4,(0,0))
def limp(p,o,ang,flip,k,skin):
    """a hand that has given up: hanging from the wrist, fingers down"""
    T=lambda s:tf(s,o[0],o[1],k,ang,flip); fk=dict(skin,gap=6,outline=4.4,halo=2.5)
    p.shape(T(tube("20,10 44,34 54,62 48,90",[28,27,26,18])),**fk)
    for q,w in (("26,64 32,96 32,122 30,140",(25,25,21,17)),("9,72 12,108 12,140 14,160",(27,27,23,19)),("-10,72 -13,110 -13,140 -8,162",(27,27,23,19)),("-28,64 -36,98 -36,126 -28,146",(25,25,21,17))): p.shape(T(tube(q,w)),**fk)
    p.shape(T("-16,-14 16,-14 28,14 40,44 38,78 18,86 -2,90 -22,86 -40,74 -38,40 -26,12"),outline=0,halo=0,tone=[(p.blob([closed(T("-44,60 44,60 40,96 -40,96"))],9),-.6)],**{k_:v for k_,v in fk.items() if k_ not in ('outline','halo')})
    p.ink([T("-16,-12 -26,12 -38,40 -40,74"),T("16,-12 28,14 40,44 38,72")],4.4,(.05,.2)); p.ink([T(q) for q in ("-30,66 -22,44 -12,24","-10,74 -8,50 -4,30","9,74 8,50 5,30","26,66 20,44 12,26")],3,(.2,.6))
    p.ink([T(q) for q in ("-42,104 -34,108 -26,104","-22,116 -13,121 -4,116","3,116 12,120 21,115","22,102 31,106 40,101")],3,(.3,.3))
def man(p):
    B=p.blob
    # shirt, slid down like a sack
    p.shape("206,884 160,914 132,986 142,1080 168,1168 282,1190 396,1168 424,1080 432,980 404,910 356,884 282,868",n=(.05,1,.45),outline=5.5,halo=4,**SH)
    p.ink(["282,930 276,1010 286,1080 282,1180","180,1010 230,1040 270,1040","176,1090 226,1110 268,1104","390,1010 340,1044 300,1046","396,1090 346,1112 300,1108"],3.6,(.2,.5))
    for y in (980,1060): p.shape(ell(292,y,8,8),inks={'W':.9},flat=.2,lines=False,outline=3.4,halo=1)
    for q in ("200,892 186,1000 190,1090 206,1176","366,892 386,1000 380,1090 362,1176"): p.strand([q],19,3.6,(0,0),inks={'R':.92,'Y':.35})
    p.shape("158,1150! 220,1176 282,1182 344,1176 406,1150! 414,1186! 344,1212 282,1216 220,1212 150,1186!",n=(.05,1,.4),**TR)
    # arms: nobody is using them
    for f in (0,1):
        T=lambda q:tf(q,0,0,1,0,bool(f),(283,0)); wx,wy=(74,1160)
        p.shape(T(tube([(80,1050),(68,1106),(72,1172)],[58,54,40,36])),n=(.1,1,.35),outline=5,halo=4,**PALE)
        limp(p,T([(wx-2,1172)])[0][:2],6 if not f else -6,bool(f),.86,PALE) if f==0 else limp(p,T([(wx-2,1172)])[0][:2],-6,True,.86,PALE)
        p.shape(T("210,892 156,894 104,944 64,1006 34,1056 64,1094 116,1088 138,1050 172,1010 204,968"),n=(.15 if not f else -.15,1,.5),outline=5.5,halo=4,**SH)
        p.shape(T("26,1046! 74,1066 128,1062! 132,1094! 78,1106 26,1086!"),n=(.1,1,.4),**dict(SH,outline=5,halo=2))
        p.ink([T(q) for q in ("168,920 130,962 104,1000","150,980 122,1012 104,1044","84,1010 74,1034 70,1052")],3.6,(.2,.6))
    # neck and open collar
    p.shape("236,800 232,880 250,912 284,924 318,908 330,876 330,800",outline=5,halo=2,tone=[(B("220,800 340,800 340,872 220,872",12),.4)],**PALE)
    p.shape("226,866! 250,900 286,932! 262,956 238,962! 204,914 200,884!",n=(1,.4,.4),**dict(SH,outline=5,halo=3)); p.shape("336,862! 318,898 288,932! 312,952 336,956! 364,908 366,880!",n=(1,-.4,.4),**dict(SH,outline=5,halo=3))
    mhead(p)
def mhead(p):
    T=lambda s:tf(s,262,734,1.0,-19); B=p.blob; b=lambda s,r:B([closed(T(s))],r)
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f)))
        p.shape(U("-92,-34 -118,-62 -146,-52 -148,-10 -132,26 -98,30"),outline=5,halo=4,**PALE); p.ink([U("-100,-26 -124,-44 -134,-18 -118,10")],3.8,(.2,.5))
    F=closed(T("0,-140 66,-128 102,-74 104,-10 100,50 84,104 44,142 0,152 -44,142 -84,104 -100,50 -104,-10 -102,-74 -66,-128"))
    p.shape(F,n=(.1,1,.3),outline=6.5,halo=4,tone=[(b("-86,30 -46,30 -40,90 -70,100",12),.12),(b("20,40 84,-40 90,60 60,120 20,130",22),-.16)],tint={'G':b("-90,20 -40,30 -40,100 -80,100",18)*.05+b("90,20 40,30 40,100 80,100",18)*.05},**PALE)
    # spinning eyes
    for s,(cx,cy,r,ph) in ((-1,(-45,-26,40,0)),(1,(46,-30,44,2.2))):
        p.shape(T(ell(cx,cy+4,r+10,r+11)),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.12)],**PALE)
        p.shape(T(ell(cx,cy,r,r)),inks={'W':1},flat=.05,lines=False,outline=5,halo=2)
        a=np.linspace(0,5.2*np.pi,120); q=np.c_[cx+(1.5+(r-7)*a/a[-1])*np.cos(s*a+ph),cy+(1.5+(r-7)*a/a[-1])*np.sin(s*a+ph)]
        p.ink([T(q)],6.4 if not p.simple else 4.4,(.03,.1))
        p.ink([T([(cx-s*30,cy+r-2),(cx,cy+r+17),(cx+s*34,cy+r-4)]),T([(cx-s*20,cy+r+18),(cx+s*4,cy+r+28),(cx+s*26,cy+r+14)])],4,(.3,.4))
        P=closed(T([(s*20,-98,1),(s*50,-108),(s*88,-84),(s*98,-62,1),(s*70,-74),(s*44,-82)])); p.shape(P,inks={'N':.95,'R':.35},flat=.8,gap=5,n=(.6,1,0),t0=.1,outline=4,halo=2,cross=None)
    # mouth adrift, tongue out
    p.fillK(closed(T("-46,92 -20,82 10,82 40,94 46,112 24,130 -14,132 -42,116")))
    p.shape(T("-30,88! -22,86 -8,84 8,84 18,87! 16,97! -4,96 -26,99!"),inks={'W':1},flat=.05,lines=False,outline=2.4,halo=0)
    p.ink([T("-54,86 -46,94 -20,82 10,82 40,94 50,90")],5,(.25,.25))
    tg=closed(T("-30,112 -8,104 14,110 22,136 14,178 2,206 -18,208 -34,186 -36,146"))
    p.shape(tg,inks={'R':(.55,.35),'P':.6},n=(.1,1,.5),gap=6,t0=.4,outline=5,halo=3); p.ink([T("-8,118 -8,150 -14,184")],3.6,(.2,.4))
    # nose
    N=closed(T("0,-40 -14,4 -36,18 -40,44 -22,60 0,64 22,60 40,44 36,18 14,4"))
    p.shape(N,inks={'P':(.52,.3),'R':(.22,.38)},n=(.1,1,.6),gap=6.5,t0=.4,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("-8,-34 -15,4 -38,18 -41,44 -22,60 0,65 22,60 41,44 36,18 20,6")],5.4,(.2,.2)); p.ink([T("-18,58 -9,50 0,54"),T("6,57 15,50 24,54")],4,(.2,.2)); p.white(T(ell(-18,22,6,8,15)))
    r=rng(3); h=[]
    for i in range(60):
        x=r.uniform(-76,76); y=r.uniform(104,144)
        if x*x/7000+y*y/22000<1 and abs(x+4)>38: h.append(T([(x,y),(x+r.uniform(-2,2),y+6)]))
    p.ink(h,2.6,(.2,.5),clip=F)
    # hair blown flat by the talk: everything streams to the left
    H=closed("186,622! 236,588 300,584 350,606 374,640! 346,634 330,650! 312,628 290,640! 262,622 240,644! 214,640 196,676! 176,668 160,704! 140,690 104,712 78,706! 104,690 112,676! 84,680 50,664! 92,656 108,640! 76,634 56,612! 104,622 130,614! 108,596 100,576! 146,600 186,602!")
    p.shape(H,inks={'N':.9,'R':.5,'Y':.2},n=(1,.3,.5),gap=6,t0=.10,t1=.8,duty=.8,cross=.4,outline=5.5,halo=3)
    p.ink(comb(["360,628 280,600 190,612 110,590","350,622 270,612 180,628 84,626","330,632 250,622 170,650 76,668","240,634 200,640 150,680 100,704"],16,2,trim=.3),2.8,(.2,.6),clip=H,K=0)
    # in at one ear, out at the other
    ck=dict(inks={'W':.95,'Y':.06})
    p.strand(["548,700 500,640 440,618 410,650 404,690"],20,3.6,(.3,.05),**ck)
    p.strand(["124,790 96,800 66,828 40,870 52,906 86,900 88,872 66,868"],14,3.4,(.05,.4),**ck)
def woman(p):
    B=p.blob
    # dress
    p.shape("780,850 700,900 640,960 612,1040 634,1120 690,1176 660,1250 640,1360 640,1470! 1110,1470! 1110,900 1000,850 900,830",n=(.1,1,.4),outline=6.5,halo=5,**NAVY)
    r=rng(6)
    for i in range(9):
        for j in range(12):
            x=650+j*46+(i%2)*23; y=900+i*62
            if x>1066: continue
            if y<1180 and x>680+max(0,960-y)*.6 or y>=1180 and x>860: p.shape(ell(x,y,6.5,6.5,0,16),inks={'Y':.85,'W':.2},lines=False,outline=0,halo=1.5)
    p.shape("700,1170! 780,1196 870,1192! 900,1300 906,1470! 620,1470! 626,1360 650,1240",n=(.1,1,.4),outline=5.5,halo=3,**SH); p.ink(["760,1200 740,1300 744,1440","820,1204 830,1320 826,1440","712,1200 686,1300 680,1430"],3.8,(.1,.5))
    p.ink(["650,1090 700,1130 770,1130"],5,(.2,.6))
    # neck
    p.shape("800,760 790,860 770,900 820,950 920,940 990,880 1000,700",outline=5,halo=2,tone=[(B("780,760 920,760 900,880 770,890",18),.45)],**SK)
    p.ink(["800,880 850,910 910,900","790,850 840,880 890,874"],4,(.2,.6))
    p.shape("756,890! 800,944 880,956 960,920 1020,850! 1060,900 1000,980 880,1016 790,996 736,930!",n=(.1,1,.5),outline=5.5,halo=3,**SH)
    face(p); arm(p)
def face(p):
    B=p.blob
    # knot of the scarf behind
    p.shape("990,570! 1040,580 1080,640 1100,740! 1056,716 1020,738! 1010,660 976,600!",n=(1,.5,.4),outline=5.5,halo=4,**RED); p.shape("986,580! 1016,640 1020,720 992,810! 964,776 930,790! 950,700 960,610!",n=(1,.2,.4),outline=5.5,halo=4,**RED)
    F=closed("700,240 650,290 630,340 606,384 560,430 534,484! 560,500 590,500 596,524 566,560 540,640 540,740 566,820 590,850 570,890 584,936 640,964 730,950 830,900 910,820 950,700 950,500 900,300 800,230")
    p.shape(F,n=(.1,1,.28),outline=6.5,halo=5,tone=[(B("840,560 920,540 930,760 840,860 780,900 640,940 600,900 760,860 850,740",24),-.20),(B("600,900 740,890 740,960 600,960",16),-.25),(B("690,420 800,420 830,560 760,560",26),-.14)],tint={'R':B("770,460 850,440 880,540 800,580",26)*.62},**SK)
    # the trumpet: lips, then the abyss
    M=closed("588,548 660,530 750,566 806,650 806,740 750,820 670,850 604,838 566,790 548,700 556,600")
    lip=closed("576,520 660,498 768,540 838,646 838,752 772,850 676,884 594,868 544,800 522,700 532,590")
    p.shape(lip,inks={'R':(.80,.2),'P':.4,'Y':.15},n=(.3,1,.7),gap=7,t0=.34,cross=.8,outline=6,halo=3)
    p.fillK(M); clip=M
    p.shape("610,560 664,544 726,566 716,606! 690,592! 684,612! 652,600! 648,618! 618,606! 606,616! 584,604! 590,566!",inks={'W':1,'Y':.10},flat=.15,lines=False,outline=3.4,halo=0)
    p.shape("600,822 606,786! 632,796! 640,776! 668,790! 672,834 640,838",inks={'W':1,'Y':.10},flat=.15,lines=False,outline=3.4,halo=0)
    p.shape("756,640 772,644 776,676 766,700 752,690 748,664",inks={'R':.75,'P':.5},flat=.3,lines=False,outline=3.4,halo=0)
    p.shape("784,760 750,740 706,720 664,690 620,684 584,704 592,736 636,752 670,786 710,812 746,806",inks={'R':(.62,.35),'P':.6},n=(.4,1,.5),gap=7,t0=.36,cross=.8,outline=5,halo=0); p.ink(["612,712 660,722 710,760 748,776"],4,(.2,.4))
    p.outline(M,4.5)
    # cheek pulled by the shout
    p.ink(["846,560 880,640 878,750 846,830","870,590 900,660 896,740","600,900 620,910 640,908","620,506 600,508 584,500"],4.6,(.25,.5))
    # nostril, wart with its three hairs
    p.ink(["634,470 620,452 598,456 592,478 606,494"],5,(.2,.4)); p.fillK(ell(580,486,10,5.5,-12))
    p.shape(ell(640,926,13,12),n=(.1,1,.4),outline=4,halo=2,**SK); p.ink(["634,934 622,952 626,968","640,936 638,956 646,972","646,934 656,948 670,954"],3.6,(0,.6))
    p.white("572,436 588,424 594,440 574,460")
    # eye: wide, lid painted, brow through the roof
    e=ell(704,386,44,38,-8); p.shape(ell(706,390,60,54,-8),outline=0,halo=0,n=(.1,1,.3),tone=[(1,.12)],**SK)
    p.shape(e,inks={'W':1},flat=.1,lines=False,outline=5,halo=2); p.shape(ell(680,394,19,21),inks={'G':.8,'Y':.4},flat=.6,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(ell(677,395,10,11)); p.white(ell(671,389,4.5,5))
    p.shape("656,372! 672,346 706,336 740,346 758,378! 730,364 704,360 676,364",inks={'B':.6,'G':.35},n=(.1,1,.4),gap=6,t0=.3,outline=4.5,halo=0,cross=None)
    p.ink(["752,368 772,356 780,342","756,376 778,370 792,360","744,358 758,342 762,330"],5,(0,.5)); p.ink(["664,428 700,440 744,424","680,446 712,454 744,444"],4,(.3,.4))
    p.shape("640,326! 650,292 690,270 742,274 786,308! 738,298 694,298 664,312",inks={'N':.95,'R':.35},flat=.75,gap=5,n=(.6,1,0),t0=.1,outline=4,halo=2,cross=None)
    # ear and hoop
    p.shape("900,470 930,440 962,452 966,500 944,550 918,570 900,540",n=(.1,1,.4),outline=5,halo=4,**SK); p.ink(["912,484 936,464 948,490 930,530"],4,(.2,.4))
    c=ell(926,618,34,42); p.strand([np.vstack([c,c[:1]])],10,3.4,(0,0),inks={'O':.9,'Y':.6})
    # headscarf
    S_=closed("664,268! 652,226 676,160 740,98 840,60 950,80 1034,160 1062,290 1056,430 1030,560! 990,590 962,572! 966,500 950,446 906,420 870,340 806,256 730,226! 696,240")
    p.shape(S_,n=(.35,1,.5),outline=6.5,halo=5,**RED)
    p.ink(["1000,560 1000,430 960,300 890,210","1010,560 1032,420 1016,290 960,190","988,560 970,460 920,370"],4,(.05,.6))
    for x,y in ((720,190),(790,130),(780,220),(870,120),(860,210),(950,150),(935,250),(1005,230),(985,350),(925,330),(1024,430)): p.shape(ell(x,y,13,13),inks={'W':1},lines=False,outline=3,halo=0)
    p.shape(ell(1000,584,27,24,20),n=(.4,1,.5),outline=5.5,halo=3,**RED)
    p.strand(["676,262 640,226 600,232 590,266 612,284 628,268"],12,3.2,(.02,.5),inks={"N":.35,"W":.4})
def arm(p):
    """mano a borsa: ma che vuoi, ma che ne sai, ora te lo dico io"""
    B=p.blob
    p.shape(tube("668,1182 708,1216 760,1244 850,1262",[70,84,104,124]),n=(.5,1,.35),outline=5.5,halo=4,**SK)
    p.shape("900,930 1000,950 1050,1040 1040,1180 990,1290 900,1330 830,1318! 800,1270 806,1200 836,1168! 850,1080 860,980",n=(.12,1,.5),outline=6.5,halo=5,**NAVY)
    for x,y in ((930,990),(980,1030),(920,1070),(990,1110),(930,1150),(980,1200),(900,1230),(940,1270)): p.shape(ell(x,y,6.5,6.5,0,16),inks={'Y':.85,'W':.2},lines=False,outline=0,halo=1.5)
    p.shape("838,1156! 866,1172 850,1250 852,1324! 820,1326 800,1312 804,1230",n=(1,.1,.3),outline=5.5,halo=3,**SH)
    k=dict(SK,gap=6.5,outline=5.5,halo=3)
    T=lambda s:tf(s,662,1176,.98,-12)
    # four fingers and a thumb, all meeting in one point
    p.shape(T(tube("18,-70 26,-116 20,-160 2,-200",[42,42,36,22])),**k); p.shape(T(tube("-20,-70 -28,-120 -22,-162 -6,-200",[42,42,36,22])),**k)
    p.shape(T(tube("48,-56 64,-100 52,-148 14,-190",[42,42,36,22])),**k); p.shape(T(tube("-48,-50 -68,-98 -56,-148 -18,-190",[42,43,37,23])),**k)
    p.shape(T("-46,14 -70,-20 -68,-62 -40,-82 0,-84 40,-80 68,-58 70,-20 58,10 40,30 10,36 -20,30"),outline=0,halo=0,**{a:v for a,v in k.items() if a not in('outline','halo')})
    p.ink([T("-20,34 -50,14 -71,-20 -68,-62"),T("68,-60 72,-20 62,4 70,16")],6,(.15,.2)); p.ink([T("-10,34 10,44 30,42"),T("40,2 54,-4 62,-16")],3.6,(.3,.4))
    p.shape(T(tube("-26,14 -18,-50 -10,-104 -4,-158",[62,56,44,28])),**k)
    p.shape(T(ell(-5,-148,11,14)),inks={'P':.25,'W':.6},outline=3.2,halo=0,lines=False); p.ink([T("-30,-92 -14,-88 6,-94"),T("-76,-104 -66,-98 -54,-102"),T("48,-102 60,-98 74,-104"),T("20,-12 34,-30 40,-54")],3.8,(.2,.4))

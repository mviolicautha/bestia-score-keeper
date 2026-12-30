"""I Chiocchi."""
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
SK=dict(inks={'P':(.52,.36),'R':(.03,.22)},gap=7.5,t0=.46,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=8,t0=.40,t1=1.15,duty=.62,cross=.88)
OCR=dict(inks={'Y':(.82,.12),'R':(.10,.26),'N':(0,.2)},gap=8.5,t0=.34,t1=1.08,duty=.66,cross=.7)
JN=dict(inks={'B':(.72,.25),'G':(.12,.1),'N':(.05,.25)},gap=8,t0=.30,t1=1.05,duty=.66,cross=.62)
BRD=dict(inks={'N':(.62,.3),'R':(.42,.25),'Y':.35},gap=7,t0=.30,t1=1.0,duty=.7,cross=.6)
WOOD=dict(inks={'Y':(.62,.15),'N':(.30,.35),'R':(.10,.12)},gap=7,t0=.28,t1=1.02,duty=.66,cross=.65)
BOOT=dict(inks={'N':(.80,.3),'R':.45,'Y':.2},gap=6.5,t0=.18,t1=1.0,cross=.5)
OX,OY,OA,OB,OR=520,404,414,100,-7   # la giostra attorno al bernoccolo
def orb(t,k=1.0):
    return tuple(tf(np.array([[OA*k*math.cos(t),OB*k*math.sin(t)]]),OX,OY,1,OR)[0])
def draw(S):
    p=Press(1080,1440,S,seed=39)
    room(p); barrel(p); ladder(p); ring(p,0); legs(p); torso(p); head(p); ring(p,1); fiasco(p); arms(p); bits(p)
    return p
def room(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; B=p.blob
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); r=np.hypot(xx-520,(yy-520)*.85); d=np.clip((r-180)/620,0,1)
    p.shape(full,inks={'B':.42+.30*d,'R':.22+.10*d,'N':.02+.20*d},flat=0,tone=[(.12+.46*d,1)],gap=9,cross=.62,outline=0,halo=0,t0=.15,duty=.62,n=(0,1,0),wob=.5)
    g=rng(4); y=70; k=0      # cellar stones
    while y<1190:
        h=g.uniform(92,124); x=-60-g.uniform(0,90)
        while x<1100:
            w=g.uniform(130,220); q=[(x+8,y+8),(x+w*.5,y+4+g.uniform(-3,3)),(x+w-8,y+8),(x+w-5,y+h*.5),(x+w-9,y+h-8),(x+w*.5,y+h-4+g.uniform(-3,3)),(x+8,y+h-8),(x+4,y+h*.5)]
            C=closed(q); p.ink([np.vstack([C,C[:1]])],4.2,(0,0))
            p.ink([[(x+14,y+h-18),(x+13,y+18),(x+w*.6,y+13)]],3.4,(.2,.5),K=0)
            if g.random()<.5: a,b=x+w*g.uniform(.3,.6),y+h*g.uniform(.4,.7); p.ink([[(a,b),(a+14,b+5),(a+30,b+2)]],3.4,(.3,.4))
            x+=w
        y+=h
    p.shape("-30,-40! 1110,-40! 1110,58! 760,66 400,56 -30,68!",n=(0,1,.35),outline=6,halo=4,**WOOD); p.ink(["-20,20 300,26 620,14 1100,24","-20,44 240,40 500,48 900,40 1100,46"],3.6,(.1,.1))
    FL=closed("-30,1176! 1110,1176! 1110,1500! -30,1500!"); VX,VY=540,820
    p.shape(FL,inks={'R':.60,'Y':.58,'N':.15},flat=.36,tone=[(B("0,1160 1080,1160 1080,1216 0,1216",18),.35)],n=(0,1,0),gap=9,t0=.3,cross=None,outline=5.5,halo=3)
    ys=[1176,1214,1262,1324,1404]
    for y in ys[1:]: p.ink([f"-20,{y} 540,{y} 1100,{y}"],4,(0,0))
    for i,y0 in enumerate(ys):
        y1=(ys+[1450])[i+1]
        for k in range(-14,15):
            q=(k+(.5 if i%2 else 0))*.30
            if -40<VX+q*(y0-VY)<1120: p.ink([[(VX+q*(y0-VY),y0),(VX+q*(y1-VY),y1)]],4,(0,0))
def barrel(p):
    B=p.blob
    p.shape("-60,1180! -40,1096! 250,1096! 300,1200! -60,1200!",n=(0,1,.2),outline=5.5,halo=4,**dict(WOOD,mix=(.7,.4)))
    c=(70,860); H=dict(inks={'B':(.55,.3),'N':(.45,.3)},gap=6,t0=.22,cross=.5)
    p.shape(ell(*c,262,270),n=(.4,1,.8),outline=6.5,halo=5,**H)
    D=ell(*c,232,240); p.shape(D,n=(1,0,.05),outline=5,halo=0,tone=[(B([ell(c[0]+30,c[1]+60,240,240)],40),.22)],**dict(WOOD,t0=.34))
    p.ink([[(x,c[1]-math.sqrt(max(0,240**2-((x-c[0])*240/232)**2))+3),(x+2,c[1]),(x,c[1]+math.sqrt(max(0,240**2-((x-c[0])*240/232)**2))-3)] for x in (10,72,134,196,250)],5,(0,0))
    p.shape(f"-180,{c[1]-26}! 299,{c[1]-26}! 299,{c[1]+26}! -180,{c[1]+26}!",n=(0,1,.4),outline=5,halo=2,**WOOD)
def rung(p,A,Z,b):
    """un piolo spezzato in due: ognuna delle meta' pende dal suo montante"""
    A,Z=np.array(A,float),np.array(Z,float); r=rng(int(A[1])); L=np.hypot(*(Z-A))
    for q,s in ((A,1),(Z,-1)):
        e=np.array((s*L*.44,b)); u=e/np.hypot(*e); m=np.array((-u[1],u[0])); w=15; E=q+e
        P=[(*(q-u*14-m*w),1),(*(q-u*14+m*w),1),(*(E+m*w-u*10),1),(*(E+m*w*.4+u*r.uniform(16,30)),1),(*(E+m*w*.1-u*6),1),(*(E-m*w*.35+u*r.uniform(22,38)),1),(*(E-m*w*.6-u*2),1),(*(E-m*w+u*8),1)]
        p.shape(P,n=(.1,1,.6),outline=5,halo=4,**dict(WOOD,inks={'Y':(.72,.12),'N':(.12,.32),'R':(.06,.1)}))
def ladder(p):
    a=lambda y:(790+(1216-y)*.045,y); b=lambda y:(1010+(1216-y)*.012,y)
    p.shape("770,1206 900,1196 1090,1204 1090,1232 860,1236",inks={'R':.5,'Y':.6,'N':.7},flat=.85,gap=7,n=(.05,1,0),cross=.45,outline=0,halo=0,t0=.1)
    for i,y in enumerate((150,318,486,654,822,990)): rung(p,a(y),b(y),(66,50,72,46,64,56)[i])
    rs=lambda f:np.vstack([[np.array(f(y))+(-19,0) for y in (30,300,600,900,1222)],[np.array(f(y))+(19,0) for y in (1222,900,600,300,30)]])
    for f in (a,b):
        Q=rs(f); p.shape([(x,y,i in (0,4,5,9)) for i,(x,y) in enumerate(Q)],n=(.15,1,.7),outline=6,halo=4,**WOOD)
        p.ink([[np.array(f(y))+(d,0) for y in (60,240,420)] for d in (4,)]+[[np.array(f(y))+(-5,0) for y in (560,760,980)]],3.2,(.2,.4))
        for y in (150,318,486,654,822,990): p.fillK(ell(*f(y),5,5))
def star(p,x,y,R,rot=0):
    q=[]
    for i in range(10): t=math.radians(rot-90+36*i); r=R if i%2==0 else R*.46; q.append((x+r*math.cos(t),y+r*math.sin(t),1))
    p.shape(q,inks={'Y':.95,'R':.12},n=(1,.6,.3),gap=6,t0=.42,cross=None,outline=5.5,halo=5)
def bird(p,x,y,k,flip,rot=0,up=True):
    """canarino di giostra: guarda a destra, flip per l'altro verso"""
    T=lambda s:tf(s,x,y,k,rot,flip); f=dict(inks={'W':(1,-.4),'B':(.02,.3),'N':(0,.2)},gap=6,t0=.40,cross=.8,outline=5,halo=4)
    p.shape(T("-44,-6! -84,-26 -104,-18! -92,-6! -104,6! -84,10 -46,12!"),n=(.2,1,.3),**f)
    p.shape(T("-6,-22 -30,-70 -66,-88! -58,-66! -78,-58! -58,-40! -66,-26! -30,-8") if up else T("0,10 -20,50 -56,76! -52,52! -72,48! -54,30! -62,18! -26,0"),n=(1,.5,.3),**dict(f,inks={'W':.8,'B':(.22,.3)}))
    p.shape(T("-54,2 -34,-22 4,-28 26,-52 60,-50 78,-22 66,8 36,30 -4,34 -38,22"),n=(.1,1,.15),tone=[(1,-.10)],**f)
    p.shape(T("72,-34! 112,-20! 74,-10! 68,-22"),inks={'R':.85,'Y':.5},flat=.2,lines=False,outline=4,halo=2); p.ink([T("74,-22 98,-20")],3,(0,.3))
    p.shape(T(ell(52,-30,13,14)),inks={'W':1},flat=.05,lines=False,outline=3.6,halo=0); p.fillK(T(ell(56,-28,6,7)))
    p.shape(T("6,-14 -14,-34 -50,-40! -44,-24! -58,-14! -38,-2! -44,10! -10,10") if up else T("10,-18 -10,-30 -44,-18! -34,-8! -50,4! -28,8! -34,20! 2,8"),n=(1,.6,.4),**dict(f,inks={'W':.8,'B':(.14,.3)}))
def ring(p,front):
    tr={'W':.95,'Y':.12}
    seg=lambda a,b:np.array([orb(math.radians(t)) for t in np.linspace(a,b,30)])
    if not front:
        p.strand([seg(196,214),seg(282,290),seg(322,346)],7,2.8,(.25,.25),inks=tr)
        bird(p,*orb(math.radians(303)),.78,False,14,False); star(p,*orb(math.radians(222)),36,-14)
    else:
        p.strand([seg(18,44),seg(66,88),seg(120,134)],8,3,(.25,.25),inks=tr)
        bird(p,*orb(math.radians(4)),1.12,True,-66); bird(p,*orb(math.radians(102)),1.06,True,-3,True); bird(p,*orb(math.radians(176)),1.08,False,-72,True)
        star(p,*orb(math.radians(52)),50,14); star(p,*orb(math.radians(142)),46,-10)
def boot(p,o,rot,k=1.0,flip=False):
    T=lambda s:tf(s,o[0],o[1],k,rot,flip)
    p.shape(T("38,-44! 6,-34 -34,-42! -44,-12 -76,-2 -112,10 -126,36 -116,58! 44,60! 48,10"),n=(.2,1,.4),outline=5.5,halo=4,**BOOT)
    p.shape(T("-122,54! 46,56! 46,76! 12,76! 8,66! -20,68! -118,72!"),inks={'N':1,'B':.4},flat=.95,gap=5,outline=4,halo=0)
    p.ink([T("-40,-4 -30,10 -34,30"),T("-108,26 -90,16 -70,22")],3.8,(.2,.4)); p.strand([T("-46,-18 -30,-26 -16,-22"),T("-60,-6 -42,-10 -28,-4")],5.5,2.4,(.05,.05),inks={'Y':.5,'W':.4})
def legs(p):
    p.shape("40,1330 200,1290 540,1240 880,1290 1040,1326 1060,1360 860,1374 540,1330 240,1378 50,1368",inks={'R':.5,'Y':.6,'N':.7},flat=.85,gap=7,n=(.05,1,0),cross=.45,n2=(1,.25,0),outline=0,halo=0,t0=.1)
    for f in (0,1):
        T=lambda s:tf(s,0,0,1,0,bool(f),(530,0))
        p.shape(T(tube("230,1284 180,1294 140,1300",[74,70,62])),inks={'R':(.85,.15),'Y':.35},n=(1,.1,.5),gap=6.5,t0=.3,outline=5,halo=3); p.ink([T("206,1254 214,1290 204,1326"),T("184,1262 192,1296 182,1328")],4,(.2,.2))
        boot(p,T([(136,1300)])[0][:2],74 if not f else -80,1.12,bool(f))
        p.shape(T("520,1150 420,1130 330,1160 250,1216 200,1246! 214,1290 222,1342! 320,1336 440,1310 540,1280"),n=(-.1 if not f else .1,1,.4),outline=6,halo=4,**JN); p.ink([T(q) for q in ("222,1258 236,1296 238,1330","330,1190 356,1220 352,1262","360,1174 392,1200 396,1240")],4.4,(.2,.5))
    p=Shift(p,46,16); P=closed("664,1206! 736,1212! 730,1272! 660,1264!"); p.shape(P,inks={'R':.80,'Y':.4},n=(1,.2,0),flat=.3,gap=8,t0=.2,outline=4,halo=0,cross=None)
    p.ink([[(664+dx,y),(652+dx,y+1)] for dx,y in ((2,1222),(0,1242),(-1,1258))]+[[(728,y),(742,y+1)] for y in (1226,1246,1262)]+[[(x,1202),(x-1,1216)] for x in (680,700,720)]+[[(x,1262),(x-1,1276)] for x in (676,696,716)],4,(0,0))
def torso(p):
    B=p.blob
    C=closed("420,880 350,906 312,980 316,1090 340,1200 430,1226 530,1232 640,1226 720,1200 746,1090 748,980 706,906 636,880")
    p.shape(C,n=(.05,1,.1),outline=6,halo=4,tone=[(B("300,1130 760,1130 760,1260 300,1260",20),-.35)],**OCR)
    pl={'R':.75,'Y':.7}; paint(p,["300,960 530,990 760,960","310,1060 530,1090 760,1060","320,1150 530,1180 760,1150"],10,pl,C,.8); paint(p,["400,880 384,1040 400,1220","470,880 462,1040 470,1230","600,880 604,1040 600,1230","672,880 684,1040 660,1220"],10,pl,C,.8)
    p.strand(["400,888 380,1010 396,1206"],22,3.8,(0,0),inks={'B':.75,'N':.15}); p.strand(["664,888 686,1010 664,1206"],22,3.8,(0,0),inks={'B':.75,'N':.15})
def head(p):
    B=p.blob; T=lambda s:tf(s,512,680,1.10,-5); b=lambda s,r:B([closed(T(s))],r)
    for f in (0,1):
        U=lambda s:T(tf(s,0,0,1,0,bool(f)))
        p.shape(U("-130,-40 -156,-66 -186,-54 -190,-8 -172,34 -134,40"),outline=5.5,halo=4,n=(.1,1,.4),**SK); p.ink([U("-140,-34 -164,-46 -176,-18 -158,14"),U("-146,-10 -156,-8 -152,10")],4,(.2,.5))
        # side tufts
        p.shape(U("-118,-96! -142,-104 -166,-128! -166,-104! -196,-106! -178,-84! -204,-70! -170,-60 -150,-40 -128,-24! -120,-60"),n=(1,.5,.4),outline=5,halo=3,**BRD)
    F=closed(T("0,-172 80,-164 128,-116 144,-40 142,40 120,120 60,160 0,170 -60,160 -120,120 -142,40 -144,-40 -128,-116 -80,-164"))
    ch=b("-110,30 -50,20 -40,80 -100,90",18)+b("110,30 50,20 40,80 100,90",18)
    p.shape(F,n=(.1,1,.3),outline=6.5,halo=4,tone=[(b("-90,-170 90,-170 80,-120 -80,-120",12),.35),(ch,-.1)],tint={'R':ch*.4+b("-90,-180 90,-180 80,-120 -80,-120",16)*.35},**SK)
    p.ink([T(q) for q in ("-96,-104 -50,-116 0,-112 50,-118 98,-106","-80,-84 -40,-94 0,-90 44,-96 84,-86")],4.4,(.25,.4))
    bump(p,T,b)
    # eyes having a private meeting
    for s,rx,ry in ((-1,45,48),(1,40,42)):
        cx=s*50; cy=-22
        p.shape(T(ell(cx,cy+4,rx+11,ry+12)),outline=0,halo=0,n=(.1,1,.2),tone=[(1,.10)],**SK)
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=.06,lines=False,outline=5.5,halo=2)
        x,y=cx-s*(rx-19),cy+(8 if s<0 else -4); p.shape(T(ell(x,y,17,18)),inks={'N':.7,'Y':.5,'R':.3},flat=.5,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(x,y,9,9.5))); p.white(T(ell(x-5,y-5,4,4)))
        p.ink([T([(cx-s*30,cy+ry+6),(cx+s*4,cy+ry+20),(cx+s*38,cy+ry)])],4.4,(.3,.4))
    p.shape(T("-98,-32! -92,-60 -66,-76 -34,-74 -8,-50 -3,-30! -40,-38 -70,-38"),n=(.1,1,.4),outline=5,halo=0,**SK)
    for s,dy in ((-1,-4),(1,-22)): p.shape(T([(s*12,-78+dy,1),(s*30,-96+dy),(s*40,-90+dy,1),(s*56,-108+dy),(s*66,-98+dy,1),(s*92,-104+dy),(s*90,-90+dy,1),(s*108,-78+dy,1),(s*76,-80+dy),(s*42,-74+dy)]),n=(.5,1,.3),outline=5,halo=3,**BRD)
    # beard
    BD=closed(T("-140,10! -124,50 -96,74 -60,72 -20,84 20,84 60,72 96,74 124,50 140,10! 158,60 156,110! 170,120 172,146! 150,160 140,186! 148,200 142,220! 112,222 96,246! 94,262 82,276! 58,262 36,276! 24,292 4,300! -10,280 -36,282! -54,284 -70,270! -80,244 -104,236! -124,238 -138,222! -138,196 -152,180! -170,176 -176,156! -160,136 -164,112! -166,60"))
    p.shape(BD,n=(.15,1,.35),outline=6,halo=4,**BRD)
    p.ink(comb([T("-138,50 -150,110 -150,170"),T("-100,90 -120,160 -120,220"),T("-50,170 -66,220 -66,264"),T("0,180 0,230 2,280"),T("50,170 70,220 70,260"),T("100,90 124,160 122,212"),T("138,50 152,100 152,150")],34,5,trim=.3),3.4,(.2,.6),clip=BD)
    p.ink(comb([T("-120,70 -140,130 -140,180"),T("-20,190 -20,230 -20,270"),T("60,180 80,220 84,250"),T("120,70 146,120 148,150")],14,7,trim=.4),3,(.2,.6),clip=BD,K=0)
    # the smile of a man who has saved the essential
    M=closed(T("-66,112 -40,124 0,130 40,124 68,108 60,146 32,172 0,180 -34,172 -58,148")); p.fillK(M)
    for q in ("-46,122! -18,128! -20,150! -44,144!","10,130! 34,126! 34,148! 14,152!"): p.shape(T(q),inks={'W':1,'Y':.1},flat=.1,lines=False,outline=3,halo=0)
    p.shape(T("-34,164 -10,152 20,156 36,166 14,177 -10,177"),inks={'R':(.62,.2),'P':.5},flat=.35,lines=False,outline=3.4,halo=0); p.outline(M,5)
    for s in (-1,1):
        P=closed(T([(0,86,1),(s*36,74),(s*76,80),(s*112,64),(s*138,34,1),(s*142,74),(s*118,108),(s*76,122),(s*34,122),(0,108,1)])); p.shape(P,n=(.2*s,1,.5),outline=5.5,halo=3,**BRD)
        p.ink([T([(s*12,92),(s*50,88),(s*92,92),(s*130,66)]),T([(s*16,102),(s*56,104),(s*96,106)])],3.2,(.2,.5))
    N=closed(T("0,-30 14,0 22,34 44,52 46,82 24,104 0,108 -26,104 -48,82 -44,52 -22,34 -14,0"))
    p.shape(N,inks={'P':(.52,.3),'R':(.28,.42)},n=(.1,1,.6),gap=7,t0=.42,t1=1.1,duty=.6,cross=.85,outline=0,halo=0,puff=1.2)
    p.ink([T("-10,-26 -14,2 -23,34 -45,52 -49,82 -26,104 0,109 25,104 47,82 45,52 24,34 16,8")],5.6,(.2,.25)); p.ink([T("-20,100 -10,90 2,94"),T("8,97 18,88 28,94")],4.4,(.2,.2)); p.white(T(lens("-28,58 -18,48 -6,46",10)))
def bump(p,T,b):
    # the masterpiece
    p.shape(T("-150,-96 -166,-140 -140,-172 -104,-160 -90,-128 -110,-100"),inks={'P':(.45,.3),'R':(.34,.4)},n=(.2,1,.4),gap=6.5,t0=.42,cross=.85,outline=5,halo=3) if False else None
    K=closed(T("-92,-138 -134,-186 -156,-256 -138,-334 -82,-392 -4,-410 78,-390 136,-330 152,-252 130,-184 88,-138 40,-122 -40,-122"))
    skn=b('-150,-190 150,-190 120,-90 -120,-90',26)
    p.shape(K,inks={'P':.34+.22*skn,'R':np.clip(.62-.62*skn,0,1)},n=(.12,1,.35),gap=8,t0=.42,t1=1.15,duty=.62,cross=.85,outline=6.5,halo=6,tone=[(b("-140,-210 140,-210 100,-110 -100,-110",20),-.40)])
    p.white(T(lens("-112,-270 -96,-324 -58,-362",20))); p.white(T(ell(-34,-376,9,6,-14)))
    for r in (28,-58): p.shape(T(tf("-62,-20 -54,-22 54,-22 62,-20 68,0 62,20 54,22 -54,22 -62,20 -68,0",40,-314,1,r)),inks={'W':.85,'P':.28},n=(.2,1,.2),gap=7,t0=.6,cross=None,outline=4.6,halo=2)
    for x,y in ((-8,-8),(8,-8),(-8,8),(8,8)): p.fillK(T(tf(ell(x,y,2.8,2.8),40,-314,1,28)))
    p.ink([T(q) for q in ("-118,-150 -92,-122 -40,-110","112,-150 88,-124 44,-110")],5,(.2,.5))
    # the three hairs he had, carried up with the rest
    for q in ("-6,-404 -14,-440 -34,-462 -58,-462","0,-406 2,-446 14,-474 36,-486","8,-404 22,-432 48,-446 70,-440"): p.ink([T(q)],6.5,(.02,.6))
    # it throbs
    for i,a in enumerate((-164,-142,-120,-62,-42)):
        t=math.radians(a); r0,r1=182,(236 if i%2 else 214); p.strand([T([(r0*math.cos(t)*1.0,-262+r0*math.sin(t)*.98),((r0+r1)/2*math.cos(t),-262+(r0+r1)/2*math.sin(t)),(r1*math.cos(t),-262+r1*math.sin(t))])],11,3.2,(.1,.5),inks={'R':.8,'Y':.6})
def fiasco(p):
    B=p.blob; T=lambda s:tf(s,600,1112,1.12,13)
    gl=dict(inks={'G':(.66,.3),'Y':.3,'B':(.05,.3)},gap=6.5,t0=.34,cross=.7)
    p.shape(T("-26,-268! 26,-268! 28,-180 44,-130 84,-84 92,-40! -92,-40! -84,-84 -44,-130 -28,-180"),n=(.1,1,.5),outline=6,halo=5,**gl)
    p.shape(T("-30,-250! 30,-250! 32,-226! -32,-226!"),n=(0,1,.4),outline=5,halo=0,**gl); p.shape(T("-20,-268! 20,-268! 24,-306 -24,-306"),inks={'Y':.55,'N':.35},n=(1,.2,.5),gap=6,t0=.35,outline=5,halo=3)
    p.white(T(lens("-16,-216 -16,-170 -38,-116 -62,-84",11)))
    W=closed(T("-94,-60 -110,0 -104,60 -70,96 0,104 70,96 104,60 110,0 94,-60 50,-74 0,-70 -50,-74"))
    p.shape(W,inks={'Y':(.70,.2),'N':(.06,.3),'R':.05},n=(1,.05,.6),gap=9,t0=.26,t1=1.0,duty=.6,cross=.7,outline=6,halo=4)
    p.ink(comb([T("-88,-60 -104,0 -72,90"),T("-44,-70 -52,0 -34,100"),T("0,-68 0,0 0,102"),T("44,-70 52,0 34,100"),T("88,-60 104,0 72,90")],14,4,jit=.12,trim=.06),2.8,(.2,.3),clip=W)
    for q in ("-94,-52 0,-60 94,-52","-108,4 0,-6 108,4","-98,64 0,58 98,64"): p.strand([T(q)],13,3.2,(0,0),inks={'Y':.42,'W':.45})
def fingers(p,T,F,nails):
    k=dict(SK,gap=6.5,outline=5,halo=3)
    for q,w in F: p.shape(T(tube(q,w)),n=(.1,1,.4),**k)
    for x,y,a,b,r in nails: p.shape(T(ell(x,y,a,b,r)),inks={'P':.22,'W':.6},outline=0 if p.simple else 3,halo=0,lines=False)
def arms(p):
    pl={'R':.75,'Y':.7}
    # right arm (viewer's right): hand round the neck of the flask
    A=closed("690,896 756,922 814,1000 846,1088 836,1156 790,1180 736,1150 694,1104! 756,1040! 726,1000 700,960"); p.shape(A,n=(-.12,1,.3),outline=6,halo=5,**OCR); paint(p,["724,908 772,990 806,1100 800,1180","700,980 760,960 830,950","756,1070 800,1052 850,1044","740,1130 790,1130 850,1120"],10,pl,A,.8); p.ink(["764,1042 782,1062 788,1086","756,960 776,1000 784,1030","776,1140 800,1136 820,1120"],4.4,(.1,.6))
    p.shape(tube("722,1060 706,1024 688,980",[72,70,60],cap=(.1,1)),n=(.6,1,.4),outline=5.5,halo=4,**SK)
    p.shape("682,1104! 732,1086 774,1040! 758,1008! 712,1048 664,1072!",n=(.5,1,.4),**dict(SH,outline=5.5,halo=3))
    T=lambda s:tf(s,672,946,1.0,13)
    fingers(p,T,[("36,34 -4,40 -44,30",(40,40,34)),("38,4 -4,8 -48,0",(42,42,35)),("36,-26 -4,-24 -46,-32",(41,41,34)),("30,-52 -4,-54 -38,-62",(38,37,31))],[(-44,31,8,9,10),(-48,1,8,9,8),(-46,-31,8,9,8),(-38,-61,7,8,10)])
    p.shape(T("24,-66 48,-50 58,-10 54,40 30,56 14,44 12,-50"),outline=0,halo=0,n=(.1,1,.4),tone=[(1,-.15)],**dict(SK,gap=6.5)); p.ink([T("22,-72 48,-54 59,-12 56,30")],5.5,(.2,.2)); p.ink([T("22,-38 34,-40"),T("24,-10 38,-11"),T("24,20 38,20")],3.6,(.1,.5))
    # left arm, all the way round its belly
    p.shape(tube("350,1152 420,1158 494,1140",[88,82,66]),n=(.1,1,.3),tone=[(p.blob("340,1170 500,1170 500,1210 340,1210",10),-.25)],outline=5.5,halo=4,**SK)
    p.ink([[(x,y),(x+12,y+3),(x+22,y+9)] for x,y in ((424,1140),(436,1156),(424,1172),(448,1144),(452,1164),(466,1140))],3,(.1,.6))
    A=closed("372,892 306,920 262,990 236,1080 244,1158 300,1200 384,1206! 390,1100! 394,990 400,930")
    p.shape(A,n=(.12,1,.3),outline=6,halo=4,**OCR); paint(p,["340,900 300,1010 290,1100 316,1200","250,1010 320,1010 400,990","236,1100 310,1096 400,1086"],10,pl,A,.8); p.ink(["300,960 280,1010 272,1060","360,980 352,1040 356,1090","384,1130 350,1126 316,1140","384,1160 350,1164 330,1176"],4.4,(.1,.6))
    p.shape("374,1092! 396,1084 416,1092! 426,1150 416,1214! 394,1220 372,1212! 384,1150",n=(.6,1,.3),**dict(SH,outline=5.5,halo=3))
    T=lambda s:tf(s,500,1138,1.05,-4)
    fingers(p,T,[("10,-20 24,-54 52,-78",(40,37,30)),("52,40 88,48 116,46",(38,37,30)),("62,18 104,24 138,20",(42,40,32)),("64,-6 108,-6 146,-10",(42,41,33)),("56,-28 98,-34 134,-40",(40,39,31))],[(116,46,8,9,0),(138,20,8,9,0),(146,-10,8,9,0),(134,-40,8,9,-8),(50,-77,8,9,40)])
    p.shape(T("-22,-30 12,-42 50,-44 74,-26 78,10 66,50 40,60 4,52 -22,34"),outline=0,halo=0,n=(.1,1,.4),tone=[(1,-.15)],**dict(SK,gap=6.5)); p.ink([T("-24,34 4,54 40,62 60,56"),T("26,-46 46,-48 58,-42")],5.5,(.1,.3)); p.ink([T("66,-22 78,-18 76,-8"),T("72,4 82,8 78,18"),T("64,28 74,32 68,42"),T("20,-30 34,-22 40,-8")],3.8,(.3,.4))
def bits(p):
    w=dict(WOOD,inks={'Y':(.72,.12),'N':(.12,.32),'R':(.06,.1)},outline=5,halo=4)
    sh=dict(inks={'R':.5,'Y':.6,'N':.7},flat=.85,gap=7,n=(.05,1,0),cross=.45,outline=0,halo=0,t0=.1)
    for x,y,r,k in ((330,1396,-12,1.0),(770,1400,9,1.05)):
        p.shape(tf("-70,16 0,10 84,16 70,30 -40,30",x,y,k,r),**sh); p.shape(tf("-66,-14! 48,-15! 72,-22! 60,-6! 84,0! 58,4! 70,14! 46,14! -66,14! -60,6! -84,2! -62,-4!",x,y,k,r),n=(.1,1,.6),**w); p.ink([tf("-50,-2 0,-5 40,-2",x,y,k,r)],3.2,(.2,.4))

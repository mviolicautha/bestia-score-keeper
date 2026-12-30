"""La Cingomma."""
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
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli di nuvola attorno a una sagoma"""
    r=rng(seed); P=closed(path,3) if not isinstance(path,np.ndarray) else path
    ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]
    w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]; V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]
    out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        for i,t in enumerate(np.linspace(-.12,np.pi+.12,14)): 
            q=M-e*L*math.cos(t)+o*L*k*math.sin(t); out.append((q[0],q[1],i==0))
    return out
SK=dict(inks={'P':(.44,.34),'R':(.02,.18)},gap=7,t0=.50,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=7.5,t0=.40,t1=1.15,duty=.62,cross=.88)
SHO=dict(inks={'N':(.72,.3),'R':(.10,.1),'Y':.45},gap=7,t0=.30,t1=1.02,duty=.68,cross=.6)
BOOT=dict(inks={'N':(.80,.3),'R':.45,'Y':.2},gap=6.5,t0=.18,t1=1.0,cross=.5)
GIN=dict(inks={'Y':(.80,.12),'R':(.50,.35)},gap=6.5,t0=.30,t1=1.0,duty=.7,cross=.6)
BX,BY,BR=676,504,290
def draw(S):
    p=Press(1080,1440,S,seed=22)
    sky(p); land(p); body(p); bubble(p); head(p); picchio(Shift(p,0,36)); boot(p,(700,1262),32,1.0,True); near(p)
    return p
def cloud(p,path,n,seed,ln=()):
    p.shape(lobed(path,n,seed,.8),inks={'W':(1,-.35),'B':(.02,.28),'N':(0,.14)},n=(.25,1,.35),gap=8,t0=.42,t1=1.15,duty=.6,cross=None,outline=5,halo=4)
    if ln: p.ink(list(ln),4,(.2,.5))
def sky(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float); g=np.clip(yy/1150,0,1); d=np.hypot(xx-BX,yy-BY)
    p.shape(full,inks={'B':np.clip(.50-.52*g,0,1),'G':np.clip(.16-.16*g,0,1),'Y':np.clip((g-.45)*1.0,0,.55),'R':np.clip((g-.72)*.5,0,.2)},flat=0,tone=[(np.clip(.40-.34*g,0,1)+.16*np.clip(1-(d-BR)/120,0,1),1)],gap=9,cross=None,outline=0,halo=0,t0=.14,duty=.6,n=(0,1,0),wob=.6)
    cloud(p,"-40,380 60,330 160,350 230,400 200,440 60,450 -40,440",11,3)
    cloud(p,"900,850 980,810 1110,820 1110,900 980,910 890,890",9,5)
def land(p):
    B=p.blob
    p.shape("-30,1160! 120,1110 260,1100 420,1130 600,1140 780,1090 940,1080 1110,1110! 1110,1300! -30,1300!",inks={'B':(.42,.35),'G':.22,'Y':.12},n=(.25,1,.1),gap=7,t0=.3,outline=3.5,flat=.38,cross=.8)
    # borgo visto dall'alto
    def box(x,y,w,h):
        k=x+w*.62; p.shape(f"{x},{y}! {k},{y}! {k},{y+h}! {x},{y+h}!",inks={'Y':.2,'W':.4},flat=.1,outline=3,halo=0,lines=False)
        p.shape(f"{k},{y}! {x+w},{y+3}! {x+w},{y+h}! {k},{y+h}!",inks={'Y':.42,'N':.32},flat=.7,gap=5,n=(0,1,0),cross=None,outline=3,halo=0)
        p.shape(f"{x-4},{y+2}! {x+w*.3},{y-w*.30}! {x+w*.8},{y-w*.30}! {x+w+4},{y+5}!",inks={'R':.82,'Y':.6},flat=.45,gap=5,n=(1,.3,0),cross=None,outline=3,halo=0)
        p.fillK(closed(f"{x+w*.2},{y+12}! {x+w*.38},{y+12}! {x+w*.38},{y+26}! {x+w*.2},{y+26}!"))
    p.shape("700,1190! 780,1150 900,1128 1000,1140 1110,1170! 1110,1300! 700,1300!",inks={'G':.62,'Y':.42},flat=.5,gap=7,n=(.3,1,0),outline=3.5,cross=None,halo=0)
    p.shape("896,1010! 936,1010! 936,1140! 896,1140!",inks={'Y':.2,'W':.4},flat=.1,lines=False,outline=3,halo=2); p.shape("920,1010! 938,1012! 938,1140! 920,1140!",inks={'Y':.42,'N':.32},flat=.75,gap=5,n=(0,1,0),cross=None,outline=3,halo=0)
    p.shape("890,1012! 916,962! 944,1012!",inks={'R':.85,'Y':.6},flat=.4,lines=False,outline=3.4,halo=2); p.fillK(closed("903,1050! 903,1032 909,1024 915,1032 915,1050!"))
    for b in ((820,1110,56,50),(948,1098,60,52),(1016,1124,60,46),(866,1130,58,46),(930,1146,66,44)): box(*b)
    F=closed("-30,1240! 160,1196 400,1200 640,1216 860,1190 1110,1210! 1110,1500! -30,1500!")
    p.shape(F,inks={'Y':(.66,.1),'G':(.24,.2)},n=(-.1,1,.05),gap=9,t0=.3,outline=3.5,flat=.3,cross=None)
    # fields in strips
    for q,k in (("-30,1300! 200,1240 330,1236! 180,1330 -30,1400!",{'G':.62,'Y':.45}),("350,1236! 520,1230! 500,1330 420,1450! 120,1450! 260,1330",{'Y':.75,'R':.30}),("560,1232! 760,1222! 860,1300 980,1450! 620,1450! 580,1320",{'G':.55,'Y':.55}),("800,1220! 1110,1216! 1110,1390! 960,1330",{'Y':.80,'R':.16})):
        p.shape(q,inks=k,flat=.42,gap=9,n=(1,.25,0) if 'R' in k else (.2,1,0),t0=.25,cross=None,outline=3.4,halo=0)
    for x,y,h in ((770,1232,90),(806,1226,74),(1040,1250,84),(40,1262,86)): cypress(p,x,y,h*.24,h)
def near(p):
    cloud(p,"-50,1350 40,1300 130,1300 230,1340 300,1390 260,1440 60,1470 -50,1460",12,8,("60,1370 90,1352 120,1362","150,1392 184,1376 214,1390"))
    cloud(p,"840,1390 930,1340 1040,1340 1130,1370 1130,1480 900,1470 820,1440",11,12,("930,1396 960,1380 990,1390",))
def boot(p,o,rot,k=1.0,empty=False,flip=False):
    """scarpone: caviglia in (0,0), punta a sinistra"""
    T=lambda s:tf(s,o[0],o[1],k,rot,flip)
    p.shape(T("38,-44! 6,-34 -34,-42! -44,-12 -76,-2 -112,10 -126,36 -116,58! 44,60! 48,10"),n=(.2,1,.4),outline=5.5,halo=4,**BOOT)
    if empty: p.shape(T("38,-46 4,-56 -34,-44 2,-32"),inks={'N':1,'R':.4},flat=1,gap=5,outline=4.5,halo=0)
    p.shape(T("-122,54! 46,56! 46,72! 12,72! 8,66! -20,68! -118,70!"),inks={'N':1,'B':.4},flat=.95,gap=5,outline=4,halo=0)
    p.ink([T("-40,-4 -30,10 -34,30"),T("-108,26 -90,16 -70,22")],3.8,(.2,.4)); p.strand([T("-46,-18 -30,-26 -16,-22"),T("-60,-6 -42,-10 -28,-4")],5.5,2.4,(.05,.05),inks={'Y':.5,'W':.4})
    if empty: p.strand([T("-20,-30 -50,-60 -90,-62 -112,-84"),T("-14,-32 -24,-70 -6,-96 -20,-124")],6,2.6,(0,.2),inks={'Y':.5,'W':.4})
def splay(p,o,rot,flip=False,k=1.0):
    """mano spalancata: polso in (0,0), dita in su"""
    T=lambda s:tf(s,o[0],o[1],k,rot,flip); f=dict(SK,gap=6,outline=5,halo=3)
    for q,w in (("20,-20 48,-34 68,-56",(28,26,20)),("-20,-54 -44,-84 -62,-108",(25,23,18)),("-6,-62 -14,-98 -18,-128",(26,24,18)),("10,-62 16,-98 22,-124",(26,24,18)),("24,-52 42,-78 58,-98",(24,22,17))): p.shape(T(tube(q,w)),n=(.1,1,.4),**f)
    p.shape(T("-15,10 -26,-20 -32,-50 -16,-70 8,-74 30,-62 36,-36 26,-10 15,10"),n=(.1,1,.4),tone=[(1,-.12)],**dict(f,outline=0,halo=0))
    p.ink([T("-15,8 -26,-18 -33,-46"),T("15,8 22,-6 32,-18")],5.4,(.05,.2)); p.ink([T("-14,-20 0,-30 8,-48"),T("-20,-40 -4,-46 18,-44")],3.4,(.3,.4))
def body(p):
    B=p.blob
    # --- legs ---
    p.shape(tube("340,1130 296,1186 236,1212",[66,56,48]),n=(.4,1,.4),outline=5.5,halo=4,**SK)
    p.shape(tube("256,1206 216,1220 184,1236",[56,54,44]),n=(1,.2,.5),outline=5,halo=3,inks={'R':(.85,.15),'Y':.35},gap=6.5,t0=.3); p.ink(["238,1186 246,1212 236,1240","218,1192 226,1220 216,1246"],4,(.2,.2))
    boot(p,(170,1244),58,.92)
    p.shape(tube("424,1130 470,1196 472,1276",[68,56,46]),n=(.1,1,.4),outline=5.5,halo=4,**SK)
    for r in (35,-55): p.shape(tf("-24,-8 -20,-9 20,-9 24,-8 27,0 24,8 20,9 -20,9 -24,8 -27,0",474,1216,1,r),inks={'W':.9,'P':.25},flat=.1,lines=False,outline=3.8,halo=1)
    # the sock that lost its boot
    SO=dict(inks={'R':(.85,.15),'Y':.35},gap=6.5,t0=.3,t1=1.05,cross=.65)
    p.shape("446,1240 498,1240 502,1286 500,1330 470,1350 416,1372 382,1366 376,1344 400,1326 442,1308 450,1280",n=(.2,1,.4),outline=5.5,halo=4,**SO); p.ink(["448,1258 472,1264 500,1256","450,1274 476,1280 502,1272"],4,(.2,.2))
    p.shape(ell(388,1352,21,19,-20),n=(.1,1,.4),outline=4.5,halo=2,**SK); p.shape(ell(378,1350,8,10,-20),inks={'P':.2,'W':.6},lines=False,outline=2.8,halo=0)
    # --- shorts ---
    p.shape("300,1060! 280,1130 262,1172! 300,1196 346,1206! 384,1156! 400,1196! 440,1194 480,1176! 478,1120 462,1056!",n=(.1,1,.4),outline=5.5,halo=4,**SHO); p.ink(["384,1156 380,1110","300,1090 330,1110 362,1108","464,1090 436,1112 402,1108"],4,(.05,.5))
    # --- far arm ---
    p.shape(tube("540,960 598,980 650,962",[54,44,38]),n=(.2,1,.4),outline=5.5,halo=4,**SK); splay(p,(650,960),62)
    # --- jersey, ridden up over the belly ---
    p.shape("306,1020 384,1036 462,1016 468,1066 384,1082 298,1066",n=(.1,1,.3),outline=5,halo=3,**SK); p.ink(["378,1046 384,1056 390,1046"],4.5,(.2,.2))
    J=closed("330,872 292,896 276,960 290,1034! 340,1050 384,1050 430,1048 474,1028! 484,960 470,896 436,872 384,884")
    p.shape(J,n=(.05,1,.15),outline=5.5,halo=4,tone=[(B("260,1000 500,1000 500,1070 260,1070",14),-.35)],**SH)
    nv={'B':.88,'R':.10}
    paint(p,[f"260,{y} 330,{y+16} 384,{y+20} 440,{y+16} 510,{y-4}" for y in (906,944,982,1020)],16,nv,J)
    p.shape(tube("262,950 186,966 118,918",[58,48,37]),n=(.3,1,.4),outline=5.5,halo=4,**SK); splay(p,(120,920),-40,True)
    for s,q,w,cs in ((0,"466,914 510,930 560,966",(68,62,60),("488,890 494,930 470,960","522,900 524,944 500,976","554,924 550,966 524,996")),(1,"304,914 270,938 232,962",(68,64,62),("286,890 276,930 300,966","254,908 248,950 270,984"))):
        A=tube(q,w); p.shape(A,n=(.1,1,.4),outline=5.5,halo=4,**SH); paint(p,cs,15,nv,A); p.outline(A,5.5)
    p.strand(["330,890 322,980 316,1066"],15,3.4,(0,0),inks={'Y':.8,'R':.3}); p.shape(ell(316,1070,10,10),inks={'O':.9,'Y':.5},lines=False,outline=3.6,halo=1)
    p.strand(["446,880 458,980 452,1066"],15,3.4,(0,0),inks={'Y':.8,'R':.3}); p.shape(ell(452,1070,10,10),inks={'O':.9,'Y':.5},lines=False,outline=3.6,halo=1)
def bubble(p):
    B=p.blob; a=np.linspace(math.radians(146),math.radians(146+338),110)
    C=[(BX+BR*math.cos(t),BY+BR*math.sin(t)) for t in a]
    P=closed(C+[(478,706),(446,716),(432,700),(446,676)],3)
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; d=np.hypot(xx-BX,yy-BY)/BR
    rim=np.clip((d-.86)/.12,0,1)*np.clip(((xx-BX)*.5+(yy-BY)*.85)/BR,0,1)
    p.shape(P,inks={'R':(.44,.24),'P':(.10,.2),'B':(.015,.06)},n=(.12,1,.20),gap=9,t0=.46,t1=1.25,duty=.60,cross=.95,outline=7,halo=5,tone=[(rim,-.60),(np.clip((yy-BY)/BR,0,1),-.12)])
    # window of light, crescent, sparkles
    p=Shift(p,4,30); p.white(np.array(closed("470,372! 498,316 540,280! 566,318 580,352! 540,376 512,412!"))); p.white(np.array(closed("462,392! 506,430 498,470 500,506! 470,494 446,480! 446,436!")))
    p.white(np.array(closed("558,270! 610,248 652,242! 652,300 640,322! 612,326 590,340!")))
    p=p.p
    p.white(lens("872,672 826,716 762,744 700,752",13)); p.white(ell(904,626,9,13,30))
def head(p):
    B=p.blob; T=lambda s:tf(s,306,722,1.0,-38); b=lambda s,r:B([closed(T(s))],r)
    F=closed(T("-10,-172 66,-164 116,-118 130,-50 126,10 140,60 126,118 84,162 24,178 -40,170 -98,128 -136,60 -152,-20 -134,-104 -80,-154"))
    ch=b("10,40 80,20 110,70 80,130 10,120",22)
    p.shape(F,n=(.1,1,.32),outline=6.5,halo=5,tone=[(b("-150,-20 -90,0 -40,150 -110,120",20),.06),(ch,-.22),(b("-140,40 -80,40 20,180 -80,180",22),-.38)],tint={'R':ch*.26},**SK)
    # puffed cheek
    p.ink([T("4,132 40,146 82,132 104,104"),T("0,28 -14,64 -4,104")],4.6,(.35,.5))
    # ear like a jug handle
    p.shape(T("-62,-30 -92,-58 -122,-48 -130,-8 -116,34 -84,52 -60,34"),n=(.1,1,.4),outline=5.5,halo=3,**SK); p.ink([T("-72,-24 -96,-40 -112,-18 -106,14 -88,28"),T("-88,-10 -98,4 -84,16")],4,(.2,.5))
    # eyes: meeting over the nose, and above it a problem
    for cx,cy,rx,ry,dx,dy in ((98,-62,36,48,-14,-14),(28,-58,46,52,26,-10)):
        p.shape(T(ell(cx,cy,rx,ry,6)),inks={'W':1},flat=.08,lines=False,outline=5.5,halo=3)
        p.shape(T(ell(cx+dx,cy+dy,16,18)),inks={'B':.55,'G':.5},flat=.5,gap=4,n=(1,0,0),outline=4,halo=0,cross=None); p.fillK(T(ell(cx+dx,cy+dy,8.5,9.5))); p.white(T(ell(cx+dx-5,cy+dy-5,4,4)))
    p.ink([T("-22,-32 0,0 34,6 62,-6"),T("-10,2 14,18 42,16")],4.2,(.25,.4))
    for q in ("-26,-116! 0,-140 40,-140 70,-120! 40,-126 8,-124","84,-124! 104,-138 130,-126 140,-104! 120,-116 102,-118"): p.shape(T(q),outline=4,halo=2,n=(.5,1,.2),**dict(GIN,inks={'R':.62,'Y':.6,'N':.35}))
    # button nose
    p.shape(T("70,-10 92,-32 128,-34 154,-12 150,18 120,30 86,22"),n=(.1,1,.6),inks={'P':(.55,.3),'R':(.22,.4)},gap=6.5,t0=.42,cross=.85,outline=5.5,halo=3,puff=1.2); p.fillK(T(ell(118,20,8,5,-10))); p.fillK(T(ell(142,14,6,5,-30))); p.white(T(lens("88,-10 98,-22 114,-26",8)))
    # freckles
    for x,y,r in ((20,34,6),(44,44,7),(66,34,6),(34,64,6.5),(60,68,7),(12,60,5.5),(84,56,6),(48,92,6),(-10,40,5.5),(76,88,5.5),(22,90,5.5)): p.shape(T(ell(x,y,r,r*.85,20,18)),inks={'R':.62,'N':.95,'Y':.5},lines=False,outline=0,halo=0)
    # lips squeezed round the gum
    lp=dict(inks={'R':(.66,.25),'P':.5},n=(.1,1,.5),gap=5.5,t0=.42,cross=None,outline=5,halo=2)
    p.shape(T("112,60 124,42 146,42 158,58 154,74 132,78"),**lp); p.shape(T("112,86 126,72 150,74 158,90 146,108 122,106"),**lp); p.ink([T("104,40 98,60 104,78"),T("106,112 98,100 100,88")],4.4,(.3,.3))
    hair(p,T)
def hair(p,T):
    H=closed(T("104,-128! 60,-138 30,-150 14,-138! 0,-150 -30,-140 -50,-118! -72,-122 -84,-96 -64,-52! -92,-58 -108,-30 -116,0! -140,10 -146,40 -138,70! -166,60 -186,30! -180,10 -190,-10 -222,-14! -196,-34 -190,-60 -216,-88! -180,-90 -164,-112 -176,-150! -140,-136 -116,-148 -112,-190! -84,-164 -56,-168 -34,-214! -16,-182 14,-182 44,-216! 46,-184 64,-172 98,-184! 90,-158 94,-142"))
    p.shape(H,n=(1,.4,.5),outline=6,halo=4,**GIN); p.ink(comb([T("40,-146 10,-168 -30,-196"),T("-10,-146 -60,-160 -106,-176"),T("-60,-116 -110,-128 -164,-138"),T("-96,-70 -150,-80 -202,-84"),T("-118,-10 -160,-20 -204,-16"),T("-138,50 -156,36 -176,26")],22,2,trim=.3),3.2,(.15,.6),clip=H)
def picchio(p):
    BK=dict(inks={'B':(.80,.2),'N':(.75,.3)},gap=6,t0=.12,t1=.85,duty=.78,cross=.42); WH=dict(inks={'W':(1,-.4),'N':(0,.4),'B':(0,.1)},gap=6.5,t0=.42,cross=.9); RD=dict(inks={'R':(.95,.1),'Y':.32},gap=6,t0=.32,cross=.65)
    # tail, propped on the bubble
    p.shape("436,232! 402,280 378,330! 398,336! 408,348! 424,340! 432,352! 452,330 470,276!",n=(1,.4,.3),outline=5,halo=4,**BK); p.ink(["436,268 418,300 404,336","452,276 440,310 430,344"],3,(.1,.3),K=0)
    p.shape("446,250 452,292 480,284 506,250 490,226",n=(.2,1,.4),outline=4.5,halo=3,**RD)
    # belly, then folded wing
    p.shape("482,112 460,170 446,226 456,266 488,262 524,226 546,176 544,130 520,108",n=(.15,1,.5),outline=5.5,halo=4,**WH); p.ink(["520,170 512,180 502,184","524,196 512,206 502,206","508,222 498,232 488,232","530,150 522,160 512,162"],3.4,(.2,.4))
    p.shape("484,112! 452,132 426,178 414,236 418,276! 446,262 478,226 498,180 502,140",n=(.8,1,.4),outline=5.5,halo=3,**BK)
    p.shape("462,150 486,152 484,184 460,206 448,190",inks={'W':1},flat=.1,lines=False,outline=4,halo=0)
    p.ink(["436,212 452,220 466,214","430,232 444,240 456,234","424,250 434,256 444,250"],4,(.2,.2),K=0)
    # feet sinking a little into the gum
    for x,y in ((478,268),(520,236)):
        p.strand([f"{x},{y-26} {x+2},{y-12} {x+6},{y-2}",f"{x+4},{y-6} {x-12},{y+4} {x-22},{y+20}",f"{x+4},{y-6} {x+4},{y+8} {x+4},{y+22}",f"{x+4},{y-6} {x+20},{y+2} {x+32},{y+10}"],8,2.8,(0,.25),inks={'N':.55,'Y':.4})
        p.ink([f"{x-26},{y+28} {x+4},{y+34} {x+42},{y+16}"],4,(.3,.3))
    # head
    p.shape("488,40! 452,26 424,2! 462,2 486,-6! 512,-14 544,4 556,30! 524,44",n=(1,.6,.4),outline=5.5,halo=4,**RD); p.ink(["446,14 480,18 510,28"],3.6,(.2,.5))
    H=closed("504,30 540,20 574,40 586,74 574,108 544,128 506,126 480,100 480,60"); p.shape(H,n=(.2,1,.4),outline=5.5,halo=3,**WH)
    p.shape("484,60! 500,32 536,20 566,34 574,50! 540,44 506,60 490,96! 480,84",n=(.8,1,.3),outline=0,halo=0,**BK); p.shape("478,104! 510,110 540,106 562,96! 566,110 540,128 506,130 486,122",n=(.3,1,.3),outline=0,halo=0,**BK); p.p.outline(H+np.array(p.d,float),5)
    p.shape("566,66! 598,92 622,136 632,186! 596,166 562,134 548,102! 552,80",inks={'N':(.35,.35),'Y':(.55,.2)},n=(1,-.8,.4),gap=6,t0=.34,cross=.7,outline=5.5,halo=4); p.ink(["554,98 586,122 624,176"],4.4,(.05,.2))
    # the look: down there, at the boy
    e=ell(536,76,24,25); p.shape(e,inks={'W':1,'Y':.12},flat=.05,lines=False,outline=5,halo=1); p.fillK(ell(526,86,10,11)); p.white(ell(522,81,3.6,3.6))
    p.shape("506,72! 512,48 536,42 562,52 566,66! 540,66",inks={'B':.85,'N':.8},flat=.8,gap=5,n=(.6,1,0),t0=.1,outline=4,halo=0,cross=None)

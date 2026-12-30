"""Lo Spertume: il bosco che ti ruba il cappello."""
from stampa import *
from arnesi import *
def el(cx,cy,rx,ry,n=40,rot=0): return tf(np.array([(cx+rx*math.cos(t),cy+ry*math.sin(t)) for t in np.linspace(0,2*np.pi,n+1)[:-1]]),rot=rot,o=(cx,cy))
def lobed(path,n,seed=0,k=.9,var=.35):
    """contorno a riccioli (fogliame) attorno a una sagoma"""
    r=rng(seed); P=closed(path,3); ar=np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]); P=P if ar>0 else P[::-1]
    Q=np.vstack([P,P[:1]]); l=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; w=r.uniform(1-var,1+var,n); u=np.r_[0,np.cumsum(w)]/w.sum()*l[-1]
    V=np.c_[np.interp(u,l,Q[:,0]),np.interp(u,l,Q[:,1])]; out=[]
    for A,C in zip(V[:-1],V[1:]):
        d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); M=(A+C)/2
        out+=[(*(M-e*L*math.cos(t)+o*L*k*math.sin(t)),i==0) for i,t in enumerate(np.linspace(-.12,np.pi+.12,12))]
    return out
def glow(p,x,y,r,k=1.0):
    """chiarore del lume: schiarisce nero e tinte scure, scalda la carta"""
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; F=k*np.exp(-(((xx-x)**2+(yy-y)**2)/r**2)**.9); bb=(0,0,p.w,p.h); F=np.clip(p.up(F,bb),0,1)
    p.K*=1-.62*F
    for c in ('B','G','N'): p.C[c]*=1-.92*F
    p.C['Y']=np.clip(p.C['Y']+.85*F,0,1); p.C['R']=np.clip(p.C['R']+.10*F,0,1)
def limb(s,seed=0,knob=.10,tip=True):
    """ramo: 'x,y,r x,y,r …' -> (contorno, asse, raggi)"""
    q=np.array([[float(v) for v in t.split(',')] for t in s.split()]); C=cr_open(q[:,:2],5); r=rng(seed)
    k=np.r_[0,np.cumsum(np.hypot(*np.diff(q[:,:2],axis=0).T))]; u=np.r_[0,np.cumsum(np.hypot(*np.diff(C,axis=0).T))]; u=u/u[-1]*k[-1]
    R=np.interp(u,k,q[:,2]); R=R*(1+knob*np.sin(u/23+r.uniform(0,6))+knob*.7*np.sin(u/9.5+r.uniform(0,6)))
    t=np.gradient(C,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]+1e-6; n=np.c_[-t[:,1],t[:,0]]
    P=np.vstack([C+n*R[:,None],[C[-1]+t[-1]*R[-1]*1.3],(C-n*R[:,None])[::-1]]); return P,C,R,n
def tree(p,L,inks,kw,seed=0,bark=True,o=11,w=3.2,hl=True):
    """albero = rami fusi in un solo volume, un contorno solo"""
    P=[l[0] for l in L]
    for q in P: p.shape(q,inks=inks,flat=1,lines=False,outline=o,halo=3)
    p.shape(P,inks=inks,outline=0,halo=0,**kw)
    if not bark: return
    r=rng(seed); D=[];H=[]
    for _,C,R,n in L:
        m=int(max(2,R.max()/9))
        for i in range(m):
            v=(i+.5)/m*1.7-.85; N=len(C); 
            for j in range(max(1,N//46)):
                a=int(r.uniform(0,max(1,N-14))); b=min(N,a+int(r.uniform(16,46)))
                if b-a<8: continue
                ph=r.uniform(0,6); off=(v+.07*np.sin(np.arange(a,b)/5+ph))*R[a:b]; q=C[a:b]+n[a:b]*off[:,None]; (H if hl and r.random()<.30 else D).append(q)
    p.ink(D,w,(.3,.4))
    if H: p.ink(H,w*.9,(.3,.4),K=0)
def draw(S):
    p=Press(1080,1440,S,seed=12)
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; MX,MY,MR=646,392,292
    d=np.hypot(xx-MX,yy-MY); hal=np.exp(-np.clip(d-MR,0,None)/170); full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    p.shape(full,inks={'B':np.clip(1-.62*hal,0,1),'G':np.clip(.45-.2*hal,0,1),'N':np.clip(.35-.4*hal,0,1),'Y':.16*hal},flat=0,tone=[(.86-.52*hal,1)],gap=8.5,phi=lambda X,Y,Z:np.hypot(X-MX,Y-MY)/8.5,cross=None,outline=0,halo=0,t0=.12,t1=1.0,duty=.74,wob=.3)
    r=rng(2)
    for i in range(26):
        x,y=r.uniform(20,1060),r.uniform(20,760)
        if math.hypot(x-MX,y-MY)<MR+40: continue
        s=r.uniform(4,9); p.shape([(x,y-s*1.6,1),(x+s*.35,y-s*.35,1),(x+s*1.6,y,1),(x+s*.35,y+s*.35,1),(x,y+s*1.6,1),(x-s*.35,y+s*.35,1),(x-s*1.6,y,1),(x-s*.35,y-s*.35,1)],inks={'W':1,'Y':.35},flat=0,lines=False,outline=0,halo=2)
    p.shape(el(MX,MY,MR,MR,120),inks={'W':(1,-.3),'Y':(.16,.45),'N':(0,.12)},n=(.35,1,.06),gap=9,t0=.60,t1=1.5,duty=.5,cross=None,outline=6,halo=6,light=(.35,-.45,.8))
    for x,y,a,b,t in ((560,250,46,34,-20),(760,300,60,46,20),(690,520,40,28,10),(820,440,26,20,30),(600,170,22,14,-10),(500,400,30,40,10)):
        p.shape(el(x,y,a,b,40,t),inks={'Y':.42,'N':.22,'W':.6},flat=.34,gap=6,n=(.3,1,0),t0=.2,cross=None,outline=0,halo=0); p.ink([el(x,y,a,b,40,t)[18:38]],3,(.3,.3))
    far(p); ground(p); eyes(p); sign(p); hat_(p); giant(p); glow(p,572,1240,170,.95); man(p); grass(p)
    return p
FAR=dict(n=(1,.15,.4),gap=8,t0=.2,t1=1.1,duty=.7,cross=None,light=(-.5,-.4,.6))
def far(p):
    ink={'B':.75,'G':.3,'N':.15}
    a=[limb(q,i,.12) for i,q in enumerate(("1010,1080,30 1000,950,20 1016,860,14 1040,790,8 1036,740,3","1004,930,12 960,880,8 950,830,3","1012,880,10 1060,850,6 1074,800,3"))]
    tree(p,a,{'B':.6,'G':.25},FAR,1,True,7,2.6,False)
    b=[limb(q,i+20,.12) for i,q in enumerate(("520,1060,30 530,940,22 512,850,17 526,780,11","520,870,12 474,820,8 462,760,4","470,800,6 440,780,4 428,744,2","524,820,10 566,770,7 570,720,3","524,790,8 516,740,5 530,700,2"))]
    tree(p,b,{'B':.6,'G':.25},FAR,2,True,7,2.6,False)
def ground(p):
    B=p.blob; yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; g=np.exp(-(((xx-590)/330)**2+((yy-1330)/150)**2)); p.lum=g
    # macchia scura dietro
    for q,s in (("-30,1000 60,930 150,960 230,920 330,970 420,950 500,1010 560,1040! 560,1160! -30,1160!",1),("760,1060! 800,1000 870,960 940,980 1010,930 1110,960! 1110,1180! 740,1180!",2)):
        p.shape(lobed(q,30 if s==1 else 22,s+2,.75,.4),inks={'B':(.62,.35),'G':(.5,.4),'N':(.2,.4)},mix=(.80,.55),gap=7.5,n=(.3,1,.4),t0=.10,cross=.62,outline=6,halo=4)
    p.shape("-30,1120! 160,1090 360,1078 560,1064 760,1078 940,1100 1110,1120! 1110,1470! -30,1470!",inks={'G':np.clip(.9-.55*g,0,1),'B':np.clip(.7-.8*g,0,1),'Y':.35+.65*g,'N':np.clip(.3-.4*g,0,1)},flat=.80,tone=[(g,-.62)],gap=8.5,n=(.08,1,0),cross=.55,outline=5,halo=3,t0=.1)
    # viottolo che si perde
    q="596,1068! 560,1100 600,1130 660,1160 620,1200 480,1260 360,1340 300,1470! 960,1470! 930,1380 860,1290 780,1230 760,1180 740,1140 670,1110 636,1066!"
    p.shape(q,inks={'Y':.35+.5*g,'N':np.clip(.62-.7*g,0,1),'B':np.clip(.42-.6*g,0,1),'R':.12+.10*g,'W':.4*g},flat=.62,tone=[(g,-.62)],gap=9,n=(.04,1,0),cross=.7,outline=4.5,halo=3,t0=.1)
    # ombre lunghe del lanternino
    p.shape("664,1352 760,1340 900,1356 1010,1392 940,1408 800,1390 690,1378",inks={'N':.7,'B':.55,'Y':.4},flat=.95,gap=6,n=(.1,1,0),outline=0,halo=0,cross=.4,t0=.05)
def eyes(p):
    for x,y,a,b,t,k in ((52,1040,17,21,0,48),(414,1026,14,15,8,38),(888,1036,15,19,-8,42),(1010,996,20,16,0,52),(500,1090,9,11,0,24)):
        for s in (-1,1):
            c=(x+s*k/2,y+s*t*.3); p.shape(el(c[0],c[1],a,b,30,s*t),inks={'Y':1,'R':.05,'W':.3},flat=0,lines=False,outline=4.5,halo=3); p.fillK(el(c[0]+a*.15,c[1]+b*.2,a*.32,b*.52))
        p.ink([f"{x-k/2-a-3},{y-b*.9} {x-k/2+a},{y-b*.55}",f"{x+k/2+a+3},{y-b*.9} {x+k/2-a},{y-b*.55}"],6,(.2,.2))
WOOD=dict(inks={'Y':(.45,.1),'N':(.45,.4),'R':.18,'B':(.05,.35)},gap=7,t0=.2,t1=1.0,cross=.7,outline=5,halo=4)
def sign(p):
    M=lambda q:tf(q,20,14)
    # cartello storto, senza scritte
    p.shape(M("918,1330! 938,1322! 966,1100! 944,1096!"),n=(1,.1,.4),**WOOD)
    p.shape(M("858,1118! 1010,1080! 1056,1106! 1024,1146! 870,1180!"),n=(.2,1,.2),**WOOD); p.shape(M("1010,1186! 872,1190! 826,1222! 876,1250! 1014,1244!"),n=(0,1,.2),**WOOD)
    p.ink([M(q) for q in ("880,1136 940,1122 1000,1106","884,1160 960,1144 1020,1126","868,1208 940,1206 1000,1204","880,1230 950,1230 1004,1226")],2.8,(.3,.4))
    for x,y in ((950,1112),(957,1146),(934,1202),(931,1236)): p.fillK(el(x+20,y+14,4.5,4.5,14))
def giant(p):
    T=dict(n=(1,.12,.45),gap=8,t0=.20,t1=1.05,duty=.74,cross=.72,light=(.75,-.30,.52))
    ink={'N':(.50,.35),'B':(.42,.5),'Y':.16,'R':.10}
    L=[limb(q,i+40,k) for i,(q,k) in enumerate((
        ("180,1360,170 200,1240,136 226,1080,122 214,900,126 236,720,132 220,560,112 190,430,86 150,300,66 130,150,54 150,-30,50",.03),   # tronco
        ("20,1460,40 110,1340,64 190,1240,70",.06),("430,1412,4 390,1388,18 330,1346,40 270,1290,60 230,1200,70",.06),("540,1346,3 500,1350,8 430,1342,17 350,1320,34 280,1250,56",.06),("-20,1330,34 60,1310,44 150,1240,60",.06),   # radici
        ("250,560,74 330,470,58 430,400,46 540,340,38 650,310,34 750,340,34 822,410,32 850,480,28 846,556,26",.07),   # braccio
        ("130,330,44 60,240,30 20,130,20 -30,60,14",.08),("150,240,40 240,150,28 300,70,18 316,-20,12",.08),("268,130,18 340,110,12 400,60,8 420,10,4",.09),("30,190,16 80,120,10 90,60,5",.1),
        ("560,330,24 570,240,14 610,170,9 600,110,3.5",.1),("590,206,9 640,170,6 660,130,2.5",.1),("760,340,20 830,290,12 860,220,8 900,190,3",.1),("846,250,7 850,200,4 836,170,2",.1),
        # mano
        ("846,526,26 842,586,36 836,646,44 826,686,40",.03),
        ("816,666,20 762,688,17 716,726,17 692,764,14 700,802,11 710,818,5",.09),("812,698,20 800,756,18 782,790,16 762,818,11 750,828,5",.09),
        ("838,692,19 858,760,16 892,808,16 902,866,12 890,908,4",.10),("862,666,19 920,712,15 966,736,15 992,796,11 984,844,4",.10),("866,626,17 936,630,13 990,616,13 1036,648,9 1050,696,3.5",.10)))]
    B=p.blob; T['tone']=[(B("120,560 250,540 330,560 330,900 240,930 130,880",34),-.30)]
    tree(p,L,ink,T,3,True,12,3.6); T.pop('tone')
    _,C,R_,n=L[0]; w=np.sin(np.arange(len(C))/6)*2.5     # filo di luce sul bordo in ombra
    for sg in (1,-1):
        q=C+sg*n*(R_-9+w)[:,None]
        if q[:,0].mean()<C[:,0].mean(): p.ink([q[a:a+42] for a in range(20,len(C)-45,50)],3.4,(.3,.3),K=0)
    # nocche
    for x,y,s in ((716,726,9),(776,802,8),(892,808,8),(966,736,8),(990,618,7),(842,586,11)): p.ink([el(x,y,s,s*.8,16)[2:12]],3.2,(.2,.2))
    # faccia: buchi del legno
    for q,x,y,rx,ry in (("140,622! 170,586 218,584 250,626! 222,662 170,660",206,632,17,20),("290,612! 316,570 352,566 374,600! 352,642 312,646",340,612,15,18)):
        p.shape(q,inks={'N':1,'B':.9},flat=1.2,gap=5,t0=0,cross=.2,outline=7,halo=0)
        p.shape(el(x,y,rx+3,ry+3),inks={'Y':1,'R':.03,'W':.35},flat=0,lines=False,outline=3,halo=0); p.fillK(el(x+5,y+7,6,9))
    p.ink(["116,600 156,556 214,552 262,604","280,592 304,548 350,540 386,576"],14,(.3,.3)); p.ink(["122,590 160,546 214,542 256,586"],4,(.3,.3),K=0)
    p.ink(["150,680 200,690 246,664","306,664 340,664 372,640"],4,(.3,.4))
    # naso: un moncone di ramo
    N=limb("262,650,26 288,690,30 330,724,30 372,740,24",7,.05); p.shape(N[0],inks=ink,outline=7,halo=3,**T); p.shape(el(378,742,14,22,30,-20),inks={'Y':.55,'N':.35},flat=.3,gap=5,outline=4.5,halo=0,cross=None); p.ink([el(378,742,7,11,30,-20)],2.6,(0,0))
    # ghigno
    p.shape("128,776! 170,812 236,830 304,818 350,776! 356,820 322,880 252,908 180,888 142,838",inks={'N':1,'B':.9},flat=1.2,gap=5,t0=0,cross=.2,outline=7,halo=0)
    for q in ("160,802! 196,820! 180,852!","216,826! 256,828! 238,866!","282,822! 316,808! 304,846!","196,892! 222,902! 214,868!","270,906! 298,896! 278,872!"): p.shape(q,inks={'Y':.55,'W':.5,'N':.15},flat=.1,lines=False,outline=4,halo=0)
    p.ink(["112,764 126,776 128,796","364,762 352,776 354,796","190,926 246,938 300,920"],6,(.2,.4))
SK=dict(inks={'P':(.55,.35),'R':(.06,.3),'Y':.12},gap=6.5,t0=.44,t1=1.15,duty=.6,cross=.9,n=(.1,1,.3))
LL=(-.70,.10,.62)
def hat_(p):
    # cappello, fra due dita del ramo
    hat=dict(inks={'N':(.22,.45),'Y':.72,'R':(.10,.15)},gap=6.5,t0=.22,t1=1.0,cross=.6,outline=5,halo=4,light=LL)
    p.shape(tf("-46,8 -44,-28 -28,-46 0,-38 28,-46 44,-26 46,8",728,850,1.08,-9),n=(.2,1,.4),**hat); p.shape(tf("-48,-8! 0,4 48,-8! 50,12! 0,24 -50,12!",728,848,1.08,-9),inks={'R':.95,'Y':.3},flat=.35,gap=6,n=(1,0,0),cross=None,outline=4,halo=0)
    p.shape(tf("-86,14 -50,8 0,18 50,8 86,14 60,32 0,40 -60,32",728,848,1.08,-9),n=(.1,1,.4),**hat)
def man(p):
    B=p.blob
    p.ink(["664,900 672,912","790,872 782,886","644,872 654,880"],5,(.1,.3))
    # gambe a ics
    tr=dict(inks={'B':(.72,.3),'N':.2},gap=6.5,t0=.30,t1=1.05,cross=.65,outline=5,halo=4,light=LL)
    p.shape("704,1236! 760,1236! 752,1276 728,1296 738,1326 750,1346! 718,1352! 704,1310 700,1290",n=(.1,1,.4),**tr)
    p.shape("648,1236! 716,1236! 722,1276 712,1300 690,1326 684,1350! 652,1346! 664,1312 676,1290",n=(.1,1,.4),**tr)
    bt=dict(inks={'N':.85,'R':.45,'Y':.3},flat=.55,gap=6,n=(.1,1,0),cross=None,outline=4.5,halo=3)
    p.shape("650,1338! 686,1342! 686,1366! 620,1368! 618,1354 636,1346",**bt); p.shape("716,1344! 752,1338! 770,1348 786,1358 784,1372! 718,1370!",**bt)
    p.ink(["634,1296 628,1310 636,1322","648,1290 642,1300 646,1310","776,1290 784,1304 776,1318","762,1288 768,1298 764,1308"],4.5,(.3,.3))
    # braccio destro (lontano dal lume) con la mano alla bocca
    ja=dict(inks={'R':(.92,.12),'Y':.32,'N':(0,.25)},gap=6.5,t0=.34,t1=1.05,cross=.66,outline=5.5,halo=4,light=LL)
    p.shape("646,1116 672,1096 706,1090 744,1098 768,1120 772,1180 770,1244! 704,1254 640,1244! 640,1180",n=(.08,1,.4),**ja)
    p.ink(["706,1130 708,1190 704,1252"],3.2,(.1,.1)); 
    for y in (1160,1196,1230): p.shape(el(694,y,6,6,14),inks={'Y':.9},lines=False,outline=2.6,halo=0)
    p.shape("740,1104 772,1106 800,1140 812,1180 796,1204 770,1190 764,1160 750,1134",n=(1,.4,.4),**ja)
    # sciarpa al vento
    sc=dict(inks={'Y':(.80,.1),'W':.2,'R':(.02,.25)},gap=6.5,t0=.36,cross=.75,outline=5,halo=3,light=LL)
    p.shape("748,1106! 786,1090 812,1094 832,1078 856,1080! 850,1096 860,1112! 838,1112 818,1128 790,1124 760,1134!",n=(.3,1,.4),**sc); p.ink(["834,1084 838,1108","845,1082 849,1108"],3,(.1,.1))
    p.shape("650,1094 700,1112 766,1090 776,1112 760,1136 706,1144 656,1132 642,1112",n=(.1,1,.5),**sc)
    # testa
    for a in ((768,1030,14,20),): p.shape(el(*a),outline=4.5,halo=3,light=LL,**SK)
    H=closed("706,952 748,964 768,1004 772,1044 758,1084 728,1108 694,1108 662,1088 646,1052 644,1010 660,968",3)
    p.shape(H,outline=5.5,halo=4,light=LL,**SK)
    hr=["656,980 640,962 622,956","668,968 656,938 640,920","684,960 678,928 668,902","702,955 703,922 700,896","720,955 728,924 732,900","736,962 752,934 766,916","748,972 770,956 788,950"]
    for q in hr: p.strand([q],9,3,(.02,.75),inks={'W':1})
    p.shape("752,972! 766,996 774,1030! 764,1034 758,1010 746,986",inks={'W':.9,'N':.1},flat=.3,gap=5,outline=3.5,halo=0)
    for x,y,a,b in ((676,1010,19,25),(720,1006,22,29)):
        p.shape(el(x,y,a,b),inks={'W':1},flat=0,lines=False,outline=4.5,halo=0); p.fillK(el(x+7,y-12,7,8)); p.white(el(x+5,y-15,2.4,2.6,10))
    p.ink(["650,978 668,970 686,974","706,966 726,960 744,970"],6,(.3,.3))
    p.shape("690,1026 676,1034 658,1042 650,1056 660,1068 682,1070 700,1062 706,1046",inks={'P':(.6,.3),'R':(.36,.4)},n=(.1,1,.5),gap=6,t0=.42,outline=4.5,halo=0,light=LL); p.white(el(664,1052,4,5,12))
    # denti che battono
    p.fillK("672,1078! 700,1074 738,1072! 734,1098 706,1104 680,1098!"); p.shape("678,1078! 734,1074! 732,1085! 680,1088!",inks={'W':1},lines=False,outline=2,halo=0); p.shape("682,1092! 731,1089! 726,1099! 688,1101!",inks={'W':1},lines=False,outline=2,halo=0)
    p.ink([f"{x},1076 {x},1100" for x in (690,702,714,725)],2.6,(0,0))
    # mano sulla guancia
    p.shape("768,1196 748,1160 740,1120 746,1100 764,1096 786,1110 806,1150 808,1190",n=(1,.4,.4),**ja)
    hk=dict(SK,gap=6)
    for a in ("752,1086 744,1062 746,1036 756,1034 764,1056 768,1084","764,1084 762,1050 768,1026 780,1028 782,1056 782,1086","778,1088 782,1056 790,1038 800,1042 800,1066 794,1094","790,1098 802,1074 812,1064 819,1072 814,1092 802,1112"): p.shape(a,outline=4,halo=2,light=LL,**hk)
    p.shape("744,1118 730,1104 720,1088 726,1076 740,1084 752,1090 772,1080 796,1090 804,1108 794,1128 770,1138 752,1132",outline=0,halo=0,light=LL,**hk)
    p.ink(["752,1088 742,1084 727,1076 720,1088 730,1104 744,1118","804,1094 806,1110 798,1126"],4.5,(.1,.1)); p.ink(["762,1102 772,1106 784,1102"],2.8,(.3,.3))
    p.shape("748,1128 772,1118 802,1124 812,1140 800,1156 768,1154 750,1146",n=(.2,1,.5),**ja)
    # braccio con la lanterna
    p.shape("650,1112 676,1114 684,1140 662,1170 626,1180 594,1160 586,1138 606,1128 630,1142 640,1130",n=(1,.4,.4),**ja)
    lantern(p)
    p.shape("610,1158 592,1160 576,1150 568,1132 574,1114 592,1106 608,1116 616,1138",outline=4.5,halo=3,light=LL,**SK)
    for y in (1112,1126,1140,1153): p.shape(el(570,y,17,8.5,20,-8),outline=3.6,halo=1,light=LL,**dict(SK,gap=5))
    p.shape("588,1108 598,1098 608,1102 602,1116 584,1126 574,1122",outline=3.6,halo=1,light=LL,**dict(SK,gap=5))
def lantern(p):
    x,y=572,1168
    p.ink([el(x,y+14,17,34,30)[15:31]],5,(0,0))
    ir=dict(inks={'N':.7,'B':.6,'Y':.2},flat=.7,gap=5,n=(1,0,0),cross=None,outline=4.5,halo=4)
    p.shape(f"{x-34},{y+38}! {x-12},{y+14}! {x+12},{y+14}! {x+34},{y+38}!",**ir)
    p.shape(f"{x-30},{y+38}! {x+30},{y+38}! {x+34},{y+100}! {x-34},{y+100}!",inks={'Y':.85,'W':.5},flat=0,lines=False,outline=4.5,halo=3)
    p.shape(f"{x},{y+48}! {x+13},{y+72} {x+9},{y+92} {x-9},{y+92} {x-13},{y+72}",inks={'R':.7,'Y':1},flat=0,lines=False,outline=3.5,halo=0)
    p.ink([f"{x-14},{y+38} {x-16},{y+100}",f"{x+14},{y+38} {x+16},{y+100}"],3,(0,0))
    p.shape(f"{x-40},{y+100}! {x+40},{y+100}! {x+36},{y+116}! {x-36},{y+116}!",**ir)
def grass(p):
    r=rng(5)
    for _ in range(46):
        x=r.uniform(0,1080); y=r.uniform(1385,1450)
        if 330<x<900 or x>1070: continue
        q=[]
        for j in range(4): dx=r.normal()*16; h=r.uniform(40,84); q.append([(x+j*6-9,y),(x+j*6-9+dx*.4,y-h*.6),(x+j*6-9+dx*1.4,y-h)])
        p.strand(q,6,2.4,(.02,.7),inks={'G':.8,'Y':.4,'B':.35})

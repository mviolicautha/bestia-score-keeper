"""Spaglià: la pentola trabocca e la schiuma si crede il mare."""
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
SK=dict(inks={'P':(.60,.35),'R':(.04,.24)},gap=7.5,t0=.44,t1=1.2,duty=.58,cross=.9)
SH=dict(inks={'W':(1,-.4),'N':(0,.40),'B':(0,.2)},gap=8.5,t0=.40,t1=1.15,duty=.62,cross=.88)
RED=dict(inks={'R':(.92,.15),'Y':.35},gap=8,t0=.32,t1=1.05,duty=.66,cross=.65)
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
FO=dict(inks={'W':(1,-.4),'B':(0,.42),'N':(0,.10)},gap=8.5,t0=.42,t1=1.12,duty=.64,cross=.9)
EN=dict(inks={'R':(.92,.12),'Y':(.32,-.1),'B':(0,.25)},gap=8.5,t0=.36,t1=1.05,duty=.7,cross=.66)
OUT=opened("930,960 1010,800 1046,620 1030,440 960,280 840,160 690,92 540,82 410,122 318,206 272,330")
INN=opened("560,860 660,760 728,650 752,520 730,400 660,300 560,246 460,238 376,264 318,308 276,350")
OUT[:,1]=960-(960-OUT[:,1])*1.055; INN[:,1]=960-(960-INN[:,1])*1.055
def flow(k,n=120): return resamp(INN,n)*(1-k)+resamp(OUT,n)*k
def draw(S):
    p=Press(1080,1440,S,seed=32)
    wall(p); stove(p); wave(p); man(p); pot(p); wife(p); drops(p)
    return p
def wall(p):
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    r=np.hypot(xx-470,yy-560); g=np.clip(r/800,0,1); a=((xx+yy*.62)/92)%1; b=((xx-yy*.62)/92)%1; ck=((a>.5)^(b>.5)).astype(np.float32); ck=gblur(ck,.7)
    p.shape(full,inks={'Y':.86-.22*ck,'R':.08+.24*g+.10*ck,'N':.06*g+.10*ck},flat=0,tone=[(.12+.36*g+.12*ck,1)],gap=9,cross=None,outline=0,halo=0,t0=.12,duty=.64,n=(0,1,0),wob=.4)
def stove(p):
    B=p.blob
    p.shape("-30,1316! 1110,1316! 1110,1470! -30,1470!",inks={'N':.9,'B':.6,'R':.2},flat=.62,gap=7,n=(0,1,0),t0=.2,cross=.7,outline=5.5,halo=3)
    p.shape("-30,1390! 1110,1390! 1110,1470! -30,1470!",inks={'Y':.35,'W':.5,'N':.1},flat=.3,gap=8,n=(0,1,0),cross=None,outline=5.5,halo=2)
    p.white("-30,1322! 1110,1322! 1110,1326! -30,1326!")
    # flames licking round the bottom of the pot
    for i,(x,h,l) in enumerate(((400,120,-22),(480,64,8),(540,74,-6),(610,62,6),(680,70,-8),(750,62,6),(812,80,-4),(890,130,20))):
        p.shape(f"{x-32},1352 {x-34},1322 {x-18},{1352-h*.6} {x+l},{1352-h}! {x+14},{1352-h*.62} {x+32},1326 {x+30},1352 {x},1360",inks={'Y':.95,'R':.55},flat=.1,lines=False,outline=4.5,halo=2)
        p.shape(f"{x-14},1350 {x-14},1330 {x+l*.3},{1352-h*.52}! {x+14},1332 {x+14},1350 {x},1354",inks={'Y':.7,'W':.5},flat=.1,lines=False,outline=0,halo=0)
    for x in (400,520,640,760,890): p.shape(f"{x-10},1326! {x+10},1326! {x+16},1372! {x-16},1372!",inks={'N':1,'B':.7},flat=.7,gap=5,n=(1,0,0),outline=4,halo=2,cross=None)
    p.shape("380,1366! 910,1366! 920,1384! 370,1384!",inks={'N':1,'B':.7},flat=.6,gap=5,n=(0,1,0),outline=4.5,halo=2,cross=None)
    for x in (720,850,980):
        p.shape(ell(x,1428,30,28),inks={'N':1,'B':.6},n=(.3,1,.5),gap=6,t0=.2,outline=5,halo=2); p.shape(tf("-7,-30! 7,-30! 6,20! -6,20!",x,1428,1,(x-850)*.25),inks={'R':.9,'Y':.4},flat=.2,lines=False,outline=3.4,halo=0)
def claw(p,x,y,s,a,f=1):
    """un artiglio di schiuma che si arriccia"""
    p.shape(tf("0,-22! 30,-26 58,-10 72,20 66,50 46,62! 50,38 40,18 20,12 0,22!",x,y,s,a,f<0),n=(.3,1,.5),outline=4.4,halo=2.5,**FO)
def wave(p):
    B=p.blob; W_=np.vstack([INN,OUT[::-1]])
    p.shape(W_,n=(.15,1,.10),outline=6,halo=6,tone=[(B([np.vstack([flow(0),flow(.42)[::-1]])],16),.30)],**dict(FO,cross=None,t0=.66,gap=8))
    clip=W_
    # striped like a proper wave
    for k0,k1,c in ((.04,.17,.9),(.25,.36,.85),(.45,.54,.78),(.63,.70,.7),(.78,.82,.6)):
        a=flow(k0)[4:112]; b=flow(k1)[4:112]; u=np.linspace(0,1,len(a))[:,None]; m=(a+b)/2; s=np.minimum(1,np.minimum(u/.12,(1-u)/.3)); Q=np.vstack([m+(a-m)*s,(m+(b-m)*s)[::-1]])
        p.shape(Q,inks={'B':c,'G':.18},n=(.2,1,.2),gap=6.5,t0=.35,cross=None,outline=3.4,halo=0)
    p.ink([flow(k)[8:100] for k in (.21,.405,.585,.74)],3.2,(.2,.5))
    # back of the wave: a broken crest of foam, thinning towards the pot
    Pn=resamp(OUT,60); t=np.gradient(Pn,axis=0); t/=np.hypot(*t.T)[:,None]; m=np.c_[t[:,1],-t[:,0]]; m*=np.sign((m[30]@(Pn[30]-(640,560)))); u=np.linspace(0,1,60)[:,None]; w=16+26*np.sin(np.pi*np.clip(u*1.02,0,1))+10*np.sin(u*23)
    L=np.clip(Pn+m*w*.75,[0,4],[1092,1400])[2:56]; R_=(Pn-m*w*1.05)[2:56]
    p.shape(lobed(np.vstack([L,R_[::-1]]),44,12,.72,.62),n=(.3,1,.12),outline=5,halo=3,tone=[(B("960,300 1100,500 1100,960 900,960 960,700",40),.12)],**FO)
    r=rng(5)
    for i in range(5,54,5):
        c=Pn[i]+m[i]*r.uniform(-8,10); s=r.uniform(20,30); a0=r.uniform(0,6); p.ink(np.array([(c[0]+s*(1-v/8)*math.cos(v+a0),c[1]+s*.9*(1-v/8)*math.sin(v+a0)) for v in np.linspace(0,5.6,30)]),4.2,(.2,.5))
    # the crest, all hooks
    C=closed("640,40 560,18 470,22 390,46 324,92 280,150 250,206 240,270 262,330! 262,282 276,246 304,228! 290,268 300,312 330,318! 326,282 340,252 370,234! 358,270 372,304 400,300! 394,268 408,240 440,222! 432,252 446,280 482,286! 470,248 482,218 514,204! 512,232 530,252 564,250! 552,220 566,198 616,206! 672,160",3)
    p.shape(C,n=(.35,1,.3),outline=0,halo=0,tone=[(B("560,20 700,0 700,220 560,220",30),-.3)],**FO)
    C=np.roll(C,-int(np.argmin(np.hypot(*(C-(560,18)).T))),0); i0=int(np.argmin(np.hypot(*(C-(572,197)).T))); p.ink([C[:i0+1]],8.5,(.06,.04))
    p.ink(["270,280 280,220 312,170 330,150","318,296 318,244 350,190 368,172","386,284 378,236 412,180 434,160","458,262 448,220 480,160 506,142","540,234 530,200 556,150 580,130","300,140 350,92 410,66","420,110 480,74 560,64"],4,(.1,.6))
SKL=dict(SK,gap=6.5)
def lid(p):
    T=lambda s:tf(s,412,806,1,-13)
    p.shape(T(ell(0,14,186,50)),n=(.1,1,.3),outline=6,halo=5,**EN); p.shape(T(ell(0,0,186,46)),inks={'W':.8,'B':.2},outline=5,halo=0,lines=False)
    p.shape(T(ell(0,-4,170,39)),n=(.1,1,.4),outline=4,halo=0,**EN); p.ink([T(np.array(ell(0,-4,150,31))[26:42])],4.5,(.3,.3),K=0)
    p.shape(T("-20,-6 -16,-20 -30,-34 -20,-50 0,-54 20,-50 30,-34 16,-20 20,-6"),inks={'N':1,'B':.5},n=(.2,1,.5),gap=5,t0=.2,outline=4.5,halo=2); p.white(T(ell(-10,-42,5,4)))
def man(p):
    B=p.blob; lid(p); k=dict(SKL,outline=4.8,halo=3)
    TR=dict(inks={'G':(.62,.3),'Y':.35,'B':(.10,.2)},gap=7,t0=.32,t1=1.05,cross=.7,outline=5,halo=3)
    ST=dict(inks={'W':(1,-.4),'N':(0,.35)},gap=7,t0=.42,t1=1.1,cross=.9,outline=5,halo=3)
    # apron tails and neckerchief in the wind
    p.shape("440,640 500,612 560,620 600,590 640,604! 622,640 650,668! 590,676 540,690 470,690",n=(.4,1,.5),**dict(ST))
    # far leg (right) and near leg
    p.shape(tube("508,694 516,730 506,762",[36,30,28]),**k); p.shape("486,748 510,744 528,754 530,772 500,782 466,790 446,784 452,770",**k); p.ink(["456,772 464,784","468,770 474,784"],3,(.1,.1))
    p.shape(tube("430,630 510,630 512,716",[74,66,54]),n=(.3,1,.4),**TR); p.ink(["488,716 512,722 538,712"],5,(.1,.1))
    p.shape(tube("304,734 300,776 292,808",[38,32,30]),**k); p.shape("310,796 312,820 286,836 246,844 226,836 232,820 268,810 284,796",**k); p.ink(["236,822 244,838","250,820 256,840"],3,(.1,.1))
    p.shape(tube("410,634 316,642 304,752",[78,70,56]),n=(-.2,1,.4),**TR); p.ink(["278,752 304,758 332,752","350,618 330,640 326,664","460,614 484,632 488,650"],4.5,(.1,.3))
    # back arm with the wooden spoon
    p.strand(["598,520 632,430 660,352"],15,4,(0,0),inks={'Y':.75,'R':.3}); p.shape(tf(ell(0,0,25,36,18),668,322),inks={'Y':(.7,.1),'R':(.25,.3)},n=(.3,1,.5),gap=6,t0=.35,outline=5,halo=3); p.shape(tf(ell(0,0,14,23,18),666,322),inks={'Y':.6,'R':.5},flat=.5,gap=5,n=(1,.3,0),cross=None,outline=3,halo=0)
    p.shape(tube("556,530 588,508 606,484",[34,28,26]),**k)
    p.shape(tube("462,528 510,560 562,526",[56,52,44]),n=(.3,1,.4),**ST)
    paint(p,[[(x-8,y-24),(x+8,y+24)] for x,y in ((500,548),(526,546),(550,532))],10,{'B':.85,'R':.1},tube("462,528 510,560 562,526",[52,48,40]))
    for i in range(4): p.shape(tube([(592+i*7,494-i*15),(612+i*6,494-i*15),(630+i*5,488-i*14)],[19,19,16]),**dict(k,outline=4))
    p.shape(tube("590,500 588,470 604,452",[22,19,15]),**dict(k,outline=4))
    # torso, crouching into the curve
    T_=closed("352,500 398,488 446,494 482,520 480,570 470,650! 424,664 366,658! 350,600 334,540")
    p.shape(T_,n=(.1,1,.35),**ST); sb={'B':.85,'R':.1}
    paint(p,[f"320,{y+4} 400,{y+14} 490,{y}" for y in (520,554,588,622)],13,sb,T_)
    p.shape("352,566! 400,580 472,566! 480,650 470,700! 420,716 356,706! 344,640",n=(.1,1,.3),**dict(ST,inks={'W':1,'B':(0,.3),'Y':.04})); p.ink(["344,590 330,570 344,540","476,572 486,552 480,520","384,600 380,660 388,704","440,600 446,660 440,704"],4,(.1,.4))
    # front arm reaching out over the drop
    AR=tube("360,526 296,566 232,532",[56,52,42]); p.shape(tube("240,536 208,510 184,478",[34,28,26]),**k); p.shape(AR,n=(.3,1,.4),**ST)
    paint(p,[ [(x-14,y-26),(x+10,y+26)] for x,y in ((320,554),(290,560),(262,550))],12,sb,AR); p.outline(AR,4.8)
    T=lambda s:tf(s,176,466,.82,-30)
    for q,w in (("-20,-14 -30,-48 -36,-74",(21,20,16)),("-6,-20 -8,-58 -10,-88",(22,21,17)),("10,-18 16,-54 20,-80",(21,20,16)),("22,-8 38,-36 50,-56",(19,18,14)),("-22,8 -50,-4 -66,-22",(22,20,16))): p.shape(T(tube(q,w)),**dict(k,outline=4))
    p.shape(T("-26,-22 0,-28 26,-18 28,8 16,30 -12,32 -28,12"),**dict(k,outline=0,halo=0)); p.ink([T("28,0 24,18 16,34"),T("-26,18 -20,28 -12,36")],4.4,(.1,.2))
    mhead(p)
def mhead(p):
    B=p.blob; T=lambda s:tf(s,392,430,1.0,-8); b=lambda s,r:B([closed(T(s))],r); k=dict(SKL,outline=5,halo=3)
    p.shape("370,470 368,506 400,522 436,508 438,460",tone=[(1,.3)],**dict(k,halo=0))
    red=dict(RED,gap=6.5,outline=4.6,halo=3)
    p.shape("440,500! 480,486 510,494 548,472! 536,502 556,522! 510,522 470,524",n=(.4,1,.4),**red); p.shape("350,496 400,514 446,494! 456,516 402,540 346,518",n=(.1,1,.4),**red); p.shape(ell(446,508,15,14),**red)
    p.shape(T("58,-20 78,-38 98,-28 98,0 82,24 62,20"),**k); p.ink([T("68,-16 84,-24 88,-4 76,10")],3.4,(.2,.4))
    # long chin first: three-quarter to the left
    F=closed(T("10,-70 50,-60 68,-28 70,10 60,46 34,74 0,92 -34,96 -56,84 -60,60 -62,34 -70,4 -62,-30 -40,-60"))
    p.shape(F,n=(.1,1,.3),tone=[(b("20,20 60,0 60,40 30,70",10),-.1),(b("-64,-70 64,-70 64,-44 -64,-44",8),.35)],tint={'R':b("14,10 50,4 50,36 20,40",9)*.6},**k)
    for cx,cy,rx,ry in ((-38,-22,20,25),(14,-24,24,28)):
        p.shape(T(ell(cx,cy,rx,ry)),inks={'W':1},flat=.1,lines=False,outline=4.4,halo=1); p.fillK(T(ell(cx-7,cy+10,8.5,10))); p.white(T(ell(cx-10,cy+6,3,3)))
    p.ink([T("-60,-54 -44,-62 -26,-56"),T("0,-62 20,-68 42,-52")],8,(.2,.3))
    # grin with a gap in it
    M=closed(T("-52,30! -30,38 10,34 44,14! 42,44 20,66 -12,74 -42,62")); p.fillK(M)
    p.shape(T("-50,32! -30,40 10,36 42,18! 40,32 12,50 -28,54 -48,46!"),inks={'W':1},flat=.05,lines=False,outline=2.6,halo=0); p.fillK(closed(T("-26,38! -12,40! -12,54! -26,54!"))); p.ink([T("6,38 8,50"),T("24,30 27,44")],2.8,(0,0)); p.shape(T("-26,66 -6,58 18,58 10,68 -10,74"),inks={'R':.8,'P':.5},lines=False,flat=.2,outline=0,halo=0)
    p.outline(M,4.4); p.ink([T("40,8 50,14 52,24")],4,(.2,.3)); p.ink([T("-46,84 -34,80 -22,86")],3.4,(.3,.3))
    # nose: a long ski jump
    N=closed(T("-14,-24 -26,-8 -58,-2 -88,-8 -98,6 -86,22 -56,26 -26,24 -10,12"))
    p.shape(N,inks={'P':(.52,.3),'R':(.32,.4)},n=(.1,1,.5),gap=6,t0=.42,cross=.85,outline=0,halo=0); p.ink([T("-18,-22 -28,-8 -58,-2 -88,-8 -99,6 -86,23 -56,27 -26,25 -12,16")],5,(.15,.15)); p.white(T(ell(-82,2,6,4,-10)))
    # toque, blown back
    ST=dict(inks={'W':(1,-.4),'N':(0,.2),'B':(0,.3)},gap=7,t0=.42,t1=1.1,cross=.9,outline=5,halo=4)
    p.shape(T("-36,-88 -46,-108 -20,-124 14,-120 40,-138 80,-128 94,-106 128,-94 130,-62 104,-46 66,-52 0,-78"),n=(.3,1,.4),**ST); p.ink([T("-22,-94 -26,-106 -12,-116"),T("18,-94 26,-112 44,-122"),T("58,-78 82,-88 98,-98")],4,(.1,.5))
    p.shape(T("-58,-54! -52,-88 0,-100 64,-80! 72,-42! 20,-66 -20,-68!"),n=(1,.2,.2),**ST)
def pot(p):
    B=p.blob
    # the skirt of the wave, running down in front of the lid
    p.shape(lobed("96,990 180,910 310,900 450,874 590,806 720,730 860,760 930,880 960,960 860,1020 640,1040 420,1030 240,1050 120,1040",20,4,.55),n=(.15,1,.12),outline=5.5,halo=4,**FO)
    p.shape("378,960! 366,1100 380,1240 420,1286 520,1308 650,1312 780,1306 878,1284 918,1220 930,1100 920,960! 650,1010",n=(.05,1,.14),outline=6.5,halo=5,**EN)
    p.shape(tube("912,1040 978,1036 996,1080 976,1126 916,1126",[30,32,34,32,30]),n=(.3,1,.4),outline=5.5,halo=4,inks={'N':1,'B':.6},gap=6,t0=.2)
    p.white(closed("484,1112 500,1110 504,1180 520,1250 506,1254 490,1184"))
    p.ink([np.array([(380,1234),(520,1268),(650,1274),(790,1266),(914,1232)])],4.5,(.1,.1),K=0)
    # overflow
    S_=lobed("330,930 460,900 640,920 830,900 950,930 966,1000 920,1050 880,1040 850,1110 800,1170 760,1120 740,1050 690,1070 660,1140 610,1220 560,1180 540,1080 500,1060 450,1090 420,1180 400,1290 380,1370 250,1400 170,1330 200,1200 230,1080 250,980",40,12,.62,.3)
    p.shape(S_,n=(.2,1,.10),outline=5.5,halo=5,**FO)
    r=rng(3)
    for x,y,s in ((330,1010,34),(560,980,30),(700,970,34),(860,980,34),(300,1130,34),(600,1110,24),(800,1080,22),(290,1260,36),(440,960,28),(180,930,26),(300,900,30),(520,870,30),(690,800,38),(840,850,40)):
        a0=r.uniform(0,6); p.ink(np.array([(x+s*(1-v/8)*math.cos(v+a0),y+s*.85*(1-v/8)*math.sin(v+a0)) for v in np.linspace(0,5.6,30)]),4.6,(.25,.5))
    for x,y,s in ((380,1080,13),(420,1010,16),(640,1040,15),(780,1000,13),(350,1200,17),(240,1180,12),(600,1170,11),(930,1000,12),(480,1000,11),(760,900,18),(620,870,14),(400,900,13)): bubble(p,x,y,s)
def bubble(p,x,y,s):
    p.shape(ell(x,y,s,s),inks={'W':.8,'B':.22},n=(.2,1,.3),gap=6,t0=.6,cross=None,outline=3.6,halo=1); p.white(ell(x-s*.35,y-s*.35,s*.26,s*.26))
def wife(p):
    B=p.blob; X,Y=176,1158; T=lambda s:tf(s,X,Y,1.12,6); b=lambda s,r:B([closed(T(s))],r); k=dict(SKL,outline=5.5,halo=4)
    HR=dict(inks={'N':.8,'R':(.6,.1),'Y':.3},n=(.3,1,.4),gap=6,t0=.15,t1=.9,outline=5.5,halo=4,cross=.5)
    p.shape(T("0,-120 60,-110 98,-70 104,0 90,60 -90,60 -104,0 -98,-70 -60,-110"),**HR)
    RO=dict(inks={'P':(.5,.3),'R':(.40,.3)},gap=6,t0=.35,outline=4.6,halo=2)
    for s in (-1,1):
        for y in (-44,4,50):
            p.shape(T(tf("-26,-18! 26,-18! 32,0 26,18! -26,18! -32,0",s*(104-abs(y)*.12),y,1,s*8)),n=(0,1,.6),**RO); p.ink([T(tf(q,s*(104-abs(y)*.12),y,1,s*8)) for q in ("-10,-17 -6,0 -10,17","8,-17 12,0 8,17")],3.4,(0,0))
    F=closed(T("0,-104 50,-94 78,-50 80,0 74,44 50,86 20,112 -20,112 -50,86 -74,44 -80,0 -78,-50 -50,-94"))
    c=b("-70,20 -40,10 -36,50 -60,54",9)+b("70,20 40,10 36,50 60,54",9)
    p.shape(F,n=(.1,1,.3),tone=[(b("-80,-104 80,-104 80,-66 -80,-66",9),.4)],tint={'R':c*.55},**k)
    for s in (-1,1):
        cx=s*32+4; cy=-14
        p.shape(T(ell(cx,cy,27,27)),inks={'W':1},flat=.1,lines=False,outline=4.6,halo=1); p.fillK(T(ell(cx+7,cy-9,10,11))); p.white(T(ell(cx+3,cy-13,3.5,3.5)))
        p.shape(closed(T([(cx-30,cy-4 if s>0 else cy-14,1),(cx-26,cy-32),(cx+26,cy-32),(cx+30,cy-14 if s>0 else cy-4,1),(cx,cy-13)])),inks={'B':.55,'G':.3},n=(.1,1,.3),gap=5,t0=.4,outline=4.4,halo=0,cross=None)
        p.ink([T([(4+s*8,-34),(4+s*28,-52),(4+s*62,-62)])],9,(.1,.4)); p.ink([T([(cx-20,cy+32),(cx,cy+38),(cx+20,cy+30)])],3.8,(.3,.3))
    N=closed(T("4,-24 12,4 20,24 18,40 4,46 -10,40 -12,24 -4,4")); p.shape(N,inks={'P':(.52,.3),'R':(.2,.4)},n=(.1,1,.5),gap=6,t0=.42,cross=.85,outline=0,halo=0); p.ink([T("-4,-10 -4,6 -13,24 -11,40 4,47 19,40 21,24 14,10")],4.6,(.2,.2))
    p.ink([T("-26,72 -12,62 4,60 22,62 36,70")],7.5,(.15,.15)); p.shape(T("-10,66 6,64 20,67 14,76 4,78 -6,74"),inks={'R':.9,'Y':.2},lines=False,outline=0,halo=0); p.ink([T("-8,84 4,88 16,83")],3.6,(.3,.3))
    # foam: a cap she never asked for, and a beard to match
    p.shape(lobed(T("-84,-92 -50,-130 0,-150 56,-134 88,-96 60,-84 20,-94 -30,-90 -60,-78"),11,21,.8),n=(.2,1,.3),outline=5,halo=4,**FO)
    p.shape(lobed("-20,1300 60,1266 120,1276 180,1290 250,1270 310,1290 400,1330 440,1400 420,1470 -20,1470",15,9,.7),n=(.2,1,.10),outline=5.5,halo=4,**FO)
    r=rng(8)
    for x,y,s in ((90,1340,34),(240,1350,34),(340,1400,30),(160,1410,28),(34,1400,24)):
        a0=r.uniform(0,6); p.ink(np.array([(x+s*(1-v/8)*math.cos(v+a0),y+s*.85*(1-v/8)*math.sin(v+a0)) for v in np.linspace(0,5.6,30)]),4.6,(.25,.5))
    for x,y,s in ((300,1330,14),(190,1330,11),(60,1300,12),(390,1410,13)): bubble(p,x,y,s)
def drops(p):
    for x,y,s,a in ((252,420,13,0),(238,372,9,0),(300,408,10,0),(150,640,14,30),(100,700,10,40),(60,800,13,30),(120,820,9,0),(196,300,9,0),(1010,70,13,0),(950,40,9,0),(1052,140,9,0),(90,560,9,0),(180,740,10,0)):
        p.shape(ell(x,y,s,s*1.1),inks={'W':1,'B':.05},lines=False,outline=4,halo=2)

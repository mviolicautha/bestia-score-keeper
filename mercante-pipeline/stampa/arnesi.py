"""Arnesi di scena riusabili dalle carte: colline, case, alberi, nuvole."""
from stampa import *
def cypress(p,x,y,w,h):
    r=rng(int(x)); L=[];R=[]
    for i in range(12):
        u=i/11; ww=w/2*(math.sin(min(1,u*1.15+.12)*math.pi)**.6)*(1.0 if u<.9 else .8)
        L.append((x-ww-r.random()*4,y-h+u*h)); R.append((x+ww+r.random()*4,y-h+u*h))
    q=[(x,y-h-14,1)]+L+R[::-1]
    p.shape(q,inks={'G':(.75,.4),'B':.35},n=(.35,-1,.8),gap=6.5,t0=.1,t1=.9,outline=3.2,cross=.6,halo=2)
def town(p):
    # a hill town: boxes, a tower, a dome. light from the left
    def box(x,y,w,h,d=.38,roof='g'):
        k=x+w*(1-d)
        p.shape(f"{x},{y}! {k},{y}! {k},{y+h}! {x},{y+h}!",inks={'Y':.18},flat=.1,outline=2.2,halo=0,lines=False)
        p.shape(f"{k},{y}! {x+w},{y+3}! {x+w},{y+h}! {k},{y+h}!",inks={'Y':.4,'N':.3},flat=.7,gap=5,n=(0,1,0),cross=None,outline=2.2,halo=0)
        if roof=='g': p.shape(f"{x-3},{y}! {x+w*.3},{y-w*.24}! {x+w*.8},{y-w*.24}! {x+w+3},{y+3}!",inks={'R':.8,'Y':.6},flat=.5,gap=5,n=(1,.3,0),cross=None,outline=2.2,halo=0)
        for i in range(int(w*(1-d)/11)):
            p.ink([f"{x+7+i*11},{y+9} {x+7+i*11},{y+16}"],3,(0,0))
    for b in [(66,716,34,50),(40,730,32,46),(150,722,34,40),(100,700,30,60),(126,712,30,50)]: box(*b)
    p.shape("104,640! 126,640! 126,706! 104,706!",inks={'Y':.18},flat=.1,outline=2.4,halo=1,lines=False)
    p.shape("117,640! 128,642! 128,706! 117,706!",inks={'Y':.4,'N':.3},flat=.75,gap=5,n=(0,1,0),cross=None,outline=2,halo=0)
    p.shape("100,641! 115,612! 132,641!",inks={'R':.85,'Y':.6},flat=.4,outline=2.4,halo=1,lines=False)
    p.shape("20,770! 60,762 110,752 170,756 220,772! 220,800! 20,800!",inks={'G':.6,'Y':.4},flat=.6,gap=6,n=(.3,1,0),outline=2.5,cross=None,halo=0)
def farmer(p,x,y,k):
    # seen from behind, hat waved in the air. local box 0..200 x -330..0
    T=lambda s:tf(s,x,y,k)
    sk=dict(P=(.75,.2),R=(.12,.3))
    p.shape(T("-70,0 40,-12 190,-4 250,10 120,22 -20,16"),inks={'R':.55,'Y':.75,'N':.6},flat=.8,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    blue=dict(inks={'B':(.62,.45)},gap=6.5,n=(.1,1,.6),t0=.35,outline=4,halo=3,cross=.7)
    p.shape(T("-46,-4! -44,-24 -14,-26 -6,-4!"),inks={'N':.8,'R':.5},outline=3.5,flat=.8,gap=5)
    p.shape(T("12,-4! 16,-26 44,-24 54,-4!"),inks={'N':.8,'R':.5},outline=3.5,flat=.8,gap=5)
    p.shape(T("-46,-136! 4,-140 2,-90 -8,-18! -42,-18! -50,-80"),**blue)
    p.shape(T("-6,-140! 48,-136! 54,-80 48,-18! 14,-18! 4,-86"),**blue)
    wh=dict(inks={'B':(.0,.35)},gap=6,t0=.45,outline=4,halo=3,cross=None)
    # arms raised
    p.shape(T("-50,-240 -84,-268 -112,-310 -92,-322 -64,-292 -30,-262 -34,-226"),n=(1,1,.4),**wh)
    p.shape(T("48,-242 84,-272 104,-318 86,-326 66,-294 30,-264 34,-228"),n=(-1,1,.4),**wh)
    p.shape(T("-114,-308 -124,-326 -118,-344 -100,-344 -90,-322"),inks=sk,outline=3.5,gap=6)
    # hat in the right hand
    p.shape(T("70,-352 100,-366 150,-362 160,-346 120,-334 84,-336"),inks={'N':(.75,.3),'Y':.5},outline=4,gap=6,n=(.2,1,.4),t0=.2)
    p.shape(T("88,-350 96,-386 126,-392 142,-354 116,-346"),inks={'N':(.75,.3),'Y':.5},outline=4,gap=6,n=(.2,1,.4),t0=.2)
    p.shape(T("84,-320 78,-338 90,-348 106,-342 106,-318"),inks=sk,outline=3.5,gap=6)
    # head from behind: bald crown and white fringe, ears
    p.shape(T("-36,-286 -44,-292 -42,-306 -32,-302"),inks=sk,outline=3,lines=False)
    p.shape(T("34,-286 42,-292 40,-306 30,-302"),inks=sk,outline=3,lines=False)
    p.shape(T("0,-338 26,-328 34,-302 28,-272 0,-262 -28,-272 -34,-302 -26,-328"),inks=sk,outline=4,gap=6,t0=.35)
    p.shape(T("-34,-306 -24,-300 -10,-296 10,-296 24,-300 34,-306 30,-276 18,-266! 8,-272 0,-264! -8,-272 -18,-266! -30,-276"),inks={'N':(.0,.4)},outline=3,gap=5,n=(1,.1,0),t0=.3,cross=None)
    # vest
    p.shape(T("-40,-262 -14,-256 14,-256 40,-262 52,-230 48,-180 50,-128! 0,-122 -50,-128! -48,-180 -52,-230"),inks={'R':(.85,.2),'Y':.35},n=(.05,1,.6),gap=6.5,t0=.3,outline=4.5,halo=3,cross=.62)
    p.ink([T("0,-250 2,-190 0,-128")],2.4); p.ink([T("-20,-158 0,-154 20,-158")],4,(.1,.1))
def oxcart(p,x,y,k):
    T=lambda s:tf(s,x,y,k); 
    p.shape(T("-20,-2 100,-14 300,-12 440,-4 450,12 300,20 60,18"),inks={'R':.55,'Y':.75,'N':.6},flat=.8,gap=8,n=(.05,1,0),cross=.5,outline=0,halo=0,t0=.1)
    ox=dict(inks={'N':(.0,.45),'B':(0,.12),'W':(1,-.4)},gap=6.5,t0=.40,t1=1.15,outline=4.2,halo=3,cross=.85)
    far=dict(ox,inks={'N':.55},flat=.6)
    p.shape(T("354,-84! 382,-84! 380,-46 384,-8! 362,-8! 364,-44"),n=(.1,1,0),**far)
    p.shape(T("238,-80! 268,-84! 258,-46 262,-8! 240,-8! 242,-40"),n=(.1,1,0),**far)
    # shaft
    p.shape(T("60,-92! 330,-108! 330,-98! 60,-80!"),inks={'R':.8,'Y':.5},outline=3,lines=False)
    p.strand([T("200,-140 190,-110 194,-78 188,-60")],5,2.2,(0,0),inks={'N':.1})
    p.shape(T("176,-66 190,-70 200,-46 190,-30 178,-42"),inks={'N':.9},flat=.9,outline=3,gap=5)
    body=T("198,-134 214,-156 262,-158 310,-160 338,-180 362,-172 382,-160 396,-186 412,-196 428,-186 438,-164 446,-142 440,-128 424,-126 410,-134 398,-108 384,-78 362,-66 330,-68 280,-60 240,-62 220,-70 202,-100")
    p.shape(body,n=(.1,1,.45),**ox)
    lg=dict(ox,outline=0,halo=0)
    p.shape(T("212,-126 244,-130 254,-100 238,-70 235,-44 240,-8! 216,-8! 214,-46 206,-88"),n=(.1,1,.4),**lg)
    p.shape(T("338,-112 360,-110 365,-84 358,-50 362,-8! 338,-8! 340,-50 334,-88"),n=(.1,1,.4),**lg)
    p.ink([T("200,-112 206,-84 214,-46 216,-8"),T("338,-92 340,-50 338,-8")],3.6,(.3,.02)); p.ink([T("258,-116 252,-92 238,-68 235,-44 240,-8"),T("370,-96 364,-76 358,-50 362,-8")],5,(.45,.02))
    for hx in (216,338,240,362): p.fillK(T(f"{hx},-14! {hx+24},-14! {hx+26},0! {hx-3},0!"))
    p.shape(T("404,-196 376,-200 358,-186 374,-176 400,-180"),inks={'N':.3,'W':.7},flat=.5,gap=5,outline=3.2)
    for h in ("404,-200 390,-216 388,-238 402,-256","428,-206 440,-220 442,-240 432,-258"):
        p.strand([T(h)],8.5,2.8,(0,.8),inks={'Y':.35,'W':.4}); q=opened(T(h)); p.ink([q[len(q)*3//5:]],6,(.2,.6))
    p.shape(T("392,-186 400,-204 418,-208 432,-200 440,-180 450,-156 456,-140 450,-124 432,-118 414,-124 400,-142 390,-164"),n=(.1,1,.4),**dict(ox,outline=3.8))
    p.shape(T("436,-152 450,-154 458,-140 452,-123 432,-117 418,-124 424,-140"),inks={'N':1.0,'B':.55},flat=.62,outline=2.8,gap=4.5,cross=None)
    p.fillK(T("444,-146 450,-146 450,-139 445,-139"))
    p.ink([T("400,-206 408,-196 412,-186"),T("410,-210 416,-200"),T("420,-210 420,-200")],3)
    p.white(T("408,-182 418,-189 428,-181 417,-172")); p.ink([T("403,-184 416,-195 432,-184"),T("406,-179 417,-171 429,-178")],3.8,(.2,.2)); p.fillK(T("408,-183 414,-188 419,-182 413,-176"))
    p.ink([T("384,-140 380,-116 366,-92"),T("396,-140 394,-120 384,-98"),T("426,-138 434,-142 442,-140")],2.8)
    # yoke
    p.shape(T("344,-190 362,-196 372,-180 372,-120 360,-104 350,-120 350,-170"),inks={'R':.8,'Y':.5},outline=3.6,gap=5,n=(0,1,0),t0=.3)
    # cart
    p.shape(T("-26,-150! 176,-150! 164,-92! -8,-92!"),inks={'R':(.95,.1),'Y':.4},flat=.45,gap=6,n=(0,1,0),t0=.3,cross=None,outline=4.5,halo=3)
    p.ink([T("-20,-131 172,-131"),T("-14,-112 168,-112")],3.5,(.02,.02))
    p.ink([T(f"{a},-150 {a+3},-94") for a in (14,54,94,134)],3.5,(.02,.02))
    cx,cy,R=76,-62,62
    c=lambda r:np.array([(cx+r*math.cos(t),cy+r*math.sin(t)) for t in np.linspace(0,2*np.pi,90)[:-1]])
    for i in range(10):
        a=i*math.pi/5+.2; p.strand([T(np.array([(cx+u*math.cos(a),cy+u*math.sin(a)) for u in np.linspace(8,56,12)]))],7,2.4,(0,0),inks={'Y':.7,'R':.2})
    ring=np.vstack([c(R),c(R)[:1],c(R-11)[::-1],c(R-11)[-1:]]) ; yo={'Y':.75,'R':.25}
    p.shape(T(ring),inks=yo,outline=0,halo=0,lines=False); p.outline(T(c(R)),4.5); p.outline(T(c(R-11)),3)
    p.shape(T(c(13)),inks=yo,outline=3.5,lines=False); p.fillK(T(c(4)))
def house(p,x,y):
    T=lambda s:tf(s,x,y,1.0)
    p.shape(T("0,0! 0,-92! 118,-92! 118,0!"),inks={'Y':.3,'W':.5},flat=.1,outline=3,halo=2,lines=False)
    p.shape(T("40,-92! 40,-142! 84,-142! 84,-92!"),inks={'Y':.3,'W':.5},flat=.1,outline=3,halo=2,lines=False)
    hs=dict(inks={'Y':.5,'N':.35,'W':.2},flat=.62,gap=5,n=(0,1,0),cross=None,outline=0,halo=0)
    p.shape(T("84,-90! 116,-90! 116,-2! 84,-2!"),**hs); p.shape(T("68,-140! 82,-140! 82,-94! 68,-94!"),**hs)
    p.shape(T("32,-142! 62,-164! 92,-142!"),inks={'R':.8,'Y':.6},flat=.5,gap=5,n=(1,.3,0),outline=3,halo=2,cross=None)
    p.shape(T("-10,-90! 14,-114! 40,-114! 40,-90!"),inks={'R':.8,'Y':.6},flat=.5,gap=5,n=(1,.3,0),outline=3,halo=2,cross=None)
    p.shape(T("84,-90! 84,-114! 106,-114! 130,-90!"),inks={'R':.8,'Y':.6},flat=.5,gap=5,n=(1,.3,0),outline=3,halo=2,cross=None)
    for a in (18,78): p.fillK(T(f"{a},0! {a},-26! {a+11},-36 {a+22},-26! {a+22},0!"))
    for a in (14,52,90): p.fillK(T(f"{a},-56! {a},-74! {a+13},-74! {a+13},-56!"))
    p.fillK(T("56,-108! 56,-126! 68,-126! 68,-108!"))
def puff(p,cx,cy,rx,ry,n=8,seed=0,dark=.0):
    """a curly thundercloud: round lobes, engraved in rings"""
    r=rng(seed); an=np.sort((np.arange(n)+r.uniform(-.22,.22,n))/n*2*np.pi)+r.uniform(0,6); pts=[]
    v=[np.array((cx+rx*.86*math.cos(a),cy+ry*.86*math.sin(a))) for a in an]
    for i in range(n):
        A,C=v[i],v[(i+1)%n]; M=(A+C)/2; d=C-A; L=np.hypot(*d)/2; e=d/(2*L); o=np.array((e[1],-e[0])); 
        if np.dot(o,M-(cx,cy))<0: o=-o
        k=r.uniform(.85,1.1)
        for t in np.linspace(-.18,np.pi+.18,16): pts.append(tuple(M-e*L*1.0*math.cos(t)+o*L*k*math.sin(t))+(abs(t+.18)<1e-6,))
    q=[(x,y,1) if c else (x,y) for x,y,c in pts]
    p.shape(q,inks={'B':(.50+dark,.5),'N':(.12,.5),'W':(.45,-.45)},n=(.35,1,.6),gap=8,t0=.20,t1=1.05,duty=.72,cross=.6,outline=5,halo=3,puff=1.0)
    q=[]
    for i in range(3 if rx>60 else 1):
        a=-2.3+i*1.5+r.uniform(-.3,.3); c=(cx+rx*.42*math.cos(a),cy+ry*.42*math.sin(a)); s=.27*min(rx,ry); f=r.choice([-1,1])
        q.append(np.array([(c[0]+f*s*(1-t/8.5)*math.cos(t+a),c[1]+s*(1-t/8.5)*math.sin(t+a)) for t in np.linspace(0,7,46)]))
    p.ink(q,4.5,(.25,.5))
def bolt(p,x,y,k,flip):
    P=closed(tf("0,0! 62,-6! 34,62! 74,56! -14,190! 10,96! -30,104!",x,y,k,flip=flip,rot=0),3)
    p.shape(P,inks={'Y':.95,'R':.22},flat=.1,lines=False,outline=6,halo=5)

"""La Bragia: la brace golosa che lecca la bistecca."""
from stampa import *
from arnesi import *
def el(cx,cy,rx,ry,n=40,rot=0): return tf(np.array([(cx+rx*math.cos(t),cy+ry*math.sin(t)) for t in np.linspace(0,2*np.pi,n+1)[:-1]]),rot=rot,o=(cx,cy))
def paint(p,q,w,inks,taper=(.3,.3),clip=None):
    """riga di solo colore: niente nero"""
    for a in (q if isinstance(q,list) else [q]):
        A=np.array([v[:2] for v in (parse(a) if not isinstance(a,np.ndarray) else a)],float)
        if A[:,0].max()<6 or A[:,0].min()>1074 or A[:,1].max()<6 or A[:,1].min()>1434: continue
        m,bb=p.ink([a],w,taper,clip,K=0); a_,b_,c_,d_=bb
        for k in INKS: p.C[k][b_:d_,a_:c_]=p.C[k][b_:d_,a_:c_]*(1-m)+inks.get(k,0)*m
def safe(p):
    """salta le sagome tutte fuori dal foglio (il motore altrimenti si ferma)"""
    f=p.shape
    def g(path,**k):
        A=np.array([q[:2] for q in (parse(path) if not isinstance(path,np.ndarray) else path)],float)
        if A[:,0].max()<6 or A[:,0].min()>1074 or A[:,1].max()<6 or A[:,1].min()>1434: return None
        return f(path,**k)
    h=p.ink
    def ink(paths,*a,**k):
        L=paths if isinstance(paths,list) else [paths]; pt=lambda q:np.array([v[:2] for v in (parse(q) if not isinstance(q,np.ndarray) else q)],float)
        L=[q for q in L if (lambda A:A[:,0].max()>6 and A[:,0].min()<1074 and A[:,1].max()>6 and A[:,1].min()<1434)(pt(q))]
        return h(L,*a,**k) if L else (None,None)
    p.shape=g; p.ink=ink; return p
HOT={'Y':1.0,'R':.12}
def draw(S):
    p=safe(Press(1080,1440,S,seed=24))
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    gl=np.exp(-(((xx-540)/470)**2+((yy-940)/470)**2))
    full=np.array([(-20,-20),(1100,-20),(1100,1460),(-20,1460)],float)
    p.shape(full,inks={'N':1-.7*gl,'B':np.clip(.85-1.5*gl,0,1),'R':np.clip(.35+.75*gl,0,1),'Y':.95*gl},flat=1.0,tone=[(gl,-.62)],gap=8,n=(0,1,0),cross=.5,outline=0,halo=0,t0=.05,t1=1.0,duty=.8)
    # mattoni del fondo, appena accesi
    r=rng(3)
    for j in range(13):
        y=150+j*74
        for i in range(-1,7):
            x=i*176+(j%2)*88+r.uniform(-3,3)
            if x>1050 or x<-140: continue
            g=float(np.exp(-(((x+80-540)/470)**2+((y+30-940)/470)**2))); p.shape(f"{x+5},{y+5}! {x+169},{y+6}! {x+170},{y+67}! {x+6},{y+68}!",inks={'N':1-.55*g,'R':.55+.4*g,'B':max(0,.62-1.1*g),'Y':.15+.6*g},flat=.95-.62*g+r.uniform(-.07,.07),gap=7.5,n=(.1,1,0),cross=.55,outline=2.5,halo=0,t0=.08,t1=1.0,duty=.8)
    arch(p); flames(p,0); heap(p); grill(p); feet(p); steak(p); licker(p); sparks(p)
    return p
def arch(p):
    """arco del camino in pietra, solo negli angoli"""
    C=(540,560); R0,R1=560,760; r=rng(8)
    an=np.radians(np.linspace(-172,-8,12))
    for a,b in zip(an[:-1],an[1:]):
        t=np.linspace(a+.012,b-.012,8); rx,ry=.98,.99
        q=[(C[0]+R0*rx*math.cos(u),C[1]+R0*ry*math.sin(u)) for u in t]+[(C[0]+R1*math.cos(u),C[1]+R1*math.sin(u)) for u in t[::-1]]
        if max(y for _,y in q)<8 or min(x for x,_ in q)>1070 or max(x for x,_ in q)<10: continue
        k=[(x,y,i in(0,7,8,15)) for i,(x,y) in enumerate(q)]
        p.shape(k,inks={'N':(.35,.5),'Y':.38,'R':.18,'B':(0,.3)},n=(.4,1,.4),gap=8,t0=.18,t1=1.05,cross=.7,outline=5,halo=3,tone=[(1,r.uniform(.0,.16))])
def blade(bx,by,h,w,sway,ph=0.,k=1.,dy=0):
    """una lingua di fuoco: lama a S che finisce in punta"""
    t=np.linspace(0,1,40); h=h*k; w=w*k; cx=bx+sway*.62*np.sin(t*np.pi*1.95+ph)*t**.55; y=by-dy-h*t
    hw=w/2*np.clip(1-t,0,1)**.8*(.72+.75*np.sin(np.clip(t*1.5,0,1)*np.pi)); hw[-1]=0
    return np.vstack([np.c_[cx-hw,y],np.c_[cx+hw,y][::-1][1:]])
def fire(p,B):
    Q=[blade(*b) for b in B]
    for q in Q: p.shape(q,inks={'R':.9,'Y':.6},flat=0,lines=False,outline=11,halo=3)
    for k,ink in ((1,{'R':.88,'Y':.85}),(.74,{'R':.46,'Y':1}),(.46,{'R':.06,'Y':.95,'W':.2})):
        for b in B: p.shape(blade(*b,k=k,dy=4),inks=ink,flat=0,lines=False,outline=0,halo=0)
    for b in B:   # filo della fiamma, a bulino
        for u in (-.62,.66):
            q=blade(*b,k=.9,dy=4); c=blade(b[0],b[1],b[2],1,b[4],b[5] if len(b)>5 else 0,k=.9,dy=4); a=(q*abs(u)+c*(1-abs(u)))[:40] if u<0 else (q*abs(u)+c*(1-abs(u)))[39:][::-1]
            p.ink([a[5:34]],3.2,(.4,.6))
def flames(p,k):
    fire(p,[(196,1000,420,100,-58,.4),(14,1080,640,150,70,.2),(108,1060,720,170,-78,.2),(250,1000,330,90,46,.5),(60,1080,430,110,-50,1.0)])
    fire(p,[(890,1000,430,100,60,.4),(1070,1080,600,150,-64,.3),(976,1060,760,170,82,.2),(836,1000,340,90,-46,.5),(1024,1080,440,110,50,1.0)])
def coal(p,q,seed,heat,ox,oy,**k):
    """tizzone: placche nere di carbone separate da crepe incandescenti, cenere sopra"""
    c,cell=p.cracks; dx,dy=int(ox/LR),int(oy/LR); c=np.roll(c,(dy,dx),(0,1)); cell=np.roll(cell,(dy,dx),(0,1))
    A=np.array([v[:2] for v in q]); y0,y1=A[:,1].min(),A[:,1].max(); yy=np.mgrid[0:p.lh,0:p.lw][0]*LR; v=np.clip((yy-y0)/(y1-y0),0,1)
    hot=np.clip(heat*1.25-cell+.45*(v-.45),0,1)            # quali placche sono gia rosse
    hot=np.clip((hot-.28)/.22,0,1); ash=np.clip((.42-v)/.2,0,1)*(1-c)*(1-.75*hot); char=(1-c)*(1-hot)*(1-ash)
    r=p.shape(q,inks={'R':np.clip(.95*(1-ash)-.25*char-.7*c,0,1),'Y':np.clip(.95*c+.62*hot*(1-c)*(.45+heat*.6),0,1),'N':np.clip(.85*char+.40*ash,0,1),'B':np.clip(.55*char+.12*ash,0,1),'W':.75*ash},
        flat=.0,tone=[(1.0*char+.62*hot*(1-c)*(1.25-heat)+.24*ash,1),(np.clip((yy-y0)/(y1-y0),0,1)*(1-c),.10)],n=(.5,1,.5),gap=7,t0=.18,t1=1.0,duty=.8,cross=.6,**{**dict(outline=5,halo=0),**k})
    return r
def cracks(p,seed,d=58):
    """campo di Voronoi: 1 nelle crepe, e un valore a caso per placca"""
    r=rng(seed); X,Y=np.meshgrid(np.arange(-d,1200,d),np.arange(-d,1560,d*.86)); X=X+(np.arange(X.shape[0])%2)[:,None]*d/2
    P=np.c_[(X+r.uniform(-.36,.36,X.shape)*d).ravel(),(Y+r.uniform(-.36,.36,X.shape)*d).ravel()]; val=r.uniform(0,1,len(P))
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; a=np.full(xx.shape,1e9,np.float32); b=a.copy(); c=np.zeros_like(a)
    for (x,y),v in zip(P,val):
        q=np.hypot(xx-x,yy-y); m=q<a; b=np.where(m,a,np.minimum(b,q)); c=np.where(m,v,c); a=np.where(m,q,a)
    return np.clip(1.35-(b-a)/8,0,1),c
def heap(p):
    p.cracks=cracks(p,5)
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; g=np.exp(-(((xx-540)/430)**2+((yy-1080)/330)**2))
    p.shape("-30,1180! 60,1080 180,960 330,850 540,812 750,850 900,960 1020,1080 1110,1180! 1110,1470! -30,1470!",inks={'R':np.clip(.95-.7*g,0,1),'Y':1},flat=.1,lines=False,outline=6,halo=4)
    r=rng(14); E=[]
    for j,(y,x0,x1,n) in enumerate([(868,350,740,5),(935,240,850,7),(1010,140,950,8),(1090,60,1020,9),(1175,10,1080,10),(1262,30,1050,10),(1350,-10,1090,10),(1425,40,1040,9)]):
        for i in range(n): E.append((x0+(x1-x0)*i/(n-1)+r.uniform(-16,16),y+r.uniform(-14,14),r.uniform(56,74)))
    for i,(x,y,s) in enumerate(E):
        h=np.exp(-(((x-540)/400)**2+((y-1060)/290)**2)); n=int(r.integers(6,9)); a=np.sort((np.arange(n)+r.uniform(-.3,.3,n))/n*2*np.pi); R=s*r.uniform(.82,1.14,n)
        q=np.c_[x+R*np.cos(a)*1.02,y+R*np.sin(a)*.74]; q=[(u,v,bool(r.random()<.55)) for u,v in tf(q,rot=r.uniform(-24,24),o=(x,y))]
        coal(p,closed(q,3),i,float(np.clip(.30+.66*h+r.uniform(-.12,.12),.05,.95)),r.uniform(0,900),r.uniform(0,900))
IR=dict(inks={'N':(.65,.3),'B':(.75,.25)},gap=6,t0=.2,t1=.9,duty=.75,cross=None,outline=4.5,halo=4)
def bar(p,x0,y0,x1,y1,w0,w1,hot=True,**k):
    d=np.array((x1-x0,y1-y0),float); d/=np.hypot(*d); n=np.array((-d[1],d[0])); a,b=np.array((x0,y0)),np.array((x1,y1))
    q=[tuple(a+n*w0/2)+(1,),tuple(b+n*w1/2)+(1,),tuple(b-n*w1/2)+(1,),tuple(a-n*w0/2)+(1,)]
    p.shape(q,n=(n[0],n[1],.3),light=(-.3,-.5,.6),**{**IR,**k})
    if hot: # riverbero rosso sotto
        s=1 if n[1]>0 or (abs(n[1])<.1 and n[0]>0) else -1; paint(p,[[tuple(a+s*n*w0*.27),tuple(b+s*n*w1*.27)]],w1*.24,{'R':.9,'Y':.7},(.05,.05))
def grill(p):
    for x in (196,884): bar(p,x,470,x,860,16,16)
    bar(p,180,500,900,500,16,16)
    for i in range(11): 
        u=i/10; bar(p,200+680*u,500,78+924*u,772,11,20)
    for x in (62,1018): bar(p,x,772,x+(6 if x>500 else -6),1385,30,28)
    bar(p,24,776,1056,776,34,34)
    for x in (62,1018): p.shape(el(x,776,25,25),**IR); p.white(el(x-7,768,5,5,12))
def feet(p):
    # tizzoni davanti ai piedi della graticola
    for x,y,k in ((40,1378,3),(1034,1376,9)):
        q=[(x-70,y+6),(x-44,y-34),(x+6,y-46,1),(x+52,y-26),(x+72,y+12,1),(x+46,y+46),(x-10,y+54,1),(x-52,y+40)]
        coal(p,closed(q,3),k,.55,k*70,k*50)
def proj(u,v): return (540+u*385*(1+.10*v),398+v*205)
def pp(s): return [proj(x,y)+(c,) for x,y,c in parse(s)]
def steak(p):
    B=p.blob
    F=closed(pp("-.3,-.92 -.72,-.86 -1.0,-.42 -1.0,.22 -.74,.72 -.25,.95 .1,.84 .27,.70 .46,.80 .74,.82 .96,.46 .98,-.05 .82,-.55 .62,-.84 .2,-.95"),3)
    T=132; iL,iR=int(np.argmin(F[:,0])),int(np.argmax(F[:,0])); n=len(F)
    a=[F[k%n] for k in range(iL,iL+(iR-iL)%n+1)]; b=[F[k%n] for k in range(iR,iR+(iL-iR)%n+1)][::-1]; lo=np.array(a if np.mean(a,0)[1]>np.mean(b,0)[1] else b)
    # ombra sulla griglia
    side=np.vstack([lo,(lo*[.985,1]+[8,T])[::-1]])
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR; o=np.argsort(lo[:,0]); d=np.clip((yy-np.interp(xx,lo[o,0],lo[o,1]))/T,0,1)
    raw=np.exp(-((d-.50)/.26)**2); fat=np.clip((330-xx)/60,0,1)
    p.shape(side,inks={'R':np.clip(.62+.36*raw-.5*fat,0,1),'N':np.clip(.85-.85*raw-.3*fat,0,1),'Y':np.clip(.45-.15*raw+.05*fat,0,1),'W':.5*fat},flat=.30,tone=[(1-raw,.42),(np.clip((xx-540)/400,0,1),.30),(fat,-.12)],gap=8,n=(.05,1,0),phi=lambda X,Y,Z:(Y-np.interp(X,lo[o,0],lo[o,1]))/8,t0=.2,t1=1.1,duty=.72,cross=.62,n2=(1,.1,0),outline=7,halo=6)
    fatk=dict(inks={'Y':(.38,.35),'W':(.7,-.5),'R':(.06,.2),'N':(0,.2)})
    p.shape(F,n=(.1,1,.1),gap=8,t0=.46,cross=.95,outline=6.5,halo=3,puff=.6,**fatk)
    meat=dict(inks={'R':(.78,.15),'N':(.34,.4),'Y':.42},gap=8,t0=.24,t1=1.1,duty=.7,cross=.72,outline=4,halo=0,puff=.7)
    L=closed(pp("-.28,-.74 -.68,-.68 -.86,-.36 -.87,.18 -.64,.58 -.22,.76 .06,.66 .10,.30 .06,-.20 .0,-.60"),3)
    R_=closed(pp(".42,-.52 .64,-.56 .80,-.32 .86,.02 .80,.42 .62,.62 .42,.58 .34,.30 .33,-.10"),3)
    p.shape(L,n=(.7,1,.3),**meat); p.shape(R_,n=(-.7,1,.3),**meat)
    # marezzatura
    paint(p,[pp(q) for q in ("-.70,-.40 -.56,-.28 -.52,-.10 -.40,.02","-.66,.10 -.50,.18 -.44,.34 -.28,.42","-.30,-.52 -.22,-.34 -.10,-.28","-.16,.12 -.08,.26 -.10,.46","-.42,.24 -.34,.30","-.06,-.08 -.18,-.04 -.24,.06","-.56,.42 -.44,.50","-.36,-.24 -.28,-.12","-.60,-.12 -.72,.0 -.74,.14","-.28,-.66 -.42,-.54 -.44,-.44")],6,{'Y':.35,'W':.7,'R':.12},(.4,.5),L)
    paint(p,[pp(q) for q in (".56,-.40 .60,-.20 .72,-.10",".46,.0 .56,.12 .54,.30",".70,.16 .66,.34 .58,.44")],5,{'Y':.35,'W':.7,'R':.12},(.4,.5),R_)
    # segni della griglia
    for k,cl in ((L,[(-.98,-.10,-.30,-.92),(-1.0,.26,-.02,-.80),(-.92,.58,.16,-.46),(-.70,.80,.20,-.08),(-.38,.94,.2,.36)]),(R_,[(.2,-.2,.72,-.7),(.2,.18,.98,-.5),(.3,.48,1.,-.1),(.45,.72,1.,.28)])):
        p.ink([[proj(a,b_),proj((a+c)/2,(b_+d_)/2),proj(c,d_)] for a,b_,c,d_ in cl],17,(.12,.12),clip=k)
    # osso a T
    bone=dict(inks={'Y':(.20,.35),'W':(.95,-.5),'N':(0,.3)},n=(.3,1,.4),gap=7,t0=.38,cross=.8,outline=5.5,halo=3)
    p.shape(pp("-.24,-.98 .12,-1.03 .52,-1.0 .70,-.88 .60,-.66 .38,-.62 .30,-.42 .28,.0 .26,.34 .20,.46 .13,.34 .13,-.0 .10,-.40 .0,-.62 -.20,-.70 -.30,-.84"),**bone)
    p.shape(pp("-.14,-.92 .14,-.95 .46,-.92 .54,-.84 .36,-.76 .10,-.76 -.10,-.80"),inks={'R':.6,'Y':.4,'N':.2},flat=.45,gap=5,n=(1,.4,0),cross=None,outline=3.5,halo=0)
    p.ink([pp(q) for q in ("-.02,-.90 -.02,-.82","-.0,-.88 .06,-.80","-.96,.02 -.92,.08")],3)
    # lucido in alto a sinistra
    p.ink([pp("-.93,-.30 -.86,-.58 -.70,-.76"),pp("-.60,-.62 -.46,-.66 -.36,-.66")],8,(.4,.4),K=0)
    # rametto di rosmarino
    st=opened("372,508 436,436 512,378 604,344",4); p.ink([st],9,(.1,.3)); r=rng(4); Q=[]
    for i in range(6,len(st)-2,4):
        t=st[min(i+2,len(st)-1)]-st[i-2]; a=math.degrees(math.atan2(t[1],t[0]))
        for s_ in (-1,1): Q.append(tf(closed("0,0! 14,-6 36,-7 54,0! 36,5 14,5",3),st[i][0],st[i][1],r.uniform(.8,1.15),a+s_*r.uniform(34,54)))
    for q in Q+[tf(closed("0,0! 14,-6 36,-7 54,0! 36,5 14,5",3),st[-1][0],st[-1][1],1,-25)]: p.shape(q,inks={'G':.85,'Y':.55},flat=.3,lines=False,outline=3,halo=1)
def licker(p):
    """il tizzone goloso: occhi al cielo e lingua lunga fino alla bistecca"""
    yy,xx=np.mgrid[0:p.lh,0:p.lw].astype(np.float32)*LR
    F=closed("338,1030! 372,948 436,900! 520,866 600,872! 700,900 764,962! 800,1050 790,1140! 762,1230 690,1290! 590,1322 480,1312! 388,1276 344,1190! 322,1110",3)
    c,cell=cracks(p,79,112); g=np.exp(-(((xx-555)/250)**2+((yy-1130)/215)**2)); rim=np.clip((.50-g)/.10,0,1)*(1-c)
    p.shape(F,inks={'R':np.clip(.92-.5*g-.35*rim-.6*c,0,1),'Y':np.clip(.95-.95*rim,0,1),'N':.8*rim,'B':.5*rim,'W':.0*g},flat=.12,tone=[(rim,.80),(np.clip((xx-560)/230,0,1)*(1-rim),.34),(np.clip((yy-1180)/130,0,1)*(1-rim),.28)],n=(.1,1,.12),gap=8,t0=.24,t1=1.1,duty=.72,cross=.66,outline=8.5,halo=7)
    # occhi golosi: palpebre di carbone
    for x,y,a,b,s in ((474,1048,54,62,1),(632,1042,62,72,-1)):
        p.shape(el(x,y,a,b),inks={'W':1,'Y':.10},flat=.05,lines=False,outline=6.5,halo=0)
        p.fillK(el(x-13,y-b*.40,a*.44,b*.42)); p.white(el(x-22,y-b*.58,7,8,14))
        p.ink([f"{x-a+2},{y+b*.72} {x},{y+b+14} {x+a-2},{y+b*.72}"],5,(.3,.3))
    co=dict(inks={'N':.8,'B':.6,'W':.0},flat=.62,gap=6.5,n=(.2,1,0),t0=.15,cross=.5,outline=5.5,halo=2)
    p.shape("396,1010! 408,958 452,936 508,946! 540,972 536,990! 500,978 452,984 418,1012!",**co)
    p.shape("566,974! 584,934 640,916 700,934! 722,974 712,1004! 680,972 640,958 596,966!",**co)
    # bocca larga, spinta verso la lingua
    p.fillK("412,1176! 470,1192 560,1196 660,1176 722,1130! 722,1202 680,1258 590,1284 490,1272 430,1236")
    p.ink(["706,1112 726,1126 742,1124","398,1164 414,1178 418,1192"],6,(.2,.2))
    # la lingua
    T=closed("660,1236 600,1282 480,1290 360,1258 256,1186 186,1084 164,960 186,850 232,760 262,690 266,620 296,562 352,530 420,520! 392,560 382,610 378,680 350,760 306,850 284,940 298,1030 352,1104 440,1158 540,1186 640,1196",3)
    p.shape(T,inks={'P':(.75,.2),'R':(.40,.45)},n=(1,.35,.2),gap=8,t0=.42,t1=1.15,duty=.64,cross=.85,outline=7.5,halo=6,puff=1.1,tone=[(p.blob('600,1180 700,1180 700,1310 600,1310',22),1.0)])
    p.ink(["610,1240 500,1236 390,1196 296,1120 236,1016 226,920 250,826 296,740 318,660 334,600 372,554"],7,(.15,.35))
    p.ink(["186,970 204,870 246,784","192,1050 222,1120 272,1176","286,640 296,596 326,566"],9,(.4,.4),K=0)
    p.ink(["262,1000 270,1040 290,1076","270,900 262,940 262,970","318,1110 346,1138 376,1156"],3.6,(.3,.3))
    p.shape("482,1186! 520,1194 556,1196! 554,1230 522,1234 490,1224",inks={'W':1,'Y':.2},lines=False,outline=4,halo=0); p.shape("562,1196! 598,1194 634,1184! 632,1220 600,1232 566,1230",inks={'W':1,'Y':.2},lines=False,outline=4,halo=0)
    # schizzi di saliva
    for x,y,s,a in ((214,676,.8,-60),(216,606,.7,-80),(436,600,.7,30)): p.shape(tf("0,-30! 11,-4 12,10 0,20 -12,10 -11,-4",x,y,s,a),inks={'W':1,'B':.1},lines=False,outline=4,halo=3)
def sparks(p):
    # goccia di grasso
    for x,y,s in ((640,846,1),(730,900,.8)): p.shape(tf("0,-34! 13,-6 15,10 0,22 -15,10 -13,-6",x,y,s),inks={'Y':.75,'W':.3},lines=False,outline=4,halo=3); p.white(el(x-4*s,y+4*s,3.5,4.5,12))
    r=rng(9)
    for i in range(34):
        x=r.uniform(40,1040); y=r.uniform(90,860)
        if ((x-540)/440)**2+((y-450)/290)**2<1: continue
        s=r.uniform(4,9); p.shape([(x,y-s*1.5,1),(x+s*.6,y,1),(x,y+s*1.5,1),(x-s*.6,y,1)],inks={'Y':1,'R':r.uniform(.1,.6)},flat=0,lines=False,outline=0,halo=2)
    # fumo profumato
    sp=lambda x,y,s_,a,f:[(x+f*s_*(1-t/8)*math.cos(t+a),y+s_*(1-t/8)*math.sin(t+a)) for t in np.linspace(0,6.6,30)]
    W={'W':.85,'N':.12}
    paint(p,np.array(opened("404,206 446,176 440,146",4).tolist()+sp(392,122,36,3.0,-1)),10,W,(.25,.4))
    paint(p,np.array(opened("560,170 532,130 556,92",4).tolist()+sp(588,74,32,3.0,1)),10,W,(.25,.4))
    paint(p,np.array(opened("690,196 660,170 684,140",4).tolist()+sp(716,128,32,3.0,1)),9,W,(.25,.4))

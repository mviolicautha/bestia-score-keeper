"""I due dorsi: rosso (il mazzo che si vende) e blu (quello dei premi). Il medaglione è vuoto: la scritta la mette l'app.
python dorso.py <cartella>"""
import sys, os
import stampa
from carta import *

def ring(p,cx,cy,r,**k): p.shape(circ(cx,cy,r,120),**k)
def draw_back(deck,S,simple):
    stampa.SIMPLE=simple; p=Press(1080,1728,S,seed=77)
    field={'R':.98,'Y':.30,'N':.22} if deck=='rosso' else {'B':1.0,'N':.10}
    band={'G':.95,'B':.35} if deck=='rosso' else {'R':.95,'Y':.30,'N':.2}
    o,W,H=32,1080-32,1728-32; cx,cy=540,864
    p.shape(rect(o,o,W,H),inks=band,flat=.5,gap=5,n=(0,1,0),cross=None,outline=0,halo=0,t0=.2,wob=.1,lines=not simple)
    a,b=(78,82) if not simple else (72,72)
    p.shape(rect(a,b,1080-a,1728-b),inks=field,flat=.42,gap=10,cross=None,outline=0,halo=0,t0=.12,duty=.55,wob=.1,lines=not simple,
            phi=lambda X,Y,Z:(np.hypot(X-cx,Y-cy)+16*np.cos(np.arctan2(Y-cy,X-cx)*16))/11)
    # traliccio di tralci color carta, un girasole a ogni incrocio
    clip=closed(rect(a+4,b+4,1080-a-4,1728-b-4)); st=231 if not simple else 308; hh=st*1.0
    nodes=[(cx+i*st/2,cy+j*hh/2) for i in range(-6,7) for j in range(-10,11) if (i+j)%2==0]
    inside=lambda x,y,m:a+m<x<1080-a-m and b+m<y<1728-b-m
    for x,y in nodes:
        for sx in (-1,1):
            q=np.array([(x,y),(x+sx*st*.14,y+hh*.20),(x+sx*st*.36,y+hh*.30),(x+sx*st/2,y+hh/2)]); q=cr_open(q); q=q[(q[:,0]>0)&(q[:,0]<1080)&(q[:,1]>0)&(q[:,1]<1728)]
            if len(q)<12: continue
            p.strand([q],7 if not simple else 13,2.4 if not simple else 3,(.0001,.0001),clip,inks={'W':.9})
            if not simple:
                for u,sg in ((.3,1),(.5,-1),(.7,1)):
                    i=int(u*(len(q)-1)); d=q[min(i+1,len(q)-1)]-q[i-1]; ang=math.atan2(d[1],d[0])+sg*.75
                    if inside(*q[i],38): p.shape(leaf(*q[i],ang,38,15),inks={'W':.8,'Y':.22},outline=2.4,halo=1.5,gap=4.5,n=(1,.6,0),t0=.45,cross=None)
    for x,y in nodes:
        if inside(x,y,30) and math.hypot(x-cx,y-cy)>(330 if simple else 300): sunflower(p,x,y,34 if not simple else 58)
    # cornice
    w=4.5 if not simple else 9
    rule(p,o,o,W,H,w); rule(p,a,b,1080-a,1728-b,w)
    if not simple:
        rule(p,o-7,o-7,W+7,H+7,2); rule(p,a+9,b+9,1080-a-9,1728-b-9,3,'W')
        m=55; X,Y=1080-m,1728-m
        for y in (m,Y): garland(p,(540,y),(m+34,y)); garland(p,(540,y),(X-34,y))
        for x in (m,X): garland(p,(x,864),(x,m+34)); garland(p,(x,864),(x,Y-34))
        for x,y in ((m,m),(X,m),(m,Y),(X,Y)): sunflower(p,x,y,38)
    else:
        for x,y in ((50,50),(1030,50),(50,1678),(1030,1678)): sunflower(p,x,y,46)
    # medaglione a girasole, vuoto
    R=232
    for r0,L,wd,n_,off,ink in ((R*.80,112,64,24,.13,{'Y':.95,'R':.34}),(R*.78,104,60,24,0,{'Y':.95,'R':.10})):
        for t in np.linspace(0,2*np.pi,n_+1)[:-1]+off:
            p.shape(leaf(cx+r0*math.cos(t),cy+r0*math.sin(t),t,L,wd),inks=ink,outline=4,halo=2,gap=6,n=(-math.sin(t),math.cos(t),.4),t0=.34,cross=None)
    ring(p,cx,cy,R*.90,inks={**field},outline=6,halo=4,lines=False)
    ring(p,cx,cy,R*.80,inks={'W':.75},outline=4,halo=0,lines=False)
    if not simple: ring(p,cx,cy,R*.75,inks={'W':.75},outline=2,halo=0,lines=False)
    return p
if __name__=='__main__':
    out=sys.argv[1]
    for deck in ('rosso','blu'):
        for simple in (False,True):
            S=1 if simple or '--bozza' in sys.argv else 2; W,H=(540,864) if simple else (1080,1728)
            fn=os.path.join(out,('s_' if simple else '')+'dorso-%s.png'%deck)
            rounded(save(draw_back(deck,S,simple).pull(seed=3),fn,(W,H)),W,H).save(fn); print(fn,flush=True)

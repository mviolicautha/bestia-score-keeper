"""Assembles the finished card: figure plates + engraved frame + lettering, pulled together on one sheet."""
import sys,os,re,time,importlib
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,os.path.join(HERE,"soggetti")]
from stampa import *
import stampa
F='C:/Windows/Fonts/'
def lay_text(p,s,font,size,cx,cy,maxw=None,track=0,ink={'R':.95,'Y':.35},line=3.2,shadow=0,Kfill=False,plain=False):
    S=p.S; k=3
    f=ImageFont.truetype(F+font,int(size*S*k)); 
    def W(f): return sum(f.getlength(c) for c in s)+track*S*k*(len(s)-1)
    if maxw and W(f)>maxw*S*k: size*=maxw*S*k/W(f); f=ImageFont.truetype(F+font,int(size*S*k))
    w=W(f); asc=f.getbbox('E',anchor='ls'); H=-asc[1]; pad=int(40*S*k)
    im=Image.new('L',(int(w)+2*pad,int(H*1.5)+2*pad),0); d=ImageDraw.Draw(im); x=pad; base=pad+H
    for c in s:
        d.text((x,base),c,font=f,fill=255,anchor='ls'); x+=f.getlength(c)+track*S*k
    im=im.resize((im.width//k,im.height//k),Image.BOX); m=np.asarray(im,np.float32)/255
    X=int(cx*S-im.width/2); Y=min(int(cy*S-(pad+H/2)/k),p.h-im.height); sl=(slice(Y,Y+im.height),slice(X,X+im.width))
    def grow(m,r): r=int(round(r*S)); return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.5)).filter(ImageFilter.MaxFilter(2*r+1)),np.float32)/255 if r>0 else m
    if Kfill: p.K[sl]=np.maximum(p.K[sl],m); return size
    out=grow(m,line)
    if shadow:   # engraved drop shade, down-right, made of diagonal lines
        sh=np.zeros_like(m)
        for i in range(1,int(shadow*S)+1): sh=np.maximum(sh,np.roll(out,(i,i),(0,1)))
        yy,xx=np.mgrid[0:m.shape[0],0:m.shape[1]]; q=np.abs(((yy)/(5.2*S))%1-.5)*5.2*S; ln=np.clip(1.55*S-q+.5,0,1)
        edge=np.clip(grow(sh,1.2)-sh,0,1)
        halo=grow(np.maximum(sh,out),2.5); p.K[sl]*=1-halo
        for c in INKS: p.C[c][sl]*=1-grow(np.maximum(sh,out),1)*.0
        p.K[sl]=np.maximum(p.K[sl],np.maximum(sh*ln,edge))
    p.K[sl]=p.K[sl]*(1-out)+out
    p.K[sl]*=1-m
    # fine engraved shading inside the lower half of the letters
    yy=np.mgrid[0:m.shape[0],0:m.shape[1]][0]; t=np.clip((yy-(pad+H*.45)/k)/(H*.6/k),0,1); q=np.abs((yy/(5.2*S))%1-.5)*5.2*S
    if size>60 and not plain: p.K[sl]=np.maximum(p.K[sl],m*np.clip(t*1.5*S-q+.4,0,1))
    for c in INKS: p.C[c][sl]=p.C[c][sl]*(1-m)+ink.get(c,0)*m
    return size
def rect(x0,y0,x1,y1): return f"{x0},{y0}! {x1},{y0}! {x1},{y1}! {x0},{y1}!"
def circ(cx,cy,r,n=70): return np.array([(cx+r*math.cos(t),cy+r*math.sin(t)) for t in np.linspace(0,2*np.pi,n+1)[:-1]])
def leaf(x,y,a,L=30,w=11):
    c,s=math.cos(a),math.sin(a); q=[(0,0,1),(L*.3,-w*.5),(L*.65,-w*.42),(L,0,1),(L*.65,w*.42),(L*.3,w*.5)]
    return closed([(x+u*c-v*s,y+u*s+v*c,*r) for u,v,*r in q],2)
def garland(p,A,B,step=27):
    A,B=np.array(A,float),np.array(B,float); L=np.hypot(*(B-A)); e=(B-A)/L; n=np.array((-e[1],e[0])); a0=math.atan2(e[1],e[0])
    N=int(L/step); LV=[]; OL=[]; u=np.linspace(0,L,int(L/5)); st=A+e*u[:,None]+n*(3.5*np.sin(u/step*np.pi))[:,None]
    p.ink([st],4,(.01,.01),K=1); W=[]
    for i in range(N):
        c=A+e*(i+.5)*L/N; sg=1 if i%2 else -1
        LV.append(leaf(*(c+n*sg*2),a0+sg*.62,31,12)); LV.append(leaf(*(c-n*sg*2),a0-sg*.95,22,9))
        if i%2==0: OL.append(circ(*(c-n*sg*13+e*15),5.2,14))
    p.shape(LV,inks={'Y':.42,'W':.75,'G':.12},outline=2.3,halo=1.5,gap=4.5,n=(1,.6,0),t0=.45,cross=None)
    p.shape(OL,inks={'Y':.9,'R':.25},outline=2.3,halo=1,lines=False)
def sunflower(p,x,y,R):
    P=[leaf(x+R*.42*math.cos(a),y+R*.42*math.sin(a),a,R*.62,R*.30) for a in np.linspace(0,2*np.pi,15)[:-1]+.2]
    p.shape(P,inks={'Y':.95,'R':.12},outline=2.4,halo=1,gap=4,n=(1,.3,0),t0=.5,cross=None)
    P=[leaf(x+R*.40*math.cos(a),y+R*.40*math.sin(a),a,R*.46,R*.26) for a in np.linspace(0,2*np.pi,15)[:-1]+.42]
    p.shape(P,inks={'Y':.9,'R':.30},outline=2.4,halo=1,lines=False)
    p.shape(circ(x,y,R*.46),inks={'N':.8,'R':.45,'Y':.4},gap=4,n=(1,1,.4),n2=(1,-1,.4),t0=.1,cross=.2,outline=3,halo=1)
def rule(p,x0,y0,x1,y1,w,ink=None):
    """straight frame rule: constant width, only a breath of wear"""
    S=p.S; e=w/2
    for a,b,d,f in ((x0-e,y0-e,x1+e,y0+e),(x0-e,y1-e,x1+e,y1+e),(x0-e,y0-e,x0+e,y1+e),(x1-e,y0-e,x1+e,y1+e)):
        sl=(slice(int(round(b*S)),int(round(f*S))),slice(int(round(a*S)),int(round(d*S))))
        if ink: p.C[ink][sl]=1
        else: p.K[sl]=1
def frame(p,num,title):
    x0,y0,x1,y1=90,94,990,1294
    rule(p,x0-2,y0-2,x1+2,y1+2,4.5); rule(p,x0-7,y0-7,x1+7,y1+7,4,"O"); 
    # border band: bottle green, engraved, olive garland, sunflowers at the corners
    o,i_=32,76; H=1728-32; W=1080-32; m=54
    for i,q in enumerate((rect(o,o,W,i_),rect(o,H-44,W,H),rect(o,o,i_,H),rect(W-44,o,W,H))):
        p.shape(q,inks={'G':.95,'B':.35},flat=.5,gap=5,n=(0,1,0) if i<2 else (1,0,0),cross=None,outline=0,halo=0,t0=.2,wob=.1)
    rule(p,o,o,W,H,4.5); rule(p,i_,i_,1080-i_,1728-i_,4); rule(p,o-7,o-7,W+7,H+7,2)
    X,Y=1080-m,1728-m
    for y in (m,Y): garland(p,(540,y),(m+34,y)); garland(p,(540,y),(X-34,y))
    for x in (m,X): garland(p,(x,864),(x,m+34)); garland(p,(x,864),(x,Y-34))
    for x,y in ((m,m),(X,m),(m,Y),(X,Y)): sunflower(p,x,y,38)
    for x,y in ((540,m),(540,Y),(m,864),(X,864)): sunflower(p,x,y,29)
    # number medallion straddling the window edge
    cx,cy=540,1326
    p.shape([leaf(cx+50*math.cos(t),cy+50*math.sin(t),t,38,17) for t in np.linspace(0,2*np.pi,29)[:-1]],inks={'Y':.9,'R':.15},outline=2.6,halo=4,gap=5,n=(1,1,0),t0=.5,cross=None)
    p.shape(circ(cx,cy,62),inks={'R':.95,'Y':.35},outline=5,halo=2,lines=False)
    p.shape(circ(cx,cy,52),inks={'W':.6},outline=3,halo=0,lines=False)
    lay_text(p,str(num),'ELEPHNT.TTF',74,cx,cy,maxw=84,Kfill=True)
    # scrolls beside the medallion
    for f in (0,1):
        T=lambda q:tf(q,0,0,1,0,bool(f),(540,0))
        p.ink([T("446,1356 380,1376 300,1372 220,1352 160,1356 130,1380 150,1402 178,1390 168,1374"),T("440,1372 380,1394 320,1398 280,1386 268,1366")],6.5,(.12,.25))
        p.shape([leaf(*T([(x,y)])[0],(a if not f else math.pi-a),L,w) for x,y,a,L,w in ((250,1360,2.4,34,13),(300,1373,-2.4,34,13),(350,1376,2.4,32,13),(395,1370,-2.5,30,12),(205,1352,-2.5,30,12))] if not f else
                [leaf(*T([(x,y)]) [0][:2],math.pi-a,L,w) for x,y,a,L,w in ((250,1360,2.4,34,13),(300,1373,-2.4,34,13),(350,1376,2.4,32,13),(395,1370,-2.5,30,12),(205,1352,-2.5,30,12))],inks={'G':.85,'Y':.4},outline=2.4,halo=1,gap=4,n=(1,1,0),t0=.45,cross=None)
    # title
    rows=title.split('|')
    if len(rows)==1: lay_text(p,title,'ELEPHNT.TTF',150,536,1492,maxw=836,track=2,shadow=13,line=3.4)
    else:
        for t,y in zip(rows,(1459,1541)): lay_text(p,t,'ELEPHNT.TTF',80,537,y,maxw=836,track=2,shadow=7,line=2.6)
    if len(rows)==1:
        p.ink(["120,1588 300,1588","780,1588 960,1588"],4,(.3,.05))
        lay_text(p,"Mercante in Fiera",'BOD_BI.TTF',52,540,1592,Kfill=True)
        lay_text(p,"IN VAL DI CHIANA",'BOD_B.TTF',22,540,1630,track=7,Kfill=True)
    else:   # due righe di nome: sotto resta posto per una sola scritta, più piccola
        p.ink(["150,1620 350,1620","730,1620 930,1620"],3.5,(.3,.05))
        lay_text(p,"Mercante in Fiera",'BOD_BI.TTF',40,540,1621,Kfill=True)
def frame_simple(p,num,title):
    """Cornice da telefono: un bordo pieno, il numero grande e il nome che si legge da piccolo."""
    band=[("G",.95),("B",.35)]
    o,i_=26,58; W,H=1080-o,1728-o
    for a in ((o,o,W,i_),(o,H-32,W,H),(o,o,i_,H),(W-32,o,W,H)):
        sl=(slice(int(a[1]*p.S),int(a[3]*p.S)),slice(int(a[0]*p.S),int(a[2]*p.S)))
        for k,v in band: p.C[k][sl]=v
    rule(p,o,o,W,H,8); rule(p,i_,i_,1080-i_,1728-i_,8); rule(p,70,74,1010,1326,9)
    for x,y in ((42,42),(1038,42),(42,1686),(1038,1686)): sunflower(p,x,y,40)
    cx,cy=178,190
    p.shape(circ(cx,cy,98),inks={'R':.95,'Y':.35},outline=5,halo=6,lines=False)
    p.shape(circ(cx,cy,78),inks={'W':.8},outline=3,halo=0,lines=False)
    lay_text(p,str(num),'ELEPHNT.TTF',122,cx,cy,maxw=122,Kfill=True)
    ink={'R':.95,'Y':.35}; w=title.replace('|',' ').split(' ')
    if len(w)==1: lay_text(p,title,'ELEPHNT.TTF',215,540,1498,maxw=900,line=7,ink=ink,plain=True)
    elif w[0] in ('IL','LO','LA','I','LE','A','DI','AL') and len(w)==2:   # articolo piccolo, nome grande
        lay_text(p,w[0],'ELEPHNT.TTF',92,540,1392,line=5,ink={'G':.95,'B':.35},plain=True)
        lay_text(p,w[1],'ELEPHNT.TTF',205,540,1540,maxw=900,line=7,ink=ink,plain=True)
    else:
        up='À' in title.split('|')[0]   # l'accento non deve toccare la figura
        for t,y in zip(title.split('|'),(1436 if up else 1420,1576)): lay_text(p,t,'ELEPHNT.TTF',132 if up else 150,540,y,maxw=900,line=6,ink=ink,plain=True)
NAMES=[a or b for a,b in re.findall(r"""^  c\((?:"([^"]+)"|'([^']+)'),""",open(os.path.join(HERE,'../../bestia-web/src/mercante/cards.ts'),encoding='utf8').read(),re.M)]
assert len(NAMES)==40,len(NAMES)
def title_of(num,maxlen=13):
    """Maiuscolo, con l'apostrofo tipografico; i nomi lunghi vanno su due righe, spezzati nel punto più equilibrato."""
    t=NAMES[num-1].upper().replace("'","’")
    if len(t)<=maxlen or ' ' not in t: return t
    w=t.split(' '); return min((' '.join(w[:i])+'|'+' '.join(w[i:]) for i in range(1,len(w))),key=lambda r:max(map(len,r.split('|'))))
def rounded(im,W,H):
    im=im.convert('RGBA'); a=Image.new('L',(W*4,H*4),0); ImageDraw.Draw(a).rounded_rectangle((0,0,W*4-1,H*4-1),radius=round(W*4*.048),fill=255)
    im.putalpha(a.resize((W,H),Image.LANCZOS)); return im
def make(num,out,S=2,simple=False,only=None):
    """only='fig' = solo la figura (prove veloci)."""
    stampa.SIMPLE=simple; t=time.time(); mod=importlib.import_module('c%02d'%num); tag='s_' if simple else ''
    os.makedirs(out,exist_ok=True); p=mod.draw(S)
    if only=='fig':
        fn=os.path.join(out,f'{tag}fig_{num:02d}.png'); save(p.pull(seed=3+num%2),fn,None if S<1 else (1080,1440)); print(fn,round(time.time()-t),'s',flush=True); return
    q=Press(1080,1728,S,seed=40+num); x0,y0,x1,y1=[int(round(v*S)) for v in ((70,74,1010,1326) if simple else (90,94,990,1294))]
    rs=lambda a:np.asarray(Image.fromarray(np.clip(a,0,1).astype(np.float32)).resize((x1-x0,y1-y0),Image.LANCZOS)).clip(0,1)
    q.K[y0:y1,x0:x1]=rs(p.K)
    for k in INKS: q.C[k][y0:y1,x0:x1]=rs(p.C[k])
    (frame_simple if simple else frame)(q,num,title_of(num,11 if simple else 13))
    fn=os.path.join(out,f'{tag}card_{num:02d}.png'); W,H=(540,864) if simple else (1080,1728)
    rounded(save(q.pull(seed=3+num%2),fn,(W,H)),W,H).save(fn); print(fn,round(time.time()-t),'s',flush=True)
if __name__=='__main__':
    # python carta.py <cartella> <numeri…> [--fig] [--bozza] [--telefono]
    a=[x for x in sys.argv[2:] if not x.startswith('--')]
    for n in map(int,a):
        make(n,sys.argv[1],S=(1 if '--bozza' in sys.argv or '--telefono' in sys.argv else 2),simple='--telefono' in sys.argv,only='fig' if '--fig' in sys.argv else None)

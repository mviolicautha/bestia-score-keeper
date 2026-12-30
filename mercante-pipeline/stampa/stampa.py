"""STAMPA - a tiny engraving press in numpy.
Shapes are drawn by hand (splines), inflated into a relief, lit, and then *engraved*:
black lines are slices of the relief, their width follows the tone. Colour goes on
separate litho plates (stippled, slightly out of register) printed on aged paper."""
import numpy as np, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont

INKS = {  # multiply inks
 'Y': (236,178,72), 'R': (208,58,36), 'B': (30,66,104), 'G': (52,98,66),
 'P': (240,176,138), 'N': (168,142,112), 'O': (190,140,44), 'W': (253,248,234)}
KCOL = np.array((34,25,23),np.float32)/255
LIGHT = np.array((-0.52,-0.62,0.59)); LIGHT/=np.linalg.norm(LIGHT)
LR = 3  # low-res divisor for smooth fields
SIMPLE = False  # True = versione da telefono: stesso disegno, segno grosso, tinte piene, niente tratteggio fine
import os
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache')

def rng(s): return np.random.default_rng(s)

def noise(h,w,lo,hi,seed):
    """band-pass noise, uniform histogram 0..1. lo,hi = feature sizes in px"""
    os.makedirs(CACHE,exist_ok=True); fn=os.path.join(CACHE,f'n_{h}_{w}_{lo:.2f}_{hi or 0:.2f}_{seed}.npy')
    if os.path.exists(fn): return np.load(fn).astype(np.float32)/255
    n=_noise(h,w,lo,hi,seed); tmp=f'{fn}.{os.getpid()}.npy'; np.save(tmp,(n*255+.5).astype(np.uint8))
    try: os.replace(tmp,fn)
    except OSError: pass
    return n
def _noise(h,w,lo,hi,seed):
    n=rng(seed).standard_normal((h,w)).astype(np.float32)
    f=np.fft.rfft2(n); fy=np.fft.fftfreq(h)[:,None]; fx=np.fft.rfftfreq(w)[None]
    r=np.sqrt(fx*fx+fy*fy)
    f*=np.exp(-(r*lo)**2*2)-(np.exp(-(r*hi)**2*2) if hi else 0)
    n=np.fft.irfft2(f,s=(h,w)); n=(n-n.mean())/n.std()
    xs=np.linspace(-4,4,801); cdf=np.array([0.5*(1+math.erf(x/2**.5)) for x in xs])
    return np.interp(n,xs,cdf).astype(np.float32)

def gblur(m,s):
    k=np.exp(-.5*(np.arange(-int(3*s)-1,int(3*s)+2)/max(s,.3))**2); k/=k.sum(); r=len(k)//2
    f=np.fft.rfft2(np.pad(m,r,mode='edge')); h,w=m.shape[0]+2*r,m.shape[1]+2*r
    ky=np.zeros(h); ky[:r+1]=k[r:]; ky[-r:]=k[:r]; kx=np.zeros(w); kx[:r+1]=k[r:]; kx[-r:]=k[:r]
    f=f*np.fft.fft(ky)[:,None]*np.fft.rfft(kx)[None]
    return np.fft.irfft2(f,s=(h,w))[r:h-r,r:w-r].astype(np.float32)

# ---------- splines ----------
def parse(s):
    out=[]
    if isinstance(s,str):
        for t in s.split():
            c=t.endswith('!'); x,y=t.rstrip('!').split(','); out.append((float(x),float(y),c))
    else:
        for p in s: out.append((float(p[0]),float(p[1]),len(p)>2 and bool(p[2])))
    return out
def cr_open(P,step=4):
    P=np.asarray(P,float)
    if len(P)==2:
        n=max(2,int(np.hypot(*(P[1]-P[0]))/step)); t=np.linspace(0,1,n)[:,None]; return P[0]*(1-t)+P[1]*t
    Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); return _cr(Q,step)
def _cr(Q,step):
    out=[]
    for i in range(1,len(Q)-2):
        p0,p1,p2,p3=Q[i-1:i+3]
        d1=max(np.hypot(*(p1-p0))**.5,1e-3); d2=max(np.hypot(*(p2-p1))**.5,1e-3); d3=max(np.hypot(*(p3-p2))**.5,1e-3)
        m1=((p1-p0)/d1-(p2-p0)/(d1+d2)+(p2-p1)/d2)*d2; m2=((p2-p1)/d2-(p3-p1)/(d2+d3)+(p3-p2)/d3)*d2
        n=max(2,int(np.hypot(*(p2-p1))/step)); t=(np.arange(n)/n)[:,None]
        out.append((2*t**3-3*t*t+1)*p1+(t**3-2*t*t+t)*m1+(-2*t**3+3*t*t)*p2+(t**3-t*t)*m2)
    out.append(Q[-2][None]); return np.vstack(out)
def closed(s,step=4):
    p=parse(s); P=np.array([q[:2] for q in p]); c=[i for i,q in enumerate(p) if q[2]]
    n=len(P)
    if not c:
        return _cr(np.vstack([P[-1],P,P[0],P[1]]),step)[:-1]
    out=[]
    for a,b in zip(c,c[1:]+[c[0]+n]):
        out.append(cr_open([P[k%n] for k in range(a,b+1)],step)[:-1])
    return np.vstack(out)
def opened(s,step=4):
    p=parse(s); P=np.array([q[:2] for q in p]); c=[0]+[i for i,q in enumerate(p) if q[2] and 0<i<len(p)-1]+[len(p)-1]
    out=[cr_open(P[a:b+1],step)[:-1] for a,b in zip(c,c[1:])]
    return np.vstack(out+[P[-1][None]])
def tf(P,dx=0,dy=0,s=1,rot=0,flip=False,o=(0,0)):
    """transform array or path string"""
    if isinstance(P,str) or (isinstance(P,list) and any(len(q)>2 for q in P)):
        q=parse(P); A=np.array([a[:2] for a in q]); B=tf(A,dx,dy,s,rot,flip,o); return [(b[0],b[1],a[2]) for a,b in zip(q,B)]
    A=np.asarray(P,float)-o
    if flip: A=A*[-1,1]
    c,sn=math.cos(math.radians(rot)),math.sin(math.radians(rot))
    return A@np.array([[c,sn],[-sn,c]])*s+o+[dx,dy]

class Press:
    def __init__(s,W=1080,H=1440,S=1,seed=1):
        s.simple=SIMPLE; s.W,s.H,s.S=W,H,S; s.w,s.h=int(W*S),int(H*S); s.seed=seed
        s.K=np.zeros((s.h,s.w),np.float32); s.C={k:np.zeros((s.h,s.w),np.float32) for k in INKS}
        s.lw,s.lh=W//LR+1,H//LR+1
        s.wob=noise(s.lh,s.lw,26,110,seed+5)-.5   # hand wobble of the burin
        s.wob2=noise(s.lh,s.lw,3,9,seed+6)-.5
        s.last=None; s.n=0
    # --- raster helpers ---
    def bbox(s,P,pad=8):
        x0,y0=P.min(0)-pad; x1,y1=P.max(0)+pad; S=s.S
        a=min(max(0,int(x0*S)),s.w-2); b=min(max(0,int(y0*S)),s.h-2); c=min(s.w,int(x1*S)+2); d=min(s.h,int(y1*S)+2)
        return a,b,max(c,a+2),max(d,b+2)
    def mask(s,P,bb,ss=3):
        a,b,c,d=bb; im=Image.new('L',((c-a)*ss,(d-b)*ss),0); dr=ImageDraw.Draw(im)
        for Q in (P if isinstance(P,list) else [P]):
            dr.polygon([((x*s.S-a)*ss,(y*s.S-b)*ss) for x,y in Q],fill=255)
        return np.asarray(im.resize((c-a,d-b),Image.BOX),np.float32)/255
    def lowmask(s,P):
        im=Image.new('L',(s.lw*4,s.lh*4),0); dr=ImageDraw.Draw(im)
        for Q in (P if isinstance(P,list) else [P]):
            dr.polygon([(x/LR*4,y/LR*4) for x,y in Q],fill=255)
        return np.asarray(im.resize((s.lw,s.lh),Image.BOX),np.float32)/255
    def up(s,F,bb):
        a,b,c,d=bb; k=1/(LR*s.S)
        return np.asarray(Image.fromarray(F.astype(np.float32)).resize((c-a,d-b),Image.BICUBIC,box=(a*k,b*k,c*k,d*k)))
    # --- relief ---
    def relief(s,m):
        ys,xs=np.where(m>.02); 
        if len(ys)==0: return np.zeros_like(m)
        y0,y1,x0,x1=max(0,ys.min()-2),ys.max()+3,max(0,xs.min()-2),xs.max()+3
        M=np.pad(m[y0:y1,x0:x1],1); lv=[M]
        while min(lv[-1].shape)>14:
            q=lv[-1]; lv.append(np.asarray(Image.fromarray(q).resize(((q.shape[1]+1)//2,(q.shape[0]+1)//2),Image.BOX)))
        p=None
        for i in range(len(lv)-1,-1,-1):
            q=lv[i]; h2=4.0**i
            p=np.zeros_like(q) if p is None else np.asarray(Image.fromarray(p.astype(np.float32)).resize((q.shape[1],q.shape[0]),Image.BILINEAR)).copy()
            for _ in range(60 if i==len(lv)-1 else 26):
                a=np.zeros_like(p); a[1:]+=p[:-1]; a[:-1]+=p[1:]; a[:,1:]+=p[:,:-1]; a[:,:-1]+=p[:,1:]
                p=(a+3.2*h2)/4*np.minimum(1,q*1.02)
        out=np.zeros_like(m); r=p[1:-1,1:-1]; out[y0:y0+r.shape[0],x0:x0+r.shape[1]]=r[:s.lh-y0,:s.lw-x0]
        return out*LR*LR  # z^2 in px^2
    @staticmethod
    def shade(p,puff=1.0,light=LIGHT):
        z=np.sqrt(np.maximum(p,0)+1); gy,gx=np.gradient(p/LR); gx=gx/2*puff; gy=gy/2*puff
        L=np.sqrt(gx*gx+gy*gy+z*z); lam=(-gx*light[0]-gy*light[1]+z*light[2])/L
        return 1-np.clip(lam,0,1),z
    def blob(s,P,blur=20,w=None):
        """soft field from polygon or stroke"""
        P=[closed(p) if isinstance(p,(str,)) else p for p in (P if isinstance(P,list) else [P])] if w is None else P
        if w is None: m=s.lowmask(P)
        else:
            im=Image.new('L',(s.lw,s.lh),0); dr=ImageDraw.Draw(im)
            for q in (P if isinstance(P,list) else [P]): dr.line([(x/LR,y/LR) for x,y in opened(q)],fill=255,width=max(1,round(w/LR)),joint='curve')
            m=np.asarray(im,np.float32)/255
        return gblur(m,blur/LR)
    # --- main shape ---
    def shape(s,path,inks={},n=(0.2,1,0.55),gap=9,t0=.30,t1=1.05,duty=.72,cross=.62,n2=None,puff=1.0,
              tone=None,flat=None,outline=4,halo=2.5,adapt=False,phi=None,phi2=None,bend=1.0,lines=True,mix=None,
              wob=.38,gamma=1.0,tint=None,hi=None,knock=True,light=LIGHT):
        """n: slicing-plane normal (x,y,z) of the engraved lines"""
        fk=1.0
        if s.simple:  # meno righe, più grosse, solo nelle ombre vere
            fk=max(1.0,19/gap) if phi is None else 2.0
            if phi is None: gap*=fk
            t0+=.14; t1+=.10; cross=None; wob*=.3
            if outline: outline=outline*1.75+1.2
            if halo: halo=halo*.6
        P=[path] if isinstance(path,np.ndarray) else ([closed(path)] if isinstance(path,str) or not isinstance(path[0],np.ndarray) else path)
        A=np.vstack(P); bb=s.bbox(A); a,b,c,d=bb; m=s.mask(P,bb); lm=s.lowmask(P); s.n+=1
        p=s.relief(lm); t,z=s.shade(p,puff,np.array(light)/np.linalg.norm(light))
        if flat is not None: t=np.full_like(t,flat)
        if mix is not None: t=t*(1-mix[1])+mix[0]*mix[1]
        for f,k in (tone or []): t=t+f*k
        t=np.clip(t,0,1.3)**gamma
        T=s.up(t,bb); S=s.S
        # colour plates
        for k in INKS:
            cov=inks.get(k,0)
            if isinstance(cov,tuple): cov=np.clip(cov[0]+cov[1]*np.clip((T-.25)/.6,0,1.2),0,1)
            elif isinstance(cov,np.ndarray): cov=np.clip(s.up(cov,bb),0,1)
            s.C[k][b:d,a:c]=s.C[k][b:d,a:c]*(1-m)+cov*m
        if tint is not None:
            for k,F in tint.items(): s.C[k][b:d,a:c]+= (np.clip(s.up(F,bb),-1,1))*m
        if knock:
            km=m
            if halo:
                r=max(1,int(round(halo*S))); km=np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2*r+1)),np.float32)/255
            s.K[b:d,a:c]*=1-km
        if lines:
            Z=np.sqrt(np.maximum(s.up(p,bb),0)+4)*bend; wb=s.up(s.wob,bb); wb2=s.up(s.wob2,bb)
            yy,xx=np.mgrid[b:d,a:c].astype(np.float32); xx/=S; yy/=S
            def eng(nn,ph,t0,t1,du,off):
                if ph is None:
                    l=math.hypot(nn[0],nn[1]); f=(nn[0]*xx+nn[1]*yy+nn[2]*Z)/l/gap+off
                else: f=ph(xx,yy,Z)/fk
                f=f+wb*wob
                gy,gx=np.gradient(f); g=np.sqrt(gx*gx+gy*gy)+1e-6; sp=1/g   # px between lines
                if adapt:
                    lv=np.round(np.log2(np.maximum(sp/(gap*S),1e-3))); mul=2.0**lv; f=f*mul; sp=sp/mul
                q=np.abs(f-np.floor(f)-.5)*sp
                D=np.clip((T-t0)/(t1-t0),0,1)*du*(1+wb2*.35)
                hw=D*sp/2; hw=np.where(sp<3.2*S,np.minimum(hw,sp*.3),hw)
                return np.clip(hw-q+.5,0,1)*np.clip((hw-.28*S)/(.25*S),0,1)
            k=eng(n,phi,t0,t1,duty,0)
            if cross is not None:
                nn=n2 or (n[1]*.9+.45*n[0],-n[0]*.9+.45*n[1],n[2]*.6)
                k=np.maximum(k,eng(nn,phi2,cross,cross+.65,duty*.62,.3))
            s.K[b:d,a:c]=np.maximum(s.K[b:d,a:c],k*m)
        s.last=(P,m,bb)
        if outline:
            for Q in P: s.outline(Q,outline)
        return dict(P=P,p=p,z=z,t=t,lm=lm)
    # --- ink line ---
    def _ribbon(s,items,clip=None,K=1,ss=3,target=None):
        A=np.vstack([q for q,_ in items]); mw=max(w.max() for _,w in items); bb=s.bbox(A,mw+3); a,b,c,d=bb
        im=Image.new('L',((c-a)*ss,(d-b)*ss),0); dr=ImageDraw.Draw(im); f=s.S*ss
        for q,w in items:
            t=np.gradient(q,axis=0); l=np.hypot(t[:,0],t[:,1])+1e-6; nx,ny=-t[:,1]/l,t[:,0]/l
            X=q[:,0]*f-a*ss; Y=q[:,1]*f-b*ss; r=w*f/2
            Lx,Ly,Rx,Ry=X+nx*r,Y+ny*r,X-nx*r,Y-ny*r
            for i in range(len(q)-1):
                dr.polygon([(Lx[i],Ly[i]),(Lx[i+1],Ly[i+1]),(Rx[i+1],Ry[i+1]),(Rx[i],Ry[i])],fill=255)
                if r[i]>1.2*ss: dr.ellipse((X[i]-r[i],Y[i]-r[i],X[i]+r[i],Y[i]+r[i]),fill=255)
        m=np.asarray(im.resize((c-a,d-b),Image.BOX),np.float32)/255
        if clip is not None:
            m=m*s.mask(clip,bb)
        if target is None: s.K[b:d,a:c]=np.maximum(s.K[b:d,a:c]*(1 if K else 1-m),m*K)
        return m,bb
    def outline(s,P,w=4):
        P=np.vstack([P,P[:1]]); t=np.gradient(P,axis=0); l=np.hypot(t[:,0],t[:,1])+1e-6
        ar=np.sum(P[:-1,0]*P[1:,1]-P[1:,0]*P[:-1,1]); sg=1 if ar>0 else -1
        nx,ny=t[:,1]/l*sg,-t[:,0]/l*sg; sh=np.clip((nx*.6+ny*.8)*.5+.5,0,1)
        k=min(9,len(sh)//3*2+1); sh=np.convolve(np.r_[sh[-k:],sh,sh[:k]],np.ones(k)/k,'same')[k:-k]
        i=np.arange(len(P)); wob=1+.13*np.sin(i*.31+s.n)+.1*np.sin(i*.117+2*s.n)
        s._ribbon([(P,w*(.5+.85*sh)*wob)])
    def ink(s,paths,w=3,taper=(.35,.35),clip=None,K=1):
        """tapered strokes. paths: list of path strings"""
        if s.simple:
            ps=paths if isinstance(paths,list) else [paths]
            if len(ps)>12 and w<4: ps=ps[::3]; w*=1.5     # peli e fibre: uno su tre
            elif w<2.6 and K: return None,None            # troppo fine per il telefono
            paths=ps; w=w*1.6+.6
        it=[]
        for p in (paths if isinstance(paths,list) else [paths]):
            q=opened(p) if not isinstance(p,np.ndarray) else p; n=len(q); u=np.linspace(0,1,n)
            pr=np.ones(n)
            if taper[0]: pr*=np.clip(u/taper[0],0,1)**.7
            if taper[1]: pr*=np.clip((1-u)/taper[1],0,1)**.7
            it.append((q,np.maximum(w*pr,.5)))
        return s._ribbon(it,clip,K)
    def strand(s,paths,w=6,line=2.2,taper=(.1,.5),clip=None,inks={}):
        """a rope/root/hair lock: paper-white (or tinted) ribbon with an engraved outline"""
        for q in (paths if isinstance(paths,list) else [paths]):
            q=opened(q) if not isinstance(q,np.ndarray) else q
            if s.simple:
                s._ribbon([(q,np.full(len(q),w+2*line*1.7))],clip); m,bb=s._ribbon([(q,np.full(len(q),float(w)))],clip,0); a,b,c,d=bb
                for k in INKS: s.C[k][b:d,a:c]=s.C[k][b:d,a:c]*(1-m)+inks.get(k,0)*m
                continue
            s.ink([q],w+2*line,taper,clip); m,bb=s.ink([q],w,taper,clip,K=0); a,b,c,d=bb
            for k in INKS: s.C[k][b:d,a:c]=s.C[k][b:d,a:c]*(1-m)+inks.get(k,0)*m
    def fillK(s,P,K=1):
        P=closed(P) if not isinstance(P,np.ndarray) else P; bb=s.bbox(P); a,b,c,d=bb; m=s.mask(P,bb)
        s.K[b:d,a:c]=s.K[b:d,a:c]*(1-m)+m*K
    def white(s,P):  # scrape everything back to paper
        P=closed(P) if not isinstance(P,np.ndarray) else P; bb=s.bbox(P); a,b,c,d=bb; m=s.mask(P,bb)
        s.K[b:d,a:c]*=1-m
        for k in INKS: s.C[k][b:d,a:c]*=1-m
    # --- printing ---
    def paper(s,seed=3,edge=True):
        h,w,S=s.h,s.w,s.S
        base=np.array((246,234,206),np.float32)/255
        lo=lambda a,b,sd:np.asarray(Image.fromarray(noise(h//4+1,w//4+1,a/4*S,b/4*S if b else 0,sd)).resize((w,h),Image.BICUBIC))
        big=lo(160,0,seed); mid=lo(24,90,seed+1); fib=noise(h,w,1.0*S,5*S,seed+2)
        v=1-.045*big-.025*mid-.03*(fib-.5); img=base[None,None]*v[...,None]
        img[...,2]*=1-.07*big; fox=np.clip((mid-.955)/.045,0,1)*np.clip((big-.4)*2,0,1)
        img*=1-fox[...,None]*np.array((.03,.09,.17))
        if edge:
            yy,xx=np.mgrid[0:h,0:w]; e=np.minimum(np.minimum(xx,w-xx),np.minimum(yy,h-yy))/S
            e=np.exp(-e/38)*(.6+.8*mid); img*=1-e[...,None]*np.array((.10,.19,.32))
        return np.clip(img,0,1).astype(np.float32)
    def pull(s,seed=3,misreg=True,paper=None,edge=True):
        S=s.S
        if s.simple:
            img=np.empty((s.h,s.w,3),np.float32); img[:]=np.array((250,240,214),np.float32)/255
            for k in ['W']+[q for q in INKS if q!='W']:
                cv=np.clip(s.C[k],0,1)
                if cv.max()<.01: continue
                col=np.array(INKS[k],np.float32)/255
                if k=='W': img+=(col-img)*cv[...,None]
                else: img*=1-(cv**.9)[...,None]*.94*(1-col)
            k=np.clip(s.K,0,1)[...,None]; return np.clip(img*(1-k)+KCOL*k,0,1)
        img=s.paper(seed,edge) if paper is None else paper.copy()
        off={'Y':(1.6,-1.2),'R':(-2.2,1.4),'B':(1.4,1.8),'G':(-1.2,-1.8),'P':(1.8,1.0),'N':(0,1),'O':(.8,.8),'W':(-.6,.6)}
        wear=noise(s.h,s.w,3*S,60*S,seed+9)
        for i,k in enumerate(['W']+[q for q in INKS if q!='W']):
            cv=s.C[k]
            if cv.max()<.01: continue
            if misreg: cv=cv[np.clip(np.arange(s.h)-int(round(off[k][1]*S)),0,s.h-1)][:,np.clip(np.arange(s.w)-int(round(off[k][0]*S)),0,s.w-1)]
            nz=noise(s.h,s.w,1.8*S,6.5*S,seed*31+i)
            dot=np.clip((cv-nz*.94)/.10+.5,0,1); a=np.where(cv>.015,.50*dot+.50*cv,0)*(.93+.07*wear)
            col=np.array(INKS[k],np.float32)/255
            if k=='W': img+=(col-img)*(cv*(.80+.2*wear))[...,None]
            else: img*=1-a[...,None]*(1-col)
        k=np.clip(s.K,0,1); nz=noise(s.h,s.w,1.3*S,6*S,seed+77)
        k=k*(1-.30*np.clip((nz-.90)/.1,0,1))*(.955+.045*wear)
        img=img*(1-k[...,None])+KCOL*k[...,None]*(1+.0)
        return np.clip(img,0,1)
def resamp(q,n):
    q=opened(q) if not isinstance(q,np.ndarray) else q; l=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; u=np.linspace(0,l[-1],n)
    return np.c_[np.interp(u,l,q[:,0]),np.interp(u,l,q[:,1])]
def comb(guides,n,seed=0,jit=.35,trim=.25,pts=22):
    """hair: n strokes interpolated between hand-drawn guides"""
    r=rng(seed); G=np.array([resamp(g,pts) for g in guides]); out=[]
    for i in range(n):
        u=np.clip((i+.5+r.uniform(-jit,jit))/n,0,1)*(len(G)-1); k=min(int(u),len(G)-2); q=G[k]*(1-u+k)+G[k+1]*(u-k)
        a=r.uniform(0,trim)*pts; b=pts-r.uniform(0,trim)*pts; out.append(q[int(a):max(int(a)+4,int(b))])
    return out
def save(img,path,size=None):
    im=Image.fromarray((img*255+.5).astype(np.uint8))
    if size and im.size!=size: im=im.resize(size,Image.LANCZOS)
    im.save(path); return im

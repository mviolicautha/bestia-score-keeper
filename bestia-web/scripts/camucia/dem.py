# quote: prova a riprodurre la griglia di Chinon con le tessere di Mapterhorn
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
import urllib.request,ssl,io,numpy as np
from PIL import Image
ctx=ssl.create_default_context(); os.makedirs('t',exist_ok=True)
def tile(z,x,y):
    p=f't/d{z}_{x}_{y}.webp'
    if not os.path.exists(p):
        try: open(p,'wb').write(urllib.request.urlopen(urllib.request.Request(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',headers={'User-Agent':'Mozilla/5.0'}),context=ctx,timeout=30).read())
        except Exception as e: print(z,x,y,e); return None
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def t(lat,lon,n): return ((lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
for Z in (13,):
    u,v=t(*ll(0,0),2**Z); a=tile(Z,int(u),int(v))
    if a is not None: print(Z,a.shape,a.min(),a.max()); break
n=2**Z; S=a.shape[0]; C={}
def el(x,z):
    u,v=t(*ll(x,z),n); px,py=u*S-.5,v*S-.5; i,j=math.floor(px),math.floor(py); fx,fy=px-i,py-j
    def g(i,j):
        k=(i//S,j//S)
        if k not in C: C[k]=tile(Z,*k)
        return C[k][j%S,i%S]
    return (g(i,j)*(1-fx)+g(i+1,j)*fx)*(1-fy)+(g(i,j+1)*(1-fx)+g(i+1,j+1)*fx)*fy
if __name__=='__main__':
    s=open(ROOT+'/src/sparatutto/mappe/chinon-quote.ts').read()
    H=np.array([[int(k) for k in r.split(',')] for r in re.findall(r'\[((?:-?\d+(?:, )?)+)\]',s)]); print(H.shape)
    e0=el(0,0); G=np.array([[100*(el(-120+8*i,-120+8*j)-e0) for i in range(31)] for j in range(31)])
    print('base',e0,'scarto medio',np.abs(G-H).mean(),np.abs(G-H).max(),(G-H).mean())
    for x,z in((-560,60),(-953,25),(-771,240),(-400,-300),(-1000,-300),(-400,440)): print(x,z,round(el(x,z)-e0,1))

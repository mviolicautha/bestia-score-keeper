import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
import urllib.request,ssl,concurrent.futures as cf
from PIL import Image
import io
Z=19
def t(lat,lon):
    n=2**Z; return ((lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
x0,z0,x1,z1=-1120,-420,220,520
a=t(*ll(x0,z0)); b=t(*ll(x1,z1))
X0,Y0,X1,Y1=int(a[0]),int(a[1]),int(b[0]),int(b[1])
print((X1-X0+1)*(Y1-Y0+1),'tiles')
ctx=ssl.create_default_context()
os.makedirs('t',exist_ok=True)
def get(x,y):
    p=f't/{x}_{y}.jpg'
    if os.path.exists(p): return
    for k in range(4):
        try:
            d=urllib.request.urlopen(f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{y}/{x}',context=ctx,timeout=30).read(); open(p,'wb').write(d); return
        except Exception as e: err=e
    print(x,y,err)
with cf.ThreadPoolExecutor(10) as ex: list(ex.map(lambda q:get(*q),[(x,y) for x in range(X0,X1+1) for y in range(Y0,Y1+1)]))
M=Image.new('RGB',((X1-X0+1)*256,(Y1-Y0+1)*256))
for x in range(X0,X1+1):
    for y in range(Y0,Y1+1):
        try: M.paste(Image.open(f't/{x}_{y}.jpg'),((x-X0)*256,(y-Y0)*256))
        except Exception as e: print('no',x,y)
# 4 px al metro, allineata ai metri
S=4
px=lambda p:((p[0]-X0)*256,(p[1]-Y0)*256)
A=px(a);B=px(b)
W=int((x1-x0)*S);H=int((z1-z0)*S)
M=M.crop((int(A[0]),int(A[1]),int(B[0]),int(B[1]))).resize((W,H),Image.LANCZOS)
M.save('foto.png'); print(M.size)

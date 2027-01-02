import xml.etree.ElementTree as E,re,math,collections,os
# La cartella dove stanno a.osm e b.osm, e dove finisce quello che si scarica: quella da cui si lancia.
H=os.getcwd(); ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
def load():
    N={};W={};P=[];R={}
    for f in 'ab':
        r=E.parse(H+'/'+f+'.osm').getroot()
        for n in r.iter('node'):
            N[n.get('id')]=(float(n.get('lat')),float(n.get('lon')))
            t={k.get('k'):k.get('v') for k in n.findall('tag')}
            if t: P.append((n.get('id'),t))
        for w in r.iter('way'):
            W[w.get('id')]=({k.get('k'):k.get('v') for k in w.findall('tag')},[x.get('ref') for x in w.findall('nd')])
        for w in r.iter('relation'):
            R[w.get('id')]=({k.get('k'):k.get('v') for k in w.findall('tag')},[(x.get('type'),x.get('ref'),x.get('role')) for x in w.findall('member')])
    return N,W,dict(P),R
KY=111132.0; 
def proj(lat,lon,o): return ((lon-o[1])*111320*math.cos(math.radians(o[0]))*1.0011, -(lat-o[0])*111090)
KX=111320*math.cos(math.radians(43.2613))
O=(43.2613+14.39388/111090, 11.9835-20.2527/KX)
def xz(lat,lon): return ((lon-O[1])*KX, -(lat-O[0])*111095)
def ll(x,z): return (O[0]-z/111095, O[1]+x/KX)

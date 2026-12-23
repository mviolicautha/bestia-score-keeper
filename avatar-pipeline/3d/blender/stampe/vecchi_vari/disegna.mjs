// Stampe di vecchi_vari.py: carbonio (motivo ripetuto), aquila, incarto del pandoro.  node disegna.mjs
import {createRequire} from "node:module";import {dirname} from "node:path";import {fileURLToPath} from "node:url";
const sharp=createRequire("C:/Users/matte/bestia-3d/bestia-web/package.json")("sharp");
const L="C:/Users/matte/bestia-dietro/avatar-pipeline/output/layers",Q=dirname(fileURLToPath(import.meta.url));
// Carbonio: twill 2x2, 8 fili per lato.
{const N=256,c=32,b=Buffer.alloc(N*N*3);
for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=x/c|0,j=y/c|0,w=((i-j+8)%4)<2;const t=w?(x%c)/c:(y%c)/c,g=Math.sin(Math.PI*(t*.92+.04));const v=(w?36:16)+(w?32:14)*g;for(let k=0;k<3;k++)b[(y*N+x)*3+k]=v+(k===2?4:0)}
await sharp(b,{raw:{width:N,height:N,channels:3}}).png().toFile(Q+"/stampa_carbonio.png")}
// Aquila: sagoma nera presa dal disegno, ingrandita e ripulita, su rosso con la trama.
{const W=1024,box={left:860,top:920,width:328,height:368};
const {data}=await sharp(L+"/mouth/mouth_albania.png").extract(box).flatten({background:"#e02020"}).removeAlpha().resize(W,Math.round(W*368/328),{kernel:"cubic"}).blur(2.2).raw().toBuffer({resolveWithObject:true});
const H=Math.round(W*368/328),m=Buffer.alloc(W*H);for(let i=0;i<W*H;i++){const r=data[i*3];m[i]=Math.max(0,Math.min(255,(118-r)*9+128))}
const half=await sharp(m,{raw:{width:W,height:H,channels:1}}).blur(1.6).linear(4,-384).toColourspace("b-w").raw().toBuffer();
// tela 1024x1024 = 0,60 unità della testa; l'aquila sta a x 860..1188, y 920..1288 del foglio 2048
const T=1024,U=0.60,k=T/U,px=813;const ew=Math.round(328/px*k),eh=Math.round(368/px*k),ex=Math.round((860-1024)/px*k+T/2),ey=Math.round((920-900)/px*k);
const a=await sharp(half,{raw:{width:W,height:H,channels:1}}).resize(ew,eh).toColourspace("b-w").raw().toBuffer();
const blk=await sharp({create:{width:ew,height:eh,channels:3,background:"#121013"}}).joinChannel(a,{raw:{width:ew,height:eh,channels:1}}).png().toBuffer();
const t=Buffer.alloc(T*T*3);for(let y=0;y<T;y++)for(let x=0;x<T;x++){const s=.955+.045*Math.sin(x*.52+(y>>3&1)*Math.PI)*Math.sin(y*.39);const c=[222,28,30];for(let q=0;q<3;q++)t[(y*T+x)*3+q]=c[q]*s}
await sharp(t,{raw:{width:T,height:T,channels:3}}).composite([{input:blk,left:ex,top:ey}]).png().toFile(Q+"/stampa_aquila.png")}
// Incarto: tre fasce affiancate (blu con stelle | rosa con il marchio | blu), ripetuto in largo.
{const T=1024;const star=(x,y,r,rot=0)=>{let p="";for(let i=0;i<16;i++){const a=(i*22.5+rot)*Math.PI/180,q=i%2?r*.36:(i%4?r*.66:r);p+=`${x+Math.sin(a)*q},${y-Math.cos(a)*q} `}return `<polygon points="${p}" fill="#e9c766"/>`};
let st1="";const R=[[70,90,44],[190,40,22],[215,190,40],[60,260,24],[130,330,46],[235,360,22],[40,440,34],[180,480,28]];
for(const [x,y,r] of R){st1+=star(x,y,r,x%30)+star(x+660+(y%40),y,r*.95,y%30)}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="512"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2340b4"/><stop offset=".5" stop-color="#1b35a6"/><stop offset="1" stop-color="#2a4cc4"/></linearGradient></defs><rect width="${T}" height="512" fill="url(#b)"/>${st1}
<path d="M262,-5 L300,517 L724,517 L762,-5 Z" fill="#e6a9dc" stroke="#d9b45c" stroke-width="16"/>
<text x="512" y="400" font-family="Times New Roman" font-size="76" fill="#463089" text-anchor="middle" letter-spacing="3">PANDORO</text><g font-family="Brush Script MT" font-style="italic" font-size="228" text-anchor="middle" transform="rotate(-3 512 260)" stroke-linejoin="round"><text x="512" y="285" stroke="#5b2f86" stroke-width="30" fill="#5b2f86">Bauli</text><text x="512" y="285" stroke="#d9ab55" stroke-width="17" fill="#d9ab55">Bauli</text><text x="512" y="285" stroke="#fdf6ea" stroke-width="5" fill="#fdf6ea">Bauli</text></g></svg>`;
await sharp(Buffer.from(svg)).removeAlpha().png().toFile(Q+"/stampa_bauli.png")}
